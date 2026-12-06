import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  Folder,
  FolderOpen,
  Lightbulb,
  Plus,
  Sparkles,
} from "lucide-react";
import { listTemplateMetas } from "../templates.js";
import type {
  AllowedDesktopRoute,
  DesktopGameKind,
  DesktopHarnessId,
  DesktopHarnessStatus,
  DesktopProjectRecord,
} from "../types.js";

interface HomeViewProps {
  defaultRoot: string;
  projects: DesktopProjectRecord[];
  harnesses: DesktopHarnessStatus[];
  selectedHarness: DesktopHarnessId;
  onSelectHarness: (id: DesktopHarnessId) => void;
  onCreateWithPrompt: (input: { prompt: string; gameKind: DesktopGameKind; harness: DesktopHarnessId }) => void;
  onCreateFromTemplate: (templateId: string, title?: string) => void;
  onOpenProject: (project: DesktopProjectRecord) => void;
  onPickFolder: () => void;
  onPickDefaultRoot: () => void;
  onOpenCloudRoute: (route: AllowedDesktopRoute) => void;
  onRevealFolder: (path: string) => void;
  busy: boolean;
}

const INSPIRATIONS = [
  "做一个赛博霓虹风格的双摇杆弹幕生存小游戏，带连击倍率、屏幕震动和 tuning.json 手感滑块",
  "做一个极简水墨风的横版轻功跳跃跑酷，支持二段跳、收集灯笼和实时重力调节",
  "做一个单屏双人同机霓虹冰球对战游戏，带必杀冲刺和计分板",
];

