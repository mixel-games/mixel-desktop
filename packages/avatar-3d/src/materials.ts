import * as THREE from "three";
import type { AvatarFinishKind, AvatarShirtPattern } from "./types";

export interface DisposalBag {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

export function createDisposalBag(): DisposalBag {
  return { geometries: [], materials: [], textures: [] };
}

export function trackGeo<T extends THREE.BufferGeometry>(bag: DisposalBag, geo: T): T {
  bag.geometries.push(geo);
  return geo;
}

export function trackMat<T extends THREE.Material>(bag: DisposalBag, mat: T): T {
  bag.materials.push(mat);
  return mat;
}

export function trackTex<T extends THREE.Texture>(bag: DisposalBag, tex: T): T {
  bag.textures.push(tex);
  return tex;
}

export function disposeBag(bag: DisposalBag): void {
  for (const g of bag.geometries) g.dispose();
  for (const m of bag.materials) m.dispose();
  for (const t of bag.textures) t.dispose();
  bag.geometries.length = 0;
  bag.materials.length = 0;
  bag.textures.length = 0;
}

/* ============================================================================
 * Shared Cached Procedural Micro-Surface PBR Maps (0 external assets, offline CSP-safe!)
 * Eliminates the "injection-molded glossy plastic" look on BOTH Meshy GLBs and procedural rigs!
 * ============================================================================ */

let cachedClothBump: THREE.CanvasTexture | null = null;
let cachedFlockBump: THREE.CanvasTexture | null = null;

function pseudoRand(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Seamless high-frequency woven cotton/denim twill micro-bump texture. */
export function getSharedClothBumpMap(repeatX = 8, repeatY = 8): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (!cachedClothBump) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Fine diagonal denim/cotton twill weave + subtle fiber grain
        const diag = ((x + y) % 4) < 2 ? 18 : -16;
        const warp = (x % 2 === 0 ? 7 : -7) + (y % 2 === 0 ? 5 : -5);
        const grain = (pseudoRand(x, y, 11) - 0.5) * 38;
        const v = Math.max(0, Math.min(255, Math.round(128 + diag + warp + grain)));
        const idx = (y * size + x) * 4;
        d[idx] = v;
        d[idx + 1] = v;
        d[idx + 2] = v;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    cachedClothBump = new THREE.CanvasTexture(canvas);
    cachedClothBump.wrapS = THREE.RepeatWrapping;
    cachedClothBump.wrapT = THREE.RepeatWrapping;
    cachedClothBump.repeat.set(repeatX, repeatY);
    cachedClothBump.needsUpdate = true;
  }
  if (repeatX === 8 && repeatY === 8) return cachedClothBump;
  const clone = cachedClothBump.clone();
  clone.repeat.set(repeatX, repeatY);
  clone.needsUpdate = true;
  return clone;
}

/** Ultra-fine flocked / soft-touch designer-vinyl pebble micro-bump (like OG Clash matte heads!). */
export function getSharedFlockBumpMap(repeatX = 6, repeatY = 6): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (!cachedFlockBump) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fine = (pseudoRand(x, y, 37) - 0.5) * 44;
        const soft = Math.sin(x * 0.45) * Math.cos(y * 0.45) * 10;
        const v = Math.max(0, Math.min(255, Math.round(128 + fine + soft)));
        const idx = (y * size + x) * 4;
        d[idx] = v;
        d[idx + 1] = v;
        d[idx + 2] = v;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    cachedFlockBump = new THREE.CanvasTexture(canvas);
    cachedFlockBump.wrapS = THREE.RepeatWrapping;
    cachedFlockBump.wrapT = THREE.RepeatWrapping;
    cachedFlockBump.repeat.set(repeatX, repeatY);
    cachedFlockBump.needsUpdate = true;
  }
  return cachedFlockBump;
}

export type FabricTextureKind = "hoodie" | "denim" | "knit";

/**
 * Generates an authentic textured cloth / washed-denim / ribbed-knit CanvasTexture
 * with heather grain, seam stitching, and soft ambient occlusion shading.
 */
