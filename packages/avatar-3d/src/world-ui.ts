import * as THREE from "three";

/**
 * Mixel Visual Standard v3.5 — Crisp 3D World-UI Factory (SurfaceGui & BillboardGui parity with Roblox):
 * - Always renders 2x Retina CanvasTextures with 16x Anisotropic Filtering + sRGB color space.
 * - Always pairs with `toneMapped: false` so ACES Filmic ToneMapping NEVER washes out white text or candy buttons!
 * - High-contrast dark ink (#0b0e14) borders & pill subtitle ribbons keep small copy razor-sharp from 30m away.
 */

export function createCrispCanvasTexture(
  canvas: HTMLCanvasElement,
  anisotropy = 16,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(4, anisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Tone-mapping-exempt 3D signboard / leaderboard surface material (true sRGB UI colors!). */
export function createCrispWorldSurfaceMaterial(
  tex: THREE.Texture,
  opts: { transparent?: boolean; side?: THREE.Side } = {},
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: tex,
    toneMapped: false,
    transparent: opts.transparent ?? false,
    side: opts.side ?? THREE.FrontSide,
  });
}

/** Tone-mapping-exempt 3D floating world sprite material (player names, egg prices, station tags). */
export function createCrispWorldSpriteMaterial(
  tex: THREE.Texture,
  opts: { depthTest?: boolean; opacity?: number } = {},
): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: opts.depthTest ?? false,
    toneMapped: false,
    opacity: opts.opacity ?? 1,
  });
}

export interface ToyPopWorldPlaqueOptions {
  icon?: string;
  title: string;
  subtitle?: string;
  ctaText: string;
  ctaTone?: "green" | "coral" | "gold" | "purple";
  boardStyle?: "honey-wood" | "dark-slate" | "royal-indigo";
}

const CTA_PALETTES: Record<
  NonNullable<ToyPopWorldPlaqueOptions["ctaTone"]>,
  { top: string; bot: string; lip: string; text: string }
> = {
  green: { top: "#65ff62", bot: "#16b83f", lip: "#0f7a2c", text: "#ffffff" },
  coral: { top: "#ff7272", bot: "#e11d48", lip: "#881337", text: "#ffffff" },
  gold: { top: "#fef08a", bot: "#f59e0b", lip: "#92400e", text: "#ffffff" },
  purple: { top: "#c084fc", bot: "#7c3aed", lip: "#4c1d95", text: "#ffffff" },
};

/**
 * Draws a razor-sharp Roblox/Toy-Pop 3D wooden upgrade signboard onto any 16:10 canvas
 * (recommended 1536x960 or 1024x640). Uses logical 1024x640 coordinate space with automatic Retina scale.
 */
