/**
 * Mixel L2 General-Purpose Realtime Room Contract (`MixelRoomDO` + `MIXEL.room`).
 *
 * Designed for 4–12 player lightweight 3D / arcade rooms (e.g., Egg Heist Tycoon,
 * Cast a Rod shared island, Ragdoll Bow) running on Cloudflare Workers +
 * Durable Objects WebSocket Hibernation API at 8–15 Hz (default 10 Hz) with
 * automatic 3-second AI Toy-Avatar neighbor backfill so rooms never feel empty.
 */

export const MIXEL_ROOM_PATH_PREFIX = "/l2/room/";
export const MIXEL_ROOM_DEFAULT_MAX_PLAYERS = 6;
export const MIXEL_ROOM_MIN_PLAYERS = 2;
export const MIXEL_ROOM_MAX_PLAYERS = 12;
export const MIXEL_ROOM_BOT_BACKFILL_MS = 3_000;
export const MIXEL_ROOM_BROADCAST_INTERVAL_MS = 100; // 10 Hz (within 8–15 Hz spec)
export const MIXEL_ROOM_IDLE_TIMEOUT_MS = 45_000;
export const MIXEL_ROOM_FRAME_BYTES = 2048;
export const MIXEL_ROOM_MAX_STATE_KEYS = 16;

export type MixelRoomPrimitive = number | string | boolean;
export type MixelRoomStateBag = Record<string, MixelRoomPrimitive>;

export interface MixelRoomMember {
  id: string;
  name: string;
  avatarSeed: string;
  isBot: boolean;
  seat: number;
  joinedAt: number;
  state: MixelRoomStateBag;
}

export interface MixelRoomSnapshot {
  gameId: string;
  roomId: string;
  maxPlayers: number;
  targetFill: number;
  hostId: string | null;
  serverTime: number;
  members: MixelRoomMember[];
}

export type MixelRoomClientMessage =
  | {
      type: "join";
      name?: string;
      avatarSeed?: string;
      initialState?: MixelRoomStateBag;
    }
  | {
      type: "state";
      patch: MixelRoomStateBag;
    }
  | {
      type: "action";
      kind: string;
      targetId?: string;
      payload?: MixelRoomStateBag;
    }
  | {
      type: "ping";
    };

export type MixelRoomServerMessage =
  | {
      type: "welcome";
      selfId: string;
      snapshot: MixelRoomSnapshot;
    }
  | {
      type: "member_join";
      member: MixelRoomMember;
      replacedBotId?: string;
    }
  | {
      type: "member_leave";
      memberId: string;
      newHostId: string | null;
    }
  | {
      type: "state_batch";
      serverTime: number;
      updates: Array<{ id: string; patch: MixelRoomStateBag }>;
    }
  | {
      type: "action";
      fromId: string;
      kind: string;
      targetId?: string;
      payload?: MixelRoomStateBag;
      serverTime: number;
    }
  | {
      type: "pong";
      serverTime: number;
    };

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function sanitizeRoomSlug(raw: unknown, maxLen = 48): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, maxLen);
  return cleaned.length >= 2 ? cleaned : null;
}

export function sanitizeMemberName(raw: unknown, fallback = "Mixel Player"): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(/[\r\n\t<>]+/g, " ").trim().slice(0, 28);
  return cleaned || fallback;
}

export function sanitizeAvatarSeed(raw: unknown, fallbackId: string): string {
  if (typeof raw !== "string") return `seed:${fallbackId}`;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, 80);
  return cleaned || `seed:${fallbackId}`;
}

export function clampRoomCapacity(raw: unknown, fallback = MIXEL_ROOM_DEFAULT_MAX_PLAYERS): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIXEL_ROOM_MIN_PLAYERS, Math.min(MIXEL_ROOM_MAX_PLAYERS, n));
}

export function sanitizeStatePatch(raw: unknown): MixelRoomStateBag | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0 || entries.length > MIXEL_ROOM_MAX_STATE_KEYS) return null;
  const clean: MixelRoomStateBag = {};
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,23}$/.test(key) || FORBIDDEN_KEYS.has(key)) return null;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return null;
      clean[key] = Math.round(value * 1000) / 1000;
    } else if (typeof value === "boolean") {
      clean[key] = value;
    } else if (typeof value === "string") {
      clean[key] = value.slice(0, 64);
    } else {
      return null;
    }
  }
  return clean;
}

