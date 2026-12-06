import { appendFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, Menu, Notification, safeStorage, shell, Tray } from "electron";
import { isExportChannelTarget, type ExportChannelTarget } from "@mixel/protocol";
import { DesktopCredentialStore } from "./credentials.js";
import { startDesktopLocalDaemon, type DesktopLocalDaemonHandle } from "./daemon.js";
import { DesktopProjectStore } from "./projects.js";
import {
  buildHardenedWebPreferences,
  isAllowedExternalUrl,
  isAllowedNavigationUrl,
  resolveStudioOrigin,
} from "./security.js";
import { DesktopTrayController } from "./tray.js";
import {
  DESKTOP_SHELL_VERSION,
  IPC_CHANNELS,
  type AllowedDesktopRoute,
  type BackgroundNotifyPayload,
  type DesktopGameKind,
  type DesktopHarnessId,
  type DesktopSettings,
  type DesktopShellInfo,
} from "./types.js";
import { checkForDesktopUpdates } from "./updater.js";

const BOOT_LOG_PATH = path.join(os.tmpdir(), "mixel-studio-boot.log");
function logBoot(message: string): void {
  try {
    appendFileSync(BOOT_LOG_PATH, `[${new Date().toISOString()}] ${message}\n`, "utf8");
  } catch {
    // Ignore logging failures in restricted environments.
  }
}

logBoot(`module-loaded pid=${process.pid} electron=${process.versions.electron ?? "unknown"} exec=${process.execPath}`);

process.on("uncaughtException", (err) => {
  logBoot(`uncaughtException: ${err?.stack || err}`);
  try {
    dialog.showErrorBox("Mixel Studio Startup Error", String(err?.stack || err));
  } catch {
    // Ignore if app is not ready for dialogs.
  }
});

process.on("unhandledRejection", (reason) => {
  logBoot(`unhandledRejection: ${reason instanceof Error ? reason.stack || reason.message : String(reason)}`);
});

const DIST_DIR = __dirname;
const PRELOAD_PATH = path.join(DIST_DIR, "preload.cjs");
const RENDERER_INDEX_PATH = path.join(DIST_DIR, "renderer", "index.html");
const RENDERER_INDEX_URL = pathToFileURL(RENDERER_INDEX_PATH).href;
const TOY_RUNTIME_BUNDLE_PATH = path.join(DIST_DIR, "runtime", "mixel-toy-runtime.js");
const ICON_PATH = path.join(DIST_DIR, "assets", process.platform === "win32" ? "icon.ico" : "icon.png");
const ALLOWED_ROUTES = new Set<AllowedDesktopRoute>(["/arena", "/world", "/discover", "/studio"]);

let mainWindow: BrowserWindow | null = null;
let cloudWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let daemon: DesktopLocalDaemonHandle | null = null;

function focusMainWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function openCloudRouteWindow(studioOrigin: string, route: AllowedDesktopRoute): void {
  const targetUrl = `${studioOrigin}${route}`;
  if (cloudWindow && !cloudWindow.isDestroyed()) {
    cloudWindow.show();
    cloudWindow.focus();
    void cloudWindow.loadURL(targetUrl);
    return;
  }
  cloudWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: `Mixel · ${route.slice(1).toUpperCase()}`,
    backgroundColor: "#0b0d12",
    icon: ICON_PATH,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
    },
  });
  cloudWindow.setMenuBarVisibility(false);
  cloudWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  cloudWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigationUrl(url, studioOrigin)) {
      event.preventDefault();
      if (isAllowedExternalUrl(url)) void shell.openExternal(url);
    }
  });
  cloudWindow.on("closed", () => {
    cloudWindow = null;
  });
  void cloudWindow.loadURL(targetUrl);
}

