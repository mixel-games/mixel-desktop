import React, { useState } from "react";
import { RefreshCw, ShieldCheck, Sparkles, UserCheck } from "lucide-react";

export interface OpenCoreToyRecipe {
  version: 2;
  body: "human" | "orbbot";
  headKind?: string;
  headFinish?: string;
  skinColor: string;
  hairKind: string;
  hairColor: string;
  hairTipColor?: string;
  eyeColor: string;
  expression: "happy" | "cool" | "excited" | "surprised";
  headwear: string;
  headwearColor: string;
  headwearAccent?: string;
  faceAccessory?: string;
  topKind: string;
  shirtPattern: string;
  topPrimary: string;
  topSecondary: string;
  topAccent: string;
  bottomColor: string;
  shoePrimary: string;
  shoeAccent: string;
  backKind: "none";
  backColor: string;
  petKind: "none";
  petColor: string;
  trailKind: "none";
  auraKind: "none";
}

const FREE_STARTER_PRESETS: Array<{ id: string; label: string; badge: string; recipe: OpenCoreToyRecipe }> = [
  {
    id: "starter-mint",
    label: "默认街头 · Wolf",
    badge: "免费素体",
    recipe: {
      version: 2,
      body: "human",
      headKind: "default",
      skinColor: "#f0c7a4",
      hairKind: "wolf-cut",
      hairColor: "#141720",
      hairTipColor: "#22d3ee",
      eyeColor: "#38bdf8",
      expression: "happy",
      headwear: "cyber-goggles",
      headwearColor: "#181d29",
      headwearAccent: "#22d3ee",
      faceAccessory: "none",
      topKind: "street-harness",
      shirtPattern: "zip-fleece",
      topPrimary: "#2b303c",
      topSecondary: "#141822",
      topAccent: "#22d3ee",
      bottomColor: "#141820",
      shoePrimary: "#f8fafc",
      shoeAccent: "#22d3ee",
      backKind: "none",
      backColor: "#22d3ee",
      petKind: "none",
      petColor: "#ffffff",
      trailKind: "none",
      auraKind: "none",
    },
  },
  {
    id: "cyber-neko",
    label: "赛博猫耳 · Neko",
    badge: "方向 A+",
    recipe: {
      version: 2,
      body: "human",
      headKind: "cyber-neko",
      headFinish: "matte",
      skinColor: "#f5cdb0",
      hairKind: "none",
      hairColor: "#141720",
      hairTipColor: "#f43f5e",
      eyeColor: "#22d3ee",
      expression: "happy",
      headwear: "none",
      headwearColor: "#181d29",
      faceAccessory: "none",
      topKind: "street-harness",
      shirtPattern: "cyber-stripe",
      topPrimary: "#1f2433",
      topSecondary: "#111520",
      topAccent: "#f43f5e",
      bottomColor: "#141822",
      shoePrimary: "#f8fafc",
      shoeAccent: "#f43f5e",
      backKind: "none",
      backColor: "#f43f5e",
      petKind: "none",
      petColor: "#ffffff",
      trailKind: "none",
      auraKind: "none",
    },
  },
  {
    id: "frost-axolotl",
    label: "霜白六角恐龙",
    badge: "盲盒原型",
    recipe: {
      version: 2,
      body: "human",
      headKind: "frost-axolotl",
      headFinish: "matte",
      skinColor: "#f1f5f9",
      hairKind: "none",
      hairColor: "#f1f5f9",
      eyeColor: "#38f2dc",
      expression: "cool",
      headwear: "none",
      headwearColor: "#f1f5f9",
      faceAccessory: "none",
      topKind: "street-harness",
      shirtPattern: "zip-fleece",
      topPrimary: "#475569",
      topSecondary: "#1e293b",
      topAccent: "#38f2dc",
      bottomColor: "#141822",
      shoePrimary: "#f8fafc",
      shoeAccent: "#7dd3fc",
      backKind: "none",
      backColor: "#38f2dc",
      petKind: "none",
      petColor: "#ffffff",
      trailKind: "none",
      auraKind: "none",
    },
  },
  {
    id: "obsidian-shark",
    label: "黑曜街鲨 · Shark",
    badge: "盲盒原型",
    recipe: {
      version: 2,
      body: "human",
      headKind: "shark-rook",
      headFinish: "matte",
      skinColor: "#141824",
      hairKind: "none",
      hairColor: "#141824",
      eyeColor: "#ff8c1a",
      expression: "cool",
      headwear: "none",
      headwearColor: "#141824",
      faceAccessory: "none",
      topKind: "tech-bomber",
      shirtPattern: "cyber-stripe",
      topPrimary: "#181c26",
      topSecondary: "#f97316",
      topAccent: "#ff8c1a",
      bottomColor: "#141822",
      shoePrimary: "#f8fafc",
      shoeAccent: "#ff8c1a",
      backKind: "none",
      backColor: "#ff8c1a",
      petKind: "none",
      petColor: "#ffffff",
      trailKind: "none",
      auraKind: "none",
    },
  },
];

const EXPRESSIONS: Array<{ id: OpenCoreToyRecipe["expression"]; label: string }> = [
  { id: "happy", label: "开心" },
  { id: "cool", label: "酷拽" },
  { id: "excited", label: "兴奋" },
  { id: "surprised", label: "惊讶" },
];

