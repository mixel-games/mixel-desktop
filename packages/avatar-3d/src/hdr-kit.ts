import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { getSharedAbsNormalMap, mergeStaticMeshes } from "./brick-kit";

/**
 * Shared Mixel Visual Standard v2.5 (Direction A+ Selective HDR & Toy-World Material Kit):
 * - Selective HDR UnrealBloomPass (threshold >= 1.46 so ONLY toneMapped=false Neon glows, zero milky veil!)
 * - Post-ACES sRGB ColorGrade shader calibrated per game genre (canyon / forge / boutique / metropolis)
 * - Glossy specular LEGO-stud terrain, volcanic obsidian studs, boutique hardwood, canyon cliffs, awnings & outlined world text
 */

export type MixelHdrPreset = "canyon" | "forge" | "boutique" | "metropolis" | "obsidian-stage";

export interface MixelHdrPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  render: () => void;
  resize: (width: number, height: number) => void;
  getSceneStats: () => { drawCalls: number; triangles: number };
  dispose: () => void;
}

const PRESET_PARAMS: Record<
  MixelHdrPreset,
  { bloomStrength: number; bloomRadius: number; bloomThreshold: number; sat: number; contrast: number; brightness: number; gamma: number; vignette: number }
> = {
  canyon: { bloomStrength: 0.2, bloomRadius: 0.28, bloomThreshold: 1.85, sat: 1.26, contrast: 1.1, brightness: -0.025, gamma: 1.09, vignette: 0.04 },
  forge: { bloomStrength: 0.22, bloomRadius: 0.28, bloomThreshold: 1.82, sat: 1.22, contrast: 1.13, brightness: -0.02, gamma: 1.06, vignette: 0.24 },
  boutique: { bloomStrength: 0.18, bloomRadius: 0.26, bloomThreshold: 1.88, sat: 1.28, contrast: 1.1, brightness: -0.03, gamma: 1.11, vignette: 0.04 },
  metropolis: { bloomStrength: 0.22, bloomRadius: 0.3, bloomThreshold: 1.85, sat: 1.26, contrast: 1.11, brightness: -0.025, gamma: 1.08, vignette: 0.04 },
  "obsidian-stage": { bloomStrength: 0.26, bloomRadius: 0.34, bloomThreshold: 1.78, sat: 1.16, contrast: 1.12, brightness: -0.01, gamma: 1.02, vignette: 0.28 },
};

/**
 * Fused ACES Filmic ToneMapping + Linear-to-sRGB + Mixel Midtone ColorGrade pass!
 * Eliminates an entire full-resolution EffectComposer pass & render-target swap per frame
 * compared to separate OutputPass + ColorGradeShaderPass while keeping identical visuals.
 */
