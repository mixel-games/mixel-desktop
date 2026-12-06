export const DESKTOP_SHELL_VERSION = "2.0.0-alpha.3";

export const IPC_CHANNELS = {
  GET_INFO: "mixel:get-info",
  GET_SETTINGS: "mixel:get-settings",
  SAVE_SETTINGS: "mixel:save-settings",
  GET_HARNESSES: "mixel:get-harnesses",
  LIST_PROJECTS: "mixel:list-projects",
  CREATE_PROJECT: "mixel:create-project",
  OPEN_PROJECT: "mixel:open-project",
  REMOVE_PROJECT: "mixel:remove-project",
  PICK_WORKSPACE: "mixel:pick-workspace",
  PICK_DEFAULT_ROOT: "mixel:pick-default-root",
  IMPORT_DROPPED_WORKSPACE: "mixel:import-dropped-workspace",
  REVEAL_IN_FOLDER: "mixel:reveal-in-folder",
  INSPECT_WORKSPACE: "mixel:inspect-workspace",
  READ_WORKSPACE_FILE: "mixel:read-workspace-file",
  SAVE_TUNING: "mixel:save-tuning",
  RUN_LOCAL_TURN: "mixel:run-local-turn",
  CANCEL_LOCAL_TURN: "mixel:cancel-local-turn",
  TURN_EVENT: "mixel:turn-event",
  READ_TURN_DIFF: "mixel:read-turn-diff",
  UNDO_TURN: "mixel:undo-turn",
  EXPORT_WORKSPACE: "mixel:export-workspace",
  ROOM_LAB_LIST: "mixel:room-lab-list",
  ROOM_LAB_INJECT_BOT: "mixel:room-lab-inject-bot",
  ROOM_LAB_BACKFILL: "mixel:room-lab-backfill",
  ROOM_LAB_RESET: "mixel:room-lab-reset",
  SAVE_BRIDGE_TOKEN: "mixel:save-bridge-token",
  LOAD_BRIDGE_TOKEN: "mixel:load-bridge-token",
  CLEAR_BRIDGE_TOKEN: "mixel:clear-bridge-token",
  NOTIFY_BACKGROUND: "mixel:notify-background",
  CLEAR_UNREAD_BADGE: "mixel:clear-unread-badge",
  OPEN_EXTERNAL_ROUTE: "mixel:open-external-route",
  OPEN_LOCAL_PREVIEW: "mixel:open-local-preview",
  CHECK_UPDATES: "mixel:check-updates",
  OPEN_EXTERNAL_URL: "mixel:open-external-url",
} as const;

export type AllowedDesktopRoute = "/arena" | "/world" | "/discover" | "/studio";
export type DesktopGameKind = "web-2d" | "web-3d" | "party";
export type DesktopHarnessId = "opencode" | "codex" | "claude" | "dsh";

export interface DesktopShellInfo {
  shellVersion: string;
  platform: "win32" | "darwin" | "linux";
  arch: string;
  daemonUrl: string;
  studioOrigin: string;
  safeStorageAvailable: boolean;
  defaultProjectsRoot: string;
}

export interface DesktopSettings {
  defaultProjectsRoot: string;
  preferredHarness: DesktopHarnessId;
  studioOrigin: string;
  autoCheckpoint: boolean;
}

export interface DesktopHarnessStatus {
  id: DesktopHarnessId;
  label: string;
  available: boolean;
  version: string | null;
}

export interface DesktopProjectRecord {
  path: string;
  name: string;
  templateId: string;
  gameKind: DesktopGameKind;
  accent: string;
  lastOpenedAt: string;
  headCommitSha: string | null;
  hasTuning: boolean;
}

export interface DesktopTemplateMeta {
  id: string;
  title: string;
  subtitle: string;
  gameKind: DesktopGameKind;
  accent: string;
  gradient: string;
  tags: string[];
}

export interface DesktopCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  date: string;
}

export interface DesktopAssetEntry {
  relPath: string;
  name: string;
  bytes: number;
  staged: boolean;
}

export interface DesktopWorkspaceInspection {
  workspaceDir: string;
  name: string;
  previewUrl: string;
  headCommitSha: string | null;
  files: Array<{ relPath: string; bytes: number }>;
  assets: DesktopAssetEntry[];
  commits: DesktopCommitSummary[];
  tuning: {
    schemaVersion: 1;
    title?: string | Record<string, string>;
    params: Array<Record<string, unknown>>;
    presets?: Array<{ id: string; label: string | Record<string, string>; values: Record<string, number | boolean | string> }>;
  } | null;
}

export interface DesktopTurnStreamEvent {
  turnId: string;
  workspaceDir: string;
  event:
    | { type: "turn.started"; harness: DesktopHarnessId; baseSha: string | null }
    | { type: "message.delta"; text: string }
    | { type: "tool.started"; callId: string; tool: string; title: string }
    | { type: "tool.finished"; callId: string; ok: boolean; summary: string }
    | { type: "file.changed"; paths: string[] }
    | { type: "playtest.result"; passed: boolean; consoleErrors: string[]; visualChanged?: boolean }
    | { type: "turn.completed"; baseSha: string | null; headSha: string | null; changedFiles: string[]; assistantReply: string }
    | { type: "turn.failed"; error: string };
}

export interface BackgroundNotifyPayload {
  kind: "turn-completed" | "approval-required" | "turn-failed";
  title: string;
  body: string;
  unreadCount?: number;
}

export interface DesktopRoomLabMember {
  id: string;
  name: string;
  avatarSeed: string;
  isBot: boolean;
  seat: number;
  joinedAt: number;
  state: Record<string, number | string | boolean>;
}

export interface DesktopRoomLabSummary {
  key: string;
  gameId: string;
  roomId: string;
  maxPlayers: number;
  targetFill: number;
  hostId: string | null;
  humanCount: number;
  botCount: number;
  members: DesktopRoomLabMember[];
}
