import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Mixel Scheme A — Cinema-Grade Full-ABS-Brick Rendering Kit (`@mixel/brick-kit`)
 *
 * Strictly IP-safe: ALL studs are smooth micro-beveled blank cylinders (zero third-party trademarks).
 * Renders true injection-molded glossy ABS plastic (clearcoat + analytical tangent-space stud/bevel normal map),
 * high-dopamine Trans-Neon glowing bricks, 24K Chrome-Gold bricks, beveled timber brick planks,
 * segmented glowing neon brick rings, and a 1-draw-call 1x1 translucent brick-tiled ocean shader!
 */

const absAlbedoCache = new Map<string, THREE.CanvasTexture>();
const absNormalCache = new Map<string, THREE.CanvasTexture>();
const absMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
const transMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
const chromeMatCache = new Map<string, THREE.MeshPhysicalMaterial>();

let brickAnisotropy = 8;

export function setBrickKitAnisotropy(maxAniso: number): void {
  brickAnisotropy = Math.max(4, Math.min(16, maxAniso));
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function adjustHexColor(hex: number, mult: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(mult);
  return `#${c.getHexString()}`;
}

/**
 * Generates a true tangent-space RGB Normal Map for a 4x4 grid of beveled blank ABS studs
 * or beveled smooth timber plank tiles. Zero external images, 100% offline CSP-safe!
 */
export function getSharedAbsNormalMap(
  mode: "studs" | "plank" | "smooth-tile",
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const rx = Math.max(0.25, Math.round(repeatX * 4) / 4);
  const ry = Math.max(0.25, Math.round(repeatY * 4) / 4);
  const key = `${mode}_${rx}_${ry}`;
  const cached = absNormalCache.get(key);
  if (cached) return cached;

  const size = 256;
  const heights = new Float32Array(size * size);
  const cells = mode === "plank" ? 4 : 4;
  const step = size / cells;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = 0.45;
      if (mode === "plank") {
        // Long horizontal beveled ABS wooden deck plank tiles with staggered vertical butt joints
        const row = Math.floor(y / step);
        const ly = (y % step) / step;
        const xShift = (row % 2) * (size * 0.5);
        const lx = ((x + xShift) % size) / size;

        // Crisp V-bevel groove between planks
        const edgeY = Math.min(ly, 1 - ly);
        const edgeX = Math.min(lx, 1 - lx);
        const bevelY = Math.min(1, edgeY / 0.085);
        const bevelX = Math.min(1, edgeX / 0.022);
        const grain = Math.sin(y * 0.65 + Math.sin(x * 0.06) * 2.1) * 0.028;
        h = 0.52 * Math.min(bevelY, bevelX) + grain;
      } else {
        const lx = (x % step) / step;
        const ly = (y % step) / step;
        const edge = Math.min(Math.min(lx, 1 - lx), Math.min(ly, 1 - ly));
        const tileBevel = Math.min(1, edge / 0.075);
        h = 0.42 * tileBevel;

        if (mode === "studs") {
          const dx = lx - 0.5;
          const dy = ly - 0.5;
          const dist = Math.hypot(dx, dy);
          // Raised smooth blank cylindrical stud with crisp chamfered top shoulder!
          const studR = 0.285;
          const topR = 0.225;
          if (dist < studR) {
            const shoulder = dist <= topR ? 1.0 : Math.cos(((dist - topR) / (studR - topR)) * Math.PI * 0.5);
            h += 0.56 * Math.max(0, shoulder);
          }
        }
      }
      heights[y * size + x] = h;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const strength = mode === "plank" ? 3.4 : 4.2;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      d[idx] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = clampByte((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.5, rx * 0.5), Math.max(0.5, ry * 0.5));
  tex.anisotropy = Math.min(8, brickAnisotropy);
  tex.needsUpdate = true;
  absNormalCache.set(key, tex);
  return tex;
}

/**
 * Generates crisp injection-molded ABS tile albedo texture with subtle per-brick tint variance,
 * delicate contact-seam AO, and subtle highlight lip (works synergistically with the real tangent normal map!).
 */
export function getSharedAbsAlbedoMap(
  baseHex: number,
  mode: "studs" | "plank" | "smooth-tile",
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const rx = Math.max(0.25, Math.round(repeatX * 4) / 4);
  const ry = Math.max(0.25, Math.round(repeatY * 4) / 4);
  const key = `${baseHex}_${mode}_${rx}_${ry}`;
  const cached = absAlbedoCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cells = 4;
  const step = size / cells;
  const offsets = [1.0, 1.045, 0.955, 1.025, 0.96, 1.035, 0.98, 1.05, 1.015, 0.965, 1.04, 0.975, 0.97, 1.03, 0.95, 1.02];

  if (mode === "plank") {
    for (let row = 0; row < cells; row++) {
      const y = row * step;
      const mult = offsets[row * 3 % offsets.length];
      ctx.fillStyle = adjustHexColor(baseHex, mult);
      ctx.fillRect(0, y, size, step);

      // Subtle warm wood-grain bands inside glossy ABS timber plank
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = s % 2 === 0 ? "rgba(255,235,205,0.06)" : "rgba(20,10,4,0.09)";
        ctx.fillRect(0, y + 6 + s * 11, size, 4);
      }
      // Crisp bevel top catchlight & dark plank groove AO
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(0, y + 2, size, 2.5);
      ctx.fillStyle = "rgba(12,6,2,0.42)";
      ctx.fillRect(0, y, size, 2);
      ctx.fillRect(0, y + step - 2, size, 2);

      // Staggered vertical plank joint
      const jointX = row % 2 === 0 ? size * 0.5 : 2;
      ctx.fillRect(jointX - 1.5, y, 3, step);
    }
  } else {
    for (let gx = 0; gx < cells; gx++) {
      for (let gy = 0; gy < cells; gy++) {
        const x = gx * step;
        const y = gy * step;
        const mult = offsets[(gy * cells + gx) % offsets.length];

        ctx.fillStyle = adjustHexColor(baseHex, mult);
        ctx.fillRect(x, y, step, step);

        // Micro-bevel seam AO & clean edge catchlight
        ctx.strokeStyle = "rgba(10,16,28,0.22)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
        ctx.fillStyle = "rgba(255,255,255,0.14)";
        ctx.fillRect(x + 2.5, y + 2.5, step - 5, 2);
        ctx.fillRect(x + 2.5, y + 2.5, 2, step - 5);

        if (mode === "studs") {
          const cx = x + step * 0.5;
          const cy = y + step * 0.5;
          const rad = step * 0.275;
          // Contact shadow collar around raised stud base
          ctx.beginPath();
          ctx.arc(cx + 1.5, cy + 2.5, rad * 1.08, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(8,14,26,0.20)";
          ctx.fill();

          // Raised blank stud top
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fillStyle = adjustHexColor(baseHex, mult * 1.07);
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = adjustHexColor(baseHex, mult * 0.78);
          ctx.stroke();

          // Glossy stud bevel glint
          ctx.beginPath();
          ctx.arc(cx - 2, cy - 2, rad * 0.58, Math.PI * 0.9, Math.PI * 1.82);
          ctx.strokeStyle = "rgba(255,255,255,0.2)";
          ctx.lineWidth = 2.0;
          ctx.stroke();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.5, rx * 0.5), Math.max(0.5, ry * 0.5));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, brickAnisotropy);
  tex.needsUpdate = true;
  absAlbedoCache.set(key, tex);
  return tex;
}

export interface AbsBrickMatOptions {
  mode?: "studs" | "plank" | "smooth-tile";
  repeatX?: number;
  repeatY?: number;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  emissive?: number;
  emissiveIntensity?: number;
  normalStrength?: number;
}

/**
 * Cinema-Grade Glossy Injection-Molded ABS Plastic Brick Material (`MeshPhysicalMaterial`).
 * Replaces flat 2006 MeshLambertMaterial with crisp specular bevels, clearcoat reflections & blank studs!
 */
export function makeAbsBrickMaterial(
  baseHex: number,
  opts: AbsBrickMatOptions = {},
): THREE.MeshPhysicalMaterial {
  const mode = opts.mode ?? "studs";
  const repeatX = opts.repeatX ?? 1;
  const repeatY = opts.repeatY ?? 1;
  const roughness = opts.roughness ?? (mode === "plank" ? 0.46 : 0.42);
  const metalness = opts.metalness ?? 0.02;
  const clearcoat = opts.clearcoat ?? 0.24;
  const clearcoatRoughness = opts.clearcoatRoughness ?? 0.38;
  const emissive = opts.emissive ?? 0x000000;
  const emissiveIntensity = opts.emissiveIntensity ?? 0;
  const normalStrength = opts.normalStrength ?? (mode === "plank" ? 0.48 : 0.56);

  const key = `${baseHex}_${mode}_${repeatX}_${repeatY}_${roughness}_${metalness}_${clearcoat}_${emissive}_${emissiveIntensity}_${normalStrength}`;
  const cached = absMatCache.get(key);
  if (cached) return cached;

  const map = getSharedAbsAlbedoMap(baseHex, mode, repeatX, repeatY);
  const normalMap = getSharedAbsNormalMap(mode, repeatX, repeatY);

  const mat = new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : baseHex,
    ...(map ? { map } : {}),
    ...(normalMap ? { normalMap, normalScale: new THREE.Vector2(normalStrength, normalStrength) } : {}),
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    reflectivity: 0.36,
    envMapIntensity: 0.18,
    emissive,
    emissiveIntensity,
  });
  absMatCache.set(key, mat);
  return mat;
}

