export interface Run {
  score: number;
  columns?: Record<string, number>;
  variants?: Record<string, string>;
  runId?: string;
}
export interface Query {
  sort?: string;
  filter?: Record<string, string>;
  limit?: number;
}
export interface Row extends Run {
  rank: number;
  playerId: string;
  name: string;
  xp: number;
  level: number;
  runCount: number;
  avatarRecipe: string;
}
export interface Avatar {
  readonly recipe: string | null;
  portraitUrl(size?: number, format?: "svg" | "png"): string;
  watchAvatar(fn: (avatar: Avatar) => void): () => void;
}
export interface Player {
  readonly name: string;
  readonly signedIn: boolean;
  stats(): Promise<{ runs: number; xp: number; level: number }>;
}
export type RoomPrimitive = number | string | boolean;
export type RoomStateBag = Record<string, RoomPrimitive>;
export interface RoomMember {
  id: string;
  name: string;
  avatarSeed: string;
  isBot: boolean;
  seat: number;
  joinedAt: number;
  state: RoomStateBag;
}
export interface RoomSnapshot {
  gameId: string;
  roomId: string;
  maxPlayers: number;
  targetFill: number;
  hostId: string | null;
  serverTime: number;
  members: RoomMember[];
}
export interface RoomConnectOptions {
  gameId: string;
  roomId?: string;
  maxPlayers?: number;
  targetFill?: number;
  botBackfill?: boolean;
  botBackfillDelayMs?: number;
  gatewayUrl?: string;
  name?: string;
  avatarSeed?: string;
  initialState?: RoomStateBag;
}
export interface RoomConnection {
  readonly selfId: string;
  readonly gameId: string;
  readonly roomId: string;
  readonly transport: "ws" | "local-bots";
  readonly inviteUrl: string;
  members(): RoomMember[];
  sendState(patch: RoomStateBag): void;
  sendAction(kind: string, payload?: RoomStateBag, targetId?: string): void;
  onSnapshot(listener: (snapshot: RoomSnapshot) => void): () => void;
  onUpdate(listener: (updates: Array<{ id: string; patch: RoomStateBag }>, serverTime: number) => void): () => void;
  onAction(listener: (event: { fromId: string; kind: string; targetId?: string; payload?: RoomStateBag; serverTime: number }) => void): () => void;
  close(): void;
}
export interface RoomAPI {
  connect(options: RoomConnectOptions): Promise<RoomConnection>;
}
export interface SDK {
  readonly radio: Radio;
  readonly room?: RoomAPI;
  readonly challenge: {
    readonly current: GhostChallenge | null;
    readonly best: GhostChallenge | null;
    create(run: GhostRun): Promise<{ id: string; url: string }>;
  };
  readonly invite: { readonly code: string | null; link(code: string): string };
  init(): Promise<{ player: Player; avatar: Avatar }>;
  ready(meta?: object): void;
  /** Suppresses browser right-click context menus & mouse Back/Forward side-buttons inside the game viewport (preserving text inputs). */
  guardViewport?(): void;
  readonly player: Player;
  readonly avatar: Avatar;
  watchAvatar(fn: (avatar: Avatar) => void): () => void;
  state(fn: (() => object | Promise<object>) | null, frame?: () => string | Promise<string>): void;
  leaderboard(key: string): {
    submit(score: number, options?: Omit<Run, "score">): Promise<unknown>;
    submitRun(run: Run): Promise<unknown>;
    top(query?: Query): Promise<{ entries: Row[] }>;
    me(query?: Query): Promise<{ entries: Row[] }>;
    around(query?: Query): Promise<{ entries: Row[] }>;
  };
}
export interface GhostRun { score: number; seed: number | string; ghostData: unknown }
export interface GhostChallenge extends GhostRun { id: string; gameId: string; buildId: string; name: string; avatarRecipe: string }
export declare const MIXEL: SDK;
export type RadioStation = "synthwave" | "arcade" | "guofeng" | "lofi" | "boss";
export interface RadioState {
  station: RadioStation;
  track: number;
  playing: boolean;
  volume: number;
  bpm: number;
  beatStartedAt: number | null;
  needsGesture: boolean;
}
export interface Radio {
  stations(): Promise<{ id: RadioStation; label: string; bpm: number }[]>;
  play(options?: { station?: RadioStation }): Promise<RadioState>;
  pause(): Promise<RadioState>;
  next(): Promise<RadioState>;
  onChange(listener: (state: RadioState) => void): () => void;
  mountPicker(element: HTMLElement): () => void;
}
export default MIXEL;
declare global {
  interface Window {
    MIXEL: SDK;
  }
}