const ACTIONS = [
  { id: "idle", label: "待机" },
  { id: "walk", label: "行走" },
  { id: "run", label: "奔跑" },
  { id: "jump", label: "跳跃" },
  { id: "carry", label: "扛物" },
  { id: "swing", label: "挥击" },
  { id: "celebrate", label: "庆祝" },
] as const;

const TOP_SWATCHES = ["#2b303c", "#1d4ed8", "#be123c", "#0f766e", "#6d28d9", "#d97706"];
const ACCENT_SWATCHES = ["#d8ff3e", "#22d3ee", "#f43f5e", "#ff8c1a", "#a78bfa", "#34d399"];

interface AvatarInspectorPanelProps {
  onDispatchAvatarSync: (recipe: OpenCoreToyRecipe, creatorName: string) => void;
  onDispatchAvatarAction: (action: string) => void;
  lastEventLabel: string | null;
}

export function AvatarInspectorPanel({
  onDispatchAvatarSync,
  onDispatchAvatarAction,
  lastEventLabel,
}: AvatarInspectorPanelProps) {
  const [presetId, setPresetId] = useState(FREE_STARTER_PRESETS[0]!.id);
  const [recipe, setRecipe] = useState<OpenCoreToyRecipe>(FREE_STARTER_PRESETS[0]!.recipe);

  function applyRecipe(next: OpenCoreToyRecipe, label = "Local Creator") {
    setRecipe(next);
    onDispatchAvatarSync(next, label);
  }

  function pickPreset(item: (typeof FREE_STARTER_PRESETS)[number]) {
    setPresetId(item.id);
    applyRecipe(item.recipe, item.label);
  }

  function randomizeGuest() {
    const base = FREE_STARTER_PRESETS[Math.floor(Math.random() * FREE_STARTER_PRESETS.length)]!;
    const topPrimary = TOP_SWATCHES[Math.floor(Math.random() * TOP_SWATCHES.length)]!;
    const topAccent = ACCENT_SWATCHES[Math.floor(Math.random() * ACCENT_SWATCHES.length)]!;
    const expr = EXPRESSIONS[Math.floor(Math.random() * EXPRESSIONS.length)]!.id;
    setPresetId("random-guest");
    applyRecipe(
      { ...base.recipe, topPrimary, topAccent, shoeAccent: topAccent, eyeColor: topAccent, expression: expr },
      `Guest-${Math.random().toString(36).slice(2, 6)}`,
    );
  }

  return (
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
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <UserCheck size={14} style={{ color: "var(--accent)" }} /> 潮玩形象调试器
        </strong>
        <button type="button" className="btn" style={{ height: 26, fontSize: 11.5 }} onClick={randomizeGuest}>
          <RefreshCw size={11} /> 随机游客
        </button>
      </div>

      <div
        style={{
          padding: "8px 10px",
          borderRadius: 9,
          background: "rgba(52, 211, 153, 0.08)",
          border: "1px solid rgba(52, 211, 153, 0.22)",
          fontSize: 11.5,
          color: "var(--text-secondary)",
          lineHeight: 1.45,
          display: "flex",
          gap: 7,
        }}
      >
        <ShieldCheck size={14} style={{ color: "var(--emerald)", flexShrink: 0, marginTop: 1 }} />
        <span>
          Open Core 免费素体测试（`playlab-host` → `mixel-avatar-sync`）。正式付费 3D 装扮仅由 Mixel 服务端权威签发。
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-muted)" }}>方向 A+ 示范素体</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          {FREE_STARTER_PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tuning-row"
              style={{
                cursor: "pointer",
                textAlign: "left",
                padding: "8px 10px",
                gap: 4,
                borderColor: presetId === item.id ? "rgba(216,255,62,0.55)" : undefined,
              }}
              onClick={() => pickPreset(item)}
            >
              <span style={{ fontSize: 12, fontWeight: 650, color: "var(--text-primary)" }}>{item.label}</span>
              <span style={{ fontSize: 10.5, color: item.recipe.topAccent }}>{item.badge}</span>
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-muted)" }}>表情状态（Expression）</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {EXPRESSIONS.map((e) => (
            <button
              key={e.id}
              type="button"
              className={`chip-btn`}
              style={{
                height: 27,
                fontSize: 11.5,
                borderColor: recipe.expression === e.id ? "var(--accent)" : undefined,
                color: recipe.expression === e.id ? "var(--accent)" : undefined,
              }}
              onClick={() => applyRecipe({ ...recipe, expression: e.id })}
            >
              {e.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-muted)" }}>7 状态动作触发（Animation）</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {ACTIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              className="chip-btn"
              style={{ height: 27, fontSize: 11.5 }}
              onClick={() => onDispatchAvatarAction(a.id)}
            >
              <Sparkles size={11} /> {a.label}
            </button>
          ))}
        </div>
      </div>

      <div className="tuning-row">
        <div style={{ fontSize: 12, fontWeight: 600 }}>服装主色 / 霓虹撞色</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {TOP_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              title={`主色 ${hex}`}
              onClick={() => applyRecipe({ ...recipe, topPrimary: hex })}
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                border: recipe.topPrimary === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,.2)",
                background: hex,
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
          {ACCENT_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              title={`霓虹色 ${hex}`}
              onClick={() => applyRecipe({ ...recipe, topAccent: hex, shoeAccent: hex, eyeColor: hex })}
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                border: recipe.topAccent === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,.2)",
                background: hex,
              }}
            />
          ))}
        </div>
      </div>

      {lastEventLabel && (
        <div style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "monospace" }}>
          已派发：{lastEventLabel}
        </div>
      )}
    </div>
  );
}
