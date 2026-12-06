import { createHash, randomBytes } from "node:crypto";
import type http from "node:http";
import type { Duplex } from "node:stream";
import {
  clampRoomCapacity,
  MIXEL_ROOM_BOT_BACKFILL_MS,
  MIXEL_ROOM_BROADCAST_INTERVAL_MS,
  MIXEL_ROOM_DEFAULT_MAX_PLAYERS,
  MIXEL_ROOM_FRAME_BYTES,
  MIXEL_ROOM_PATH_PREFIX,
  sanitizeAvatarSeed,
  sanitizeMemberName,
  sanitizeRoomSlug,
  type MixelRoomClientMessage,
  type MixelRoomMember,
  type MixelRoomServerMessage,
  type MixelRoomSnapshot,
  type MixelRoomStateBag,
} from "@mixel/protocol";

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

const BOT_PROFILES = [
  { name: "Minty Cube", avatarSeed: "bot-toy-mint-01" },
  { name: "Cyber Neko", avatarSeed: "bot-toy-neko-02" },
  { name: "Frost Axolotl", avatarSeed: "bot-toy-frost-03" },
  { name: "Obsidian Shark", avatarSeed: "bot-toy-shark-04" },
  { name: "Orb-Bot 09", avatarSeed: "bot-toy-orbbot-05" },
  { name: "Sparky Bean", avatarSeed: "bot-toy-spark-06" },
] as const;

interface ConnectedClient {
  id: string;
  socket: Duplex;
  buffer: Buffer;
  closed: boolean;
}

interface SimulatedRoom {
  key: string;
  gameId: string;
  roomId: string;
  maxPlayers: number;
  targetFill: number;
  botBackfill: boolean;
  hostId: string | null;
  members: Map<string, MixelRoomMember>;
  clients: Map<string, ConnectedClient>;
  pendingPatches: Map<string, MixelRoomStateBag>;
  botBackfillTimer: ReturnType<typeof setTimeout> | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  botPhase: number;
}

export interface LocalRoomLabSummary {
  key: string;
  gameId: string;
  roomId: string;
  maxPlayers: number;
  targetFill: number;
  hostId: string | null;
  humanCount: number;
  botCount: number;
  members: MixelRoomMember[];
}

function encodeWsFrame(payload: string, opcode = 0x1): Buffer {
  const data = Buffer.from(payload, "utf8");
  const len = data.length;
  if (len < 126) {
    const frame = Buffer.allocUnsafe(2 + len);
    frame[0] = 0x80 | opcode;
    frame[1] = len;
    data.copy(frame, 2);
    return frame;
  }
  if (len < 65536) {
    const frame = Buffer.allocUnsafe(4 + len);
    frame[0] = 0x80 | opcode;
    frame[1] = 126;
    frame.writeUInt16BE(len, 2);
    data.copy(frame, 4);
    return frame;
  }
  const frame = Buffer.allocUnsafe(10 + len);
  frame[0] = 0x80 | opcode;
  frame[1] = 127;
  frame.writeBigUInt64BE(BigInt(len), 2);
  data.copy(frame, 10);
  return frame;
}

function decodeWsFrames(client: ConnectedClient, onText: (text: string) => void, onClose: () => void): void {
  while (client.buffer.length >= 2) {
    const b0 = client.buffer[0]!;
    const b1 = client.buffer[1]!;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (client.buffer.length < 4) return;
      payloadLen = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (client.buffer.length < 10) return;
      const bigLen = client.buffer.readBigUInt64BE(2);
      if (bigLen > BigInt(MIXEL_ROOM_FRAME_BYTES * 8)) {
        onClose();
        return;
      }
      payloadLen = Number(bigLen);
      offset = 10;
    }

    const maskLen = masked ? 4 : 0;
    const totalLen = offset + maskLen + payloadLen;
    if (client.buffer.length < totalLen) return;

    let payload = client.buffer.subarray(offset + maskLen, totalLen);
    if (masked) {
      const mask = client.buffer.subarray(offset, offset + 4);
      const unmasked = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i]! ^ mask[i & 3]!;
      }
      payload = unmasked;
    }
    client.buffer = client.buffer.subarray(totalLen);

    if (opcode === 0x8) {
      onClose();
      return;
    }
    if (opcode === 0x9) {
      // Pong response
      if (!client.closed) {
        const pong = Buffer.allocUnsafe(2 + payload.length);
        pong[0] = 0x8a;
        pong[1] = Math.min(125, payload.length);
        payload.copy(pong, 2, 0, Math.min(125, payload.length));
        client.socket.write(pong);
      }
      continue;
    }
    if (opcode === 0x1 && payload.length <= MIXEL_ROOM_FRAME_BYTES * 2) {
      onText(payload.toString("utf8"));
    }
  }
}

