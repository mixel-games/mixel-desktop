import React, { useEffect, useState } from "react";
import type {
  AllowedDesktopRoute,
  DesktopGameKind,
  DesktopHarnessId,
  DesktopHarnessStatus,
  DesktopProjectRecord,
  DesktopSettings,
  DesktopShellInfo,
} from "../types.js";
import { getDesktopBridge } from "./bridge-client.js";
import { CommandPalette } from "./CommandPalette.js";
import { HomeView } from "./HomeView.js";
import { PlayView } from "./PlayView.js";
import { AssetsView, PluginsView, ProjectsView, SettingsView } from "./SecondaryViews.js";
import { Sidebar, type AppMode, type CreateSection } from "./Sidebar.js";
import { WorkbenchView } from "./WorkbenchView.js";

export function App() {
  const bridge = getDesktopBridge();
  const [info, setInfo] = useState<DesktopShellInfo | null>(null);
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [harnesses, setHarnesses] = useState<DesktopHarnessStatus[]>([]);
  const [projects, setProjects] = useState<DesktopProjectRecord[]>([]);
  const [selectedHarness, setSelectedHarness] = useState<DesktopHarnessId>("codex");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mode, setMode] = useState<AppMode>("create");
  const [section, setSection] = useState<CreateSection>("home");
  const [activeProject, setActiveProject] = useState<DesktopProjectRecord | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  }

  async function refreshHarnesses() {
    const list = await bridge.getHarnesses();
    setHarnesses(list);
    const firstReady = list.find((h) => h.available);
    if (firstReady) {
      setSelectedHarness((prev) => (list.some((h) => h.id === prev && h.available) ? prev : firstReady.id));
    }
  }

  async function refreshProjects() {
    const list = await bridge.listProjects();
    setProjects(list);
  }

  useEffect(() => {
    void (async () => {
      const [shellInfo, loadedSettings, loadedProjects] = await Promise.all([
        bridge.getInfo(),
        bridge.getSettings(),
        bridge.listProjects(),
      ]);
      setInfo(shellInfo);
      setSettings(loadedSettings);
      setProjects(loadedProjects);
      setSelectedHarness(loadedSettings.preferredHarness);
      await refreshHarnesses();
    })();
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openProjectInWorkbench(project: DesktopProjectRecord) {
    setActiveProject(project);
    setMode("create");
    setSection("workbench");
  }

  async function handleCreateFromTemplate(templateId: string, title?: string, gameKind?: DesktopGameKind, initialPrompt?: string) {
    setBusy(true);
    try {
      const res = await bridge.createProject({
        name: title || "新游戏项目",
        templateId,
        gameKind,
      });
      if (res.ok && res.project) {
        await refreshProjects();
        if (initialPrompt) setPendingPrompt(initialPrompt);
        openProjectInWorkbench(res.project);
        showToast(`已创建本地工程：${res.project.name}`);
      } else {
        showToast(`创建失败：${res.error || "未知错误"}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateWithPrompt(input: { prompt: string; gameKind: DesktopGameKind; harness: DesktopHarnessId }) {
    setSelectedHarness(input.harness);
    const shortTitle = input.prompt.replace(/[\r\n]+/g, " ").slice(0, 20).trim() || "AI 游戏项目";
    const starterId =
      input.gameKind === "party"
        ? "toy-tycoon-room"
        : input.gameKind === "web-3d"
          ? "toy-canyon-sandbox"
          : "blank-canvas";
    await handleCreateFromTemplate(starterId, shortTitle, input.gameKind, input.prompt);
  }

  async function handlePickFolder() {
    const res = await bridge.pickWorkspaceDirectory();
    if (!res.canceled && res.project) {
      await refreshProjects();
      openProjectInWorkbench(res.project);
    }
  }

  async function handlePickDefaultRoot() {
    const res = await bridge.pickDefaultRootDirectory();
    if (!res.canceled && res.settings) {
      setSettings(res.settings);
      showToast(`默认目录已更新：${res.settings.defaultProjectsRoot}`);
    }
  }

  async function handleRemoveProject(dirPath: string) {
    const res = await bridge.removeProject(dirPath);
    setProjects(res.projects);
    if (activeProject?.path === dirPath) {
      setActiveProject(null);
      setSection("home");
    }
  }

  async function handleSaveSettings(patch: Partial<DesktopSettings>) {
    const next = await bridge.saveSettings(patch);
    setSettings(next);
    if (patch.preferredHarness) setSelectedHarness(next.preferredHarness);
    showToast("设置已保存");
  }

  function handleOpenCloudRoute(route: AllowedDesktopRoute) {
    void bridge.openExternalRoute(route);
  }

  const showGenericTopbar = !(mode === "create" && section === "workbench" && activeProject);

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        isMac={info?.platform === "darwin"}
        mode={mode}
        onModeChange={setMode}
        section={section}
        onSelectSection={setSection}
        projects={projects}
        activeProjectPath={activeProject?.path ?? null}
        onSelectProject={openProjectInWorkbench}
        onNewProject={() => {
          setMode("create");
          setSection("home");
        }}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenCloudLogin={() => handleOpenCloudRoute("/studio")}
        harnesses={harnesses}
      />

      <main className="main-area">
        {showGenericTopbar && (
          <header className="main-topbar">
            <div className="topbar-group">
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {mode === "play"
                  ? "Mixel · 游玩与社区探索"
                  : section === "home"
                    ? "Mixel Studio · 本地优先创作台"
                    : section === "projects"
                      ? "本地项目"
                      : section === "assets"
                        ? "素材候选区"
                        : section === "plugins"
                          ? "本机 AI 引擎与 Skills"
                          : "设置"}
              </span>
            </div>
            <div className="topbar-group" />
          </header>
        )}

        {mode === "play" ? (
          <PlayView
            projects={projects}
            onOpenCloudRoute={handleOpenCloudRoute}
            onCreateFromTemplate={(id, title) => void handleCreateFromTemplate(id, title)}
            onOpenProjectWorkbench={openProjectInWorkbench}
          />
        ) : section === "workbench" && activeProject ? (
          <WorkbenchView
            project={activeProject}
            daemonUrl={info?.daemonUrl ?? ""}
            harnesses={harnesses}
            selectedHarness={selectedHarness}
            onSelectHarness={setSelectedHarness}
            pendingPrompt={pendingPrompt}
            onConsumePendingPrompt={() => setPendingPrompt(null)}
            onBackHome={() => setSection("home")}
            onOpenCloudRoute={handleOpenCloudRoute}
          />
        ) : section === "projects" ? (
          <ProjectsView
            projects={projects}
            onOpenProject={openProjectInWorkbench}
            onCreateBlank={() => void handleCreateFromTemplate("blank-canvas", "空白游戏项目")}
            onPickFolder={() => void handlePickFolder()}
            onRemoveProject={(p) => void handleRemoveProject(p)}
            onRevealFolder={(p) => void bridge.revealInFolder(p)}
          />
        ) : section === "assets" ? (
          <AssetsView projects={projects} />
        ) : section === "plugins" ? (
          <PluginsView harnesses={harnesses} onRefreshHarnesses={() => void refreshHarnesses()} />
        ) : section === "settings" ? (
          <SettingsView
            info={info}
            settings={settings}
            harnesses={harnesses}
            onSaveSettings={(patch) => void handleSaveSettings(patch)}
            onPickDefaultRoot={() => void handlePickDefaultRoot()}
          />
        ) : (
          <HomeView
            defaultRoot={settings?.defaultProjectsRoot ?? info?.defaultProjectsRoot ?? "MixelGames"}
            projects={projects}
            harnesses={harnesses}
            selectedHarness={selectedHarness}
            onSelectHarness={setSelectedHarness}
            onCreateWithPrompt={(input) => void handleCreateWithPrompt(input)}
            onCreateFromTemplate={(id, title) => void handleCreateFromTemplate(id, title)}
            onOpenProject={openProjectInWorkbench}
            onPickFolder={() => void handlePickFolder()}
            onPickDefaultRoot={() => void handlePickDefaultRoot()}
            onOpenCloudRoute={handleOpenCloudRoute}
            onRevealFolder={(p) => void bridge.revealInFolder(p)}
            busy={busy}
          />
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        projects={projects}
        onSelectProject={openProjectInWorkbench}
        onCreateFromTemplate={(id, title) => void handleCreateFromTemplate(id, title)}
        onPickFolder={() => void handlePickFolder()}
        onOpenCloudRoute={handleOpenCloudRoute}
      />

      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 20,
            right: 22,
            zIndex: 120,
            padding: "9px 14px",
            borderRadius: 10,
            background: "#181d29",
            border: "1px solid rgba(216,255,62,0.35)",
            color: "var(--text-primary)",
            fontSize: 12.5,
            boxShadow: "0 14px 40px rgba(0,0,0,0.55)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