export function sanitizeActionKind(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const kind = raw.trim();
  return /^[a-z][a-z0-9_:-]{1,39}$/.test(kind) ? kind : null;
}

const AI_TOY_NEIGHBORS: ReadonlyArray<{ name: string; avatarSeed: string }> = [
  { name: "Minty Cube", avatarSeed: "bot-toy-mint-01" },
  { name: "Orb-Bot 09", avatarSeed: "bot-toy-orbbot-02" },
  { name: "Mochi Fox", avatarSeed: "bot-toy-fox-03" },
  { name: "Sparky Bean", avatarSeed: "bot-toy-spark-04" },
  { name: "Pixel Neko", avatarSeed: "bot-toy-neko-05" },
  { name: "Cobalt Dino", avatarSeed: "bot-toy-dino-06" },
  { name: "Sunny Robo", avatarSeed: "bot-toy-sunny-07" },
  { name: "Berry Scout", avatarSeed: "bot-toy-berry-08" },
  { name: "Turbo Toad", avatarSeed: "bot-toy-toad-09" },
  { name: "Yuzu Mage", avatarSeed: "bot-toy-yuzu-10" },
  { name: "Cloud Puff", avatarSeed: "bot-toy-cloud-11" },
  { name: "Bento Knight", avatarSeed: "bot-toy-bento-12" },
];

export function createMixelRoomBot(seat: number, roomId: string, now: number, takenNames: Set<string>): MixelRoomMember {
  const pick =
    AI_TOY_NEIGHBORS.find((item) => !takenNames.has(item.name)) ??
    AI_TOY_NEIGHBORS[seat % AI_TOY_NEIGHBORS.length]!;
  takenNames.add(pick.name);
  return {
    id: `bot_${roomId.slice(0, 8)}_s${seat}_${(now % 10000).toString(36)}`,
    name: pick.name,
    avatarSeed: pick.avatarSeed,
    isBot: true,
    seat,
    joinedAt: now,
    state: { x: 0, y: 0, z: 0, yaw: 0, action: "idle" },
  };
}

export interface RoomJoinOutcome {
  ok: true;
  member: MixelRoomMember;
  replacedBotId?: string;
}

export interface RoomJoinFailure {
  ok: false;
  reason: "room_full";
}

/**
 * Pure deterministic room state kernel shared between `MixelRoomDO` (Cloudflare
 * Durable Object), standalone SDK fallback, and unit tests.
 */
export class MixelRoomKernel {
  public readonly gameId: string;
  public readonly roomId: string;
  public readonly maxPlayers: number;
  public readonly targetFill: number;
  public hostId: string | null = null;
  public firstHumanJoinedAt: number | null = null;

  private members = new Map<string, MixelRoomMember>();
  private dirtyPatches = new Map<string, MixelRoomStateBag>();

  constructor(opts: { gameId: string; roomId: string; maxPlayers?: number; targetFill?: number }) {
    this.gameId = opts.gameId;
    this.roomId = opts.roomId;
    this.maxPlayers = clampRoomCapacity(opts.maxPlayers, MIXEL_ROOM_DEFAULT_MAX_PLAYERS);
    const desiredFill = opts.targetFill ?? this.maxPlayers;
    this.targetFill = Math.max(1, Math.min(this.maxPlayers, Math.floor(desiredFill)));
  }

  public humanCount(): number {
    let count = 0;
    for (const m of this.members.values()) {
      if (!m.isBot) count++;
    }
    return count;
  }

  public memberCount(): number {
    return this.members.size;
  }

  public getMember(id: string): MixelRoomMember | undefined {
    return this.members.get(id);
  }

  public listMembers(): MixelRoomMember[] {
    return [...this.members.values()].sort((a, b) => a.seat - b.seat);
  }

  public snapshot(serverTime: number): MixelRoomSnapshot {
    return {
      gameId: this.gameId,
      roomId: this.roomId,
      maxPlayers: this.maxPlayers,
      targetFill: this.targetFill,
      hostId: this.hostId,
      serverTime,
      members: this.listMembers().map((m) => ({ ...m, state: { ...m.state } })),
    };
  }

  private findFreeSeat(): number | null {
    const used = new Set([...this.members.values()].map((m) => m.seat));
    for (let s = 0; s < this.maxPlayers; s++) {
      if (!used.has(s)) return s;
    }
    return null;
  }