function makeFusedOutputColorGradeShader(
  sat: number,
  contrast: number,
  brightness: number,
  gamma: number,
  vignette: number,
) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      toneMappingExposure: { value: 0.82 },
      uSaturation: { value: sat },
      uContrast: { value: contrast },
      uBrightness: { value: brightness },
      uGamma: { value: gamma },
      uVignette: { value: vignette },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uSaturation;
      uniform float uContrast;
      uniform float uBrightness;
      uniform float uGamma;
      uniform float uVignette;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(tDiffuse, vUv);
        vec3 raw = tex.rgb;
        if (any(isnan(raw)) || any(isinf(raw))) raw = vec3(0.0);
        tex.rgb = ACESFilmicToneMapping(clamp(raw, vec3(0.0), vec3(16.0)));
        tex = sRGBTransferOETF(tex);
        // Pull washed-out ACES highlight midtones back into deep, rich, comfortable Roblox-like saturation
        vec3 c = pow(max(tex.rgb, vec3(0.0)), vec3(uGamma)) + vec3(uBrightness);
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(luma), c, uSaturation);
        c = (c - 0.5) * uContrast + 0.5;
        if (uVignette > 0.001) {
          vec2 d = vUv - vec2(0.5);
          float vig = smoothstep(0.38, 0.88, length(d));
          c *= mix(1.0, 1.0 - uVignette, vig);
        }
        float a = (isnan(tex.a) || isinf(tex.a)) ? 1.0 : clamp(tex.a, 0.0, 1.0);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), a);
      }
    `,
  };
}

function makeSanitizeHdrShader(initW: number, initH: number) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1 / Math.max(1, initW), 1 / Math.max(1, initH)) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uTexel;
      varying vec2 vUv;

      bool isBadHdr(vec3 c) {
        return any(isnan(c)) || any(isinf(c));
      }

      vec3 clampHdr(vec3 c) {
        return clamp(c, vec3(0.0), vec3(16.0));
      }

      void main() {
        vec4 tex = texture2D(tDiffuse, vUv);
        vec3 c = tex.rgb;
        if (isBadHdr(c)) {
          vec3 acc = vec3(0.0);
          float cnt = 0.0;
          vec3 n1 = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;
          if (!isBadHdr(n1)) { acc += clampHdr(n1); cnt += 1.0; }
          vec3 n2 = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
          if (!isBadHdr(n2)) { acc += clampHdr(n2); cnt += 1.0; }
          vec3 n3 = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
          if (!isBadHdr(n3)) { acc += clampHdr(n3); cnt += 1.0; }
          vec3 n4 = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
          if (!isBadHdr(n4)) { acc += clampHdr(n4); cnt += 1.0; }
          c = cnt > 0.0 ? (acc / cnt) : vec3(0.0);
        } else {
          c = clampHdr(c);
        }
        float a = (isnan(tex.a) || isinf(tex.a)) ? 1.0 : clamp(tex.a, 0.0, 1.0);
        gl_FragColor = vec4(c, a);
      }
    `,
  };
}

export function createMixelHdrPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  preset: MixelHdrPreset = "canyon",
  initWidth = 1280,
  initHeight = 720,
): MixelHdrPipeline {
  // Ensure ACESFilmicToneMapping GLSL helper is injected into the fused output shader.
  if (renderer.toneMapping === THREE.NoToneMapping) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cfg = PRESET_PARAMS[preset];
  const w = Math.max(320, initWidth);
  const h = Math.max(240, initHeight);
  // Crisp HiDPI capped at 1.5x (1920x1080 on 720p viewport; 44% less GPU fillrate than 2x with razor-sharp detail!)
  const dpr = Math.max(1, Math.min(1.5, renderer.getPixelRatio() || 1));
  const rw = Math.round(w * dpr);
  const rh = Math.round(h * dpr);
  const hdrTarget = new THREE.WebGLRenderTarget(rw, rh, {
    type: THREE.HalfFloatType,
    samples: 2,
  });
  const composer = new EffectComposer(renderer, hdrTarget);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  let lastSceneDrawCalls = 0;
  let lastSceneTriangles = 0;
  const renderPass = new RenderPass(scene, camera);
  const origRenderPass = renderPass.render.bind(renderPass);
  renderPass.render = (r, writeBuffer, readBuffer, deltaTime, maskActive) => {
    origRenderPass(r, writeBuffer, readBuffer, deltaTime, maskActive);
    lastSceneDrawCalls = r.info.render.calls;
    lastSceneTriangles = r.info.render.triangles;
  };
  composer.addPass(renderPass);
  // Half-CSS-resolution Bloom cuts 5-mip separable Gaussian blur GPU fillrate by 8x–16x with smoother glow!
  const bw = Math.max(160, Math.round(w * 0.5));
  const bh = Math.max(120, Math.round(h * 0.5));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(bw, bh), cfg.bloomStrength, cfg.bloomRadius, cfg.bloomThreshold);
  bloomPass.setSize(bw, bh);
  composer.addPass(bloomPass);
  const outputGradePass = new ShaderPass(
    makeFusedOutputColorGradeShader(cfg.sat, cfg.contrast, cfg.brightness, cfg.gamma, cfg.vignette),
  );
  composer.addPass(outputGradePass);

  return {
    composer,
    bloomPass,
    render() {
      outputGradePass.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
      composer.render();
    },
    resize(nextW: number, nextH: number) {
      const cw = Math.max(320, nextW);
      const ch = Math.max(240, nextH);
      const nextDpr = Math.max(1, Math.min(1.5, renderer.getPixelRatio() || 1));
      const nbw = Math.max(160, Math.round(cw * 0.5));
      const nbh = Math.max(120, Math.round(ch * 0.5));
      composer.setPixelRatio(nextDpr);
      composer.setSize(cw, ch);
      // Re-clamp UnrealBloomPass internal mip render targets AFTER composer.setSize() so they NEVER expand to full DPR!
      bloomPass.setSize(nbw, nbh);
    },
    getSceneStats() {
      return { drawCalls: lastSceneDrawCalls, triangles: lastSceneTriangles };
    },
    dispose() {
      composer.dispose();
      hdrTarget.dispose();
    },
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext("2d")!];
}

