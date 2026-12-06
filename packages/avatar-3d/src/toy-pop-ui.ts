import { installMixelGameContextMenuGuard } from "./camera-rig";

/**
 * Mixel Unified Game UI System — "Mixel Toy Pop" Theme (`@mixel/avatar-3d`):
 *
 * Replaces flat dark Tailwind/SaaS web dialogs & cramped narrow sidebars across Mixel's vibrant 3D games
 * with tactile Roblox-tier Toy Pop game chrome:
 * - Thick cartoon ink outlines (`3.5px solid #0b0e14`) + physical extruded drop shadows
 * - Vibrant diagonal-striped modal headers + chunky glossy red close buttons (`✕`) + 3D DoF background blur
 * - Visual-first gradient feature banners & chunky jelly-candy press buttons (Lime / Sky / Coral / Gold)
 * - Compact big-icon square left rail tiles with bold outlined labels & alert badges
 * - Frameless giant outlined bottom-left counters
 */

export const MIXEL_TOY_POP_CSS = /* css */ `
:root {
  --mx-ink: #0b0e14;
  --mx-surface: #141926;
  --mx-surface-light: #fffdf5;
  --mx-outline: 3.5px solid #0b0e14;
  --mx-shadow-lg: 0 7px 0 #0b0e14, 0 16px 36px rgba(0, 0, 0, 0.45);
  --mx-shadow-md: 0 4px 0 #0b0e14, 0 8px 18px rgba(0, 0, 0, 0.34);
  --mx-shadow-sm: 0 3px 0 #0b0e14;
  --mx-text-stroke:
    -1.6px -1.6px 0 #0b0e14,
     1.6px -1.6px 0 #0b0e14,
    -1.6px  1.6px 0 #0b0e14,
     1.6px  1.6px 0 #0b0e14,
     0px    3px   0 #0b0e14;
  --mx-text-stroke-sm:
    -1.2px -1.2px 0 #0b0e14,
     1.2px -1.2px 0 #0b0e14,
    -1.2px  1.2px 0 #0b0e14,
     1.2px  1.2px 0 #0b0e14,
     0px    2px   0 #0b0e14;
}

/* ---- Big-Icon Left Cartoon Action Rail (Roblox Store/Index Style!) ---- */
.mx-icon-rail {
  position: fixed;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 9px;
  z-index: 24;
  pointer-events: auto;
}

.mx-icon-tile {
  position: relative;
  width: 66px;
  min-height: 64px;
  padding: 6px 4px 5px;
  border: 3px solid var(--mx-ink);
  border-radius: 15px;
  background: linear-gradient(180deg, #4ac8ff 0%, #1d7ff0 55%, #1258c4 100%);
  box-shadow: 0 4px 0 var(--mx-ink), inset 0 3px 0 rgba(255, 255, 255, 0.48);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  transition: transform 0.08s ease, filter 0.12s ease;
}

.mx-icon-tile::after {
  content: "";
  position: absolute;
  top: 4px;
  left: 8px;
  right: 8px;
  height: 12px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.38), rgba(255, 255, 255, 0));
  pointer-events: none;
}

.mx-icon-tile:hover {
  filter: brightness(1.08);
  transform: translateY(-2px) scale(1.03);
}

.mx-icon-tile:active {
  transform: translateY(3px) scale(0.98);
  box-shadow: 0 1px 0 var(--mx-ink);
}

.mx-icon-tile .mx-tile-ico {
  font-size: 24px;
  line-height: 1;
  filter: drop-shadow(0 2px 0 rgba(11, 14, 20, 0.8));
}

.mx-icon-tile .mx-tile-lbl {
  font-size: 11.5px;
  font-weight: 900;
  letter-spacing: 0.02em;
  text-shadow: var(--mx-text-stroke-sm);
  line-height: 1.05;
  white-space: nowrap;
}

.mx-tone-gold { background: linear-gradient(180deg, #ffe55c 0%, #f59e0b 58%, #d97706 100%); }
.mx-tone-pink { background: linear-gradient(180deg, #ff70b8 0%, #e11d74 58%, #be125c 100%); }
.mx-tone-sky { background: linear-gradient(180deg, #62d8ff 0%, #1b8ef2 58%, #1060c4 100%); }
.mx-tone-green { background: linear-gradient(180deg, #6eff7a 0%, #22c55e 58%, #15803d 100%); }
.mx-tone-purple { background: linear-gradient(180deg, #cf82ff 0%, #8b3cf7 58%, #6d28d9 100%); }
.mx-tone-slate { background: linear-gradient(180deg, #64748b 0%, #334155 58%, #1e293b 100%); }

.mx-tile-badge {
  position: absolute;
  top: -7px;
  right: -7px;
  min-width: 22px;
  height: 22px;
  padding: 0 5px;
  border-radius: 999px;
  background: linear-gradient(180deg, #ff5f6d, #dc2626);
  border: 2.5px solid var(--mx-ink);
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  display: grid;
  place-items: center;
  box-shadow: 0 2px 0 var(--mx-ink);
  text-shadow: 0 1px 0 var(--mx-ink);
}

.mx-rail-mini-row {
  display: flex;
  gap: 6px;
  width: 66px;
}

.mx-rail-mini {
  flex: 1;
  height: 32px;
  border: 2.5px solid var(--mx-ink);
  border-radius: 10px;
  background: linear-gradient(180deg, #475569, #1e293b);
  color: #ffffff;
  font-size: 13px;
  font-weight: 900;
  box-shadow: 0 3px 0 var(--mx-ink), inset 0 2px 0 rgba(255, 255, 255, 0.25);
  cursor: pointer;
  display: grid;
  place-items: center;
}

.mx-rail-mini:active {
  transform: translateY(2px);
  box-shadow: 0 1px 0 var(--mx-ink);
}

/* ---- Glossy Jelly-Candy Press Buttons (Buy / Equip / Claim / Play) ---- */
.mx-jelly-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 3px solid var(--mx-ink);
  border-radius: 14px;
  padding: 8px 16px;
  font-weight: 900;
  font-size: 14px;
  color: #ffffff;
  text-shadow: var(--mx-text-stroke-sm);
  box-shadow: 0 4px 0 var(--mx-ink), inset 0 3px 0 rgba(255, 255, 255, 0.48);
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.08s ease, filter 0.12s ease;
}

.mx-jelly-btn:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.mx-jelly-btn:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow: 0 1px 0 var(--mx-ink);
}

.mx-jelly-btn:disabled {
  background: linear-gradient(180deg, #94a3b8, #64748b) !important;
  color: #e2e8f0 !important;
  opacity: 0.72;
  cursor: not-allowed;
}

.mx-btn-green { background: linear-gradient(180deg, #74ff74 0%, #22c55e 52%, #15803d 100%); }
.mx-btn-sky { background: linear-gradient(180deg, #6be0ff 0%, #0ea5e9 52%, #0369a1 100%); }
.mx-btn-gold { background: linear-gradient(180deg, #ffe75e 0%, #f59e0b 52%, #d97706 100%); }
.mx-btn-red { background: linear-gradient(180deg, #ff7878 0%, #ef4444 52%, #b91c1c 100%); }
.mx-btn-purple { background: linear-gradient(180deg, #d58cff 0%, #9333ea 52%, #6b21a8 100%); }

/* ---- Toy Pop Modal Frame (Striped Header + Chunky Red Close + 3D World DoF Blur!) ---- */
.mx-pop-overlay {
  position: fixed;
  inset: 0;
  background: rgba(11, 14, 24, 0.42);
  backdrop-filter: blur(7px);
  -webkit-backdrop-filter: blur(7px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 45;
  padding: 18px 80px 18px 18px;
}

.mx-pop-window {
  width: min(740px, 100%);
  max-height: min(84vh, 670px);
  background: #161b2a;
  border: 4px solid var(--mx-ink);
  border-radius: 22px;
  box-shadow: var(--mx-shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #ffffff;
}

.mx-pop-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 16px;
  border-bottom: 4px solid var(--mx-ink);
  background-color: #7c3aed;
  background-image: repeating-linear-gradient(
    -55deg,
    rgba(255, 255, 255, 0.14) 0px,
    rgba(255, 255, 255, 0.14) 18px,
    transparent 18px,
    transparent 36px
  );
  box-shadow: inset 0 3px 0 rgba(255, 255, 255, 0.32);
}

.mx-pop-header.mx-head-gold { background-color: #f59e0b; }
.mx-pop-header.mx-head-sky { background-color: #0284c7; }
.mx-pop-header.mx-head-green { background-color: #16a34a; }
.mx-pop-header.mx-head-pink { background-color: #db2777; }

.mx-pop-title {
  margin: 0;
  font-size: 22px;
  font-weight: 900;
  letter-spacing: 0.02em;
  color: #ffffff;
  text-shadow: var(--mx-text-stroke);
}

.mx-pop-close {
  width: 40px;
  height: 40px;
  border: 3px solid var(--mx-ink);
  border-radius: 12px;
  background: linear-gradient(180deg, #ff7070 0%, #ef4444 55%, #b91c1c 100%);
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 4px 0 var(--mx-ink), inset 0 2px 0 rgba(255, 255, 255, 0.45);
  text-shadow: var(--mx-text-stroke-sm);
}

.mx-pop-close:active {
  transform: translateY(3px);
  box-shadow: 0 1px 0 var(--mx-ink);
}

.mx-pop-body {
  padding: 14px 16px 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: radial-gradient(circle at 50% 0%, #232b42 0%, #121725 100%);
}

/* ---- Visual-First Gradient Banner Card (Roblox Shop Egg / City Banner Style!) ---- */
.mx-banner-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border: 3.5px solid var(--mx-ink);
  border-radius: 16px;
  box-shadow: 0 5px 0 var(--mx-ink), inset 0 3px 0 rgba(255, 255, 255, 0.34);
  color: #ffffff;
  overflow: hidden;
}

.mx-banner-card.mx-active-card {
  border-color: #fde047;
  box-shadow: 0 0 0 2px var(--mx-ink), 0 5px 0 var(--mx-ink), 0 0 18px rgba(253, 224, 71, 0.42);
}

.mx-banner-art {
  width: 78px;
  height: 78px;
  flex-shrink: 0;
  border-radius: 14px;
  border: 3px solid var(--mx-ink);
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 3px 0 rgba(11, 14, 20, 0.65);
  object-fit: cover;
}

.mx-banner-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mx-banner-name {
  font-size: 18px;
  font-weight: 900;
  text-shadow: var(--mx-text-stroke-sm);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mx-banner-sub {
  font-size: 12.5px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.94);
  text-shadow: 0 1.5px 0 rgba(11, 14, 20, 0.82);
}

.mx-pill-tag {
  font-size: 11px;
  font-weight: 900;
  padding: 2px 9px;
  border-radius: 999px;
  border: 2px solid var(--mx-ink);
  background: linear-gradient(90deg, #fde047, #f472b6);
  color: #ffffff;
  text-shadow: var(--mx-text-stroke-sm);
}

/* ---- Right Slide-Out Drawer Variant (Roblox "我的动物" non-blocking drawer!) ---- */
.mx-pop-overlay.mx-drawer-right {
  justify-content: flex-end;
  background: rgba(11, 14, 24, 0.14);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  padding: 16px 76px 16px 16px;
}

.mx-pop-overlay.mx-drawer-right .mx-pop-window {
  width: min(370px, 92vw);
  max-height: min(82vh, 660px);
}

@media (max-width: 720px) {
  .mx-icon-rail {
    top: auto;
    bottom: 92px;
    left: 10px;
    transform: none;
    flex-direction: row;
    flex-wrap: wrap;
    max-width: calc(100% - 20px);
  }
  .mx-icon-tile {
    width: 56px;
    min-height: 54px;
  }
  .mx-icon-tile .mx-tile-ico {
    font-size: 20px;
  }
  .mx-pop-overlay,
  .mx-pop-overlay.mx-drawer-right {
    padding: 12px;
    justify-content: center;
  }
}
`;