function sanitizePatch(raw: unknown): MixelRoomStateBag {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: MixelRoomStateBag = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 16) break;
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = Math.round(v * 1000) / 1000;
      count++;
    } else if (typeof v === "boolean") {
      out[k] = v;
      count++;
    } else if (typeof v === "string") {
      out[k] = v.slice(0, 64);
      count++;
    }
  }
  return out;
}

/**
 * Zero-dependency loopback L2 Room Lab mirroring Cloudflare `MixelRoomDO` (`@mixel/protocol`):
 * - Real RFC 6455 WebSocket endpoint at `/l2/room/:gameId/:roomId`
 * - 10Hz `state_batch` broadcasting
 * - 3-second automatic AI Toy-Neighbor bot backfill + smooth bot wandering
 * - Automatic human-replaces-bot swap when a real player joins
 */
export class LocalRoomLab {
  private readonly rooms = new Map<string, SimulatedRoom>();

  private findFreeSeat(room: SimulatedRoom): number {
    const used = new Set(Array.from(room.members.values()).map((m) => m.seat));
    for (let s = 0; s < room.maxPlayers; s++) {
      if (!used.has(s)) return s;
    }
    return room.members.size;
  }

  private getOrCreateRoom(
    gameId: string,
    roomId: string,
    maxPlayers = MIXEL_ROOM_DEFAULT_MAX_PLAYERS,
    targetFill = MIXEL_ROOM_DEFAULT_MAX_PLAYERS,
    botBackfill = true,
  ): SimulatedRoom {
    const key = `${gameId}/${roomId}`;
    const existing = this.rooms.get(key);
    if (existing) return existing;

    const clampedMax = clampRoomCapacity(maxPlayers);
    const clampedFill = Math.max(1, Math.min(clampedMax, Math.floor(Number(targetFill) || clampedMax)));
    const room: SimulatedRoom = {
      key,
      gameId,
      roomId,
      maxPlayers: clampedMax,
      targetFill: clampedFill,
      botBackfill,
      hostId: null,
      members: new Map(),
      clients: new Map(),
      pendingPatches: new Map(),
      botBackfillTimer: null,
      tickTimer: null,
      botPhase: 0,
    };

    room.tickTimer = setInterval(() => this.tickRoom(room), MIXEL_ROOM_BROADCAST_INTERVAL_MS);
    this.rooms.set(key, room);
    return room;
  }

  private buildSnapshot(room: SimulatedRoom): MixelRoomSnapshot {
    return {
      gameId: room.gameId,
      roomId: room.roomId,
      maxPlayers: room.maxPlayers,
      targetFill: room.targetFill,
      hostId: room.hostId,
      serverTime: Date.now(),
      members: Array.from(room.members.values()).map((m) => ({ ...m, state: { ...m.state } })),
    };
  }

  private sendTo(client: ConnectedClient, msg: MixelRoomServerMessage): void {
    if (client.closed) return;
    try {
      client.socket.write(encodeWsFrame(JSON.stringify(msg)));
    } catch {
      client.closed = true;
    }
  }

  private broadcast(room: SimulatedRoom, msg: MixelRoomServerMessage, excludeId?: string): void {
    const frame = encodeWsFrame(JSON.stringify(msg));
    for (const [id, client] of room.clients) {
      if (id === excludeId || client.closed) continue;
      try {
        client.socket.write(frame);
      } catch {
        client.closed = true;
      }
    }
  }

  private tickRoom(room: SimulatedRoom): void {
    room.botPhase += 0.1;
    // Animate AI Toy-Neighbor bots along smooth circular/figure-8 patrol paths so creators see live motion
    for (const member of room.members.values()) {
      if (!member.isBot) continue;
      const angle = room.botPhase * (0.55 + (member.seat % 3) * 0.18) + member.seat * 1.45;
      const radius = 3.2 + (member.seat % 3) * 1.3;
      const nx = Math.cos(angle) * radius;
      const nz = Math.sin(angle * 0.85) * radius;
      const ry = Math.atan2(-Math.sin(angle) * radius, Math.cos(angle * 0.85) * radius * 0.85);
      const patch: MixelRoomStateBag = {
        x: Math.round(nx * 100) / 100,
        z: Math.round(nz * 100) / 100,
        ry: Math.round(ry * 100) / 100,
        act: "run",
        score: Math.floor((member.state.score as number | undefined) ?? member.seat * 15) + (Math.floor(room.botPhase * 10) % 25 === 0 ? 5 : 0),
      };
      Object.assign(member.state, patch);
      room.pendingPatches.set(member.id, { ...(room.pendingPatches.get(member.id) ?? {}), ...patch });
    }

    if (room.pendingPatches.size === 0 || room.clients.size === 0) {
      room.pendingPatches.clear();
      return;
    }

    const updates = Array.from(room.pendingPatches.entries()).map(([id, patch]) => ({ id, patch }));
    room.pendingPatches.clear();
    this.broadcast(room, { type: "state_batch", serverTime: Date.now(), updates });
  }