function configureRepeat(tex: THREE.CanvasTexture, rx: number, ry: number, srgb = true): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface StudMaterialOptions {
  colorA: string;
  colorB: string;
  studCrownA: string;
  studCrownB: string;
  studEdge: string;
  bevelHighlight: string;
  seamShadow: string;
  repeatX: number;
  repeatZ: number;
  roughness?: number;
  metalness?: number;
  bumpScale?: number;
  envMapIntensity?: number;
}

export function createStudMaterial(opts: StudMaterialOptions): THREE.MeshStandardMaterial {
  const size = 256;
  // Dense crisp 8x8 Roblox/LEGO-plate micro-studs (avoids giant bleached white rings!)
  const cells = 8;
  const step = size / cells;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  bctx.fillStyle = "#5a5a5a";
  bctx.fillRect(0, 0, size, size);

  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = col * step;
      const y = row * step;
      const alt = (row + col) % 2 === 0;

      ctx.fillStyle = alt ? opts.colorA : opts.colorB;
      ctx.fillRect(x, y, step, step);

      ctx.fillStyle = opts.bevelHighlight;
      ctx.fillRect(x, y, step, 1.5);
      ctx.fillRect(x, y, 1.5, step);
      ctx.fillStyle = opts.seamShadow;
      ctx.fillRect(x, y + step - 1.5, step, 1.5);
      ctx.fillRect(x + step - 1.5, y, 1.5, step);

      const cx = x + step * 0.5;
      const cy = y + step * 0.5;
      const r = step * 0.27;

      ctx.fillStyle = opts.seamShadow;
      ctx.beginPath();
      ctx.arc(cx + 1.2, cy + 1.6, r + 0.8, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 1, cx, cy, r);
      grad.addColorStop(0, alt ? opts.studCrownA : opts.studCrownB);
      grad.addColorStop(0.66, alt ? opts.colorA : opts.colorB);
      grad.addColorStop(1, opts.studEdge);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = opts.bevelHighlight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1, Math.PI * 1.05, Math.PI * 1.75);
      ctx.stroke();

      bctx.fillStyle = "#e8e8e8";
      bctx.beginPath();
      bctx.arc(cx, cy, r, 0, Math.PI * 2);
      bctx.fill();
      bctx.strokeStyle = "#1e1e1e";
      bctx.lineWidth = 1.6;
      bctx.strokeRect(x + 0.8, y + 0.8, step - 1.6, step - 1.6);
    }
  }

  // Non-bleached velvety ABS stud surface: crisp bump/normal relief WITHOUT clearcoat white ceiling haze!
  const absNormal = getSharedAbsNormalMap("studs", opts.repeatX * 4, opts.repeatZ * 4);
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), opts.repeatX, opts.repeatZ, true),
    ...(absNormal
      ? { normalMap: absNormal, normalScale: new THREE.Vector2(0.5, 0.5) }
      : {
          bumpMap: configureRepeat(new THREE.CanvasTexture(b), opts.repeatX, opts.repeatZ, false),
          bumpScale: opts.bumpScale ?? 0.16,
        }),
    roughness: Math.max(opts.roughness ?? 0.56, 0.48),
    metalness: Math.min(opts.metalness ?? 0.02, 0.25),
    envMapIntensity: Math.min(opts.envMapIntensity ?? 0.15, 0.22),
  });
}