export function HomeView({
  defaultRoot,
  projects,
  harnesses,
  selectedHarness,
  onSelectHarness,
  onCreateWithPrompt,
  onCreateFromTemplate,
  onOpenProject,
  onPickFolder,
  onPickDefaultRoot,
  onOpenCloudRoute,
  onRevealFolder,
  busy,
}: HomeViewProps) {
  const [prompt, setPrompt] = useState("");
  const [gameKind, setGameKind] = useState<DesktopGameKind>("web-3d");
  const [inspoIdx, setInspoIdx] = useState(0);
  const templates = useMemo(() => listTemplateMetas(), []);

  function submitComposer() {
    const trimmed = prompt.trim();
    if (!trimmed || busy) return;
    onCreateWithPrompt({ prompt: trimmed, gameKind, harness: selectedHarness });
    setPrompt("");
  }

  function fillInspiration() {
    setPrompt(INSPIRATIONS[inspoIdx % INSPIRATIONS.length]!);
    setInspoIdx((n) => n + 1);
  }

  const rootShortName = defaultRoot.split(/[\\/]/).filter(Boolean).pop() || defaultRoot;

  return (
    <div className="main-scroll">
      <div className="home-container">
        <section className="hero-block">
          <h1 className="hero-title">今天想做点什么？</h1>

          <div className="composer-card">
            <textarea
              className="composer-textarea"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  submitComposer();
                }
              }}
              placeholder="描述你想做的游戏玩法、美术风格或核心手感…（Ctrl+Enter 直接创建并交给本机 Agent 开工）"
            />
            <div className="composer-bar">
              <div className="composer-controls">
                <button
                  type="button"
                  className="icon-btn"
                  title="打开已有本地工程目录"
                  onClick={onPickFolder}
                >
                  <Plus size={16} />
                </button>
                <select
                  className="select-pill"
                  value={gameKind}
                  onChange={(e) => setGameKind(e.target.value as DesktopGameKind)}
                  aria-label="游戏形态"
                >
                  <option value="web-3d">3D 潮玩 (Three.js + Avatar)</option>
                  <option value="party">3D 轻联机派对 (L2 + AI补位)</option>
                  <option value="web-2d">极轻 2D 网页游戏</option>
                </select>
                <button
                  type="button"
                  className="select-pill"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}
                  title={`默认工作区目录: ${defaultRoot}`}
                  onClick={onPickDefaultRoot}
                >
                  <Folder size={12} />
                  <span>{rootShortName}</span>
                </button>
              </div>

              <div className="composer-controls">
                <select
                  className="select-pill"
                  value={selectedHarness}
                  onChange={(e) => onSelectHarness(e.target.value as DesktopHarnessId)}
                  aria-label="本地 AI Agent 引擎"
                >
                  {harnesses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.label} {h.available ? `(${h.version ? h.version.slice(0, 14) : "本机就绪"})` : "(未安装)"}
                    </option>
                  ))}
                  {harnesses.length === 0 && <option value="codex">Codex CLI</option>}
                </select>
                <button
                  type="button"
                  className="submit-circle"
                  disabled={!prompt.trim() || busy}
                  onClick={submitComposer}
                  title="创建本地工程并启动本机 AI"
                >
                  <ArrowUp size={16} />
                </button>
              </div>
            </div>
          </div>

          <div className="quick-chips">
            <button
              type="button"
              className="chip-btn"
              disabled={busy}
              onClick={() => onCreateFromTemplate("blank-canvas", "空白游戏项目")}
            >
              <Plus size={14} /> 空白项目
            </button>
            <button type="button" className="chip-btn" disabled={busy} onClick={onPickFolder}>
              <FolderOpen size={14} /> 选择本地项目
            </button>
            <button type="button" className="chip-btn" onClick={fillInspiration}>
              <Lightbulb size={14} /> 灵感提示
            </button>
            <button type="button" className="chip-btn" onClick={() => onOpenCloudRoute("/studio")}>
              <Sparkles size={14} style={{ color: "var(--accent)" }} /> 云端 Studio V2 托管沙箱
            </button>
          </div>
        </section>

        <section>
          <div className="section-head">
            <h2 className="section-title">最近的项目</h2>
            {projects.length > 0 && (
              <button type="button" className="link-btn" onClick={onPickFolder}>
                导入目录 <ArrowRight size={13} />
              </button>
            )}
          </div>
          {projects.length === 0 ? (
            <div
              style={{
                padding: "22px 18px",
                borderRadius: 13,
                border: "1px dashed var(--border-strong)",
                color: "var(--text-muted)",
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <span>还没有本地项目。点下方任意可玩模板，3 秒在本地生成可运行、可实时调参的工程。</span>
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={() => onCreateFromTemplate("toy-canyon-sandbox", "3D 潮玩积木峡谷")}
              >
                立即体验 3D 潮玩模板
              </button>
            </div>
          ) : (
            <div className="card-grid-3">
              {projects.slice(0, 6).map((p) => (
                <div key={p.path} className="project-card">
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                      className="project-orb"
                      style={{
                        width: 22,
                        height: 22,
                        background: `radial-gradient(circle at 30% 30%, ${p.accent}, #181c28 85%)`,
                      }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 650,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {p.name}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--text-muted)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={p.path}
                      >
                        {p.path}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {p.hasTuning && <span className="tag lime">tuning.json</span>}
                    {p.headCommitSha && <span className="tag">git {p.headCommitSha.slice(0, 7)}</span>}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
                    <button type="button" className="btn primary" style={{ flex: 1, justifyContent: "center" }} onClick={() => onOpenProject(p)}>
                      打开工作台
                    </button>
                    <button type="button" className="btn" onClick={() => onRevealFolder(p.path)} title="在资源管理器中打开">
                      <FolderOpen size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="section-head">
            <h2 className="section-title">探索 & 可玩本地模板（一键创建并实时调参）</h2>
            <button type="button" className="link-btn" onClick={() => onOpenCloudRoute("/discover")}>
              去 Mixel 社区 <ArrowRight size={13} />
            </button>
          </div>
          <div className="card-grid-4">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                className="template-card"
                disabled={busy}
                onClick={() => onCreateFromTemplate(t.id, t.title)}
              >
                <div className="template-cover" style={{ background: t.gradient }}>
                  <span className="template-cover-badge">{t.tags[0]}</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {t.tags.slice(1).map((tag) => (
                      <span
                        key={tag}
                        style={{
                          fontSize: 10,
                          padding: "2px 6px",
                          borderRadius: 6,
                          background: "rgba(0,0,0,.38)",
                          color: "rgba(255,255,255,.85)",
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="template-body">
                  <div className="template-title">{t.title}</div>
                  <div className="template-sub">{t.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