/**
 * High-Dopamine Translucent Glowing ABS Brick ("Trans-Neon" Cyan / Magenta / Lime / Yellow / Violet).
 * Gives authentic slot-machine / collector-brick HDR glow without washing out the scene!
 */
export function makeTransNeonBrickMaterial(
  baseHex: number,
  opts: { opacity?: number; emissiveIntensity?: number; roughness?: number } = {},
): THREE.MeshPhysicalMaterial {
  const opacity = opts.opacity ?? 0.86;
  const emissiveIntensity = opts.emissiveIntensity ?? 0.92;
  const roughness = opts.roughness ?? 0.09;
  const key = `tn_${baseHex}_${opacity}_${emissiveIntensity}_${roughness}`;
  const cached = transMatCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshPhysicalMaterial({
    color: baseHex,
    emissive: baseHex,
    emissiveIntensity,
    transparent: true,
    opacity,
    roughness,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.95,
    envMapIntensity: 1.2,
  });
  transMatCache.set(key, mat);
  return mat;
}

/**
 * 24K Mirror Electroplated Chrome-Gold (or Iridescent Chrome) ABS Brick Material.
 */
export function makeChromeGoldBrickMaterial(
  baseHex = 0xfacc15,
  opts: { roughness?: number; metalness?: number; emissiveHex?: number; emissiveIntensity?: number } = {},
): THREE.MeshPhysicalMaterial {
  const roughness = opts.roughness ?? 0.14;
  const metalness = opts.metalness ?? 0.92;
  const emissiveHex = opts.emissiveHex ?? 0x713f12;
  const emissiveIntensity = opts.emissiveIntensity ?? 0.2;
  const key = `cg_${baseHex}_${roughness}_${metalness}_${emissiveHex}_${emissiveIntensity}`;
  const cached = chromeMatCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshPhysicalMaterial({
    color: baseHex,
    emissive: emissiveHex,
    emissiveIntensity,
    metalness,
    roughness,
    clearcoat: 0.96,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.48,
  });
  chromeMatCache.set(key, mat);
  return mat;
}