/** Iconic deep, rich, non-bleached Roblox emerald-stud grass material (zero milky white veil!). */
export function createEmeraldStudGrassMaterial(repeatX: number, repeatZ: number): THREE.MeshStandardMaterial {
  return createStudMaterial({
    colorA: "#05a817",
    colorB: "#028f11",
    studCrownA: "#1ed42f",
    studCrownB: "#11b822",
    studEdge: "#025e0a",
    bevelHighlight: "rgba(170, 255, 130, 0.22)",
    seamShadow: "rgba(1, 38, 6, 0.46)",
    repeatX,
    repeatZ,
    roughness: 0.58,
    bumpScale: 0.18,
    envMapIntensity: 0.14,
  });
}

/** Volcanic obsidian-slate studded forge foundry tiles (high contrast behind fiery HDR blades & lava!). */
export function createObsidianStudMaterial(repeatX: number, repeatZ: number): THREE.MeshStandardMaterial {
  return createStudMaterial({
    colorA: "#2b3344",
    colorB: "#222938",
    studCrownA: "#475569",
    studCrownB: "#394559",
    studEdge: "#111622",
    bevelHighlight: "rgba(251, 191, 36, 0.28)",
    seamShadow: "rgba(6, 9, 16, 0.72)",
    repeatX,
    repeatZ,
    roughness: 0.34,
    metalness: 0.28,
    bumpScale: 0.24,
    envMapIntensity: 0.48,
  });
}

/** Rich toasted caramel-oak checkered boutique hardwood tiles (zero bleached glare so colorful toys POP!). */
export function createBoutiqueFloorMaterial(repeatX: number, repeatZ: number): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 256);
  const step = 64;
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const alt = (r + col) % 2 === 0;
      ctx.fillStyle = alt ? "#ba7938" : "#a16226";
      ctx.fillRect(col * step, r * step, step, step);
      ctx.strokeStyle = "rgba(62, 26, 8, 0.46)";
      ctx.lineWidth = 3;
      ctx.strokeRect(col * step + 1.5, r * step + 1.5, step - 3, step - 3);
      ctx.fillStyle = "rgba(255, 224, 175, 0.14)";
      ctx.fillRect(col * step + 3, r * step + 3, step - 6, 3);
    }
  }
  const tileNormal = getSharedAbsNormalMap("smooth-tile", repeatX * 2, repeatZ * 2);
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), repeatX, repeatZ, true),
    ...(tileNormal ? { normalMap: tileNormal, normalScale: new THREE.Vector2(0.45, 0.45) } : {}),
    roughness: 0.54,
    metalness: 0.02,
    envMapIntensity: 0.15,
  });
}

/** Crisp dark-asphalt city road with glowing golden dashed center line & sidewalk curbs. */
export function createRoadAsphaltMaterial(repeatX = 1, repeatY = 6): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#2b3242";
  ctx.fillRect(0, 0, 256, 256);
  // Subtle speckled asphalt grit
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 131 + i * i) % 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.16)";
    ctx.fillRect(x, y, 3, 3);
  }
  // Crisp side curb lines
  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(6, 0, 8, 256);
  ctx.fillRect(242, 0, 8, 256);
  // Bright golden center dashes
  ctx.fillStyle = "#facc15";
  ctx.fillRect(122, 18, 12, 86);
  ctx.fillRect(122, 146, 12, 86);
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), repeatX, repeatY, true),
    roughness: 0.62,
    metalness: 0.08,
    envMapIntensity: 0.3,
  });
}

/** Rich warm cedar wood planks with grain streaks & nails. */
export function createWoodPlankMaterial(repeatX = 2, repeatY = 1, warmHex = "#b45c26"): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = warmHex;
  ctx.fillRect(0, 0, 256, 256);
  const plankH = 64;
  for (let i = 0; i < 4; i++) {
    const y = i * plankH;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 205, 145, 0.14)" : "rgba(55, 18, 4, 0.14)";
    ctx.fillRect(0, y, 256, plankH);
    ctx.fillStyle = "rgba(38, 14, 4, 0.62)";
    ctx.fillRect(0, y + plankH - 4, 256, 4);
    ctx.fillStyle = "rgba(255, 224, 180, 0.22)";
    ctx.fillRect(0, y, 256, 2);
  }
  const plankNormal = getSharedAbsNormalMap("plank", repeatX * 2, repeatY * 2);
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), repeatX, repeatY, true),
    ...(plankNormal ? { normalMap: plankNormal, normalScale: new THREE.Vector2(0.55, 0.55) } : {}),
    roughness: 0.56,
    metalness: 0.03,
    envMapIntensity: 0.16,
  });
}