  /**
   * Admit a real human player. If the room is full solely due to AI backfill bots,
   * seamlessly evict one AI bot and hand its seat to the incoming human!
   */
  public joinHuman(
    id: string,
    name: string,
    avatarSeed: string,
    now: number,
    initialState?: MixelRoomStateBag,
  ): RoomJoinOutcome | RoomJoinFailure {
    const existing = this.members.get(id);
    if (existing) {
      return { ok: true, member: existing };
    }

    let seat = this.findFreeSeat();
    let replacedBotId: string | undefined;

    if (seat === null) {
      // Seamless bot replacement: prefer replacing the most recently spawned bot
      const bots = [...this.members.values()].filter((m) => m.isBot).sort((a, b) => b.seat - a.seat);
      const victim = bots[0];
      if (!victim) return { ok: false, reason: "room_full" };
      replacedBotId = victim.id;
      seat = victim.seat;
      this.members.delete(victim.id);
      this.dirtyPatches.delete(victim.id);
    }

    const member: MixelRoomMember = {
      id,
      name: sanitizeMemberName(name, `Player ${seat + 1}`),
      avatarSeed: sanitizeAvatarSeed(avatarSeed, id),
      isBot: false,
      seat,
      joinedAt: now,
      state: initialState ? { ...initialState } : { x: 0, y: 0, z: 0, yaw: 0, action: "idle" },
    };

    this.members.set(id, member);
    if (this.firstHumanJoinedAt === null) this.firstHumanJoinedAt = now;
    if (!this.hostId || this.members.get(this.hostId)?.isBot) {
      this.hostId = id;
    }

    return { ok: true, member, replacedBotId };
  }

  /**
   * Remove a human player. Migrates host to the earliest remaining human;
   * if no humans remain, clears all AI backfill bots so the DO can hibernate cleanly.
   */
  public leaveMember(id: string): { removed: boolean; clearedBots: string[]; newHostId: string | null } {
    const existed = this.members.delete(id);
    this.dirtyPatches.delete(id);
    if (!existed) return { removed: false, clearedBots: [], newHostId: this.hostId };

    const humans = [...this.members.values()].filter((m) => !m.isBot).sort((a, b) => a.joinedAt - b.joinedAt);
    const clearedBots: string[] = [];

    if (humans.length === 0) {
      for (const m of [...this.members.values()]) {
        if (m.isBot) {
          this.members.delete(m.id);
          this.dirtyPatches.delete(m.id);
          clearedBots.push(m.id);
        }
      }
      this.hostId = null;
      this.firstHumanJoinedAt = null;
    } else if (this.hostId === id || !this.hostId) {
      this.hostId = humans[0]!.id;
    }

    return { removed: true, clearedBots, newHostId: this.hostId };
  }

  /**
   * 3-second Anti-Ghost-Town Backfill:
   * Once at least 1 human has waited >= `MIXEL_ROOM_BOT_BACKFILL_MS`, fill remaining
   * open slots up to `targetFill` with friendly Direction-A AI Toy neighbors.
   */
  public applyBotBackfill(now: number, backfillDelayMs = MIXEL_ROOM_BOT_BACKFILL_MS): MixelRoomMember[] {
    if (this.humanCount() === 0 || this.firstHumanJoinedAt === null) return [];
    if (now - this.firstHumanJoinedAt < backfillDelayMs) return [];

    const added: MixelRoomMember[] = [];
    const takenNames = new Set([...this.members.values()].map((m) => m.name));
    while (this.members.size < this.targetFill) {
      const seat = this.findFreeSeat();
      if (seat === null) break;
      const bot = createMixelRoomBot(seat, this.roomId, now + added.length, takenNames);
      this.members.set(bot.id, bot);
      added.push(bot);
    }
    return added;
  }

  public mergeStatePatch(id: string, patch: MixelRoomStateBag): boolean {
    const member = this.members.get(id);
    if (!member) return false;
    const merged: MixelRoomStateBag = { ...member.state, ...patch };
    const keys = Object.keys(merged);
    if (keys.length > MIXEL_ROOM_MAX_STATE_KEYS) {
      return false;
    }
    member.state = merged;
    const prevDirty = this.dirtyPatches.get(id) ?? {};
    this.dirtyPatches.set(id, { ...prevDirty, ...patch });
    return true;
  }

  public flushDirtyBatch(): Array<{ id: string; patch: MixelRoomStateBag }> {
    if (this.dirtyPatches.size === 0) return [];
    const batch = [...this.dirtyPatches.entries()].map(([id, patch]) => ({ id, patch }));
    this.dirtyPatches.clear();
    return batch;
  }
}
