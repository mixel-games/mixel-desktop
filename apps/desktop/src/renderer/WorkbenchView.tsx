import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderOpen,
  GitCommitHorizontal,
  Monitor,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Square,
  UserCheck,
} from "lucide-react";
import type {
  AllowedDesktopRoute,
  DesktopHarnessId,
  DesktopHarnessStatus,
  DesktopProjectRecord,
  DesktopTurnStreamEvent,
  DesktopWorkspaceInspection,
} from "../types.js";
import { AvatarInspectorPanel, type OpenCoreToyRecipe } from "./AvatarInspectorPanel.js";
import { getDesktopBridge } from "./bridge-client.js";
import { RoomLabPanel } from "./RoomLabPanel.js";

type InspectorTab = "preview" | "tuning" | "avatar" | "room" | "diff" | "files" | "export";

interface ChatEntry {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  tools?: string[];
  baseSha?: string | null;
  headSha?: string | null;
  changedFiles?: string[];
}

interface WorkbenchViewProps {
  project: DesktopProjectRecord;
  daemonUrl: string;
  harnesses: DesktopHarnessStatus[];
  selectedHarness: DesktopHarnessId;
  onSelectHarness: (id: DesktopHarnessId) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt: () => void;
  onBackHome: () => void;
  onOpenCloudRoute: (route: AllowedDesktopRoute) => void;
}

function resolveLabel(raw: unknown, fallback: string): string {
  if (typeof raw === "string" && raw.trim()) return raw;
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, string>;
    return obj["zh-cn"] || obj.en || fallback;
  }
  return fallback;
}

const EXPORT_TARGETS = [
  { id: "offline-zip", title: "离线 HTML/ZIP", desc: "纯静态免 SDK 标准压缩包，任意浏览器或本地双击即可运行" },
  { id: "itch-zip", title: "itch.io 发行包", desc: "自动附带 itch.io 推荐目录结构与清单，直接上传发布" },
  { id: "wechat-preflight", title: "微信小游戏预检包", desc: "检查主包体积上限、外链合规并生成 `game.json` 预检骨架" },
  { id: "taptap-h5", title: "TapTap H5 分发包", desc: "按移动端视口与加载体积规范打包，附带预检报告" },
] as const;