/** Rich warm cocoa-earth blocky canyon cliff texture (authentic Roblox earth contrast behind emerald grass!). */
export function createCliffDirtMaterial(repeatX: number, repeatY: number, volcanic = false): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 256);
  const block = 32;
  const tones = volcanic
    ? ["#422119", "#351a14", "#542a1d", "#2c1716", "#632e1a"]
    : ["#5e3e29", "#4f3422", "#6c4932", "#432b1c", "#563926"];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const idx = (row * 7 + col * 13 + (row ^ col)) % tones.length;
      ctx.fillStyle = tones[idx]!;
      ctx.fillRect(col * block, row * block, block, block);
      ctx.fillStyle = volcanic ? "rgba(251, 146, 60, 0.14)" : "rgba(255, 224, 185, 0.09)";
      ctx.fillRect(col * block, row * block, block, 2.5);
      ctx.fillStyle = "rgba(18, 8, 3, 0.42)";
      ctx.fillRect(col * block, row * block + block - 3, block, 3);
      ctx.fillRect(col * block + block - 2, row * block, 2, block);
    }
  }
  const brickNormal = getSharedAbsNormalMap("smooth-tile", repeatX * 2, repeatY * 2);
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), repeatX, repeatY, true),
    ...(brickNormal ? { normalMap: brickNormal, normalScale: new THREE.Vector2(0.48, 0.48) } : {}),
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.13,
  });
}

/** Vibrant striped toy-market awning material. */
export function createStripedAwningMaterial(colorA = "#e11d48", colorB = "#f1e4cf"): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 64);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), 1, 1, true),
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.14,
  });
}

/** Stylized glossy toy-city building facade with bright sky-lit windows & trim bands. */
export function createWindowFacadeMaterial(wallHex: string, trimHex: string, windowHex = "#bae6fd"): THREE.MeshStandardMaterial {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 256);
  // Floor trim bands
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, y, 256, 8);
    for (let col = 0; col < 4; col++) {
      const wx = col * 64 + 12;
      const wy = y + 16;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(wx - 2, wy - 2, 44, 38);
      const wg = ctx.createLinearGradient(wx, wy, wx + 40, wy + 34);
      wg.addColorStop(0, "#ffffff");
      wg.addColorStop(0.35, windowHex);
      wg.addColorStop(1, "#38bdf8");
      ctx.fillStyle = wg;
      ctx.fillRect(wx, wy, 40, 34);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(wx + 4, wy + 4, 10, 24);
    }
  }
  const facadeNormal = getSharedAbsNormalMap("smooth-tile", 2, 2);
  return new THREE.MeshStandardMaterial({
    map: configureRepeat(new THREE.CanvasTexture(c), 1, 1, true),
    ...(facadeNormal ? { normalMap: facadeNormal, normalScale: new THREE.Vector2(0.4, 0.4) } : {}),
    roughness: 0.44,
    metalness: 0.08,
    envMapIntensity: 0.2,
  });
}

/** True HDR glowing Neon material (`toneMapped: false` triggers selective UnrealBloomPass!). */
export function createHdrGlowMaterial(r: number, g: number, b: number, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(r, g, b),
    toneMapped: false,
    transparent: opacity < 1,
    opacity,
    side: THREE.DoubleSide,
  });
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedAuraHaloTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, "rgba(10, 16, 28, 0.78)");
  g.addColorStop(0.52, "rgba(10, 16, 28, 0.42)");
  g.addColorStop(0.82, "rgba(10, 16, 28, 0.12)");
  g.addColorStop(1, "rgba(10, 16, 28, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadowTex = new THREE.CanvasTexture(c);
  return cachedContactShadowTex;
}

function getAuraHaloTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (cachedAuraHaloTex) return cachedAuraHaloTex;
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 48, 128, 128, 126);
  g.addColorStop(0, "rgba(255, 255, 255, 0)");
  g.addColorStop(0.45, "rgba(255, 255, 255, 0.18)");
  g.addColorStop(0.72, "rgba(255, 255, 255, 0.56)");
  g.addColorStop(0.88, "rgba(255, 255, 255, 0.14)");
  g.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle crisp celestial tick arcs for Nintendo/Roblox-surpassing prestige aura!
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.18;
    ctx.beginPath();
    ctx.arc(128, 128, 92, a0, a0 + 0.85);
    ctx.stroke();
  }
  cachedAuraHaloTex = new THREE.CanvasTexture(c);
  return cachedAuraHaloTex;
}

/**
 * Mixel Visual v4.0 Soft Ambient-Occlusion Contact Shadow disc.
 * Grounds avatars, wooden signs, and props cleanly so nothing looks "floating" in sunlit scenes.
 */
export function createSoftContactShadow(radius = 0.72, opacity = 0.44): THREE.Mesh {
  const tex = getContactShadowTexture();
  const mat = new THREE.MeshBasicMaterial({
    ...(tex ? { map: tex } : { color: "#0b1120" }),
    transparent: true,
    opacity: tex ? opacity : opacity * 0.45,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Mixel Visual v4.0 Dual-Layer Radiant Hero Aura Ring (crisp glowing core ring + feathered halo + contact shadow!).
 */
export function createNeonGroundRing(r = 0.55, g = 2.5, b = 0.32, inner = 0.82, outer = 0.98): THREE.Mesh {
  const mat = createHdrGlowMaterial(r, g, b, 0.92);
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 36), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.075;

  const haloTex = getAuraHaloTexture();
  if (haloTex) {
    const maxC = Math.max(1, r, g, b);
    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: new THREE.Color((r / maxC) * 1.45, (g / maxC) * 1.45, (b / maxC) * 1.45),
      toneMapped: false,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(outer * 2.75, outer * 2.75), haloMat);
    halo.position.z = -0.02;
    ring.add(halo);
  }
  return ring;
}

/** Radiant sunlit / volcanic HDR sky dome + blazing sun orb + stylized clouds. */
export function createSunlitSkyGroup(preset: MixelHdrPreset = "canyon"): THREE.Group {
  const group = new THREE.Group();
  const [c, ctx] = makeCanvas(32, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (preset === "forge") {
    grad.addColorStop(0.0, "#1c1230");
    grad.addColorStop(0.24, "#4c1d4f");
    grad.addColorStop(0.45, "#b9382c");
    grad.addColorStop(0.58, "#ff8b2b");
    grad.addColorStop(0.7, "#fde047");
    grad.addColorStop(1.0, "#ea580c");
  } else if (preset === "boutique") {
    grad.addColorStop(0.0, "#1d8cf8");
    grad.addColorStop(0.32, "#4cc9ff");
    grad.addColorStop(0.5, "#bbf0ff");
    grad.addColorStop(0.62, "#fff5cc");
    grad.addColorStop(1.0, "#ffd97d");
  } else {
    grad.addColorStop(0.0, "#0a72f5");
    grad.addColorStop(0.28, "#29a8ff");
    grad.addColorStop(0.46, "#8fe0ff");
    grad.addColorStop(0.56, "#fff2b2");
    grad.addColorStop(0.66, "#ffd166");
    grad.addColorStop(1.0, "#f59e0b");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);

  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  group.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(320, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
    ),
  );

  const sunColor = preset === "forge" ? new THREE.Color(2.15, 1.25, 0.35) : new THREE.Color(1.68, 1.48, 0.96);
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(preset === "forge" ? 13.5 : 9.5, 18, 16),
    new THREE.MeshBasicMaterial({ color: sunColor, toneMapped: false, fog: false }),
  );
  sun.position.set(22, 46, -215);
  group.add(sun);

  const cloudMat = new THREE.MeshStandardMaterial({
    color: preset === "forge" ? "#ffd2a6" : "#fffcf0",
    emissive: preset === "forge" ? "#f97316" : "#fde68a",
    emissiveIntensity: preset === "forge" ? 0.45 : 0.32,
    roughness: 0.9,
    fog: false,
  });
  const puffGeo = new THREE.SphereGeometry(2.6, 10, 8);
  const rawClouds = new THREE.Group();
  const coords: Array<[number, number, number, number]> = [
    [-56, 42, -92, 1.75],
    [52, 38, -86, 1.9],
    [-28, 48, -118, 2.0],
    [34, 46, -110, 1.75],
    [-78, 36, -24, 1.55],
    [78, 36, 12, 1.6],
  ];
  for (const [cx, cy, cz, sc] of coords) {
    const cl = new THREE.Group();
    cl.position.set(cx, cy, cz);
    cl.scale.setScalar(sc);
    for (const [ox, oy, oz, r] of [
      [0, 0, 0, 1.15],
      [-2.3, -0.35, 0.2, 0.85],
      [2.4, -0.3, -0.2, 0.9],
      [-1.0, 0.85, -0.3, 0.78],
      [1.2, 0.75, 0.25, 0.75],
    ] as Array<[number, number, number, number]>) {
      const p = new THREE.Mesh(puffGeo, cloudMat);
      p.position.set(ox, oy, oz);
      p.scale.set(r * 1.25, r * 0.75, r);
      cl.add(p);
    }
    rawClouds.add(cl);
  }
  // Collapse all 30 cloud puffs into 1 single GPU draw call!
  group.add(mergeStaticMeshes(rawClouds, { forceNoShadow: true }));
  puffGeo.dispose();
  return group;
}

