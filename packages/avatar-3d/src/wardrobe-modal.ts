import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createAvatarAnimator } from "./animator";
import { buildToyAvatarRig } from "./builder";
import { installMixelGameContextMenuGuard } from "./camera-rig";
import { createDisposalBag, disposeBag } from "./materials";
import {
  AVATAR_BUNDLE_CATALOG,
  HERO_WOLF_CYBER_RECIPE,
  STARTER_MINT_RECIPE,
} from "./presets";
import type {
  AvatarActionState,
  AvatarAuraKind,
  AvatarBackKind,
  AvatarExpression,
  AvatarFaceAccessoryKind,
  AvatarFinishKind,
  AvatarHairKind,
  AvatarHeadKind,
  AvatarHeadwearKind,
  AvatarPetKind,
  AvatarShirtPattern,
  AvatarTopKind,
  ToyAvatarInstance,
  ToyAvatarRecipe,
} from "./types";

type WardrobeTab = "bundles" | "head" | "hair" | "outfit" | "back";

const WARDROBE_STYLE_ID = "mixel-wardrobe-v5-styles";

function injectWardrobeStyles(): void {
  if (typeof document === "undefined") return;
  installMixelGameContextMenuGuard();
  if (document.getElementById(WARDROBE_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = WARDROBE_STYLE_ID;
  style.textContent = `
    .mw-overlay {
      position: fixed;
      inset: 0;
      z-index: 120;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: radial-gradient(circle at 30% 25%, rgba(15, 23, 42, 0.84), rgba(6, 10, 20, 0.94));
      backdrop-filter: blur(12px);
      font-family: "Fredoka", "Nunito", "PingFang SC", "Segoe UI", sans-serif;
      color: #f8fafc;
    }
    .mw-overlay.hidden { display: none; }
    .mw-shell {
      width: min(1040px, 96vw);
      height: min(670px, 90vh);
      display: grid;
      grid-template-columns: minmax(300px, 42%) 1fr;
      background: linear-gradient(155deg, #101726 0%, #0b1120 100%);
      border: 2.5px solid rgba(56, 189, 248, 0.45);
      border-radius: 22px;
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      overflow: hidden;
    }
    @media (max-width: 820px) {
      .mw-shell { grid-template-columns: 1fr; grid-template-rows: 260px 1fr; height: 92vh; }
    }
    .mw-stage-col {
      position: relative;
      display: flex;
      flex-direction: column;
      background: radial-gradient(circle at 50% 42%, #1d2b45 0%, #0d1424 68%, #070b14 100%);
      border-right: 1.5px solid rgba(148, 163, 184, 0.16);
    }
    .mw-stage-head {
      position: absolute;
      top: 14px;
      left: 16px;
      right: 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      z-index: 3;
      pointer-events: none;
    }
    .mw-brand {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.78);
      border: 1px solid rgba(34, 211, 238, 0.45);
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.04em;
      color: #67e8f9;
    }
    .mw-drag-hint {
      font-size: 11px;
      color: rgba(203, 213, 225, 0.76);
      background: rgba(15, 23, 42, 0.65);
      padding: 4px 10px;
      border-radius: 999px;
    }
    .mw-canvas-wrap {
      flex: 1;
      position: relative;
      cursor: grab;
      touch-action: none;
      overflow: hidden;
    }
    .mw-canvas-wrap:active { cursor: grabbing; }
    .mw-pose-bar {
      position: absolute;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 8px;
      z-index: 3;
    }
    .mw-pose-btn {
      border: 1.5px solid rgba(148, 163, 184, 0.35);
      background: rgba(15, 23, 42, 0.8);
      color: #e2e8f0;
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.12s, border-color 0.12s, background 0.12s;
    }
    .mw-pose-btn.active {
      border-color: #22d3ee;
      background: rgba(34, 211, 238, 0.22);
      color: #ffffff;
    }
    .mw-editor-col {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .mw-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px 10px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.14);
    }
    .mw-title {
      margin: 0;
      font-size: 18px;
      font-weight: 900;
      letter-spacing: 0.02em;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .mw-close {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      border: 1.5px solid rgba(148, 163, 184, 0.28);
      background: rgba(30, 41, 59, 0.72);
      color: #e2e8f0;
      font-size: 16px;
      font-weight: 800;
      cursor: pointer;
    }
    .mw-close:hover { background: rgba(239, 68, 68, 0.28); border-color: #f87171; }
    .mw-tabs {
      display: flex;
      gap: 6px;
      padding: 10px 18px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.12);
      overflow-x: auto;
    }
    .mw-tab {
      flex: 0 0 auto;
      border: 1.5px solid rgba(148, 163, 184, 0.22);
      background: rgba(30, 41, 59, 0.56);
      color: #cbd5e1;
      border-radius: 12px;
      padding: 7px 13px;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      transition: all 0.12s;
    }
    .mw-tab.active {
      background: linear-gradient(135deg, #06b6d4, #6366f1);
      border-color: rgba(255, 255, 255, 0.55);
      color: #ffffff;
      box-shadow: 0 4px 16px rgba(6, 182, 212, 0.32);
    }
    .mw-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .mw-section-label {
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #94a3b8;
      margin-bottom: 8px;
    }
    .mw-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(126px, 1fr));
      gap: 9px;
    }
    .mw-card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      padding: 10px 12px;
      border-radius: 13px;
      border: 1.5px solid rgba(148, 163, 184, 0.22);
      background: rgba(30, 41, 59, 0.58);
      color: #f1f5f9;
      cursor: pointer;
      text-align: left;
      transition: transform 0.12s, border-color 0.12s, background 0.12s;
    }
    .mw-card:hover { transform: translateY(-1px); border-color: rgba(56, 189, 248, 0.6); }
    .mw-card.active {
      border-color: #22d3ee;
      background: linear-gradient(145deg, rgba(6, 182, 212, 0.26), rgba(99, 102, 241, 0.22));
      box-shadow: 0 0 0 1px rgba(34, 211, 238, 0.45), 0 6px 18px rgba(6, 182, 212, 0.2);
    }
    .mw-card-name { font-size: 13px; font-weight: 800; }
    .mw-card-tag {
      font-size: 10.5px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.65);
      color: #67e8f9;
    }
    .mw-swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .mw-swatch {
      width: 30px;
      height: 30px;
      border-radius: 10px;
      border: 2.5px solid rgba(255, 255, 255, 0.22);
      cursor: pointer;
      transition: transform 0.12s, border-color 0.12s;
    }
    .mw-swatch:hover { transform: scale(1.1); }
    .mw-swatch.active {
      border-color: #ffffff;
      box-shadow: 0 0 0 2px #22d3ee;
      transform: scale(1.12);
    }
    .mw-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 13px 20px;
      border-top: 1px solid rgba(148, 163, 184, 0.14);
      background: rgba(10, 15, 28, 0.88);
    }
    .mw-footer-left { display: flex; gap: 8px; }
    .mw-btn-sec {
      border: 1.5px solid rgba(148, 163, 184, 0.3);
      background: rgba(30, 41, 59, 0.72);
      color: #e2e8f0;
      border-radius: 12px;
      padding: 9px 14px;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
    }
    .mw-btn-sec:hover { border-color: #38bdf8; }
    .mw-btn-primary {
      border: 2px solid #a5f3fc;
      background: linear-gradient(135deg, #22c55e, #06b6d4);
      color: #052e16;
      border-radius: 13px;
      padding: 10px 22px;
      font-size: 14px;
      font-weight: 900;
      cursor: pointer;
      box-shadow: 0 6px 22px rgba(34, 211, 238, 0.35);
    }
    .mw-btn-primary:hover { filter: brightness(1.08); transform: translateY(-1px); }
  `;
  document.head.appendChild(style);
}

function buildLocalPreviewAvatar(recipe: ToyAvatarRecipe): ToyAvatarInstance {
  const bag = createDisposalBag();
  const { rig, sockets, face } = buildToyAvatarRig(bag, recipe);
  const animator = createAvatarAnimator(rig, face, recipe.expression);
  return {
    root: rig.root,
    sockets,
    rig,
    recipe,
    setAction: animator.setAction,
    getAction: animator.getAction,
    setExpression: animator.setExpression,
    setLookTarget: animator.setLookTarget,
    update: animator.update,
    dispose() {
      rig.root.removeFromParent();
      disposeBag(bag);
    },
  };
}

export interface AvatarWardrobeOptions {
  initialRecipe: ToyAvatarRecipe;
  onApply: (recipe: ToyAvatarRecipe) => void;
  onClose?: () => void;
}

export interface AvatarWardrobeController {
  open(currentRecipe?: ToyAvatarRecipe): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

const HEAD_OPTIONS: Array<{ id: AvatarHeadKind; label: string; tag: string }> = [
  { id: "default", label: "潮酷人形头", tag: "✨ 精雕少年" },
  { id: "cyber-neko", label: "赛博猫耳酷妹", tag: "✨ 精雕酷妹" },
  { id: "frost-axolotl", label: "霜白极简角兽", tag: "✨ 精雕盲盒" },
  { id: "shark-rook", label: "黑曜战术黑鲨", tag: "✨ 精雕机能" },
  { id: "frog-moss", label: "电光毒箭蛙", tag: "✨ 植绒精雕" },
  { id: "cube-holo", label: "全息珠光方糖", tag: "彩虹釉面" },
  { id: "tv-pixel", label: "复古像素电视", tag: "金属发光" },
  { id: "crystal-prism", label: "幻紫棱镜晶头", tag: "珠光幻彩" },
];

const FINISH_OPTIONS: Array<{ id: AvatarFinishKind; label: string }> = [
  { id: "matte", label: "哑光植绒" },
  { id: "holo", label: "全息彩虹" },
  { id: "pearl", label: "珠光幻彩" },
  { id: "chrome", label: "液态镀铬" },
  { id: "neon", label: "电玩霓虹" },
];

const EXPR_OPTIONS: Array<{ id: AvatarExpression; label: string }> = [
  { id: "happy", label: "自信酷笑" },
  { id: "cool", label: "墨镜高冷" },
  { id: "excited", label: "热血狂喜" },
  { id: "surprised", label: "呆萌挑眉" },
];

const HAIR_OPTIONS: Array<{ id: AvatarHairKind; label: string; tag: string }> = [
  { id: "wolf-cut", label: "凌乱狼尾碎发", tag: "全站销冠" },
  { id: "spiky", label: "动漫尖刺短发", tag: "热血街潮" },
  { id: "bob", label: "层次波波头", tag: "冷酷修饰" },
  { id: "short-sweep", label: "清爽侧分", tag: "百搭基础" },
  { id: "none", label: "无发型", tag: "盲盒专用" },
];

const HEADWEAR_OPTIONS: Array<{ id: AvatarHeadwearKind; label: string; tag: string }> = [
  { id: "cyber-goggles", label: "赛博护目镜", tag: "机能主打" },
  { id: "galaxy-crown", label: "悬浮银河王冠", tag: "传说发光" },
  { id: "crown", label: "24K 黄金王冠", tag: "大亨荣耀" },
  { id: "fox-hood", label: "冰晶雪狐兜帽", tag: "毛绒潮玩" },
  { id: "beanie", label: "针织街头冷帽", tag: "经典复古" },
  { id: "none", label: "不戴头饰", tag: "清爽" },
];

const FACE_ACC_OPTIONS: Array<{ id: AvatarFaceAccessoryKind; label: string; tag: string }> = [
  { id: "none", label: "无脸饰", tag: "默认" },
  { id: "cyber-mask", label: "赛博呼吸面罩", tag: "暗黑高阶" },
  { id: "shades", label: "潮牌黑墨镜", tag: "街潮" },
  { id: "visor", label: "电光透明眼罩", tag: "科幻" },
];

const TOP_OPTIONS: Array<{ id: AvatarTopKind; label: string; tag: string }> = [
  { id: "street-harness", label: "机能背带卫衣", tag: "哑光抓绒" },
  { id: "galaxy-armor", label: "银河星云战甲", tag: "传说发光" },
  { id: "tech-bomber", label: "Y2K 机能夹克", tag: "硬朗撞色" },
  { id: "hoodie", label: "经典连帽卫衣", tag: "街头基础" },
  { id: "plush-parka", label: "暖绒围巾棉服", tag: "软萌" },
  { id: "mech-vest", label: "钛合金机甲背心", tag: "硬核" },
];

const PATTERN_OPTIONS: Array<{ id: AvatarShirtPattern; label: string; tag: string }> = [
  { id: "zip-fleece", label: "洗水抓绒拉链", tag: "L1 贴图" },
  { id: "galaxy-nebula", label: "璀璨银河星云", tag: "L1 炫彩" },
  { id: "cyber-stripe", label: "赛博撞色条纹", tag: "L1 机能" },
  { id: "street-grid", label: "街头网格暗纹", tag: "L1 潮流" },
  { id: "solid", label: "纯色极简", tag: "基础" },
];

const BACK_OPTIONS: Array<{ id: AvatarBackKind; label: string; tag: string }> = [
  { id: "cyan-mini-wings", label: "电光青晶小翼", tag: "潮酷百搭" },
  { id: "galaxy-wings", label: "银河紫晶大翼", tag: "✨ 精雕晶翼" },
  { id: "greatblade", label: "暗红浮空光刃", tag: "✨ 精雕光刃" },
  { id: "jetpack", label: "青翼推进背包", tag: "✨ 精雕机甲" },
  { id: "crystal-wings", label: "极冰星屑羽翼", tag: "透明发光" },
  { id: "none", label: "无背饰", tag: "简约" },
];

const PET_OPTIONS: Array<{ id: AvatarPetKind; label: string; tag: string }> = [
  { id: "none", label: "无肩宠", tag: "默认" },
  { id: "flame-fox", label: "炽焰灵狐", tag: "✨ 精雕肩宠" },
  { id: "cloud-ghost", label: "星云小幽灵", tag: "✨ 精雕肩宠" },
  { id: "mini-orb", label: "赛博浮空球", tag: "科幻伴侣" },
];

const AURA_OPTIONS: Array<{ id: AvatarAuraKind; label: string; tag: string }> = [
  { id: "neon-lime-cyan", label: "霓虹青绿双色砖环", tag: "方案 A 主打" },
  { id: "cyan-ring", label: "电光松石青砖环", tag: "清透" },
  { id: "violet-pulse", label: "银河紫青脉冲环", tag: "高奢" },
  { id: "gold-jackpot", label: "24K 爆奖流金环", tag: "大亨" },
  { id: "none", label: "无光环", tag: "纯净" },
];

const SKIN_SWATCHES = ["#f0c7a4", "#f8dcc6", "#d69a70", "#9c6644", "#f1f5f9", "#141824", "#3f7d28", "#a855f7"];
const HAIR_SWATCHES = ["#141720", "#e2e8f0", "#3b2314", "#1d4ed8", "#9333ea", "#dc2626", "#059669"];
const ACCENT_SWATCHES = ["#22d3ee", "#a855f7", "#f97316", "#84ff2e", "#f43f5e", "#facc15", "#f8fafc"];
const OUTFIT_SWATCHES = ["#2b303c", "#141824", "#475569", "#1e1040", "#1e3a8a", "#991b1b", "#0f766e", "#f1f5f9"];

/**
 * Reusable Interactive 3D Roblox-Style Modular Avatar Wardrobe Modal (`@mixel/avatar-3d`).
 * Zero GPU overhead when closed; spins up an isolated studio PBR preview stage while open.
 */
export function createAvatarWardrobeModal(options: AvatarWardrobeOptions): AvatarWardrobeController {
  injectWardrobeStyles();

  let draft: ToyAvatarRecipe = { ...HERO_WOLF_CYBER_RECIPE, ...options.initialRecipe };
  let openState = false;
  let activeTab: WardrobeTab = "bundles";
  let previewAction: AvatarActionState = "idle";

  const overlay = document.createElement("div");
  overlay.className = "mw-overlay hidden";
  overlay.innerHTML = `
    <div class="mw-shell" role="dialog" aria-modal="true" aria-label="Mixel 3D 虚拟形象换装台">
      <div class="mw-stage-col">
        <div class="mw-stage-head">
          <span class="mw-brand">✨ MIXEL 潮玩捏脸工坊</span>
          <span class="mw-drag-hint">拖拽旋转 360°</span>
        </div>
        <div class="mw-canvas-wrap"></div>
        <div class="mw-pose-bar">
          <button class="mw-pose-btn active" data-pose="idle" type="button">站姿</button>
          <button class="mw-pose-btn" data-pose="run" type="button">奔跑</button>
          <button class="mw-pose-btn" data-pose="celebrate" type="button">欢呼</button>
        </div>
      </div>
      <div class="mw-editor-col">
        <div class="mw-header">
          <h2 class="mw-title">👕 模块化虚拟形象换装台</h2>
          <button class="mw-close" type="button" aria-label="关闭">✕</button>
        </div>
        <div class="mw-tabs">
          <button class="mw-tab active" data-tab="bundles" type="button">⭐ 套装</button>
          <button class="mw-tab" data-tab="head" type="button">🎭 头部与脸</button>
          <button class="mw-tab" data-tab="hair" type="button">🕶️ 发型与饰品</button>
          <button class="mw-tab" data-tab="outfit" type="button">🧥 服装涂装</button>
          <button class="mw-tab" data-tab="back" type="button">🪽 背饰与光环</button>
        </div>
        <div class="mw-body"></div>
        <div class="mw-footer">
          <div class="mw-footer-left">
            <button class="mw-btn-sec" data-act="random" type="button">🎲 随机混搭</button>
            <button class="mw-btn-sec" data-act="reset" type="button">↺ 默认主角</button>
          </div>
          <button class="mw-btn-primary" data-act="apply" type="button">✓ 确认穿戴</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const canvasWrap = overlay.querySelector(".mw-canvas-wrap") as HTMLElement;
  const bodyEl = overlay.querySelector(".mw-body") as HTMLElement;
  const closeBtn = overlay.querySelector(".mw-close") as HTMLButtonElement;
  const tabBtns = Array.from(overlay.querySelectorAll<HTMLButtonElement>(".mw-tab"));
  const poseBtns = Array.from(overlay.querySelectorAll<HTMLButtonElement>(".mw-pose-btn"));

  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let envTarget: THREE.WebGLRenderTarget | null = null;
  let previewAvatar: ToyAvatarInstance | null = null;
  let rafId = 0;
  let lastTs = 0;
  let yaw = 0.25;
  let dragging = false;
  let dragX = 0;

  const rebuildPreviewMesh = () => {
    if (!scene) return;
    if (previewAvatar) {
      previewAvatar.dispose();
      previewAvatar = null;
    }
    previewAvatar = buildLocalPreviewAvatar(draft);
    previewAvatar.setAction(previewAction);
    previewAvatar.root.position.y = 0.18;
    previewAvatar.root.rotation.y = yaw;
    scene.add(previewAvatar.root);
  };

  const stopPreviewLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (previewAvatar) {
      previewAvatar.dispose();
      previewAvatar = null;
    }
    if (envTarget) {
      envTarget.dispose();
      envTarget = null;
    }
    if (renderer) {
      renderer.dispose();
      renderer.domElement.remove();
      renderer = null;
    }
    scene = null;
    camera = null;
  };

  const startPreviewLoop = () => {
    stopPreviewLoop();
    const w = Math.max(260, canvasWrap.clientWidth || 380);
    const h = Math.max(260, canvasWrap.clientHeight || 520);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    canvasWrap.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 1.22, 4.18);
    camera.lookAt(0, 0.96, 0);

    // Designer-toy studio 3-point lighting (warm key + electric-cyan rim + neon-violet back-fill!)
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x1e1b4b, 0.88));
    const key = new THREE.DirectionalLight(0xfff7ed, 1.55);
    key.position.set(2.4, 4.2, 3.5);
    scene.add(key);
    const cyanRim = new THREE.DirectionalLight(0x22d3ee, 1.15);
    cyanRim.position.set(-3.2, 2.2, -2.2);
    scene.add(cyanRim);
    const violetRim = new THREE.DirectionalLight(0xa855f7, 0.9);
    violetRim.position.set(3.0, 1.8, -2.5);
    scene.add(violetRim);

    // Sleek glowing studio showcase turntable pedestal (cleanly framed above bottom pose buttons!)
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.12, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.55, clearcoat: 0.8 }),
    );
    pad.position.y = 0.12;
    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.025, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.185;
    scene.add(pad, padRing);

    rebuildPreviewMesh();
    lastTs = performance.now();

    const tick = (now: number) => {
      if (!openState || !renderer || !scene || !camera) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (!dragging) yaw += dt * 0.35;
      if (previewAvatar) {
        previewAvatar.root.rotation.y = yaw;
        previewAvatar.update(dt, previewAction === "run" ? 1.0 : 0);
      }
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  };

  const makeCardSection = <T extends string>(
    label: string,
    items: Array<{ id: T; label: string; tag?: string }>,
    current: T | undefined,
    onPick: (val: T) => void,
  ): HTMLElement => {
    const sec = document.createElement("div");
    const lbl = document.createElement("div");
    lbl.className = "mw-section-label";
    lbl.textContent = label;
    const grid = document.createElement("div");
    grid.className = "mw-grid";
    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mw-card${current === item.id ? " active" : ""}`;
      btn.innerHTML = `<span class="mw-card-name">${item.label}</span>${item.tag ? `<span class="mw-card-tag">${item.tag}</span>` : ""}`;
      btn.addEventListener("click", () => {
        onPick(item.id);
        if (activeTab === "bundles" || activeTab === "head" || activeTab === "hair") {
          yaw = 0.22;
        } else if (activeTab === "back") {
          yaw = Math.PI - 0.32;
        }
        rebuildPreviewMesh();
        renderTabBody();
      });
      grid.appendChild(btn);
    }
    sec.append(lbl, grid);
    return sec;
  };

  const makeSwatchSection = (
    label: string,
    colors: string[],
    current: string | undefined,
    onPick: (hex: string) => void,
  ): HTMLElement => {
    const sec = document.createElement("div");
    const lbl = document.createElement("div");
    lbl.className = "mw-section-label";
    lbl.textContent = label;
    const row = document.createElement("div");
    row.className = "mw-swatches";
    for (const hex of colors) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mw-swatch${current?.toLowerCase() === hex.toLowerCase() ? " active" : ""}`;
      btn.style.background = hex;
      btn.title = hex;
      btn.addEventListener("click", () => {
        onPick(hex);
        rebuildPreviewMesh();
        renderTabBody();
      });
      row.appendChild(btn);
    }
    sec.append(lbl, row);
    return sec;
  };

  const renderTabBody = () => {
    bodyEl.innerHTML = "";
    if (activeTab === "bundles") {
      bodyEl.appendChild(
        makeCardSection(
          "一键切换人气潮玩套装（支持切完后再细调每个部位）",
          AVATAR_BUNDLE_CATALOG.map((b) => ({ id: b.id, label: b.name, tag: b.tag })),
          undefined,
          (bundleId) => {
            const found = AVATAR_BUNDLE_CATALOG.find((b) => b.id === bundleId);
            if (found) draft = { ...found.recipe };
          },
        ),
      );
    } else if (activeTab === "head") {
      bodyEl.append(
        makeCardSection("头部部位（默认潮玩头 & 盲盒可拆头）", HEAD_OPTIONS, draft.headKind ?? "default", (v) => {
          draft = { ...draft, headKind: v, body: v === "tv-pixel" ? "orbbot" : "human" };
        }),
        makeCardSection("材质质感（支持哑光植绒 / 炫彩混搭）", FINISH_OPTIONS, draft.headFinish ?? "matte", (v) => {
          draft = { ...draft, headFinish: v };
        }),
        makeCardSection("面部表情妆容", EXPR_OPTIONS, draft.expression, (v) => {
          draft = { ...draft, expression: v };
        }),
        makeSwatchSection("肤色 / 头部涂装色", SKIN_SWATCHES, draft.skinColor, (hex) => {
          draft = { ...draft, skinColor: hex };
        }),
        makeSwatchSection("瞳色 / 发光眼色", ACCENT_SWATCHES, draft.eyeColor, (hex) => {
          draft = { ...draft, eyeColor: hex };
        }),
      );
    } else if (activeTab === "hair") {
      bodyEl.append(
        makeCardSection("发型槽位（HeadTopAttachment）", HAIR_OPTIONS, draft.hairKind, (v) => {
          draft = { ...draft, hairKind: v, headKind: "default", body: "human" };
        }),
        makeSwatchSection("发色", HAIR_SWATCHES, draft.hairColor, (hex) => {
          draft = { ...draft, hairColor: hex };
        }),
        makeSwatchSection("发梢挑染色", ACCENT_SWATCHES, draft.hairTipColor ?? draft.hairColor, (hex) => {
          draft = { ...draft, hairTipColor: hex };
        }),
        makeCardSection("头饰 / 帽饰槽位（可与碎发叠加）", HEADWEAR_OPTIONS, draft.headwear, (v) => {
          draft = { ...draft, headwear: v };
        }),
        makeCardSection("脸饰槽位（FaceFrontAttachment）", FACE_ACC_OPTIONS, draft.faceAccessory ?? "none", (v) => {
          draft = { ...draft, faceAccessory: v };
        }),
      );
    } else if (activeTab === "outfit") {
      bodyEl.append(
        makeCardSection("L2 3D 立体上装件", TOP_OPTIONS, draft.topKind, (v) => {
          draft = { ...draft, topKind: v };
        }),
        makeCardSection("L1 2D UV 经典服饰涂装（0 面数增量）", PATTERN_OPTIONS, draft.shirtPattern ?? "zip-fleece", (v) => {
          draft = { ...draft, shirtPattern: v };
        }),
        makeSwatchSection("上装主色", OUTFIT_SWATCHES, draft.topPrimary, (hex) => {
          draft = { ...draft, topPrimary: hex };
        }),
        makeSwatchSection("霓虹点缀 & 潮鞋高光色", ACCENT_SWATCHES, draft.shoeAccent, (hex) => {
          draft = { ...draft, topAccent: hex, shoeAccent: hex, headwearAccent: hex };
        }),
        makeSwatchSection("下装工装裤色", OUTFIT_SWATCHES, draft.bottomColor, (hex) => {
          draft = { ...draft, bottomColor: hex };
        }),
      );
    } else {
      bodyEl.append(
        makeCardSection("背饰槽位（BackAttachment）", BACK_OPTIONS, draft.backKind, (v) => {
          draft = { ...draft, backKind: v };
        }),
        makeSwatchSection("背饰晶体发光色", ACCENT_SWATCHES, draft.backColor, (hex) => {
          draft = { ...draft, backColor: hex, backGlow: hex };
        }),
        makeCardSection("趴肩萌宠槽位（ShoulderPet）", PET_OPTIONS, draft.petKind, (v) => {
          draft = { ...draft, petKind: v };
        }),
        makeCardSection("方案 A 分段发光积木脚环（FootAura）", AURA_OPTIONS, draft.auraKind ?? "neon-lime-cyan", (v) => {
          draft = { ...draft, auraKind: v };
        }),
      );
    }
  };

  // Interactions
  canvasWrap.addEventListener("pointerdown", (e) => {
    dragging = true;
    dragX = e.clientX;
    canvasWrap.setPointerCapture(e.pointerId);
  });
  canvasWrap.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    yaw += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
  });
  const endDrag = () => {
    dragging = false;
  };
  canvasWrap.addEventListener("pointerup", endDrag);
  canvasWrap.addEventListener("pointercancel", endDrag);

  for (const btn of tabBtns) {
    btn.addEventListener("click", () => {
      activeTab = (btn.dataset.tab as WardrobeTab) || "bundles";
      if (activeTab === "back") yaw = Math.PI - 0.32;
      else if (activeTab === "head" || activeTab === "hair" || activeTab === "bundles") yaw = 0.22;
      for (const b of tabBtns) b.classList.toggle("active", b === btn);
      renderTabBody();
    });
  }
  for (const btn of poseBtns) {
    btn.addEventListener("click", () => {
      previewAction = (btn.dataset.pose as AvatarActionState) || "idle";
      for (const b of poseBtns) b.classList.toggle("active", b === btn);
      previewAvatar?.setAction(previewAction);
    });
  }

  const close = () => {
    if (!openState) return;
    openState = false;
    overlay.classList.add("hidden");
    stopPreviewLoop();
    options.onClose?.();
  };

  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  overlay.querySelector('[data-act="reset"]')?.addEventListener("click", () => {
    draft = { ...HERO_WOLF_CYBER_RECIPE };
    rebuildPreviewMesh();
    renderTabBody();
  });
  overlay.querySelector('[data-act="random"]')?.addEventListener("click", () => {
    const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
    const head = pick(HEAD_OPTIONS).id;
    const accent = pick(ACCENT_SWATCHES);
    draft = {
      ...STARTER_MINT_RECIPE,
      headKind: head,
      headFinish: pick(FINISH_OPTIONS).id,
      body: head === "tv-pixel" ? "orbbot" : "human",
      skinColor: pick(SKIN_SWATCHES),
      hairKind: head === "default" ? pick(["wolf-cut", "spiky", "bob"] as AvatarHairKind[]) : "none",
      hairColor: pick(HAIR_SWATCHES),
      hairTipColor: accent,
      eyeColor: accent,
      expression: pick(EXPR_OPTIONS).id,
      headwear: head === "default" ? pick(HEADWEAR_OPTIONS).id : "none",
      headwearColor: "#181d29",
      headwearAccent: accent,
      faceAccessory: head === "default" ? pick(FACE_ACC_OPTIONS).id : "none",
      topKind: pick(TOP_OPTIONS).id,
      shirtPattern: pick(PATTERN_OPTIONS).id,
      topPrimary: pick(OUTFIT_SWATCHES),
      topSecondary: "#141822",
      topAccent: accent,
      bottomColor: pick(OUTFIT_SWATCHES),
      shoePrimary: "#f8fafc",
      shoeAccent: accent,
      backKind: pick(BACK_OPTIONS).id,
      backColor: accent,
      backGlow: accent,
      petKind: pick(PET_OPTIONS).id,
      petColor: accent,
      petGlow: accent,
      auraKind: pick(AURA_OPTIONS).id,
    };
    rebuildPreviewMesh();
    renderTabBody();
  });
  overlay.querySelector('[data-act="apply"]')?.addEventListener("click", () => {
    options.onApply({ ...draft });
    close();
  });

  return {
    open(currentRecipe?: ToyAvatarRecipe) {
      if (currentRecipe) draft = { ...currentRecipe };
      openState = true;
      overlay.classList.remove("hidden");
      renderTabBody();
      startPreviewLoop();
    },
    close,
    isOpen: () => openState,
    dispose() {
      close();
      overlay.remove();
    },
  };
}