/**
 * Adds a real micro-beveled ABS brick with optional physical 3D blank cylindrical studs on top.
 * Ideal for close-up foreground hero props (kiosk, jackpot chest, upgrade signs, whale monument).
 */
export function addBeveledAbsBrick(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  opts: {
    bevel?: number;
    studsX?: number;
    studsZ?: number;
    studMat?: THREE.Material;
    castShadow?: boolean;
    receiveShadow?: boolean;
  } = {},
): THREE.Mesh {
  const bevel = Math.min(opts.bevel ?? 0.045, Math.min(w, h, d) * 0.22);
  const geo = new RoundedBoxGeometry(w, h, d, 2, bevel);
  const brick = new THREE.Mesh(geo, mat);
  brick.position.set(x, y, z);
  brick.castShadow = opts.castShadow ?? true;
  brick.receiveShadow = opts.receiveShadow ?? true;
  parent.add(brick);

  const sx = opts.studsX ?? 0;
  const sz = opts.studsZ ?? 0;
  if (sx > 0 && sz > 0) {
    const stepX = w / sx;
    const stepZ = d / sz;
    const studR = Math.min(stepX, stepZ) * 0.31;
    const studH = Math.min(0.14, Math.max(0.06, studR * 0.52));
    const studGeo = new THREE.CylinderGeometry(studR * 0.94, studR, studH, 12);
    const sMat = opts.studMat ?? mat;
    for (let ix = 0; ix < sx; ix++) {
      for (let iz = 0; iz < sz; iz++) {
        const stud = new THREE.Mesh(studGeo, sMat);
        stud.position.set(
          -w * 0.5 + (ix + 0.5) * stepX,
          h * 0.5 + studH * 0.45,
          -d * 0.5 + (iz + 0.5) * stepZ,
        );
        stud.castShadow = opts.castShadow ?? true;
        stud.receiveShadow = opts.receiveShadow ?? true;
        brick.add(stud);
      }
    }
  }
  return brick;
}