async function bootDesktopShell(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    logBoot("single-instance-lock-denied; quitting");
    app.quit();
    return;
  }

  app.on("second-instance", () => {
    focusMainWindow();
  });

  await app.whenReady();
  logBoot("app-ready");

  // Remove default File/Edit/View/Window menu bar for crisp Genex / OhMyGame desktop chrome.
  Menu.setApplicationMenu(null);

  const defaultOrigin = resolveStudioOrigin(process.env);
  const userDataDir = app.getPath("userData");
  const credentials = new DesktopCredentialStore(userDataDir, safeStorage);
  const projectStore = new DesktopProjectStore(userDataDir, defaultOrigin, TOY_RUNTIME_BUNDLE_PATH);
  const initialSettings = await projectStore.getSettings();

  try {
    daemon = await startDesktopLocalDaemon({ env: process.env });
    logBoot(`daemon-started url=${daemon.url}`);
  } catch (err) {
    logBoot(`daemon-start-failed: ${err instanceof Error ? err.stack || err.message : String(err)}`);
    daemon = null;
  }

  const isWin = process.platform === "win32";
  const isMac = process.platform === "darwin";

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    title: "Mixel Studio",
    backgroundColor: "#0b0d12",
    show: true,
    icon: ICON_PATH,
    titleBarStyle: isMac ? "hiddenInset" : "hidden",
    ...(isWin
      ? {
          titleBarOverlay: {
            color: "#0b0d12",
            symbolColor: "#9ca3af",
            height: 40,
          },
        }
      : {}),
    ...(isMac ? { trafficLightPosition: { x: 14, y: 13 } } : {}),
    webPreferences: buildHardenedWebPreferences(PRELOAD_PATH),
  });
  mainWindow.setMenuBarVisibility(false);
  logBoot("window-created");

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const activeOrigin = defaultOrigin;
    if (!isAllowedNavigationUrl(url, activeOrigin, RENDERER_INDEX_URL)) {
      event.preventDefault();
      if (isAllowedExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  const trayController = new DesktopTrayController({
    setTooltip: (text) => tray?.setToolTip(text),
    setBadgeCount: (count) => {
      if (process.platform === "darwin" && app.dock) {
        app.dock.setBadge(count > 0 ? String(count) : "");
      } else if (typeof app.setBadgeCount === "function") {
        app.setBadgeCount(count);
      }
    },
    showNotification: (title, body, onClick) => {
      const note = new Notification({ title, body });
      note.on("click", onClick);
      note.show();
    },
    focusWindow: focusMainWindow,
    navigateRoute: (route) => {
      openCloudRouteWindow(defaultOrigin, route);
    },
  });

  try {
    tray = new Tray(ICON_PATH);
    tray.setToolTip("Mixel Studio Desktop");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "打开 Mixel Studio", click: () => focusMainWindow() },
        { label: "Mixel Arena 派对大厅", click: () => trayController.openQuickRoute("/arena") },
        { label: "Mixel World", click: () => trayController.openQuickRoute("/world") },
        { type: "separator" },
        { label: "退出 Mixel Studio", click: () => app.quit() },
      ]),
    );
    tray.on("click", () => {
      trayController.clearUnread();
      focusMainWindow();
    });
  } catch {
    tray = null;
  }

  mainWindow.on("focus", () => trayController.clearUnread());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // --- Strict allowlisted IPC handlers (no arbitrary fs/exec exposed to renderer) ---

  ipcMain.handle(IPC_CHANNELS.GET_INFO, async (): Promise<DesktopShellInfo> => {
    const settings = await projectStore.getSettings();
    return {
      shellVersion: DESKTOP_SHELL_VERSION,
      platform: process.platform === "win32" || process.platform === "darwin" ? process.platform : "linux",
      arch: process.arch,
      daemonUrl: daemon?.url ?? "",
      studioOrigin: resolveStudioOrigin({ MIXEL_STUDIO_URL: settings.studioOrigin }),
      safeStorageAvailable: credentials.isOsEncryptionAvailable(),
      defaultProjectsRoot: settings.defaultProjectsRoot,
    };
  });

  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, () => projectStore.getSettings());

  ipcMain.handle(IPC_CHANNELS.SAVE_SETTINGS, async (_event, patch: unknown) => {
    const safePatch = (patch && typeof patch === "object" ? patch : {}) as Partial<DesktopSettings>;
    if (safePatch.studioOrigin) {
      safePatch.studioOrigin = resolveStudioOrigin({ MIXEL_STUDIO_URL: safePatch.studioOrigin });
    }
    return projectStore.saveSettings(safePatch);
  });

  ipcMain.handle(IPC_CHANNELS.GET_HARNESSES, async () => {
    if (!daemon) return [];
    return daemon.listHarnesses();
  });

  ipcMain.handle(IPC_CHANNELS.LIST_PROJECTS, () => projectStore.listProjects());

  ipcMain.handle(
    IPC_CHANNELS.CREATE_PROJECT,
    async (
      _event,
      raw: { name?: string; templateId?: string; parentDir?: string; gameKind?: DesktopGameKind } | undefined,
    ) => {
      if (!daemon) return { ok: false, error: "DAEMON_UNAVAILABLE" };
      try {
        const scaffolded = await projectStore.scaffoldProject({
          name: typeof raw?.name === "string" ? raw.name : "",
          templateId: typeof raw?.templateId === "string" ? raw.templateId : "blank-canvas",
          parentDir: typeof raw?.parentDir === "string" ? raw.parentDir : undefined,
          gameKind: raw?.gameKind,
        });
        const registered = await daemon.registerWorkspace(scaffolded.dirPath);
        const record = await projectStore.upsertProject({
          path: registered.workspaceDir,
          name: scaffolded.name,
          templateId: scaffolded.templateId,
          gameKind: scaffolded.gameKind,
          accent: scaffolded.accent,
          headCommitSha: registered.headCommitSha,
        });
        return { ok: true, project: record };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "CREATE_PROJECT_FAILED" };
      }
    },
  );

  ipcMain.handle(IPC_CHANNELS.OPEN_PROJECT, async (_event, folderPath: unknown) => {
    if (typeof folderPath !== "string" || !daemon) {
      return { ok: false, error: "INVALID_WORKSPACE_PATH" };
    }
    try {
      const opened = await daemon.registerWorkspace(folderPath);
      const record = await projectStore.upsertProject({
        path: opened.workspaceDir,
        name: opened.name,
        headCommitSha: opened.headCommitSha,
      });
      return { ok: true, project: record };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "OPEN_PROJECT_FAILED" };
    }
  });

  ipcMain.handle(IPC_CHANNELS.REMOVE_PROJECT, async (_event, folderPath: unknown) => {
    if (typeof folderPath !== "string") return { ok: false, projects: [] };
    const projects = await projectStore.removeProject(folderPath);
    return { ok: true, projects };
  });

  ipcMain.handle(IPC_CHANNELS.PICK_WORKSPACE, async () => {
    const dialogOptions = {
      title: "选择本地游戏工程目录",
      properties: ["openDirectory", "createDirectory"] as Array<"openDirectory" | "createDirectory">,
    };
    const picked = mainWindow
      ? await dialog.showOpenDialog(mainWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (picked.canceled || !picked.filePaths[0] || !daemon) {
      return { canceled: true };
    }
    const opened = await daemon.registerWorkspace(picked.filePaths[0]);
    const project = await projectStore.upsertProject({
      path: opened.workspaceDir,
      name: opened.name,
      headCommitSha: opened.headCommitSha,
    });
    return { canceled: false, path: opened.workspaceDir, project };
  });

  ipcMain.handle(IPC_CHANNELS.PICK_DEFAULT_ROOT, async () => {
    const dialogOptions = {
      title: "选择默认游戏工作区根目录",
      properties: ["openDirectory", "createDirectory"] as Array<"openDirectory" | "createDirectory">,
    };
    const picked = mainWindow
      ? await dialog.showOpenDialog(mainWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (picked.canceled || !picked.filePaths[0]) {
      return { canceled: true };
    }
    const settings = await projectStore.saveSettings({ defaultProjectsRoot: picked.filePaths[0] });
    return { canceled: false, settings };
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_DROPPED_WORKSPACE, async (_event, folderPath: unknown) => {
    if (typeof folderPath !== "string" || !daemon) {
      return { ok: false, error: "INVALID_WORKSPACE_PATH" };
    }
    try {
      const opened = await daemon.registerWorkspace(folderPath);
      const project = await projectStore.upsertProject({
        path: opened.workspaceDir,
        name: opened.name,
        headCommitSha: opened.headCommitSha,
      });
      return { ok: true, path: opened.workspaceDir, project };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "INVALID_WORKSPACE_PATH" };
    }
  });

  ipcMain.handle(IPC_CHANNELS.REVEAL_IN_FOLDER, async (_event, targetPath: unknown) => {
    if (typeof targetPath !== "string" || !targetPath.trim()) return { ok: false };
    const projects = await projectStore.listProjects();
    const resolved = path.resolve(targetPath);
    const allowed = projects.some((p) => {
      const root = path.resolve(p.path);
      return resolved === root || resolved.startsWith(`${root}${path.sep}`);
    });
    if (!allowed) return { ok: false, error: "PATH_NOT_IN_REGISTERED_WORKSPACE" };
    shell.showItemInFolder(resolved);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.INSPECT_WORKSPACE, async (_event, folderPath: unknown) => {
    if (typeof folderPath !== "string" || !daemon) {
      return { ok: false, error: "INVALID_WORKSPACE_PATH" };
    }
    try {
      const inspected = await daemon.inspectWorkspace(folderPath);
      await projectStore.upsertProject({
        path: inspected.workspaceDir,
        name: inspected.name,
        headCommitSha: inspected.headCommitSha,
      });
      return { ok: true, workspace: inspected };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "INSPECT_FAILED" };
    }
  });

  ipcMain.handle(IPC_CHANNELS.READ_WORKSPACE_FILE, async (_event, folderPath: unknown, relPath: unknown) => {
    if (typeof folderPath !== "string" || typeof relPath !== "string" || !daemon) {
      return { ok: false, error: "INVALID_ARGS" };
    }
    try {
      const file = await daemon.readWorkspaceFile(folderPath, relPath);
      return { ok: true, ...file };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "READ_FAILED" };
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_TUNING, async (_event, folderPath: unknown, values: unknown) => {
    if (typeof folderPath !== "string" || !values || typeof values !== "object" || !daemon) {
      return { ok: false, error: "INVALID_TUNING_PAYLOAD" };
    }
    try {
      const res = await daemon.saveTuning(folderPath, values as Record<string, number | boolean | string>);
      return res;
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "SAVE_TUNING_FAILED" };
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.RUN_LOCAL_TURN,
    async (
      _event,
      raw: { workspaceDir?: string; harness?: DesktopHarnessId; prompt?: string; modelId?: string } | undefined,
    ) => {
      if (!daemon || typeof raw?.workspaceDir !== "string" || typeof raw?.prompt !== "string" || !raw.prompt.trim()) {
        return { ok: false, error: "INVALID_TURN_REQUEST" };
      }
      const harness: DesktopHarnessId =
        raw.harness === "opencode" || raw.harness === "codex" || raw.harness === "claude" || raw.harness === "dsh"
          ? raw.harness
          : "codex";
      try {
        const result = await daemon.runLocalTurn({
          workspaceDir: raw.workspaceDir,
          harness,
          prompt: raw.prompt.trim(),
          modelId: raw.modelId,
          onEvent: (payload) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send(IPC_CHANNELS.TURN_EVENT, payload);
            }
          },
        });
        trayController.notify(
          { kind: "turn-completed", title: "Mixel Studio 回合完成", body: `已修改 ${result.changedFiles.length} 个文件` },
          Boolean(mainWindow?.isFocused()),
        );
        return { ok: true, ...result };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "LOCAL_TURN_FAILED" };
      }
    },
  );

  ipcMain.handle(IPC_CHANNELS.CANCEL_LOCAL_TURN, (_event, turnId: unknown) => {
    if (typeof turnId !== "string" || !daemon) return { ok: false };
    return { ok: daemon.cancelLocalTurn(turnId) };
  });

  ipcMain.handle(IPC_CHANNELS.READ_TURN_DIFF, async (_event, folderPath: unknown, baseSha: unknown, headSha: unknown) => {
    if (typeof folderPath !== "string" || typeof baseSha !== "string" || typeof headSha !== "string" || !daemon) {
      return { ok: false, error: "INVALID_DIFF_ARGS" };
    }
    try {
      const diff = await daemon.readTurnDiff(folderPath, baseSha, headSha);
      return { ok: true, ...diff };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "DIFF_FAILED" };
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.UNDO_TURN,
    async (_event, folderPath: unknown, baseSha: unknown, headSha: unknown, forcePaths: unknown) => {
      if (typeof folderPath !== "string" || typeof baseSha !== "string" || typeof headSha !== "string" || !daemon) {
        return { ok: false, error: "INVALID_UNDO_ARGS" };
      }
      try {
        const forceList = Array.isArray(forcePaths) ? forcePaths.filter((x): x is string => typeof x === "string") : [];
        const res = await daemon.undoTurn(folderPath, baseSha, headSha, forceList);
        return {
          ok: res.preservedConflictPaths.length === 0,
          conflict: res.preservedConflictPaths.length > 0,
          ...res,
        };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "UNDO_FAILED" };
      }
    },
  );

  ipcMain.handle(IPC_CHANNELS.EXPORT_WORKSPACE, async (_event, folderPath: unknown, rawTarget: unknown, title: unknown) => {
    if (typeof folderPath !== "string" || !daemon) {
      return { ok: false, error: "INVALID_EXPORT_ARGS" };
    }
    const target: ExportChannelTarget = isExportChannelTarget(rawTarget) ? rawTarget : "offline-zip";
    try {
      const res = await daemon.exportWorkspace(folderPath, target, typeof title === "string" ? title : undefined);
      return res;
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "EXPORT_FAILED" };
    }
  });

  ipcMain.handle(IPC_CHANNELS.ROOM_LAB_LIST, () => ({
    ok: Boolean(daemon),
    gatewayUrl: daemon?.url ?? "",
    rooms: daemon?.roomLabList() ?? [],
  }));

  ipcMain.handle(IPC_CHANNELS.ROOM_LAB_INJECT_BOT, (_event, roomKey: unknown) => {
    if (!daemon) return { ok: false, rooms: [] };
    const bot = daemon.roomLabInjectBot(typeof roomKey === "string" ? roomKey : "");
    return { ok: Boolean(bot), bot, rooms: daemon.roomLabList() };
  });

  ipcMain.handle(IPC_CHANNELS.ROOM_LAB_BACKFILL, (_event, roomKey: unknown) => {
    if (!daemon) return { ok: false, rooms: [] };
    const added = daemon.roomLabBackfillNow(typeof roomKey === "string" ? roomKey : "");
    return { ok: true, added, rooms: daemon.roomLabList() };
  });

  ipcMain.handle(IPC_CHANNELS.ROOM_LAB_RESET, (_event, roomKey: unknown) => {
    if (!daemon) return { ok: false, rooms: [] };
    const ok = daemon.roomLabReset(typeof roomKey === "string" ? roomKey : "");
    return { ok, rooms: daemon.roomLabList() };
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_BRIDGE_TOKEN, async (_event, accountKey: unknown, rawToken: unknown) => {
    const res = await credentials.saveSecret(String(accountKey ?? ""), String(rawToken ?? ""));
    return { ok: true, encrypted: res.encrypted };
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_BRIDGE_TOKEN, async (_event, accountKey: unknown) => {
    const secret = await credentials.loadSecret(String(accountKey ?? ""));
    return { ok: true, hasToken: Boolean(secret) };
  });

  ipcMain.handle(IPC_CHANNELS.CLEAR_BRIDGE_TOKEN, async (_event, accountKey: unknown) => {
    await credentials.clearSecret(String(accountKey ?? ""));
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.NOTIFY_BACKGROUND, (_event, payload: unknown) => {
    if (!payload || typeof payload !== "object") return;
    trayController.notify(payload as BackgroundNotifyPayload, Boolean(mainWindow?.isFocused()));
  });

  ipcMain.handle(IPC_CHANNELS.CLEAR_UNREAD_BADGE, () => {
    trayController.clearUnread();
  });

  ipcMain.handle(IPC_CHANNELS.OPEN_EXTERNAL_ROUTE, async (_event, route: unknown) => {
    const target: AllowedDesktopRoute =
      typeof route === "string" && ALLOWED_ROUTES.has(route as AllowedDesktopRoute)
        ? (route as AllowedDesktopRoute)
        : "/studio";
    const settings = await projectStore.getSettings();
    const origin = resolveStudioOrigin({ MIXEL_STUDIO_URL: settings.studioOrigin });
    openCloudRouteWindow(origin, target);
    return { ok: true, url: `${origin}${target}` };
  });

  ipcMain.handle(IPC_CHANNELS.OPEN_LOCAL_PREVIEW, async (_event, workspacePath: unknown) => {
    if (typeof workspacePath !== "string" || !daemon) {
      return { ok: false, error: "INVALID_WORKSPACE_PATH" };
    }
    try {
      const preview = await daemon.openPreview(workspacePath);
      return { ok: true, url: preview.url };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "PREVIEW_FAILED" };
    }
  });

  ipcMain.handle(IPC_CHANNELS.CHECK_UPDATES, async () => {
    try {
      return await checkForDesktopUpdates({ currentVersion: DESKTOP_SHELL_VERSION });
    } catch (error) {
      return {
        currentVersion: DESKTOP_SHELL_VERSION,
        latestVersion: DESKTOP_SHELL_VERSION,
        updateAvailable: false,
        error: error instanceof Error ? error.message : "UPDATE_CHECK_FAILED",
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.OPEN_EXTERNAL_URL, async (_event, rawUrl: unknown) => {
    if (typeof rawUrl !== "string" || !isAllowedExternalUrl(rawUrl)) {
      return { ok: false, error: "DISALLOWED_EXTERNAL_URL" };
    }
    await shell.openExternal(rawUrl);
    return { ok: true };
  });

  // Boot the local bundled React Desktop App Shell instantly (0 ms offline-first, Route B).
  logBoot(`loading-renderer path=${RENDERER_INDEX_PATH} defaultOrigin=${initialSettings.studioOrigin}`);
  await mainWindow.loadFile(RENDERER_INDEX_PATH);
  mainWindow.show();
  mainWindow.focus();
  logBoot("renderer-loaded");

  // Background signed release check (non-blocking).
  void checkForDesktopUpdates({ currentVersion: DESKTOP_SHELL_VERSION }).catch(() => {});

  app.on("before-quit", () => {
    tray?.destroy();
    tray = null;
    void daemon?.close();
  });
}

void bootDesktopShell().catch((err) => {
  logBoot(`boot-failed: ${err instanceof Error ? err.stack || err.message : String(err)}`);
  try {
    dialog.showErrorBox("Mixel Studio Startup Error", String(err instanceof Error ? err.stack || err.message : err));
  } catch {
    // Ignore if dialog cannot be shown.
  }
  app.quit();
});
