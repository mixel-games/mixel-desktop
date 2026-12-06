import React from "react";
import {
  Blocks,
  Compass,
  FolderKanban,
  Gamepad2,
  Home,
  Image,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  User,
} from "lucide-react";
import type { DesktopHarnessStatus, DesktopProjectRecord } from "../types.js";

export type AppMode = "create" | "play";
export type CreateSection = "home" | "projects" | "assets" | "plugins" | "settings" | "workbench";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  isMac: boolean;
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  section: CreateSection;
  onSelectSection: (section: CreateSection) => void;
  projects: DesktopProjectRecord[];
  activeProjectPath: string | null;
  onSelectProject: (project: DesktopProjectRecord) => void;
  onNewProject: () => void;
  onOpenPalette: () => void;
  onOpenCloudLogin: () => void;
  harnesses: DesktopHarnessStatus[];
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  isMac,
  mode,
  onModeChange,
  section,
  onSelectSection,
  projects,
  activeProjectPath,
  onSelectProject,
  onNewProject,
  onOpenPalette,
  onOpenCloudLogin,
  harnesses,
}: SidebarProps) {
  const readyHarnesses = harnesses.filter((h) => h.available);
  const primaryReady = readyHarnesses[0];

  return (
    <aside className={`sidebar${collapsed ? " collapsed" : ""}`}>
      <div className={`sidebar-top${isMac && !collapsed ? " mac-inset" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark">M</div>
          {!collapsed && <span className="brand-name">Mixel</span>}
        </div>
        {!collapsed && (
          <div className="mode-switch" role="tablist" aria-label="工作模式">
            <button
              type="button"
              className={`mode-btn${mode === "play" ? " active" : ""}`}
              onClick={() => onModeChange("play")}
            >
              游玩
            </button>
            <button
              type="button"
              className={`mode-btn${mode === "create" ? " active" : ""}`}
              onClick={() => onModeChange("create")}
            >
              创作
            </button>
          </div>
        )}
        <button
          type="button"
          className="icon-btn"
          title={collapsed ? "展开侧栏" : "折叠侧栏"}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {!collapsed && (
        <div className="sidebar-search-wrap">
          <button type="button" className="search-trigger" onClick={onOpenPalette}>
            <span className="search-trigger-left">
              <Search size={14} />
              <span>搜索项目、模板或命令</span>
            </span>
            <span className="kbd">Ctrl K</span>
          </button>
        </div>
      )}

      <nav className="nav-section">
        <button
          type="button"
          className={`nav-item${mode === "create" && section === "home" ? " active" : ""}`}
          onClick={() => {
            onModeChange("create");
            onSelectSection("home");
          }}
          title="首页"
        >
          <Home size={16} />
          {!collapsed && <span>首页</span>}
        </button>
        <button
          type="button"
          className={`nav-item${mode === "create" && section === "projects" ? " active" : ""}`}
          onClick={() => {
            onModeChange("create");
            onSelectSection("projects");
          }}
          title="项目"
        >
          <FolderKanban size={16} />
          {!collapsed && <span>项目</span>}
        </button>
        <button
          type="button"
          className={`nav-item${mode === "create" && section === "assets" ? " active" : ""}`}
          onClick={() => {
            onModeChange("create");
            onSelectSection("assets");
          }}
          title="素材库"
        >
          <Image size={16} />
          {!collapsed && <span>素材库</span>}
        </button>
        <button
          type="button"
          className={`nav-item${mode === "play" ? " active" : ""}`}
          onClick={() => onModeChange("play")}
          title="社区与游玩"
        >
          {mode === "play" ? <Gamepad2 size={16} /> : <Compass size={16} />}
          {!collapsed && <span>社区与游玩</span>}
        </button>
        <button
          type="button"
          className={`nav-item${mode === "create" && section === "plugins" ? " active" : ""}`}
          onClick={() => {
            onModeChange("create");
            onSelectSection("plugins");
          }}
          title="插件与 Skills"
        >
          <Blocks size={16} />
          {!collapsed && <span>插件与 Skills</span>}
        </button>
        <button
          type="button"
          className={`nav-item${mode === "create" && section === "settings" ? " active" : ""}`}
          onClick={() => {
            onModeChange("create");
            onSelectSection("settings");
          }}
          title="设置"
        >
          <Settings size={16} />
          {!collapsed && <span>设置</span>}
        </button>
      </nav>

      {!collapsed && (
        <>
          <div className="projects-header">
            <span>本地游戏 ({projects.length})</span>
            <button type="button" className="icon-btn" title="新建游戏项目" onClick={onNewProject}>
              <Plus size={14} />
            </button>
          </div>
          <div className="projects-scroll">
            {projects.length === 0 ? (
              <div style={{ padding: "8px 10px", fontSize: 12, color: "var(--text-muted)" }}>
                还没有本地项目，点击 + 或在右侧快速创建
              </div>
            ) : (
              projects.map((p) => (
                <button
                  key={p.path}
                  type="button"
                  className={`project-row${mode === "create" && section === "workbench" && activeProjectPath === p.path ? " active" : ""}`}
                  onClick={() => onSelectProject(p)}
                  title={p.path}
                >
                  <span
                    className="project-orb"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${p.accent}, #181c28 85%)`,
                    }}
                  />
                  <span className="project-row-name">{p.name}</span>
                </button>
              ))
            )}
          </div>
        </>
      )}

      {!collapsed && (
        <div className="sidebar-footer">
          <div
            className="status-pill"
            title={
              readyHarnesses.length > 0
                ? `已检测本机 CLI: ${readyHarnesses.map((h) => h.label).join(", ")}`
                : "本机守护进程在线；安装 Codex / Claude / OpenCode 后可本地驱动 AI"
            }
          >
            <span className={`status-dot${readyHarnesses.length === 0 ? " warn" : ""}`} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {primaryReady
                ? `${primaryReady.label} · 0 积分`
                : "本地守护进程已就绪"}
            </span>
          </div>
          <button type="button" className="account-btn" onClick={onOpenCloudLogin}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <User size={15} />
              <span>连接 Mixel 账号</span>
            </span>
            <span className="tag lime">云端</span>
          </button>
        </div>
      )}
    </aside>
  );
}