export function WorkbenchView({
  project,
  daemonUrl,
  harnesses,
  selectedHarness,
  onSelectHarness,
  pendingPrompt,
  onConsumePendingPrompt,
  onBackHome,
  onOpenCloudRoute,
}: WorkbenchViewProps) {
  const bridge = getDesktopBridge();
  const [workspace, setWorkspace] = useState<DesktopWorkspaceInspection | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<InspectorTab>("preview");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewKey, setPreviewKey] = useState(0);
  const [splitPlayer2, setSplitPlayer2] = useState(false);
  const [lastAvatarEvent, setLastAvatarEvent] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const iframeP2Ref = useRef<HTMLIFrameElement | null>(null);

  // Chat / local harness turn state
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "system",
      text: `已加载本地工程「${project.name}」。\n右侧可立即试玩并拖动「手感调参」实时生效；左侧可直接驱使本机 AI CLI（0 平台积分）改写源码并自动打 Git 检查点。`,
    },
  ]);
  const [prompt, setPrompt] = useState("");
  const [runningTurnId, setRunningTurnId] = useState<string | null>(null);

  // Tuning live values
  const [tuningValues, setTuningValues] = useState<Record<string, number | boolean | string>>({});
  const [tuningSavedMsg, setTuningSavedMsg] = useState<string | null>(null);

  // Diff & undo state
  const [diffBase, setDiffBase] = useState("");
  const [diffHead, setDiffHead] = useState("");
  const [diffResult, setDiffResult] = useState<{
    totalAdded: number;
    totalRemoved: number;
    files: Array<{ path: string; added: number; removed: number; patch: string }>;
  } | null>(null);
  const [undoBanner, setUndoBanner] = useState<string | null>(null);

  // File inspector
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>("");

  // Export state
  const [exportStatus, setExportStatus] = useState<{
    target: string;
    ok: boolean;
    outputPath?: string;
    archiveBytes?: number;
    warnings?: string[];
    errors?: string[];
  } | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  async function refreshWorkspace() {
    setLoading(true);
    const res = await bridge.inspectWorkspace(project.path);
    setLoading(false);
    if (res.ok && res.workspace) {
      setWorkspace(res.workspace);
      if (res.workspace.tuning?.params) {
        const initVals: Record<string, number | boolean | string> = {};
        for (const p of res.workspace.tuning.params) {
          if (typeof p.key === "string" && p.default !== undefined) {
            initVals[p.key] = p.default as number | boolean | string;
          }
        }
        setTuningValues(initVals);
      }
      if (res.workspace.commits.length >= 2) {
        setDiffHead(res.workspace.commits[0]!.sha);
        setDiffBase(res.workspace.commits[1]!.sha);
      }
    }
  }

  useEffect(() => {
    setMessages([
      {
        id: `welcome-${project.path}`,
        role: "system",
        text: `已加载本地工程「${project.name}」（${project.path}）。\n所有修改均自动保留本地 Git 检查点，支持零重载调参、逐文件 Diff 与冲突安全撤销。`,
      },
    ]);
    setDiffResult(null);
    setSelectedFile(null);
    setFileContent("");
    setExportStatus(null);
    void refreshWorkspace();
  }, [project.path]);

  // Listen to real local harness turn stream events
  useEffect(() => {
    return bridge.onTurnEvent((payload: DesktopTurnStreamEvent) => {
      if (payload.workspaceDir.toLowerCase() !== project.path.toLowerCase()) return;
      const ev = payload.event;
      if (ev.type === "turn.started") {
        setRunningTurnId(payload.turnId);
        setMessages((prev) => [
          ...prev,
          { id: payload.turnId, role: "assistant", text: "", tools: [] },
        ]);
      } else if (ev.type === "message.delta") {
        setMessages((prev) =>
          prev.map((m) => (m.id === payload.turnId ? { ...m, text: m.text + ev.text } : m)),
        );
      } else if (ev.type === "tool.started") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.turnId ? { ...m, tools: [...(m.tools ?? []), `▶ ${ev.title || ev.tool}`] } : m,
          ),
        );
      } else if (ev.type === "tool.finished") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.turnId
              ? { ...m, tools: [...(m.tools ?? []), `${ev.ok ? "✓" : "✕"} ${ev.summary}`] }
              : m,
          ),
        );
      } else if (ev.type === "turn.completed") {
        setRunningTurnId(null);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.turnId
              ? {
                  ...m,
                  text: m.text.trim() || ev.assistantReply || "回合已完成。",
                  baseSha: ev.baseSha,
                  headSha: ev.headSha,
                  changedFiles: ev.changedFiles,
                }
              : m,
          ),
        );
        setPreviewKey((k) => k + 1);
        void refreshWorkspace();
      } else if (ev.type === "turn.failed") {
        setRunningTurnId(null);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.turnId ? { ...m, text: `${m.text}\n\n[执行失败] ${ev.error}`.trim() } : m,
          ),
        );
      }
    });
  }, [project.path]);

  // Auto-run pending prompt passed from HomeView composer
  useEffect(() => {
    if (pendingPrompt && workspace && !runningTurnId) {
      const p = pendingPrompt;
      onConsumePendingPrompt();
      void handleSendTurn(p);
    }
  }, [pendingPrompt, workspace, runningTurnId]);

  async function handleSendTurn(overridePrompt?: string) {
    const text = (overridePrompt ?? prompt).trim();
    if (!text || runningTurnId) return;
    if (!overridePrompt) setPrompt("");
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text }]);
    const res = await bridge.runLocalTurn({
      workspaceDir: project.path,
      harness: selectedHarness,
      prompt: text,
    });
    if (!res.ok) {
      setRunningTurnId(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "system",
          text: `无法调用本机 ${selectedHarness}：${res.error}。\n提示：请确保本机已安装对应 CLI（如 Codex / Claude Code / OpenCode），或点击顶部「云端 Studio」使用托管沙箱。`,
        },
      ]);
    }
  }

  function applyTuningLive(nextValues: Record<string, number | boolean | string>) {
    setTuningValues(nextValues);
    setTuningSavedMsg(null);
    const msg = { source: "mixel-tuning-host", type: "tuning:apply", values: nextValues };
    iframeRef.current?.contentWindow?.postMessage(msg, "*");
    iframeP2Ref.current?.contentWindow?.postMessage(msg, "*");
  }

  function dispatchAvatarSync(recipe: OpenCoreToyRecipe, creatorName: string) {
    const payload = {
      source: "playlab-host",
      type: "mixel-avatar-sync",
      recipe,
      loadout: { version: 2, lookId: "free-starter", backId: "none", petId: "none", trailId: "none", expression: recipe.expression },
      ownedItemIds: [],
      creatorId: "desktop-local",
      creatorName,
    };
    iframeRef.current?.contentWindow?.postMessage(payload, "*");
    setLastAvatarEvent(`mixel-avatar-sync (${recipe.headKind || "default"} · ${recipe.expression})`);
  }

  function dispatchAvatarAction(action: string) {
    iframeRef.current?.contentWindow?.postMessage({ source: "playlab-host", type: "mixel-avatar-action", action }, "*");
    setLastAvatarEvent(`mixel-avatar-action (${action})`);
  }

  function buildPlayerUrl(baseUrl: string, playerIndex: 1 | 2): string {
    try {
      const u = new URL(baseUrl);
      if (daemonUrl) u.searchParams.set("roomGateway", daemonUrl);
      u.searchParams.set("room", "desktop-lab");
      u.searchParams.set("playerName", playerIndex === 1 ? "Player 1" : "Player 2");
      if (playerIndex === 2) u.searchParams.set("spawnX", "4.2");
      return u.toString();
    } catch {
      return baseUrl;
    }
  }

  async function handleSaveTuning() {
    const res = await bridge.saveTuning(project.path, tuningValues);
    if (res.ok) {
      setTuningSavedMsg(`已写入 tuning.json${res.headCommitSha ? ` · git ${res.headCommitSha.slice(0, 7)}` : ""}`);
      void refreshWorkspace();
    } else {
      setTuningSavedMsg(`保存失败：${res.error}`);
    }
  }

  async function handleLoadDiff(base = diffBase, head = diffHead) {
    if (!base || !head) return;
    setDiffBase(base);
    setDiffHead(head);
    setTab("diff");
    setUndoBanner(null);
    const res = await bridge.readTurnDiff(project.path, base, head);
    if (res.ok) {
      setDiffResult({
        totalAdded: res.totalAdded ?? 0,
        totalRemoved: res.totalRemoved ?? 0,
        files: res.files ?? [],
      });
    }
  }

  async function handleUndo(base = diffBase, head = diffHead) {
    if (!base || !head) return;
    const res = await bridge.undoTurn(project.path, base, head);
    if (res.ok) {
      setUndoBanner(`已安全撤销 ${(res.revertedPaths ?? []).length} 个文件并刷新预览。`);
      setPreviewKey((k) => k + 1);
      void refreshWorkspace();
    } else if (res.conflict) {
      setUndoBanner(
        `检测到手改冲突，已保护以下文件未被覆盖：${(res.preservedConflictPaths ?? []).join(", ")}`,
      );
    } else {
      setUndoBanner(`撤销失败：${res.error}`);
    }
  }

  async function handleSelectFile(relPath: string) {
    setSelectedFile(relPath);
    const res = await bridge.readWorkspaceFile(project.path, relPath);
    if (res.ok) setFileContent(res.content ?? "");
  }

  async function handleExport(target: string) {
    setExporting(target);
    const res = await bridge.exportWorkspace(project.path, target, project.name);
    setExporting(null);
    setExportStatus({
      target,
      ok: Boolean(res.ok),
      outputPath: res.outputPath,
      archiveBytes: res.archiveBytes,
      warnings: res.report?.warnings,
      errors: res.report?.errors ?? (res.error ? [res.error] : []),
    });
  }

  const readyHarnesses = useMemo(() => harnesses.filter((h) => h.available), [harnesses]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      {/* Frameless integrated top workspace bar */}
      <div className="main-topbar bordered">
        <div className="topbar-group">
          <button type="button" className="icon-btn" title="返回首页" onClick={onBackHome}>
            <ArrowLeft size={16} />
          </button>
          <span
            className="project-orb"
            style={{
              width: 14,
              height: 14,
              background: `radial-gradient(circle at 30% 30%, ${project.accent}, #181c28 85%)`,
            }}
          />
          <strong style={{ fontSize: 13.5, whiteSpace: "nowrap" }}>{project.name}</strong>
          {workspace?.headCommitSha && (
            <span className="tag" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <GitCommitHorizontal size={12} /> {workspace.headCommitSha.slice(0, 7)}
            </span>
          )}
        </div>

        <div className="topbar-group">
          <button type="button" className="btn" onClick={() => void bridge.revealInFolder(project.path)}>
            <FolderOpen size={13} /> 目录
          </button>
          <button type="button" className="btn" onClick={() => setPreviewKey((k) => k + 1)}>
            <RefreshCw size={13} /> 刷新预览
          </button>
          <button type="button" className="btn" onClick={() => setTab("export")}>
            <Download size={13} /> 导出
          </button>
          <button type="button" className="btn primary" onClick={() => onOpenCloudRoute("/studio")}>
            <ExternalLink size={13} /> 发布到 Mixel
          </button>
        </div>
      </div>

      {/* Main Split: Left Agent Chat + Right 5-Tab Studio Inspector */}
      <div className="workbench-split">
        <section className="chat-pane">
          <div className="chat-messages">
            {messages.map((m) => (
              <div key={m.id} className={`msg-bubble ${m.role}`}>
                {m.text}
                {m.tools && m.tools.length > 0 && (
                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                    {m.tools.slice(-6).map((t, idx) => (
                      <div key={idx} style={{ fontSize: 11.5, color: "var(--text-secondary)", fontFamily: "monospace" }}>
                        {t}
                      </div>
                    ))}
                  </div>
                )}
                {m.baseSha && m.headSha && (
                  <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={() => void handleLoadDiff(m.baseSha!, m.headSha!)}
                    >
                      查看 Diff ({m.changedFiles?.length ?? 0})
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={() => void handleUndo(m.baseSha!, m.headSha!)}
                    >
                      <RotateCcw size={11} /> 冲突安全撤销
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="chat-input-box">
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["增强粒子打击感与连击得分", "加入触屏虚拟按键适配手机", "新增一个 Boss 波次与难度预设"].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip-btn"
                  style={{ height: 25, fontSize: 11, padding: "0 9px" }}
                  onClick={() => setPrompt(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <textarea
              className="chat-textarea"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSendTurn();
                }
              }}
              placeholder={
                readyHarnesses.length > 0
                  ? "告诉本机 AI 如何迭代这款游戏…（Ctrl+Enter 发送）"
                  : "本机未检测到 AI CLI；你仍可直接调参/预览/导出，或安装 Codex/Claude/OpenCode"
              }
            />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <select
                className="select-pill"
                value={selectedHarness}
                onChange={(e) => onSelectHarness(e.target.value as DesktopHarnessId)}
              >
                {harnesses.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label} {h.available ? "· 就绪" : "· 未安装"}
                  </option>
                ))}
              </select>
              {runningTurnId ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => void bridge.cancelLocalTurn(runningTurnId)}
                >
                  <Square size={12} /> 停止
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  disabled={!prompt.trim()}
                  onClick={() => void handleSendTurn()}
                >
                  <ArrowUp size={14} /> 发送
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="inspector-pane">
          <div className="inspector-tabs">
            <div className="tab-group">
              <button type="button" className={`tab-btn${tab === "preview" ? " active" : ""}`} onClick={() => setTab("preview")}>
                <Play size={13} /> 试玩
              </button>
              <button type="button" className={`tab-btn${tab === "tuning" ? " active" : ""}`} onClick={() => setTab("tuning")}>
                <Sliders size={13} /> 调参 {workspace?.tuning ? `(${workspace.tuning.params.length})` : ""}
              </button>
              <button type="button" className={`tab-btn${tab === "avatar" ? " active" : ""}`} onClick={() => setTab("avatar")}>
                <UserCheck size={13} /> 潮玩形象
              </button>
              <button type="button" className={`tab-btn${tab === "room" ? " active" : ""}`} onClick={() => setTab("room")}>
                <Radio size={13} /> 联机模拟
              </button>
              <button type="button" className={`tab-btn${tab === "diff" ? " active" : ""}`} onClick={() => setTab("diff")}>
                <GitCommitHorizontal size={13} /> Diff
              </button>
              <button type="button" className={`tab-btn${tab === "files" ? " active" : ""}`} onClick={() => setTab("files")}>
                <Code2 size={13} /> 文件
              </button>
              <button type="button" className={`tab-btn${tab === "export" ? " active" : ""}`} onClick={() => setTab("export")}>
                <Download size={13} /> 导出
              </button>
            </div>

            {tab === "preview" && (
              <div className="tab-group">
                <button
                  type="button"
                  className={`icon-btn`}
                  style={{ color: viewport === "desktop" ? "var(--accent)" : undefined }}
                  title="桌面视口"
                  onClick={() => setViewport("desktop")}
                >
                  <Monitor size={15} />
                </button>
                <button
                  type="button"
                  className={`icon-btn`}
                  style={{ color: viewport === "mobile" ? "var(--accent)" : undefined }}
                  title="手机视口"
                  onClick={() => setViewport("mobile")}
                >
                  <Smartphone size={15} />
                </button>
              </div>
            )}
          </div>

          <div className="inspector-body">
            {/* Keep preview iframe(s) mounted cleanly across preview/tuning/avatar/room so sliders, avatar-sync & room state apply zero-reload! */}
            <div
              className="preview-stage"
              style={{
                display: tab === "preview" || tab === "tuning" || tab === "avatar" || tab === "room" ? "grid" : "none",
                gridTemplateColumns:
                  tab === "tuning" || tab === "avatar" || tab === "room" ? "minmax(0, 1fr) 336px" : "minmax(0, 1fr)",
                gap: 14,
                alignItems: "stretch",
              }}
            >
              {loading || !workspace?.previewUrl ? (
                <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>正在启动本地隔离试玩预览…</div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: splitPlayer2 ? "1fr 1fr" : "1fr",
                    gap: 10,
                    height: "100%",
                    width: "100%",
                    placeItems: "center",
                  }}
                >
                  <iframe
                    key={`${workspace.previewUrl}-p1-${previewKey}`}
                    ref={iframeRef}
                    src={buildPlayerUrl(workspace.previewUrl, 1)}
                    title={`Playtest P1 · ${project.name}`}
                    sandbox="allow-scripts allow-pointer-lock allow-forms"
                    className={`preview-iframe${!splitPlayer2 && viewport === "mobile" ? " mobile" : ""}`}
                  />
                  {splitPlayer2 && (
                    <iframe
                      key={`${workspace.previewUrl}-p2-${previewKey}`}
                      ref={iframeP2Ref}
                      src={buildPlayerUrl(workspace.previewUrl, 2)}
                      title={`Playtest P2 · ${project.name}`}
                      sandbox="allow-scripts allow-pointer-lock allow-forms"
                      className="preview-iframe"
                    />
                  )}
                </div>
              )}

              {tab === "avatar" && (
                <AvatarInspectorPanel
                  onDispatchAvatarSync={dispatchAvatarSync}
                  onDispatchAvatarAction={dispatchAvatarAction}
                  lastEventLabel={lastAvatarEvent}
                />
              )}

              {tab === "room" && (
                <RoomLabPanel
                  splitPlayer2={splitPlayer2}
                  onToggleSplitPlayer2={() => setSplitPlayer2((s) => !s)}
                  onReloadPreviews={() => setPreviewKey((k) => k + 1)}
                />
              )}

              {tab === "tuning" && (
                <div
                  style={{
                    background: "var(--bg-shell)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 12,
                    padding: 14,
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <strong style={{ fontSize: 13.5 }}>
                      {resolveLabel(workspace?.tuning?.title, "实时手感调参")}
                    </strong>
                    {workspace?.tuning && (
                      <button type="button" className="btn primary" style={{ height: 28, fontSize: 12 }} onClick={() => void handleSaveTuning()}>
                        <Save size={12} /> 保存
                      </button>
                    )}
                  </div>
                  {tuningSavedMsg && (
                    <div className="tag green" style={{ padding: "5px 9px", borderRadius: 8 }}>
                      {tuningSavedMsg}
                    </div>
                  )}
                  {!workspace?.tuning ? (
                    <div style={{ fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.6 }}>
                      当前工程还没有 `tuning.json`。你可以让左侧 AI 添加一份 `tuning.json`，即可在此零重载拖动滑块调参。
                    </div>
                  ) : (
                    <>
                      {workspace.tuning.presets && workspace.tuning.presets.length > 0 && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {workspace.tuning.presets.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              className="chip-btn"
                              style={{ height: 27, fontSize: 11.5 }}
                              onClick={() => applyTuningLive({ ...tuningValues, ...preset.values })}
                            >
                              {resolveLabel(preset.label, preset.id)}
                            </button>
                          ))}
                        </div>
                      )}
                      {workspace.tuning.params.map((raw) => {
                        const key = String(raw.key ?? "");
                        const type = String(raw.type ?? "number");
                        const label = resolveLabel(raw.label, key);
                        const val = tuningValues[key] ?? (raw.default as number | boolean | string);
                        return (
                          <div key={key} className="tuning-row">
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                              <span>{label}</span>
                              <span style={{ color: "var(--accent)", fontFamily: "monospace" }}>
                                {String(val)}
                                {raw.unit ? ` ${String(raw.unit)}` : ""}
                              </span>
                            </div>
                            {type === "number" && (
                              <input
                                type="range"
                                min={Number(raw.min ?? 0)}
                                max={Number(raw.max ?? 100)}
                                step={Number(raw.step ?? 1)}
                                value={Number(val ?? 0)}
                                onChange={(e) => applyTuningLive({ ...tuningValues, [key]: Number(e.target.value) })}
                              />
                            )}
                            {type === "boolean" && (
                              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  onChange={(e) => applyTuningLive({ ...tuningValues, [key]: e.target.checked })}
                                />
                                <span>{Boolean(val) ? "已开启" : "已关闭"}</span>
                              </label>
                            )}
                            {type === "color" && (
                              <input
                                type="color"
                                value={String(val || "#d8ff3e")}
                                onChange={(e) => applyTuningLive({ ...tuningValues, [key]: e.target.value })}
                                style={{ width: "100%", height: 28, border: 0, background: "transparent", cursor: "pointer" }}
                              />
                            )}
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>

            {tab === "diff" && (
              <div className="panel-pad">
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <select className="select-pill" value={diffBase} onChange={(e) => setDiffBase(e.target.value)}>
                    <option value="">基线提交 (Base)</option>
                    {(workspace?.commits ?? []).map((c) => (
                      <option key={c.sha} value={c.sha}>
                        {c.shortSha} · {c.message.slice(0, 42)}
                      </option>
                    ))}
                  </select>
                  <span style={{ color: "var(--text-muted)" }}>→</span>
                  <select className="select-pill" value={diffHead} onChange={(e) => setDiffHead(e.target.value)}>
                    <option value="">目标提交 (Head)</option>
                    {(workspace?.commits ?? []).map((c) => (
                      <option key={c.sha} value={c.sha}>
                        {c.shortSha} · {c.message.slice(0, 42)}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn primary" disabled={!diffBase || !diffHead} onClick={() => void handleLoadDiff()}>
                    对比 Unified Diff
                  </button>
                  <button type="button" className="btn danger" disabled={!diffBase || !diffHead} onClick={() => void handleUndo()}>
                    <RotateCcw size={13} /> 冲突安全撤销
                  </button>
                </div>
                {undoBanner && (
                  <div className="msg-bubble system">{undoBanner}</div>
                )}
                {diffResult ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      共 {diffResult.files.length} 个文件 ·{" "}
                      <span style={{ color: "#4ade80" }}>+{diffResult.totalAdded}</span> /{" "}
                      <span style={{ color: "#fb7185" }}>-{diffResult.totalRemoved}</span>
                    </div>
                    {diffResult.files.map((f) => (
                      <div key={f.path} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                          {f.path} (+{f.added} / -{f.removed})
                        </div>
                        <pre className="diff-code">
                          {f.patch.split("\n").map((line, i) => (
                            <span
                              key={i}
                              className={
                                line.startsWith("+") && !line.startsWith("+++")
                                  ? "diff-line-add"
                                  : line.startsWith("-") && !line.startsWith("---")
                                    ? "diff-line-del"
                                    : line.startsWith("@@")
                                      ? "diff-line-hunk"
                                      : undefined
                              }
                            >
                              {line}
                              {"\n"}
                            </span>
                          ))}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    选择任意两次本地 Git 检查点即可查看逐文件 Unified Diff，或执行保留手改的冲突安全撤销。
                  </div>
                )}
              </div>
            )}

            {tab === "files" && (
              <div style={{ display: "grid", gridTemplateColumns: "240px minmax(0,1fr)", height: "100%" }}>
                <div style={{ borderRight: "1px solid var(--border-subtle)", padding: 10, overflowY: "auto" }}>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)", padding: "4px 8px 8px", fontWeight: 600 }}>
                    工程文件
                  </div>
                  {(workspace?.files ?? []).map((f) => (
                    <button
                      key={f.relPath}
                      type="button"
                      className={`nav-item${selectedFile === f.relPath ? " active" : ""}`}
                      style={{ height: 30, fontSize: 12, justifyContent: "space-between" }}
                      onClick={() => void handleSelectFile(f.relPath)}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.relPath}</span>
                      <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{(f.bytes / 1024).toFixed(1)}K</span>
                    </button>
                  ))}
                </div>
                <div style={{ padding: 16, overflow: "auto" }}>
                  {selectedFile ? (
                    <pre className="diff-code" style={{ whiteSpace: "pre-wrap" }}>
                      {fileContent}
                    </pre>
                  ) : (
                    <div style={{ fontSize: 13, color: "var(--text-muted)" }}>点击左侧任意文件预览代码内容</div>
                  )}
                </div>
              </div>
            )}

            {tab === "export" && (
              <div className="panel-pad">
                <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                  零平台锁定：除一键发布至 Mixel 社区外，随时可导出标准离线包与主流发行渠道预检包。
                </div>
                <div className="card-grid-4" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                  {EXPORT_TARGETS.map((item) => (
                    <div key={item.id} className="project-card">
                      <strong style={{ fontSize: 14 }}>{item.title}</strong>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{item.desc}</div>
                      <button
                        type="button"
                        className="btn primary"
                        disabled={exporting !== null}
                        onClick={() => void handleExport(item.id)}
                      >
                        <Download size={13} /> {exporting === item.id ? "打包中…" : "立即导出"}
                      </button>
                    </div>
                  ))}
                </div>

                {exportStatus && (
                  <div className="project-card" style={{ borderColor: exportStatus.ok ? "rgba(52,211,153,.4)" : "rgba(251,113,133,.4)" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 650 }}>
                        <CheckCircle2 size={16} style={{ color: exportStatus.ok ? "var(--emerald)" : "var(--rose)" }} />
                        {exportStatus.target} {exportStatus.ok ? "导出成功" : "导出存在拦截项"}
                        {exportStatus.archiveBytes ? ` · ${(exportStatus.archiveBytes / 1024).toFixed(1)} KiB` : ""}
                      </span>
                      {exportStatus.outputPath && (
                        <button type="button" className="btn" onClick={() => void bridge.revealInFolder(exportStatus.outputPath!)}>
                          <FolderOpen size={13} /> 打开产物位置
                        </button>
                      )}
                    </div>
                    {exportStatus.outputPath && (
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontFamily: "monospace" }}>
                        {exportStatus.outputPath}
                      </div>
                    )}
                    {(exportStatus.warnings ?? []).map((w, i) => (
                      <div key={i} style={{ fontSize: 12, color: "var(--amber)" }}>⚠ {w}</div>
                    ))}
                    {(exportStatus.errors ?? []).map((e, i) => (
                      <div key={i} style={{ fontSize: 12, color: "var(--rose)" }}>✕ {e}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