/** Chunky blocky-voxel toy tree (emerald / autumn-gold / autumn-crimson). */
export function createToyTree(
  trunkMat: THREE.Material,
  leafMatA: THREE.Material,
  leafMatB: THREE.Material,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.0, 1.05), trunkMat);
  trunk.position.y = 1.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.55, 3.4), leafMatA);
  c1.position.y = 3.55;
  c1.castShadow = true;
  c1.receiveShadow = true;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 2.4), leafMatB);
  c2.position.y = 4.75;
  c2.castShadow = true;
  g.add(c2);

  const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 1.3), leafMatB);
  c3.position.y = 5.65;
  g.add(c3);

  g.scale.setScalar(scale);
  return g;
}

/** In-place redraw helper for outlined world text canvases (zero per-update Canvas/Texture allocation!). */
export function drawOutlinedTextToCanvas(
  canvas: HTMLCanvasElement,
  line1: string,
  line2: string,
  line1Color = "#ffffff",
  line2Color = "#4ade80",
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const sx = w / 460;
  const sy = h / 116;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(sx, sy);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";

  ctx.font = "900 34px 'Fredoka', 'Nunito', system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.strokeStyle = "#0b0e14";
  ctx.lineWidth = 11;
  ctx.strokeText(line1, 230, 48, 430);
  ctx.fillStyle = line1Color;
  ctx.fillText(line1, 230, 48, 430);

  if (line2) {
    ctx.font = "900 28px 'Fredoka', 'Nunito', system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.lineWidth = 9;
    ctx.strokeText(line2, 230, 92, 430);
    ctx.fillStyle = line2Color;
    ctx.fillText(line2, 230, 92, 430);
  }
  ctx.restore();
}

/** Updates an existing CanvasTexture in-place without allocating a new Canvas or WebGLTexture! */
export function updateOutlinedTextTexture(
  tex: THREE.CanvasTexture,
  line1: string,
  line2: string,
  line1Color = "#ffffff",
  line2Color = "#4ade80",
): void {
  const canvas = tex.image as HTMLCanvasElement | undefined;
  if (!canvas || typeof canvas.getContext !== "function") return;
  drawOutlinedTextToCanvas(canvas, line1, line2, line1Color, line2Color);
  tex.needsUpdate = true;
}

/** Crisp 2x Retina Roblox-style thick-outlined floating world text sprite (pair with toneMapped: false!). */
export function makeOutlinedTextTexture(
  line1: string,
  line2: string,
  line1Color = "#ffffff",
  line2Color = "#4ade80",
  compact = false,
): THREE.CanvasTexture {
  const [canvas] = makeCanvas(compact ? 512 : 920, compact ? 128 : 232);
  drawOutlinedTextToCanvas(canvas, line1, line2, line1Color, line2Color);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = compact ? 4 : 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