  private scheduleBotBackfill(room: SimulatedRoom, delayMs = MIXEL_ROOM_BOT_BACKFILL_MS): void {
    if (!room.botBackfill || room.botBackfillTimer) return;
    room.botBackfillTimer = setTimeout(() => {
      room.botBackfillTimer = null;
      this.fillBotsToTarget(room);
    }, delayMs);
  }

  private fillBotsToTarget(room: SimulatedRoom): MixelRoomMember[] {
    const added: MixelRoomMember[] = [];
    while (room.members.size < room.targetFill) {
      const bot = this.spawnSingleBot(room);
      if (!bot) break;
      added.push(bot);
    }
    return added;
  }

  private spawnSingleBot(room: SimulatedRoom): MixelRoomMember | null {
    if (room.members.size >= room.maxPlayers) return null;
    const seat = this.findFreeSeat(room);
    const profile = BOT_PROFILES[seat % BOT_PROFILES.length]!;
    const botId = `bot_${room.roomId.slice(0, 6)}_s${seat}_${randomBytes(2).toString("hex")}`;
    const angle = seat * 1.45;
    const member: MixelRoomMember = {
      id: botId,
      name: profile.name,
      avatarSeed: profile.avatarSeed,
      isBot: true,
      seat,
      joinedAt: Date.now(),
      state: {
        x: Math.round(Math.cos(angle) * 3.5 * 100) / 100,
        z: Math.round(Math.sin(angle) * 3.5 * 100) / 100,
        ry: 0,
        act: "run",
        score: seat * 10,
      },
    };
    room.members.set(botId, member);
    this.broadcast(room, { type: "member_join", member });
    return member;
  }

  /**
   * Handles incoming HTTP Upgrade requests for `/l2/room/:gameId/:roomId`.
   * Returns `true` if handled, `false` if path does not match.
   */
  handleUpgrade(req: http.IncomingMessage, socket: Duplex): boolean {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (!url.pathname.startsWith(MIXEL_ROOM_PATH_PREFIX)) return false;

    const keyHeader = req.headers["sec-websocket-key"];
    if (typeof keyHeader !== "string" || !keyHeader.trim()) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return true;
    }

    const parts = url.pathname.slice(MIXEL_ROOM_PATH_PREFIX.length).split("/").filter(Boolean);
    const gameId = sanitizeRoomSlug(parts[0]) ?? "local-game";
    const roomId = sanitizeRoomSlug(parts[1]) ?? "dev-room";
    const maxPlayers = clampRoomCapacity(url.searchParams.get("max"), MIXEL_ROOM_DEFAULT_MAX_PLAYERS);
    const targetFill = Number(url.searchParams.get("fill")) || maxPlayers;
    const botBackfill = url.searchParams.get("bots") !== "0";
    const botDelayMs = Math.max(50, Math.min(10_000, Number(url.searchParams.get("botDelayMs") ?? MIXEL_ROOM_BOT_BACKFILL_MS)));