/**
 * Scheme A Signature Segmented Glowing Translucent ABS Brick Ground Ring!
 * Matches the split neon-lime / electric-cyan glowing brick ring under characters' feet.
 */
export function createSegmentedNeonBrickRing(
  colorAHex: number,
  colorBHex = colorAHex,
  innerRadius = 0.94,
  outerRadius = 1.24,
  segments = 12,
): THREE.Group {
  const group = new THREE.Group();
  const radius = (innerRadius + outerRadius) * 0.5;
  const thickness = outerRadius - innerRadius;
  const arcSpan = (Math.PI * 2) / segments;
  const segLen = Math.max(0.18, radius * arcSpan * 0.84);
  const segGeo = new RoundedBoxGeometry(segLen, 0.14, thickness, 2, 0.036);

  const matA = makeTransNeonBrickMaterial(colorAHex, { opacity: 0.92, emissiveIntensity: 0.58, roughness: 0.22 });
  const matB =
    colorBHex === colorAHex
      ? matA
      : makeTransNeonBrickMaterial(colorBHex, { opacity: 0.92, emissiveIntensity: 0.58, roughness: 0.22 });

  const rawSegments = new THREE.Group();
  for (let i = 0; i < segments; i++) {
    const theta = i * arcSpan;
    // Split smoothly into two glowing halves (neon-lime left/front + electric-cyan right/back)
    const useB = colorBHex !== colorAHex && i >= Math.floor(segments / 2);
    const seg = new THREE.Mesh(segGeo, useB ? matB : matA);
    seg.position.set(Math.cos(theta) * radius, 0.07, Math.sin(theta) * radius);
    seg.rotation.y = -theta + Math.PI * 0.5;
    seg.castShadow = false;
    seg.receiveShadow = false;
    rawSegments.add(seg);
  }
  // Batch all 12 brick segments into 1–2 draw calls!
  const mergedSegs = mergeStaticMeshes(rawSegments, { forceNoShadow: true });
  segGeo.dispose();
  while (mergedSegs.children.length > 0) {
    group.add(mergedSegs.children[0]!);
  }

  // Crisp colored underglow ring without additive white blowout on sunlit grass/floors
  const glowColor = new THREE.Color(colorAHex).lerp(new THREE.Color(colorBHex), 0.5);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(innerRadius * 0.88, outerRadius * 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.02;
  group.add(halo);

  return group;
}

/**
 * Scheme A Signature 1-Draw-Call "1x1 Translucent Glossy ABS Round-Tile Ocean" GLSL Shader!
 * Renders thousands of sparkling electric-turquoise & azure 1x1 plastic ocean tiles with
 * raised blank round studs, sunlit clearcoat specular glints, animated swells, underwater
 * translucent caustics, and crisp blocky white brick surf foam — locked at 60 FPS!
 */
export function createBrickOceanShaderMaterial(
  shallowHex: number,
  deepHex: number,
  foamHex: number,
  channelHalfWidth: number,
  causticsTex?: THREE.Texture | null,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uBank: { value: channelHalfWidth },
      uCells: { value: causticsTex ?? null },
      uHasCells: { value: causticsTex ? 1.0 : 0.0 },
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(shallowHex) },
      uDeepColor: { value: new THREE.Color(deepHex) },
      uFoamColor: { value: new THREE.Color(foamHex) },
      uFogColor: { value: new THREE.Color(0x38bdf8) },
      uFogNear: { value: 145 },
      uFogFar: { value: 760 },
      uTileSize: { value: 1.35 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying float vDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBank;
      uniform sampler2D uCells;
      uniform float uHasCells;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTileSize;
      varying vec3 vWorldPos;
      varying float vDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float t = uTime;

        // World-space 1x1 ABS ocean brick grid + distance LOD fade to stay 100% moire-free
        vec2 gridPos = wp / uTileSize;
        vec2 cellId = floor(gridPos);
        vec2 uv = fract(gridPos) - 0.5;
        float brickLOD = 1.0 - smoothstep(42.0, 155.0, vDepth);
        float tileRand = hash21(cellId);

        // Stepped ocean wave swell quantized softly per brick so individual tiles shimmer like LEGO ocean plates!
        float swellRaw = 0.5 + 0.5 * sin(cellId.y * 0.42 + t * 2.15 + sin(cellId.x * 0.34 - t * 1.1) * 1.5);
        float waveRipple = sin(wp.y * 0.55 - t * 2.4 + wp.x * 0.25) * 0.5 + 0.5;
        float plateStep = smoothstep(0.28, 0.82, swellRaw * 0.68 + tileRand * 0.32);

        // Analytical 1x1 round-tile plate silhouette + raised blank cylindrical center stud!
        float dist = length(uv);
        float fw = max(0.015, fwidth(dist) * 1.15);
        float roundPlate = 1.0 - smoothstep(0.455 - fw, 0.485 + fw, dist);
        float plateRim = smoothstep(0.36, 0.455, dist) * roundPlate;
        float studDisc = 1.0 - smoothstep(0.22 - fw, 0.265 + fw, dist);
        float studRim = smoothstep(0.16, 0.245, dist) * studDisc;

        // Analytical tilted normal for glossy plastic specular highlights on EVERY tile & stud!
        vec2 radial = dist > 0.001 ? uv / dist : vec2(0.0);
        vec2 tilt = radial * (studRim * 0.58 + plateRim * 0.44) * brickLOD;
        tilt += vec2(cos(cellId.x * 0.5 + t * 1.8), sin(cellId.y * 0.5 + t * 2.0)) * 0.09;
        vec3 N = normalize(vec3(tilt.x, 1.0, tilt.y));
        vec3 L = normalize(vec3(0.42, 0.78, 0.46));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(L + V);

        float ndl = max(0.28, dot(N, L));
        float spec = pow(max(0.0, dot(N, H)), 46.0) * (0.45 + 0.75 * brickLOD);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);

        // Luminous electric-turquoise base mixed with deeper azure sub-plates & translucent under-glow
        float bankFactor = pow(clamp(abs(wp.x) / max(1.0, uBank), 0.0, 1.0), 1.45);
        vec3 deepCol = uDeepColor * 0.82;
        vec3 brightCol = mix(uShallowColor, vec3(0.18, 0.96, 1.0), 0.38);
        vec3 col = mix(deepCol, brightCol, clamp(0.28 + plateStep * 0.46 + bankFactor * 0.32, 0.0, 1.0));

        // Subtle dark grout/water channel between circular 1x1 plastic plates
        col = mix(col * 0.72, col * (0.94 + 0.14 * ndl), mix(1.0, roundPlate, brickLOD * 0.85));
        // Raised translucent blank stud catches extra warm-cyan top bounce
        col += vec3(0.08, 0.22, 0.26) * studDisc * brickLOD;
        col += vec3(0.22, 0.32, 0.36) * studRim * brickLOD * 0.65;

        // Underwater shimmering caustics glowing THROUGH translucent cyan plastic tiles!
        if (uHasCells > 0.5) {
          vec2 current = vec2(sin(wp.y * 0.42 + t * 0.75), cos(wp.x * 0.48 - t * 0.55)) * 0.075;
          vec2 lens = texture2D(uCells, wp * vec2(0.088, 0.074) + current + vec2(t * 0.008, -t * 0.004)).rg;
          float caust = (1.0 - smoothstep(0.02, 0.12, lens.r)) * (0.35 + 0.65 * brickLOD);
          col += vec3(0.32, 0.95, 1.0) * caust * 0.32;
        }

        // Crisp glossy ABS clearcoat sun sparkle & sky fresnel reflection
        col += vec3(1.0, 0.98, 0.88) * spec * (0.65 + 0.55 * waveRipple);
        col = mix(col, vec3(0.75, 0.97, 1.0), fresnel * 0.28);

        // Blocky quantized white ABS surf foam plates hugging banks & pier edge!
        float edgeDist = uBank - abs(vWorldPos.x);
        float foamWave = sin(cellId.y * 0.65 + t * 2.8) * 0.55;
        float bankFoam = (1.0 - smoothstep(0.2, 1.85 + foamWave, edgeDist));
        float pierFoam = (1.0 - smoothstep(0.2, 2.35 + sin(cellId.x * 0.75 + t * 2.9) * 0.5, abs(vWorldPos.z + 3.6)));
        float foamMask = smoothstep(0.32, 0.68, max(bankFoam, pierFoam));
        // Give foam plates a crisp 1x1 white brick bevel look too!
        vec3 whiteBrickFoam = uFoamColor * mix(0.86, 1.05, roundPlate * 0.7 + 0.3);
        col = mix(col, whiteBrickFoam, foamMask * 0.92);

        // Atmospheric distance fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vDepth);
        col = mix(col, uFogColor, fogFactor);

        float alpha = mix(0.86, 0.96, max(foamMask, studDisc * 0.35 * brickLOD));
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Collapses hundreds of static meshes in a group by shared material & shadow flags into a handful
 * of GPU draw calls (often 10x–40x fewer draw calls with zero visual change!).
 * Automatically skips meshes marked with `userData.noMerge` or `userData.clickAction` and disposes
 * intermediate cloned geometries cleanly.
 */
export function mergeStaticMeshes(
  source: THREE.Object3D,
  opts: { forceNoShadow?: boolean; disposeSourceGeometries?: boolean } = {},
): THREE.Group {
  source.updateMatrixWorld(true);
  const buckets = new Map<
    string,
    { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; geos: THREE.BufferGeometry[] }
  >();
  const matIds = new WeakMap<THREE.Material, number>();
  let nextMatId = 1;
  const getMatId = (m: THREE.Material) => {
    let id = matIds.get(m);
    if (!id) {
      id = nextMatId++;
      matIds.set(m, id);
    }
    return id;
  };

  const passthrough: THREE.Object3D[] = [];
  const sourceGeosToDispose = new Set<THREE.BufferGeometry>();

  source.traverse((obj) => {
    if (obj === source) return;
    if (obj instanceof THREE.Sprite || obj instanceof THREE.Light) {
      passthrough.push(obj);
      return;
    }
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material) || obj.userData.noMerge || obj.userData.clickAction) {
      passthrough.push(obj);
      return;
    }
    const srcGeo = obj.geometry;
    if (!srcGeo || !srcGeo.attributes.position) return;
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    g.applyMatrix4(obj.matrixWorld);
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== "position" && attr !== "normal" && attr !== "uv") {
        g.deleteAttribute(attr);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const castS = opts.forceNoShadow ? false : obj.castShadow;
    const recvS = opts.forceNoShadow ? false : obj.receiveShadow;
    const mat = obj.material;
    const key = `${getMatId(mat)}_${castS ? 1 : 0}_${recvS ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat, castShadow: castS, receiveShadow: recvS, geos: [] };
      buckets.set(key, bucket);
    }
    bucket.geos.push(g);
    if (opts.disposeSourceGeometries) sourceGeosToDispose.add(srcGeo);
  });

  const out = new THREE.Group();
  for (const b of buckets.values()) {
    if (b.geos.length === 0) continue;
    const merged = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    out.add(mesh);
  }

  for (const obj of passthrough) {
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    obj.matrixWorld.decompose(pos, quat, scl);
    obj.position.copy(pos);
    obj.quaternion.copy(quat);
    obj.scale.copy(scl);
    out.add(obj);
  }

  for (const g of sourceGeosToDispose) g.dispose();
  return out;
}