export function drawToyPopWorldPlaque(
  ctx: CanvasRenderingContext2D,
  opts: ToyPopWorldPlaqueOptions,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  ctx.save();
  ctx.clearRect(0, 0, cw, ch);
  ctx.scale(cw / 1024, ch / 640);

  const style = opts.boardStyle ?? "honey-wood";

  // 1. Outer thick comic ink frame + sunlit board gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 640);
  if (style === "honey-wood") {
    grad.addColorStop(0, "#ffe45e");
    grad.addColorStop(0.55, "#fbbf24");
    grad.addColorStop(1, "#f59e0b");
  } else if (style === "royal-indigo") {
    grad.addColorStop(0, "#4338ca");
    grad.addColorStop(1, "#1e1b4b");
  } else {
    grad.addColorStop(0, "#24304a");
    grad.addColorStop(1, "#111827");
  }

  ctx.fillStyle = "#0b0e14";
  ctx.beginPath();
  ctx.roundRect(4, 4, 1016, 632, 42);
  ctx.fill();

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(18, 18, 988, 604, 32);
  ctx.fill();

  // Subtle wood plank seams & top inner bevel highlight
  if (style === "honey-wood") {
    ctx.strokeStyle = "rgba(146, 64, 14, 0.22)";
    ctx.lineWidth = 6;
    for (const py of [164, 320, 476]) {
      ctx.beginPath();
      ctx.moveTo(28, py);
      ctx.lineTo(996, py);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
  ctx.beginPath();
  ctx.roundRect(30, 26, 964, 42, 20);
  ctx.fill();

  // Inner warm trim
  ctx.strokeStyle = style === "honey-wood" ? "#c2410c" : "rgba(255,255,255,0.22)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(22, 22, 980, 596, 28);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  // 2. Giant high-contrast headline with chunky #0b0e14 outline
  const headline = opts.icon ? `${opts.icon} ${opts.title}` : opts.title;
  ctx.font = "900 108px 'Fredoka', 'Nunito', 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.lineWidth = 22;
  ctx.strokeStyle = "#0b0e14";
  ctx.strokeText(headline, 512, 146, 910);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(headline, 512, 146, 910);

  // 3. Dark ink pill ribbon behind subtitle (100% readable contrast even over bright yellow wood!)
  if (opts.subtitle) {
    ctx.fillStyle = "rgba(11, 14, 20, 0.84)";
    ctx.beginPath();
    ctx.roundRect(92, 232, 840, 86, 43);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.font = "900 44px 'Fredoka', 'Nunito', 'Segoe UI', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = "#fef08a";
    ctx.fillText(opts.subtitle, 512, 276, 790);
  }

  // 4. Chunky glossy candy jelly CTA pill button
  const pal = CTA_PALETTES[opts.ctaTone ?? "green"];
  const bx = 94;
  const by = 368;
  const bw = 836;
  const bh = 204;

  // Hard cartoon shadow & 3D lip
  ctx.fillStyle = "#0b0e14";
  ctx.beginPath();
  ctx.roundRect(bx - 10, by - 6, bw + 20, bh + 28, 56);
  ctx.fill();

  ctx.fillStyle = pal.lip;
  ctx.beginPath();
  ctx.roundRect(bx, by + 16, bw, bh, 48);
  ctx.fill();

  const btnGrad = ctx.createLinearGradient(0, by, 0, by + bh);
  btnGrad.addColorStop(0, pal.top);
  btnGrad.addColorStop(1, pal.bot);
  ctx.fillStyle = btnGrad;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh - 12, 46);
  ctx.fill();

  // Top jelly specular gloss band
  ctx.fillStyle = "rgba(255, 255, 255, 0.36)";
  ctx.beginPath();
  ctx.roundRect(bx + 26, by + 14, bw - 52, 54, 28);
  ctx.fill();

  // Giant bold price / CTA text
  ctx.font = "900 104px 'Fredoka', 'Nunito', 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.lineWidth = 20;
  ctx.strokeStyle = "#0b0e14";
  ctx.strokeText(opts.ctaText, 512, by + bh * 0.47, bw - 72);
  ctx.fillStyle = pal.text;
  ctx.fillText(opts.ctaText, 512, by + bh * 0.47, bw - 72);

  ctx.restore();
}

export interface ToyPopGateSignOptions {
  title: string;
  subtitle: string;
  accentColor: string;
  subtitleColor: string;
}

/**
 * Draws a crisp 2x Retina 3D Base / Shop Gate Plaque with generous horizontal safe-zone margins
 * so adjacent pillars never clip player names.
 */
export function drawToyPopGateSign(
  ctx: CanvasRenderingContext2D,
  opts: ToyPopGateSignOptions,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  ctx.save();
  ctx.clearRect(0, 0, cw, ch);
  ctx.scale(cw / 960, ch / 240);

  // Outer ink border
  ctx.fillStyle = "#0b0e14";
  ctx.beginPath();
  ctx.roundRect(4, 4, 952, 232, 34);
  ctx.fill();

  // Warm dark timber interior
  const bg = ctx.createLinearGradient(0, 14, 0, 226);
  bg.addColorStop(0, "#7c3f18");
  bg.addColorStop(1, "#4c220a");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 14, 932, 212, 26);
  ctx.fill();

  // Status accent rim
  ctx.strokeStyle = opts.accentColor;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(18, 18, 924, 204, 24);
  ctx.stroke();

  // Subtle top bevel shine
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath();
  ctx.roundRect(30, 26, 900, 34, 16);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  // Safe inner text width (720px out of 960px = 12.5% clearance on each side!)
  ctx.font = "900 66px 'Fredoka', 'Nunito', 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#0b0e14";
  ctx.strokeText(opts.title, 480, 86, 720);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(opts.title, 480, 86, 720);

  // High-contrast subtitle pill
  ctx.fillStyle = "rgba(11, 14, 20, 0.72)";
  ctx.beginPath();
  ctx.roundRect(130, 140, 700, 62, 31);
  ctx.fill();

  ctx.font = "900 38px 'Fredoka', 'Nunito', 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillStyle = opts.subtitleColor;
  ctx.fillText(opts.subtitle, 480, 172, 650);

  ctx.restore();
}