function createFabricAlbedoTexture(
  bag: DisposalBag,
  baseColor: string,
  kind: FabricTextureKind,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = new THREE.Color(baseColor);
  const r0 = Math.round(c.r * 255);
  const g0 = Math.round(c.g * 255);
  const b0 = Math.round(c.b * 255);

  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let delta = 0;
      if (kind === "denim") {
        // Washed denim diagonal twill + subtle stonewash mottling + vertical yarn streaks
        const twill = ((x + y) % 5) === 0 ? 14 : ((x + y) % 5) === 2 ? -10 : 0;
        const wash = Math.sin(x * 0.045) * Math.sin(y * 0.035) * 14;
        const fleck = (pseudoRand(x, y, 5) - 0.5) * 26;
        delta = twill + wash + fleck;
      } else if (kind === "knit") {
        // Ribbed wool beanie knit vertical ribs + soft heather noise
        const rib = Math.sin(x * 0.55) * 18;
        const stitch = ((y % 6) < 3 ? 6 : -6);
        const yarn = (pseudoRand(x, y, 19) - 0.5) * 24;
        delta = rib + stitch + yarn;
      } else {
        // Heather cotton streetwear fleece weave + subtle fold shadow
        const weave = ((x % 3 === 0 ? 5 : -4) + (y % 3 === 0 ? 4 : -3));
        const heather = (pseudoRand(x, y, 29) - 0.5) * 24;
        const fold = Math.sin((y / size) * Math.PI * 3) * 8;
        delta = weave + heather + fold;
      }
      const idx = (y * size + x) * 4;
      d[idx] = Math.max(0, Math.min(255, Math.round(r0 + delta)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(g0 + delta)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(b0 + delta)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle ambient-occlusion hem darkening + realistic double-stitched seams!
  const ao = ctx.createLinearGradient(0, 0, 0, size);
  ao.addColorStop(0, "rgba(0,0,0,0.16)");
  ao.addColorStop(0.18, "rgba(255,255,255,0.06)");
  ao.addColorStop(0.82, "rgba(0,0,0,0.04)");
  ao.addColorStop(1, "rgba(0,0,0,0.24)");
  ctx.fillStyle = ao;
  ctx.fillRect(0, 0, size, size);

  if (kind === "denim" || kind === "hoodie") {
    ctx.strokeStyle = kind === "denim" ? "rgba(255,235,200,0.22)" : "rgba(0,0,0,0.18)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(14, size);
    ctx.moveTo(size - 14, 0);
    ctx.lineTo(size - 14, size);
    ctx.moveTo(0, size - 16);
    ctx.lineTo(size, size - 16);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const tex = trackTex(bag, new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Upgrades Meshy sculpted GLB MeshStandardMaterials with Mixel v3.5 5-Zone Smart PBR:
 * - Face & hands skin: silky soft-touch designer vinyl (roughness 0.60, zero fabric bump!)
 * - Sculpted hair: subtle satin sheen (roughness 0.54, damped bump)
 * - Knit beanie top: chunky wool knit (roughness 0.93, full weave bump)
 * - Hoodie & washed denim: dry matte woven cotton/twill (roughness 0.91, full weave bump)
 * - Sneakers / rubber soles: semi-matte molded rubber (roughness 0.48)
 * Optional `outfitHueShift` (radians) tints hoodie/beanie for zero-draw-call NPC diversity while locking natural skin tone!
 */
export function applySculptedClothMicroPBR(
  mat: THREE.MeshStandardMaterial,
  opts: {
    isRobot?: boolean;
    roughnessOverride?: number;
    heightRow?: THREE.Vector4;
    outfitHueShift?: number;
  } = {},
): void {
  if (opts.isRobot) {
    mat.roughness = opts.roughnessOverride ? Math.max(0.42, opts.roughnessOverride) : 0.46;
    mat.metalness = Math.max(mat.metalness, 0.22);
    mat.envMapIntensity = 0.56;
    if (!mat.bumpMap) {
      const flock = getSharedFlockBumpMap();
      if (flock) {
        mat.bumpMap = flock;
        mat.bumpScale = 0.008;
      }
    }
    mat.needsUpdate = true;
    return;
  }

  // Dry matte streetwear knit/hoodie/denim base — ZERO plastic oil sheen!
  mat.roughness = 0.9;
  mat.metalness = 0.01;
  mat.envMapIntensity = 0.34;
  if (!mat.bumpMap) {
    const weave = getSharedClothBumpMap(10, 10);
    if (weave) {
      mat.bumpMap = weave;
      mat.bumpScale = 0.022;
    }
  }

  const heightRow = opts.heightRow ? opts.heightRow.clone() : new THREE.Vector4(0, 1 / 1.62, 0, 0);
  const hueShift = opts.outfitHueShift ?? 0;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMixelHeightRow = { value: heightRow };
    shader.uniforms.uMixelHueShift = { value: hueShift };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec4 uMixelHeightRow;
varying float vMixelNormY;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vMixelNormY = clamp(dot(uMixelHeightRow, vec4(position, 1.0)), 0.0, 1.0);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vMixelNormY;
uniform float uMixelHueShift;
vec3 mixelRotateHue(vec3 c, float angle) {
  const vec3 k = vec3(0.57735, 0.57735, 0.57735);
  float cosA = cos(angle);
  return c * cosA + cross(k, c) * sin(angle) + k * dot(k, c) * (1.0 - cosA);
}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
float mixelLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
float mixelMaxC = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
float mixelMinC = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
float mixelSat = (mixelMaxC - mixelMinC) / max(mixelMaxC, 0.001);
float mixelIsWarmSkin = smoothstep(0.14, 0.24, diffuseColor.r)
  * smoothstep(1.06, 1.24, diffuseColor.r / max(diffuseColor.b, 0.02))
  * smoothstep(1.01, 1.12, diffuseColor.g / max(diffuseColor.b, 0.02))
  * (1.0 - smoothstep(0.52, 0.72, mixelSat));
float mixelHeadZone = smoothstep(0.56, 0.66, vMixelNormY);
float mixelHairZone = mixelHeadZone * (1.0 - smoothstep(0.06, 0.14, mixelLuma));
float mixelShoeZone = 1.0 - smoothstep(0.11, 0.19, vMixelNormY);
float mixelBeanieZone = smoothstep(0.79, 0.86, vMixelNormY) * (1.0 - mixelHairZone);
float mixelSkinMask = clamp(mixelIsWarmSkin * smoothstep(0.32, 0.45, vMixelNormY), 0.0, 1.0);
// Mixel v4.0 Luminous Warm-Porcelain Skin Lift (prevents gray/muddy shadow under hats, zero blown-out white!)
vec3 mixelPorcelain = mix(min(diffuseColor.rgb * 1.18, vec3(0.98)), vec3(0.95, 0.78, 0.68), 0.26);
diffuseColor.rgb = mix(diffuseColor.rgb, mixelPorcelain, mixelSkinMask);
if (abs(uMixelHueShift) > 0.01) {
  float tintMask = (1.0 - mixelSkinMask) * (1.0 - mixelHairZone) * smoothstep(0.14, 0.22, mixelSat) * smoothstep(0.14, 0.22, vMixelNormY);
  vec3 shifted = clamp(mixelRotateHue(diffuseColor.rgb, uMixelHueShift), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, shifted, tintMask * 0.88);
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = 0.91;
roughnessFactor = mix(roughnessFactor, 0.93, mixelBeanieZone);
roughnessFactor = mix(roughnessFactor, 0.54, mixelHairZone);
roughnessFactor = mix(roughnessFactor, 0.58, mixelSkinMask);
roughnessFactor = mix(roughnessFactor, 0.48, mixelShoeZone);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 mixelBaseNormal = normal;
#include <normal_fragment_maps>
float mixelSmoothMask = clamp(mixelSkinMask + mixelHairZone * 0.78 + mixelShoeZone * 0.65, 0.0, 1.0);
normal = normalize(mix(normal, mixelBaseNormal, mixelSmoothMask));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
// Nintendo / Pop-Mart Fake Subsurface Scattering (SSS) warm peach translucency under hat & chin shadows!
totalEmissiveRadiance += diffuseColor.rgb * mixelSkinMask * vec3(0.24, 0.16, 0.13);`,
      );
  };
  mat.customProgramCacheKey = () => "mixel-5zone-sss-v40";
  mat.needsUpdate = true;
}

/**
 * Luminous warm-porcelain designer vinyl skin & gloves (soft peach SSS warmth, zero gray muddiness!)
 */
export function vinylSkinMat(bag: DisposalBag, color: string): THREE.MeshStandardMaterial {
  const flock = getSharedFlockBumpMap();
  return trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      color,
      emissive: new THREE.Color("#ffdcc8"),
      emissiveIntensity: 0.14,
      ...(flock ? { bumpMap: flock, bumpScale: 0.008 } : {}),
      roughness: 0.6,
      metalness: 0.0,
      envMapIntensity: 0.34,
    }),
  );
}

/**
 * Textured matte streetwear fabric (cotton hoodie / washed denim / ribbed wool knit)
 * with real woven micro-bump, seam stitching, and dry textile roughness (0.90).
 */
export function matteFabricMat(
  bag: DisposalBag,
  color: string,
  kind: FabricTextureKind = "hoodie",
): THREE.MeshStandardMaterial {
  const albedo = createFabricAlbedoTexture(bag, color, kind);
  const bump = getSharedClothBumpMap(6, 6);
  return trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      color: albedo ? "#ffffff" : color,
      ...(albedo ? { map: albedo } : {}),
      ...(bump ? { bumpMap: bump, bumpScale: kind === "denim" ? 0.052 : 0.036 } : {}),
      roughness: kind === "denim" ? 0.93 : 0.9,
      metalness: 0.0,
      envMapIntensity: 0.26,
    }),
  );
}

/** Subtle ink rim shell (used sparingly; matte cloth textures now carry primary depth & silhouette). */
export function cartoonOutlineMat(bag: DisposalBag, color = "#171c2b"): THREE.MeshBasicMaterial {
  return trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide,
    }),
  );
}

/** Soft satin leather / sneaker rubber trim (controlled micro-sheen, never wet chrome). */
export function satinTrimMat(bag: DisposalBag, color: string): THREE.MeshStandardMaterial {
  const flock = getSharedFlockBumpMap();
  return trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      color,
      ...(flock ? { bumpMap: flock, bumpScale: 0.01 } : {}),
      roughness: 0.56,
      metalness: 0.06,
      envMapIntensity: 0.45,
    }),
  );
}

export function brushedMetalMat(bag: DisposalBag, color: string): THREE.MeshStandardMaterial {
  const flock = getSharedFlockBumpMap();
  return trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      color,
      ...(flock ? { bumpMap: flock, bumpScale: 0.008 } : {}),
      roughness: 0.3,
      metalness: 0.78,
      envMapIntensity: 0.92,
    }),
  );
}

export function emissiveCrystalMat(
  bag: DisposalBag,
  color: string,
  glowColor?: string,
  opacity = 0.86,
): THREE.MeshPhysicalMaterial {
  return trackMat(
    bag,
    new THREE.MeshPhysicalMaterial({
      color,
      emissive: glowColor ?? color,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.08,
      transparent: opacity < 1,
      opacity,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );
}

export function darkVisorMat(bag: DisposalBag): THREE.MeshPhysicalMaterial {
  return trackMat(
    bag,
    new THREE.MeshPhysicalMaterial({
      color: "#0b1118",
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    }),
  );
}

/**
 * Procedural pastel-prismatic iridescent foil map for Mixel v3.0 Holo Blind-Box heads.
 * Works 100% offline inside strict sandbox CSP without external HDR textures.
 */
function createHoloFoilTexture(bag: DisposalBag): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0.0, "#eef6ff");
  grad.addColorStop(0.22, "#c8f8ff");
  grad.addColorStop(0.45, "#f8d4ff");
  grad.addColorStop(0.68, "#ffe7b8");
  grad.addColorStop(0.86, "#bdfce0");
  grad.addColorStop(1.0, "#e2e8ff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const sheen = ctx.createLinearGradient(256, 0, 0, 256);
  sheen.addColorStop(0, "rgba(255,255,255,0.36)");
  sheen.addColorStop(0.32, "rgba(125,211,252,0.18)");
  sheen.addColorStop(0.65, "rgba(244,114,182,0.22)");
  sheen.addColorStop(1, "rgba(255,255,255,0.28)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 256);

  const tex = trackTex(bag, new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mixel v3.0 Designer Blind-Box Head Material Factory:
 * - `matte`: Velvety soft-touch flocked designer vinyl (roughness 0.76 + fine tactile bump — zero glossy plastic!)
 * - `holo`: Satin iridescent rainbow vinyl foil (clearcoat + physical iridescence)
 * - `chrome`: Brushed liquid metal shell
 * - `pearl`: Lustrous iridescent crystal-pearl vinyl
 * - `neon`: Glossy self-lit arcade toy shell
 */
export function blindBoxHeadMat(
  bag: DisposalBag,
  baseColor: string,
  finish: AvatarFinishKind = "matte",
): THREE.MeshPhysicalMaterial {
  const flock = getSharedFlockBumpMap();
  if (finish === "holo") {
    const holoMap = createHoloFoilTexture(bag);
    return trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: "#ffffff",
        ...(holoMap ? { map: holoMap } : {}),
        ...(flock ? { bumpMap: flock, bumpScale: 0.006 } : {}),
        roughness: 0.22,
        metalness: 0.18,
        clearcoat: 0.82,
        clearcoatRoughness: 0.14,
        iridescence: 1.0,
        iridescenceIOR: 1.48,
        iridescenceThicknessRange: [180, 560],
        envMapIntensity: 0.92,
      }),
    );
  }
  if (finish === "chrome") {
    return trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: baseColor,
        ...(flock ? { bumpMap: flock, bumpScale: 0.008 } : {}),
        roughness: 0.16,
        metalness: 0.88,
        clearcoat: 0.65,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.25,
      }),
    );
  }
  if (finish === "pearl") {
    return trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.18,
        roughness: 0.24,
        metalness: 0.12,
        clearcoat: 0.8,
        clearcoatRoughness: 0.14,
        iridescence: 0.68,
        iridescenceIOR: 1.38,
        iridescenceThicknessRange: [220, 480],
        envMapIntensity: 0.95,
      }),
    );
  }
  if (finish === "neon") {
    return trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.34,
        roughness: 0.22,
        metalness: 0.06,
        clearcoat: 0.75,
        clearcoatRoughness: 0.12,
        envMapIntensity: 0.85,
      }),
    );
  }
  // Velvety soft-touch flocked matte vinyl — matches OG Clash's tactile Cobalt/Moss/Rook matte heads!
  return trackMat(
    bag,
    new THREE.MeshPhysicalMaterial({
      color: baseColor,
      ...(flock ? { bumpMap: flock, bumpScale: 0.02 } : {}),
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.06,
      clearcoatRoughness: 0.65,
      envMapIntensity: 0.34,
    }),
  );
}

/**
 * Mixel Neo-Blocky L1 2D UV Classic Clothing Texture & Cosmic Galaxy Tech-Armor Material!
 * Supports 0-poly graphic swaps ("zip-fleece", "galaxy-nebula", "cyber-stripe", "street-grid").
 */
export function createClassicShirtMat(
  bag: DisposalBag,
  baseColor: string,
  accentColor: string,
  pattern: AvatarShirtPattern = "zip-fleece",
): THREE.MeshPhysicalMaterial {
  const clothBump = getSharedClothBumpMap(6, 6);
  if (typeof document === "undefined") {
    return trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: baseColor,
        roughness: pattern === "galaxy-nebula" ? 0.24 : 0.86,
        metalness: pattern === "galaxy-nebula" ? 0.38 : 0.02,
        clearcoat: pattern === "galaxy-nebula" ? 0.85 : 0.04,
      }),
    );
  }

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    if (pattern === "galaxy-nebula") {
      // Shimmering deep-space nebula + sparkling starfield + neon violet/cyan energy veins (Hero #4!)
      const bg = ctx.createLinearGradient(0, 0, size, size);
      bg.addColorStop(0.0, "#090617");
      bg.addColorStop(0.32, "#2e1065");
      bg.addColorStop(0.58, "#6d28d9");
      bg.addColorStop(0.78, "#0284c7");
      bg.addColorStop(1.0, "#110824");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 6; i++) {
        const cx = ((i * 73) % 210) + 24;
        const cy = ((i * 97) % 210) + 24;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
        g.addColorStop(0, i % 2 === 0 ? "rgba(56,242,220,0.48)" : "rgba(232,121,249,0.52)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }
      // Crisp bright nebula stars
      for (let s = 0; s < 110; s++) {
        const sx = pseudoRand(s, 3, 7) * size;
        const sy = pseudoRand(s, 11, 19) * size;
        const sr = 0.7 + pseudoRand(s, 5, 23) * 1.9;
        ctx.fillStyle = s % 5 === 0 ? "#67e8f9" : s % 7 === 0 ? "#f0abfc" : "#ffffff";
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      // Glowing cyber armor panel seams
      ctx.strokeStyle = "rgba(192,132,252,0.55)";
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, size - 20, size - 20);
      ctx.beginPath();
      ctx.moveTo(size * 0.5, 10);
      ctx.lineTo(size * 0.5, size - 10);
      ctx.stroke();
    } else {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, size, size);

      // Subtle heather fleece weave texture
      for (let y = 0; y < size; y += 4) {
        for (let x = 0; x < size; x += 4) {
          const n = pseudoRand(x, y, 17);
          ctx.fillStyle = n > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.045)";
          ctx.fillRect(x, y, 4, 4);
        }
      }

      if (pattern === "cyber-stripe") {
        ctx.fillStyle = accentColor;
        ctx.fillRect(0, size * 0.36, size, 16);
        ctx.fillRect(0, size * 0.45, size, 6);
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(0, size * 0.36, size, 3);
      } else if (pattern === "street-grid") {
        ctx.strokeStyle = accentColor;
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = 3;
        for (let g = 16; g < size; g += 32) {
          ctx.beginPath();
          ctx.moveTo(g, 0);
          ctx.lineTo(g, size);
          ctx.moveTo(0, g);
          ctx.lineTo(size, g);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (pattern === "zip-fleece") {
        // Subtle streetwear fleece stitching & hem AO
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(16, size);
        ctx.moveTo(size - 16, 0);
        ctx.lineTo(size - 16, size);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const ao = ctx.createLinearGradient(0, 0, 0, size);
      ao.addColorStop(0, "rgba(0,0,0,0.16)");
      ao.addColorStop(0.22, "rgba(255,255,255,0.05)");
      ao.addColorStop(0.84, "rgba(0,0,0,0.05)");
      ao.addColorStop(1, "rgba(0,0,0,0.28)");
      ctx.fillStyle = ao;
      ctx.fillRect(0, 0, size, size);
    }
  }

  const tex = trackTex(bag, new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;

  if (pattern === "galaxy-nebula") {
    return trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: "#ffffff",
        map: tex,
        emissive: "#a855f7",
        emissiveMap: tex,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.36,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        iridescence: 0.72,
        envMapIntensity: 1.05,
      }),
    );
  }

  return trackMat(
    bag,
    new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: tex,
      ...(clothBump ? { bumpMap: clothBump, bumpScale: 0.015 } : {}),
      roughness: 0.88,
      metalness: 0.02,
      clearcoat: 0.04,
      envMapIntensity: 0.32,
    }),
  );
}