    const accept = createHash("sha1").update(`${keyHeader.trim()}${WS_MAGIC}`).digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "",
        "",
      ].join("\r\n"),
    );

    const room = this.getOrCreateRoom(gameId, roomId, maxPlayers, targetFill, botBackfill);
    const memberId = `p_${randomBytes(4).toString("hex")}`;
    const client: ConnectedClient = { id: memberId, socket, buffer: Buffer.alloc(0), closed: false };

    // Replace an existing AI bot if room is full or bots are present when a new human joins!
    let replacedBotId: string | undefined;
    let seat: number;
    const existingBot = Array.from(room.members.values()).find((m) => m.isBot);
    if (existingBot && (room.members.size >= room.maxPlayers || room.members.size >= room.targetFill)) {
      replacedBotId = existingBot.id;
      seat = existingBot.seat;
      room.members.delete(existingBot.id);
    } else {
      seat = this.findFreeSeat(room);
    }

    const member: MixelRoomMember = {
      id: memberId,
      name: `Player ${seat + 1}`,
      avatarSeed: `human-${memberId}`,
      isBot: false,
      seat,
      joinedAt: Date.now(),
      state: { x: 0, z: seat * 1.4, ry: 0, act: "idle", score: 0 },
    };

    room.clients.set(memberId, client);
    room.members.set(memberId, member);
    if (!room.hostId || !room.members.has(room.hostId)) {
      room.hostId = memberId;
    }

    this.sendTo(client, { type: "welcome", selfId: memberId, snapshot: this.buildSnapshot(room) });
    this.broadcast(room, { type: "member_join", member, ...(replacedBotId ? { replacedBotId } : {}) }, memberId);

    if (room.botBackfill && room.members.size < room.targetFill) {
      this.scheduleBotBackfill(room, botDelayMs);
    }

    const cleanup = () => {
      if (client.closed) return;
      client.closed = true;
      room.clients.delete(memberId);
      room.members.delete(memberId);
      if (room.hostId === memberId) {
        const nextHuman = Array.from(room.members.values()).find((m) => !m.isBot);
        room.hostId = nextHuman?.id ?? null;
      }
      this.broadcast(room, { type: "member_leave", memberId, newHostId: room.hostId });
      if (room.clients.size === 0) {
        this.destroyRoom(room.key);
      }
      try {
        socket.destroy();
      } catch {
        // Ignore socket teardown errors.
      }
    };

    socket.on("data", (chunk: Buffer) => {
      client.buffer = Buffer.concat([client.buffer, chunk]);
      decodeWsFrames(
        client,
        (text) => {
          try {
            const msg = JSON.parse(text) as MixelRoomClientMessage;
            if (!msg || typeof msg !== "object") return;
            if (msg.type === "join") {
              if (msg.name) member.name = sanitizeMemberName(msg.name, member.name);
              if (msg.avatarSeed) member.avatarSeed = sanitizeAvatarSeed(msg.avatarSeed, memberId);
              if (msg.initialState) Object.assign(member.state, sanitizePatch(msg.initialState));
              this.broadcast(room, { type: "member_join", member }, memberId);
            } else if (msg.type === "state") {
              const patch = sanitizePatch(msg.patch);
              if (Object.keys(patch).length > 0) {
                Object.assign(member.state, patch);
                room.pendingPatches.set(memberId, { ...(room.pendingPatches.get(memberId) ?? {}), ...patch });
              }
            } else if (msg.type === "action" && typeof msg.kind === "string") {
              this.broadcast(room, {
                type: "action",
                fromId: memberId,
                kind: msg.kind.slice(0, 48),
                targetId: typeof msg.targetId === "string" ? msg.targetId.slice(0, 48) : undefined,
                payload: sanitizePatch(msg.payload),
                serverTime: Date.now(),
              });
            } else if (msg.type === "ping") {
              this.sendTo(client, { type: "pong", serverTime: Date.now() });
            }
          } catch {
            // Ignore malformed client frames.
          }
        },
        cleanup,
      );
    });
    socket.on("close", cleanup);
    socket.on("error", cleanup);
    return true;
  }

  listRooms(): LocalRoomLabSummary[] {
    return Array.from(this.rooms.values()).map((r) => {
      const members = Array.from(r.members.values()).map((m) => ({ ...m, state: { ...m.state } }));
      return {
        key: r.key,
        gameId: r.gameId,
        roomId: r.roomId,
        maxPlayers: r.maxPlayers,
        targetFill: r.targetFill,
        hostId: r.hostId,
        humanCount: members.filter((m) => !m.isBot).length,
        botCount: members.filter((m) => m.isBot).length,
        members,
      };
    });
  }

  injectBot(roomKey: string): MixelRoomMember | null {
    const room = this.rooms.get(roomKey) ?? Array.from(this.rooms.values())[0];
    if (!room) return null;
    return this.spawnSingleBot(room);
  }

  triggerBackfillNow(roomKey: string): MixelRoomMember[] {
    const room = this.rooms.get(roomKey) ?? Array.from(this.rooms.values())[0];
    if (!room) return [];
    if (room.botBackfillTimer) {
      clearTimeout(room.botBackfillTimer);
      room.botBackfillTimer = null;
    }
    return this.fillBotsToTarget(room);
  }

  resetRoom(roomKey: string): boolean {
    const room = this.rooms.get(roomKey) ?? Array.from(this.rooms.values())[0];
    if (!room) return false;
    for (const [id, m] of Array.from(room.members.entries())) {
      if (m.isBot) {
        room.members.delete(id);
        this.broadcast(room, { type: "member_leave", memberId: id, newHostId: room.hostId });
      }
    }
    return true;
  }

  private destroyRoom(key: string): void {
    const room = this.rooms.get(key);
    if (!room) return;
    if (room.botBackfillTimer) clearTimeout(room.botBackfillTimer);
    if (room.tickTimer) clearInterval(room.tickTimer);
    this.rooms.delete(key);
  }

  closeAll(): void {
    for (const room of Array.from(this.rooms.values())) {
      for (const client of room.clients.values()) {
        client.closed = true;
        try {
          client.socket.destroy();
        } catch {
          // Ignore teardown errors.
        }
      }
      this.destroyRoom(room.key);
    }
  }
}
