import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  type AllowedDesktopRoute,
  type BackgroundNotifyPayload,
  type DesktopGameKind,
  type DesktopHarnessId,
  type DesktopSettings,
  type DesktopTurnStreamEvent,
} from "./types.js";

/**
 * Sandboxed preload script (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
 * Exposes ONLY the typed, allowlisted `window.mixelDesktop` bridge to the Desktop App Shell.
 */
contextBridge.exposeInMainWorld("mixelDesktop", {
  getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.GET_INFO),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),
  saveSettings: (patch: Partial<DesktopSettings>) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_SETTINGS, patch),
  getHarnesses: () => ipcRenderer.invoke(IPC_CHANNELS.GET_HARNESSES),
  listProjects: () => ipcRenderer.invoke(IPC_CHANNELS.LIST_PROJECTS),
  createProject: (input: { name: string; templateId?: string; parentDir?: string; gameKind?: DesktopGameKind }) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREATE_PROJECT, input),
  openProject: (folderPath: string) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_PROJECT, String(folderPath ?? "")),
  removeProject: (folderPath: string) => ipcRenderer.invoke(IPC_CHANNELS.REMOVE_PROJECT, String(folderPath ?? "")),
  pickWorkspaceDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.PICK_WORKSPACE),
  pickDefaultRootDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.PICK_DEFAULT_ROOT),
  importDroppedWorkspace: (folderPath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_DROPPED_WORKSPACE, String(folderPath ?? "")),
  revealInFolder: (targetPath: string) => ipcRenderer.invoke(IPC_CHANNELS.REVEAL_IN_FOLDER, String(targetPath ?? "")),
  inspectWorkspace: (folderPath: string) => ipcRenderer.invoke(IPC_CHANNELS.INSPECT_WORKSPACE, String(folderPath ?? "")),
  readWorkspaceFile: (folderPath: string, relPath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_WORKSPACE_FILE, String(folderPath ?? ""), String(relPath ?? "")),
  saveTuning: (folderPath: string, values: Record<string, number | boolean | string>) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_TUNING, String(folderPath ?? ""), values),
  runLocalTurn: (input: { workspaceDir: string; harness: DesktopHarnessId; prompt: string; modelId?: string }) =>
    ipcRenderer.invoke(IPC_CHANNELS.RUN_LOCAL_TURN, input),
  cancelLocalTurn: (turnId: string) => ipcRenderer.invoke(IPC_CHANNELS.CANCEL_LOCAL_TURN, String(turnId ?? "")),
  onTurnEvent: (listener: (payload: DesktopTurnStreamEvent) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: DesktopTurnStreamEvent) => listener(payload);
    ipcRenderer.on(IPC_CHANNELS.TURN_EVENT, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.TURN_EVENT, wrapped);
    };
  },
  readTurnDiff: (folderPath: string, baseSha: string, headSha: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_TURN_DIFF, String(folderPath ?? ""), String(baseSha ?? ""), String(headSha ?? "")),
  undoTurn: (folderPath: string, baseSha: string, headSha: string, forceOverwritePaths?: string[]) =>
    ipcRenderer.invoke(
      IPC_CHANNELS.UNDO_TURN,
      String(folderPath ?? ""),
      String(baseSha ?? ""),
      String(headSha ?? ""),
      Array.isArray(forceOverwritePaths) ? forceOverwritePaths : [],
    ),
  exportWorkspace: (folderPath: string, target: string, title?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_WORKSPACE, String(folderPath ?? ""), String(target ?? "offline-zip"), title),
  roomLabList: () => ipcRenderer.invoke(IPC_CHANNELS.ROOM_LAB_LIST),
  roomLabInjectBot: (roomKey: string) => ipcRenderer.invoke(IPC_CHANNELS.ROOM_LAB_INJECT_BOT, String(roomKey ?? "")),
  roomLabBackfillNow: (roomKey: string) => ipcRenderer.invoke(IPC_CHANNELS.ROOM_LAB_BACKFILL, String(roomKey ?? "")),
  roomLabReset: (roomKey: string) => ipcRenderer.invoke(IPC_CHANNELS.ROOM_LAB_RESET, String(roomKey ?? "")),
  saveBridgeToken: (accountKey: string, rawToken: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_BRIDGE_TOKEN, String(accountKey ?? ""), String(rawToken ?? "")),
  loadBridgeToken: (accountKey: string) => ipcRenderer.invoke(IPC_CHANNELS.LOAD_BRIDGE_TOKEN, String(accountKey ?? "")),
  clearBridgeToken: (accountKey: string) => ipcRenderer.invoke(IPC_CHANNELS.CLEAR_BRIDGE_TOKEN, String(accountKey ?? "")),
  notifyBackgroundEvent: (payload: BackgroundNotifyPayload) => ipcRenderer.invoke(IPC_CHANNELS.NOTIFY_BACKGROUND, payload),
  clearUnreadBadge: () => ipcRenderer.invoke(IPC_CHANNELS.CLEAR_UNREAD_BADGE),
  openExternalRoute: (route: AllowedDesktopRoute) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_EXTERNAL_ROUTE, route),
  openLocalPreview: (workspacePath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_LOCAL_PREVIEW, String(workspacePath ?? "")),
  checkUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.CHECK_UPDATES),
  openExternalUrl: (url: string) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_EXTERNAL_URL, String(url ?? "")),
});