/**
 * Idempotently injects the unified Mixel Toy Pop Game UI stylesheet into `document.head`.
 */
export function installMixelToyPopStyles(): void {
  if (typeof document === "undefined") return;
  installMixelGameContextMenuGuard();
  if (document.getElementById("mixel-toy-pop-ui-styles")) return;
  const style = document.createElement("style");
  style.id = "mixel-toy-pop-ui-styles";
  style.textContent = MIXEL_TOY_POP_CSS;
  document.head.appendChild(style);
}

/**
 * Renders vibrant illustrated 2.5D icon cards for cities, vortex skins, upgrades, and pets
 * so Toy Pop modals always show rich visual artwork instead of text-only web boxes!
 */
export function renderToyPopArtDataUrl(
  kind: "city" | "vortex" | "pet" | "weapon" | "upgrade",
  primary: string,
  secondary: string,
  emoji = "✨",
): string {
  const esc = (s: string) => s.replace(/[^#a-zA-Z0-9(),.% -]/g, "");
  const c1 = esc(primary);
  const c2 = esc(secondary);
  let art = "";

  if (kind === "city") {
    art = `
      <rect width="100" height="100" fill="${c1}"/>
      <rect y="64" width="100" height="36" fill="#22c55e"/>
      <rect x="10" y="34" width="24" height="44" rx="4" fill="${c2}" stroke="#0b0e14" stroke-width="3.5"/>
      <rect x="38" y="16" width="28" height="62" rx="4" fill="#fde047" stroke="#0b0e14" stroke-width="3.5"/>
      <rect x="68" y="40" width="22" height="38" rx="4" fill="#38bdf8" stroke="#0b0e14" stroke-width="3.5"/>
      <rect x="45" y="25" width="6" height="8" rx="1.5" fill="#0b0e14"/><rect x="55" y="25" width="6" height="8" rx="1.5" fill="#0b0e14"/>
      <rect x="45" y="39" width="6" height="8" rx="1.5" fill="#0b0e14"/><rect x="55" y="39" width="6" height="8" rx="1.5" fill="#0b0e14"/>
      <rect x="16" y="42" width="5" height="7" rx="1" fill="#ffffff"/><rect x="24" y="42" width="5" height="7" rx="1" fill="#ffffff"/>
      <ellipse cx="50" cy="84" rx="28" ry="8" fill="#0b0e14" stroke="${c2}" stroke-width="3"/>
    `;
  } else if (kind === "vortex") {
    art = `
      <rect width="100" height="100" fill="#13192c"/>
      <circle cx="50" cy="50" r="36" fill="${c2}" opacity="0.35"/>
      <circle cx="50" cy="50" r="29" fill="none" stroke="${c2}" stroke-width="7"/>
      <circle cx="50" cy="50" r="21" fill="none" stroke="${c1}" stroke-width="5" stroke-dasharray="12 6"/>
      <circle cx="50" cy="50" r="14" fill="#090c14" stroke="#ffffff" stroke-width="2.5"/>
    `;
  } else if (kind === "pet") {
    art = `
      <rect width="100" height="100" fill="${c2}" opacity="0.24"/>
      <ellipse cx="50" cy="84" rx="24" ry="7" fill="#0b0e14" opacity="0.22"/>
      <circle cx="50" cy="52" r="28" fill="${c1}" stroke="#0b0e14" stroke-width="4"/>
      <polygon points="27,36 22,14 42,26" fill="${c1}" stroke="#0b0e14" stroke-width="3.5"/>
      <polygon points="73,36 78,14 58,26" fill="${c1}" stroke="#0b0e14" stroke-width="3.5"/>
      <circle cx="40" cy="49" r="5" fill="#0b0e14"/><circle cx="60" cy="49" r="5" fill="#0b0e14"/>
      <circle cx="38" cy="47" r="2" fill="#ffffff"/><circle cx="58" cy="47" r="2" fill="#ffffff"/>
      <path d="M44 60 Q50 66 56 60" fill="none" stroke="#0b0e14" stroke-width="3.5" stroke-linecap="round"/>
    `;
  } else if (kind === "weapon") {
    art = `
      <rect width="100" height="100" fill="#1b2236"/>
      <circle cx="50" cy="50" r="34" fill="${c2}" opacity="0.22"/>
      <polygon points="78,16 84,22 44,64 36,56" fill="${c1}" stroke="#0b0e14" stroke-width="3.5"/>
      <line x1="76" y1="22" x2="43" y2="56" stroke="${c2}" stroke-width="4" stroke-linecap="round"/>
      <line x1="28" y1="48" x2="52" y2="72" stroke="#fde047" stroke-width="7" stroke-linecap="round"/>
      <line x1="20" y1="80" x2="38" y2="62" stroke="#64748b" stroke-width="8" stroke-linecap="round"/>
    `;
  } else {
    art = `
      <rect width="100" height="100" fill="${c1}"/>
      <circle cx="50" cy="50" r="36" fill="${c2}" opacity="0.35"/>
      <text x="50" y="64" text-anchor="middle" font-size="44">${emoji}</text>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${art}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
