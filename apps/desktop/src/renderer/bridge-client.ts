import type {
  AllowedDesktopRoute,
  DesktopGameKind,
  DesktopHarnessId,
  DesktopHarnessStatus,
  DesktopProjectRecord,
  DesktopRoomLabSummary,
  DesktopSettings,
  DesktopShellInfo,
  DesktopTurnStreamEvent,
  DesktopWorkspaceInspection,
} from "../types.js";

export interface MixelDesktopBridgeApi {
  getInfo: () => Promise<DesktopShellInfo>;
  getSettings: () => Promise<DesktopSettings>;
  saveSettings: (patch: Partial<DesktopSettings>) => Promise<DesktopSettings>;
  getHarnesses: () => Promise<DesktopHarnessStatus[]>;
  listProjects: () => Promise<DesktopProjectRecord[]>;
  createProject: (input: {
    name: string;
    templateId?: string;
    parentDir?: string;
    gameKind?: DesktopGameKind;
  }) => Promise<{ ok: boolean; project?: DesktopProjectRecord; error?: string }>;
  openProject: (folderPath: string) => Promise<{ ok: boolean; project?: DesktopProjectRecord; error?: string }>;
  removeProject: (folderPath: string) => Promise<{ ok: boolean; projects: DesktopProjectRecord[] }>;
  pickWorkspaceDirectory: () => Promise<{ canceled: boolean; path?: string; project?: DesktopProjectRecord }>;
  pickDefaultRootDirectory: () => Promise<{ canceled: boolean; settings?: DesktopSettings }>;
  importDroppedWorkspace: (folderPath: string) => Promise<{ ok: boolean; path?: string; project?: DesktopProjectRecord; error?: string }>;
  revealInFolder: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;
  inspectWorkspace: (folderPath: string) => Promise<{ ok: boolean; workspace?: DesktopWorkspaceInspection; error?: string }>;
  readWorkspaceFile: (folderPath: string, relPath: string) => Promise<{ ok: boolean; relPath?: string; content?: string; bytes?: number; error?: string }>;
  saveTuning: (folderPath: string, values: Record<string, number | boolean | string>) => Promise<{ ok: boolean; headCommitSha?: string | null; error?: string }>;
  runLocalTurn: (input: {
    workspaceDir: string;
    harness: DesktopHarnessId;
    prompt: string;
    modelId?: string;
  }) => Promise<{ ok: boolean; turnId?: string; baseSha?: string | null; headSha?: string | null; changedFiles?: string[]; assistantReply?: string; error?: string }>;
  cancelLocalTurn: (turnId: string) => Promise<{ ok: boolean }>;
  onTurnEvent: (listener: (payload: DesktopTurnStreamEvent) => void) => () => void;
  readTurnDiff: (
    folderPath: string,
    baseSha: string,
    headSha: string,
  ) => Promise<{
    ok: boolean;
    totalAdded?: number;
    totalRemoved?: number;
    files?: Array<{ path: string; added: number; removed: number; patch: string }>;
    error?: string;
  }>;
  undoTurn: (
    folderPath: string,
    baseSha: string,
    headSha: string,
    forceOverwritePaths?: string[],
  ) => Promise<{
    ok: boolean;
    conflict?: boolean;
    revertedPaths?: string[];
    preservedConflictPaths?: string[];
    error?: string;
  }>;
  exportWorkspace: (
    folderPath: string,
    target: string,
    title?: string,
  ) => Promise<{
    ok: boolean;
    outputPath?: string;
    archiveBytes?: number;
    report?: { target: string; filename: string; warnings: string[]; errors: string[] };
    error?: string;
  }>;
  roomLabList: () => Promise<{ ok: boolean; gatewayUrl: string; rooms: DesktopRoomLabSummary[] }>;
  roomLabInjectBot: (roomKey: string) => Promise<{ ok: boolean; rooms: DesktopRoomLabSummary[] }>;
  roomLabBackfillNow: (roomKey: string) => Promise<{ ok: boolean; rooms: DesktopRoomLabSummary[] }>;
  roomLabReset: (roomKey: string) => Promise<{ ok: boolean; rooms: DesktopRoomLabSummary[] }>;
  saveBridgeToken: (accountKey: string, rawToken: string) => Promise<{ ok: boolean; encrypted: boolean }>;
  loadBridgeToken: (accountKey: string) => Promise<{ ok: boolean; hasToken: boolean }>;
  clearBridgeToken: (accountKey: string) => Promise<{ ok: boolean }>;
  openExternalRoute: (route: AllowedDesktopRoute) => Promise<{ ok: boolean; url?: string }>;
  openLocalPreview: (workspacePath: string) => Promise<{ ok: boolean; url?: string; error?: string }>;
  checkUpdates: () => Promise<{ currentVersion: string; latestVersion: string; updateAvailable: boolean; releaseUrl?: string; error?: string }>;
  openExternalUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;
}

declare global {
  interface Window {
    mixelDesktop?: MixelDesktopBridgeApi;
  }
}

export function getDesktopBridge(): MixelDesktopBridgeApi {
  if (!window.mixelDesktop) {
    throw new Error("Mixel Desktop preload bridge is unavailable");
  }
  return window.mixelDesktop;
}
