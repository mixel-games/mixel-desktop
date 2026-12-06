import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  FolderOpen,
  Image,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import type {
  DesktopAssetEntry,
  DesktopHarnessId,
  DesktopHarnessStatus,
  DesktopProjectRecord,
  DesktopSettings,
  DesktopShellInfo,
} from "../types.js";
import { getDesktopBridge } from "./bridge-client.js";

export function ProjectsView({
  projects,
  onOpenProject,
  onCreateBlank,
  onPickFolder,
  onRemoveProject,
  onRevealFolder,
}: {
  projects: DesktopProjectRecord[];
  onOpenProject: (p: DesktopProjectRecord) => void;
  onCreateBlank: () => void;
  onPickFolder: () => void;
  onRemoveProject: (path: string) => void;
  onRevealFolder: (path: string) => void;
}) {
  return (
    <div className="main-scroll">
      <div className="home-container">
        <div className="section-head">
          <div>
            <h1 className="hero-title" style={{ textAlign: "left", fontSize: 22 }}>本地项目</h1>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
              所有工程以标准多文件 HTML/JS + Git 目录保存在你的磁盘，零格式锁定。支持直接把文件夹拖入窗口打开。
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn" onClick={onPickFolder}>
              <FolderOpen size={14} /> 导入本地文件夹
            </button>
            <button type="button" className="btn primary" onClick={onCreateBlank}>
              <Plus size={14} /> 新建项目
            </button>
          </div>
        </div>

        <div className="card-grid-3">
          {projects.map((p) => (
            <div key={p.path} className="project-card">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="project-orb" style={{ width: 22, height: 22, background: p.accent }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 650, fontSize: 14 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.path}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className="tag">{p.gameKind}</span>
                {p.hasTuning && <span className="tag lime">tuning.json</span>}
                {p.headCommitSha && <span className="tag">git {p.headCommitSha.slice(0, 7)}</span>}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
                <button type="button" className="btn primary" style={{ flex: 1, justifyContent: "center" }} onClick={() => onOpenProject(p)}>
                  进入工作台
                </button>
                <button type="button" className="btn" onClick={() => onRevealFolder(p.path)} title="打开文件夹">
                  <FolderOpen size={13} />
                </button>
                <button type="button" className="btn danger" onClick={() => onRemoveProject(p.path)} title="从列表移除（不删磁盘文件）">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AssetsView({ projects }: { projects: DesktopProjectRecord[] }) {
  const bridge = getDesktopBridge();
  const [selectedPath, setSelectedPath] = useState(projects[0]?.path ?? "");
  const [assets, setAssets] = useState<DesktopAssetEntry[]>([]);

  useEffect(() => {
    if (!selectedPath && projects[0]) {
      setSelectedPath(projects[0].path);
    }
  }, [projects, selectedPath]);

  useEffect(() => {
    if (!selectedPath) return;
    void bridge.inspectWorkspace(selectedPath).then((res) => {
      if (res.ok && res.workspace) setAssets(res.workspace.assets);
    });
  }, [selectedPath]);

  return (
    <div className="main-scroll">
      <div className="home-container">
        <div className="section-head">
          <div>
            <h1 className="hero-title" style={{ textAlign: "left", fontSize: 22 }}>素材候选区与资产管理</h1>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
              AI 生成或导入的纹理、音频与 3D 模型优先落盘至 `.mixel/assets/` 候选区，显式采用后才打包发布。
            </div>
          </div>
          {projects.length > 0 && (
            <select className="select-pill" value={selectedPath} onChange={(e) => setSelectedPath(e.target.value)}>
              {projects.map((p) => (
                <option key={p.path} value={p.path}>{p.name}</option>
              ))}
            </select>
          )}
        </div>

        {assets.length === 0 ? (
          <div className="project-card" style={{ color: "var(--text-muted)", fontSize: 13 }}>
            当前工程暂无图片/音频/模型资产。把图片拖入工程的 `.mixel/assets/` 目录，或让 AI 生成像素与图标资产即可在此预览管理。
          </div>
        ) : (
          <div className="card-grid-3">
            {assets.map((a) => (
              <div key={a.relPath} className="project-card">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Image size={16} style={{ color: a.staged ? "var(--amber)" : "var(--emerald)" }} />
                  <strong style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</strong>
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{a.relPath}</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className={`tag${a.staged ? "" : " green"}`}>{a.staged ? "候选区 (.mixel/assets)" : "工程资产"}</span>
                  <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>{(a.bytes / 1024).toFixed(1)} KiB</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PluginsView({
  harnesses,
  onRefreshHarnesses,
}: {
  harnesses: DesktopHarnessStatus[];
  onRefreshHarnesses: () => void;
}) {
  return (
    <div className="main-scroll">
      <div className="home-container">
        <div className="section-head">
          <div>
            <h1 className="hero-title" style={{ textAlign: "left", fontSize: 22 }}>本机 AI 引擎（BYOA）与 Skills</h1>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
              凭据始终保留在本机，BYOA 模式下 Mixel 平台积分消耗恒为 0；也可随时切换 Mixel 云端托管沙箱。
            </div>
          </div>
          <button type="button" className="btn" onClick={onRefreshHarnesses}>
            <RefreshCw size={13} /> 重新检测本机 CLI
          </button>
        </div>

        <div className="card-grid-4" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          {harnesses.map((h) => (
            <div key={h.id} className="project-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 650 }}>
                  <Terminal size={16} /> {h.label}
                </span>
                <span className={`tag${h.available ? " green" : ""}`}>{h.available ? "已就绪" : "未检测到"}</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                {h.available
                  ? `已检测版本：${h.version || "可用"} · 可在任意本地项目工作台直接调用`
                  : `安装本机 ${h.label} CLI 并确保位于 PATH 中即可即插即用`}
              </div>
            </div>
          ))}
        </div>

        <section>
          <div className="section-head">
            <h2 className="section-title">内置开源 Mixel 游戏开发技能包（@mixel/skills）</h2>
          </div>
          <div className="card-grid-3">
            {[
              { name: "mixel-router", desc: "自动路由 2D/3D/派对游戏架构与验证门禁" },
              { name: "mixel-game-feel", desc: "打击感、屏幕震动、粒子反馈与 tuning.json 手感滑块规范" },
              { name: "mixel-verification", desc: "L1 静态包检查 + L2 数值平衡模拟 + L3 浏览器实机试玩" },
            ].map((s) => (
              <div key={s.name} className="project-card">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 650, fontSize: 13.5 }}>
                  <CheckCircle2 size={14} style={{ color: "var(--accent)" }} /> {s.name}
                </span>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{s.desc}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function SettingsView({
  info,
  settings,
  harnesses,
  onSaveSettings,
  onPickDefaultRoot,
}: {
  info: DesktopShellInfo | null;
  settings: DesktopSettings | null;
  harnesses: DesktopHarnessStatus[];
  onSaveSettings: (patch: Partial<DesktopSettings>) => void;
  onPickDefaultRoot: () => void;
}) {
  const bridge = getDesktopBridge();
  const [originDraft, setOriginDraft] = useState(settings?.studioOrigin ?? "https://mixel.games");
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings?.studioOrigin) setOriginDraft(settings.studioOrigin);
  }, [settings?.studioOrigin]);

  async function handleCheckUpdate() {
    setUpdateMsg("正在检查 GitHub 官方签名发行版本…");
    const res = await bridge.checkUpdates();
    if (res.error) setUpdateMsg(`检查失败：${res.error}`);
    else if (res.updateAvailable) setUpdateMsg(`发现新版本 v${res.latestVersion}（当前 v${res.currentVersion}）`);
    else setUpdateMsg(`当前已是最新版本 v${res.currentVersion}`);
  }

  return (
    <div className="main-scroll">
      <div className="home-container" style={{ maxWidth: 740 }}>
        <h1 className="hero-title" style={{ textAlign: "left", fontSize: 22 }}>桌面端设置</h1>

        <div className="project-card">
          <div style={{ fontWeight: 650, fontSize: 14 }}>默认本地工作区目录</div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <code style={{ flex: 1, fontSize: 12, padding: "8px 10px", borderRadius: 8, background: "var(--bg-shell)", border: "1px solid var(--border-subtle)" }}>
              {settings?.defaultProjectsRoot ?? info?.defaultProjectsRoot ?? ""}
            </code>
            <button type="button" className="btn" onClick={onPickDefaultRoot}>
              <FolderOpen size={13} /> 更改目录
            </button>
          </div>
        </div>

        <div className="project-card">
          <div style={{ fontWeight: 650, fontSize: 14 }}>默认本地 AI 引擎</div>
          <select
            className="select-pill"
            style={{ width: 260 }}
            value={settings?.preferredHarness ?? "codex"}
            onChange={(e) => onSaveSettings({ preferredHarness: e.target.value as DesktopHarnessId })}
          >
            {harnesses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label} {h.available ? "（已安装）" : "（未安装）"}
              </option>
            ))}
          </select>
        </div>

        <div className="project-card">
          <div style={{ fontWeight: 650, fontSize: 14 }}>Mixel 云端地址（Studio / Arena / World）</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="select-pill"
              style={{ flex: 1, borderRadius: 8, height: 34 }}
              value={originDraft}
              onChange={(e) => setOriginDraft(e.target.value)}
            />
            <button type="button" className="btn primary" onClick={() => onSaveSettings({ studioOrigin: originDraft })}>
              保存地址
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            安全白名单仅允许 `https://mixel.games`、`https://www.mixel.games` 或本地 `http://127.0.0.1:*` 开发服。
          </div>
        </div>

        <div className="project-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 650 }}>
              <ShieldCheck size={16} style={{ color: "var(--emerald)" }} /> 安全与版本状态
            </span>
            <button type="button" className="btn" onClick={() => void handleCheckUpdate()}>检查更新</button>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 5 }}>
            <div>客户端版本：Mixel Studio Desktop v{info?.shellVersion ?? "2.0.0"}（{info?.platform}/{info?.arch}）</div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <KeyRound size={13} /> OS 硬件凭据加密（safeStorage）：{info?.safeStorageAvailable ? "已启用" : "仅内存模式"}
            </div>
            <div>本地守护进程：{info?.daemonUrl || "离线"}（127.0.0.1 独占 + 256-bit Bearer Token）</div>
          </div>
          {updateMsg && <div className="tag lime" style={{ alignSelf: "flex-start" }}>{updateMsg}</div>}
        </div>
      </div>
    </div>
  );
}
