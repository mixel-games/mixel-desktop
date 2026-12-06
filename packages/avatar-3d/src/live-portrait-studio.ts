import * as THREE from "three";
import { createDisposalBag, disposeBag } from "./materials";
import { buildToyAvatarRig } from "./builder";
import { STARTER_MINT_RECIPE } from "./presets";
import type { ToyAvatarRecipe } from "./types";

export interface Live3DPortraitOptions {
  /** Output canvas size in px (default 256; rendered at 1.5x supersampling for crisp SSAA). */
  size?: number;
  /** Slight 3/4 hero turn in radians (default 0.24). */
  yaw?: number;
  /** Vertical focus ratio from bottom=0 to top=1 (default 0.74 for head & shoulders). */
  focusRatio?: number;
  /** Camera distance multiplier relative to avatar height (default 0.86). */
  distanceMult?: number;
  /** Optional scene environment map (PMREM) so chrome/holo finishes shine cleanly. */
  environment?: THREE.Texture | null;
}

/**
 * Mixel Visual v4.0 Offscreen 3D Studio Portrait Baker:
 * Captures a real 3-point studio-lit 3D bust snapshot of any live avatar (Meshy GLB or Blind-Box 3D rig)
 * onto a transparent HTMLCanvasElement using the existing WebGLRenderer (zero extra WebGL contexts!).
 */
export function bakeLive3DPortraitCanvas(
  renderer: THREE.WebGLRenderer,
  subject: THREE.Object3D,
  opts: Live3DPortraitOptions = {},
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;

  const outSize = opts.size ?? 256;
  const rtSize = Math.min(512, Math.round(outSize * 1.5));
  const yaw = opts.yaw ?? 0.24;
  const focusRatio = opts.focusRatio ?? 0.74;
  const distanceMult = opts.distanceMult ?? 0.84;

  // Save subject's live scene attachment & transform so we restore it identically
  const origParent = subject.parent;
  const origPos = subject.position.clone();
  const origQuat = subject.quaternion.clone();
  const origScale = subject.scale.clone();
  const origVisible = subject.visible;

  // Save renderer state
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevExposure = renderer.toneMappingExposure;
  const prevAutoClear = renderer.autoClear;

  const studioScene = new THREE.Scene();
  if (opts.environment) {
    studioScene.environment = opts.environment;
  }

  // Nintendo / Pop-Mart 3-Point Studio Portrait Lighting
  studioScene.add(new THREE.HemisphereLight("#eef8ff", "#475569", 1.15));
  const key = new THREE.DirectionalLight("#fff5e8", 1.85);
  key.position.set(1.8, 2.8, 3.2);
  studioScene.add(key);
  const fill = new THREE.DirectionalLight("#ffe4d4", 0.72);
  fill.position.set(-2.2, 1.2, 2.4);
  studioScene.add(fill);
  const rim = new THREE.DirectionalLight("#7dd3fc", 1.2);
  rim.position.set(-1.4, 2.6, -2.8);
  studioScene.add(rim);

  const stagePivot = new THREE.Group();
  studioScene.add(stagePivot);

  let rt: THREE.WebGLRenderTarget | null = null;
  try {
    subject.visible = true;
    subject.position.set(0, 0, 0);
    subject.quaternion.identity();
    subject.scale.set(1, 1, 1);
    stagePivot.add(subject);
    stagePivot.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(subject);
    const height = Math.max(0.5, box.max.y - box.min.y);
    const center = box.getCenter(new THREE.Vector3());
    subject.position.set(-center.x, -box.min.y, -center.z);
    stagePivot.rotation.y = yaw;
    stagePivot.updateMatrixWorld(true);

    // 85mm portrait telephoto lens (fov=32) for flattering, distortion-free designer toy framing!
    const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 30);
    const targetY = height * focusRatio;
    const dist = height * distanceMult;
    cam.position.set(0, targetY + height * 0.03, dist);
    cam.lookAt(0, targetY, 0);

    rt = new THREE.WebGLRenderTarget(rtSize, rtSize, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
    });

    renderer.setRenderTarget(rt);
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.toneMappingExposure = 1.06;
    renderer.clear(true, true, true);
    renderer.render(studioScene, cam);

    const pixels = new Uint8Array(rtSize * rtSize * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, rtSize, rtSize, pixels);

    // Flip WebGL bottom-up pixels onto temporary high-res canvas, then smooth-downsample to outSize
    const rawCanvas = document.createElement("canvas");
    rawCanvas.width = rtSize;
    rawCanvas.height = rtSize;
    const rawCtx = rawCanvas.getContext("2d");
    if (!rawCtx) return null;

    const imgData = rawCtx.createImageData(rtSize, rtSize);
    const rowBytes = rtSize * 4;
    for (let y = 0; y < rtSize; y++) {
      const srcOffset = (rtSize - 1 - y) * rowBytes;
      const dstOffset = y * rowBytes;
      imgData.data.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
    }
    rawCtx.putImageData(imgData, 0, 0);

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outSize;
    outCanvas.height = outSize;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) return rawCanvas;
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = "high";
    outCtx.drawImage(rawCanvas, 0, 0, outSize, outSize);
    return outCanvas;
  } finally {
    // Restore subject to its exact original scene slot & transform
    stagePivot.remove(subject);
    subject.position.copy(origPos);
    subject.quaternion.copy(origQuat);
    subject.scale.copy(origScale);
    subject.visible = origVisible;
    if (origParent) origParent.add(subject);

    // Restore renderer state cleanly
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMappingExposure = prevExposure;
    renderer.autoClear = prevAutoClear;
    rt?.dispose();
  }
}

/**
 * Convenience one-liner: builds a temporary 3D Blind-Box or street-toy avatar from a recipe,
 * renders a real studio-lit 3D bust portrait canvas, and disposes all temporary GPU memory immediately.
 */
export function bakeLive3DPortraitFromRecipe(
  renderer: THREE.WebGLRenderer,
  recipe: Partial<ToyAvatarRecipe>,
  opts: Live3DPortraitOptions = {},
): HTMLCanvasElement | null {
  const resolved: ToyAvatarRecipe = {
    ...STARTER_MINT_RECIPE,
    ...recipe,
    version: 2,
  };
  const bag = createDisposalBag();
  try {
    const { rig } = buildToyAvatarRig(bag, resolved);
    return bakeLive3DPortraitCanvas(renderer, rig.root, {
      focusRatio: resolved.headKind ? 0.68 : 0.72,
      distanceMult: resolved.headKind ? 0.92 : 0.86,
      ...opts,
    });
  } finally {
    disposeBag(bag);
  }
}
