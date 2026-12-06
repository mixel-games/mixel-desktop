import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { stripGlbEmbeddedImages } from "./sculpted-parts";
import { createAvatarAnimator } from "./animator";
import { buildToyAvatarRig } from "./builder";
import { createSoftContactShadow } from "./hdr-kit";
import { applySculptedClothMicroPBR, createDisposalBag, disposeBag } from "./materials";
import { STARTER_MINT_RECIPE } from "./presets";
import type { AvatarActionState, AvatarExpression, ToyAvatarInstance, ToyAvatarRecipe } from "./types";

export interface GLBAvatarSource {
  /** HTTP/relative URL to a rigged Direction A .glb model. */
  url?: string;
  /** Optional inline binary buffer (works offline inside strict sandboxed iframes without fetch). */
  buffer?: ArrayBuffer;
  /** Optional base64-encoded .glb payload (works inside single-file HTML bundles). */
  base64?: string;
  /** Optional separate walking animation .glb URL or base64/buffer (e.g. Meshy rig_model walking output). */
  walkUrl?: string;
  walkBase64?: string;
  /** Optional separate running animation .glb URL or base64/buffer (e.g. Meshy rig_model running output). */
  runUrl?: string;
  runBase64?: string;
  /** Normalized standing height in meters (defaults to Direction A standard 1.62m). */
  targetHeight?: number;
  /** Optional subtle matte-vinyl roughness override (robots only; humans use 5-Zone Cloth/Skin PBR). */
  roughnessOverride?: number;
  /** Optional outfit hue rotation in radians (recolors hoodie/beanie for NPC diversity while locking skin tone). */
  outfitHueShift?: number;
  /** Callback fired once the sculpted GLB replaces the instant procedural fallback. */
  onReady?: () => void;
}

interface ParsedAssetCacheEntry {
  gltf: GLTF;
  walkClip: THREE.AnimationClip | null;
  runClip: THREE.AnimationClip | null;
}

const assetCache = new Map<string, Promise<ParsedAssetCacheEntry>>();
const sharedLoader = new GLTFLoader();

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const clean = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Decode embedded GLB images directly via createImageBitmap(Blob) without using fetch(blob:...),
 * so sculpted GLB textures load 100% reliably inside Mixel's strict offline sandbox CSP (connect-src 'none')!
 */
async function decodeEmbeddedGlbTextures(arrayBuffer: ArrayBuffer): Promise<THREE.Texture[]> {
  const view = new DataView(arrayBuffer);
  if (arrayBuffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) return [];
  const jsonLen = view.getUint32(12, true);
  const jsonText = new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer, 20, jsonLen));
  const json = JSON.parse(jsonText) as {
    images?: Array<{ bufferView?: number; mimeType?: string }>;
    bufferViews?: Array<{ byteOffset?: number; byteLength: number }>;
  };
  const binHeaderOffset = 20 + jsonLen;
  if (binHeaderOffset + 8 > arrayBuffer.byteLength) return [];
  const binStart = binHeaderOffset + 8;

  const textures: THREE.Texture[] = [];
  for (const img of json.images ?? []) {
    if (img.bufferView == null) continue;
    const bv = json.bufferViews?.[img.bufferView];
    if (!bv) continue;
    const bytes = new Uint8Array(arrayBuffer, binStart + (bv.byteOffset ?? 0), bv.byteLength);
    const blob = new Blob([bytes], { type: img.mimeType || "image/jpeg" });
    try {
      let source: ImageBitmap | HTMLImageElement;
      if (typeof createImageBitmap === "function") {
        source = await createImageBitmap(blob);
      } else {
        source = await new Promise<HTMLImageElement>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = String(reader.result);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
      const tex = new THREE.Texture(source);
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      textures.push(tex);
    } catch {
      // Ignore individual decode failure
    }
  }
  return textures;
}

async function loadGltfOne(opts: { url?: string; buffer?: ArrayBuffer; base64?: string }): Promise<GLTF> {
  let rawBuf: ArrayBuffer | null = null;
  if (opts.buffer) {
    rawBuf = opts.buffer.slice(0);
  } else if (opts.base64) {
    rawBuf = base64ToArrayBuffer(opts.base64);
  } else if (opts.url) {
    const res = await fetch(opts.url);
    if (!res.ok) throw new Error(`Failed to fetch GLB: ${res.status}`);
    rawBuf = await res.arrayBuffer();
  }
  if (!rawBuf) {
    throw new Error("GLBAvatarSource requires url, buffer, or base64");
  }

  const [gltf, decodedTextures] = await Promise.all([
    sharedLoader.parseAsync(stripGlbEmbeddedImages(rawBuf), ""),
    decodeEmbeddedGlbTextures(rawBuf),
  ]);

  // Patch any material whose map failed to load under strict sandbox CSP (connect-src 'none')
  if (decodedTextures.length > 0) {
    const primaryTex = decodedTextures[0]!;
    gltf.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (!mat.map || !mat.map.image) {
            mat.map = primaryTex;
            mat.needsUpdate = true;
          }
        }
      }
    });
  }

  return gltf;
}

function cacheKeyFor(source: GLBAvatarSource): string | null {
  if (source.url) return `url:${source.url}|w:${source.walkUrl ?? ""}|r:${source.runUrl ?? ""}`;
  if (source.base64) return `b64:${source.base64.length}:${source.base64.slice(0, 32)}:${source.runBase64?.length ?? 0}`;
  return null;
}

async function resolveParsedAsset(source: GLBAvatarSource): Promise<ParsedAssetCacheEntry> {
  const key = cacheKeyFor(source);
  const loadFresh = async (): Promise<ParsedAssetCacheEntry> => {
    const gltf = await loadGltfOne(source);
    let walkClip: THREE.AnimationClip | null = null;
    let runClip: THREE.AnimationClip | null = null;

    // Detect embedded clips inside the primary GLB first
    for (const clip of gltf.animations) {
      const n = clip.name.toLowerCase();
      if (!walkClip && n.includes("walk")) walkClip = clip;
      if (!runClip && n.includes("run")) runClip = clip;
    }

    if (!walkClip && (source.walkUrl || source.walkBase64)) {
      const walkGltf = await loadGltfOne({ url: source.walkUrl, base64: source.walkBase64 });
      walkClip = walkGltf.animations[0] ?? null;
    }
    if (!runClip && (source.runUrl || source.runBase64)) {
      const runGltf = await loadGltfOne({ url: source.runUrl, base64: source.runBase64 });
      runClip = runGltf.animations[0] ?? null;
    }

    return { gltf, walkClip, runClip };
  };

  if (!key) return loadFresh();
  let pending = assetCache.get(key);
  if (!pending) {
    pending = loadFresh().catch((err) => {
      assetCache.delete(key);
      throw err;
    });
    assetCache.set(key, pending);
  }
  return pending;
}

function findBone(root: THREE.Object3D, patterns: RegExp[]): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found) return;
    const name = obj.name || "";
    if (patterns.some((re) => re.test(name))) {
      found = obj;
    }
  });
  return found;
}

function moveChildren(from: THREE.Object3D, to: THREE.Object3D): void {
  while (from.children.length > 0) {
    to.add(from.children[0]!);
  }
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Create a Direction A 3D avatar backed by a sculpted & rigged GLB model (e.g. Meshy `meshy-t2.5` + `mixamo`),
 * while spawning the lightweight procedural Direction A avatar immediately on frame 0 and seamlessly swapping
 * in the sculpted rigged mesh once loaded — preserving all 7 attachment sockets and the exact ToyAvatarInstance API!
 */
export function createToyAvatarWithGLB(
  recipe: Partial<ToyAvatarRecipe>,
  source: GLBAvatarSource,
): ToyAvatarInstance {
  const resolved: ToyAvatarRecipe = {
    ...STARTER_MINT_RECIPE,
    ...recipe,
    version: 2,
  };

  // Frame-0 procedural fallback so gameplay & rendering never stall waiting for GLB parse
  const bag = createDisposalBag();
  const { rig: procRig, sockets, face } = buildToyAvatarRig(bag, resolved);
  const procAnimator = createAvatarAnimator(procRig, face, resolved.expression);

  const outerRoot = new THREE.Group();
  outerRoot.name = "MixelToyAvatarGLB";
  outerRoot.add(procRig.root);

  let disposed = false;
  let glbMounted = false;
  let glbHolder: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runAction: THREE.AnimationAction | null = null;
  let activeClipAction: THREE.AnimationAction | null = null;
  let headBone: THREE.Object3D | null = null;
  let rightArmBone: THREE.Object3D | null = null;
  let leftArmBone: THREE.Object3D | null = null;
  let spineBone: THREE.Object3D | null = null;
  let baseHeadQuat = new THREE.Quaternion();
  let baseLeftArmQuat = new THREE.Quaternion();
  let baseRightArmQuat = new THREE.Quaternion();
  let leftDownAxis = new THREE.Vector3(0, 0, 1);
  let rightDownAxis = new THREE.Vector3(0, 0, -1);
  let leftFwdAxis = new THREE.Vector3(0, 1, 0);
  let rightFwdAxis = new THREE.Vector3(0, -1, 0);
  let leftArmAngleDown = 0;
  let rightArmAngleDown = 0;
  let leftArmAngleFwd = 0;
  let rightArmAngleFwd = 0;
  const tmpQuatA = new THREE.Quaternion();
  const tmpQuatB = new THREE.Quaternion();

  let currentAction: AvatarActionState = "idle";
  let currentExpr: AvatarExpression = resolved.expression;
  let lookYaw = 0;
  let lookPitch = 0;
  let elapsed = 0;
  let actionTime = 0;

  const clonedMaterials: THREE.Material[] = [];

  const switchSkeletalClip = (next: THREE.AnimationAction | null, timeScale = 1) => {
    if (next) next.timeScale = timeScale;
    if (next === activeClipAction) return;
    if (activeClipAction) {
      activeClipAction.fadeOut(0.18);
    }
    if (next) {
      next.reset().fadeIn(0.18).play();
    }
    activeClipAction = next;
  };

  void resolveParsedAsset(source)
    .then(({ gltf, walkClip, runClip }) => {
      if (disposed) return;

      const isRobotModel = resolved.body === "orbbot";
      const clone = SkeletonUtils.clone(gltf.scene);

      // Normalize standing height to Direction A standard (1.62m) with feet grounded cleanly at y = 0 FIRST
      // so every mesh's bind-pose matrixWorld row 1 maps exact vertex height -> [0..1] for 5-Zone PBR!
      clone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(clone);
      const rawH = Math.max(0.01, box.max.y - box.min.y);
      const targetH = source.targetHeight ?? 1.62;
      const uniformScale = targetH / rawH;
      clone.scale.multiplyScalar(uniformScale);
      clone.updateMatrixWorld(true);
      const normBox = new THREE.Box3().setFromObject(clone);
      const center = normBox.getCenter(new THREE.Vector3());
      clone.position.set(-center.x, -normBox.min.y, -center.z);
      clone.updateMatrixWorld(true);

      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          const e = m.matrixWorld.elements;
          const invH = 1 / Math.max(0.01, targetH);
          const heightRow = new THREE.Vector4(e[1] * invH, e[5] * invH, e[9] * invH, e[13] * invH);
          if (Array.isArray(m.material)) {
            m.material = m.material.map((mat) => {
              const c = mat.clone();
              clonedMaterials.push(c);
              if (c instanceof THREE.MeshStandardMaterial) {
                applySculptedClothMicroPBR(c, {
                  isRobot: isRobotModel,
                  roughnessOverride: source.roughnessOverride,
                  heightRow,
                  outfitHueShift: source.outfitHueShift,
                });
              }
              return c;
            });
          } else if (m.material) {
            const c = m.material.clone();
            clonedMaterials.push(c);
            if (c instanceof THREE.MeshStandardMaterial) {
              applySculptedClothMicroPBR(c, {
                isRobot: isRobotModel,
                roughnessOverride: source.roughnessOverride,
                heightRow,
                outfitHueShift: source.outfitHueShift,
              });
            }
            m.material = c;
          }
        }
      });

      glbHolder = new THREE.Group();
      glbHolder.name = "SculptedToyMesh";
      glbHolder.add(clone);
      const shadowDisc = createSoftContactShadow(targetH * 0.36, 0.42);
      shadowDisc.position.y = 0.022;
      glbHolder.add(shadowDisc);

      // Locate Mixamo / humanoid bones for live socket attachment & procedural overlays
      headBone = findBone(clone, [/head$/i, /mixamorig:?head$/i]);
      spineBone = findBone(clone, [/spine2$/i, /chest$/i, /spine1$/i, /spine$/i]);
      rightArmBone = findBone(clone, [/rightarm$/i, /arm_?r$/i]);
      leftArmBone = findBone(clone, [/leftarm$/i, /arm_?l$/i]);
      const rightHandBone = findBone(clone, [/righthand$/i, /hand_?r$/i]);
      const leftHandBone = findBone(clone, [/lefthand$/i, /hand_?l$/i]);

      // Compute exact parent-space rotation axes so arm lowering / forward carry / celebration
      // works identically on ANY Mixamo/Unity/Meshy rig regardless of shoulder/arm bone roll!
      clone.updateMatrixWorld(true);
      const computeArmAxes = (arm: THREE.Object3D | null, fallbackDirX: number) => {
        if (!arm || !arm.parent) {
          return {
            baseQuat: new THREE.Quaternion(),
            downAxis: new THREE.Vector3(0, 0, fallbackDirX > 0 ? -1 : 1),
            fwdAxis: new THREE.Vector3(0, fallbackDirX > 0 ? 1 : -1, 0),
          };
        }
        const baseQuat = arm.quaternion.clone();
        const armPos = new THREE.Vector3();
        arm.getWorldPosition(armPos);
        const childPos = new THREE.Vector3();
        if (arm.children[0]) {
          arm.children[0].getWorldPosition(childPos);
        } else {
          childPos.copy(armPos).add(new THREE.Vector3(fallbackDirX, 0, 0));
        }
        const armDir = childPos.sub(armPos).normalize();
        const worldDown = new THREE.Vector3(0, -1, 0);
        const worldFwd = new THREE.Vector3(0, 0, 1);

        const parentInvQuat = new THREE.Quaternion();
        arm.parent.getWorldQuaternion(parentInvQuat).invert();

        const downAxis = new THREE.Vector3().crossVectors(armDir, worldDown);
        if (downAxis.lengthSq() < 1e-4) downAxis.set(0, 0, fallbackDirX > 0 ? -1 : 1);
        downAxis.normalize().applyQuaternion(parentInvQuat).normalize();

        const fwdAxis = new THREE.Vector3().crossVectors(armDir, worldFwd);
        if (fwdAxis.lengthSq() < 1e-4) fwdAxis.set(0, fallbackDirX > 0 ? 1 : -1, 0);
        fwdAxis.normalize().applyQuaternion(parentInvQuat).normalize();

        return { baseQuat, downAxis, fwdAxis };
      };

      if (headBone) {
        baseHeadQuat = headBone.quaternion.clone();
      }
      const leftAxes = computeArmAxes(leftArmBone, 1);
      baseLeftArmQuat = leftAxes.baseQuat;
      leftDownAxis = leftAxes.downAxis;
      leftFwdAxis = leftAxes.fwdAxis;

      const rightAxes = computeArmAxes(rightArmBone, -1);
      baseRightArmQuat = rightAxes.baseQuat;
      rightDownAxis = rightAxes.downAxis;
      rightFwdAxis = rightAxes.fwdAxis;

      // Start immediately in relaxed natural standing pose (no initial T-pose frame!)
      leftArmAngleDown = 1.08;
      rightArmAngleDown = 1.02;
      if (leftArmBone) {
        leftArmBone.quaternion.copy(baseLeftArmQuat).premultiply(tmpQuatA.setFromAxisAngle(leftDownAxis, leftArmAngleDown));
      }
      if (rightArmBone) {
        rightArmBone.quaternion.copy(baseRightArmQuat).premultiply(tmpQuatA.setFromAxisAngle(rightDownAxis, rightArmAngleDown));
      }

      // The sculpted GLB already includes its sculpted hat/hair; clear procedural headwear from sockets.head before remounting!
      while (sockets.head.children.length > 0) {
        sockets.head.remove(sockets.head.children[0]!);
      }

      // Re-mount the 7 standard Mixel sockets cleanly onto the GLB rig while preserving externally attached gear!
      const invScale = 1 / uniformScale;
      const mountSocket = (
        sock: THREE.Group,
        parent: THREE.Object3D,
        pos: [number, number, number],
        compensateScale: boolean,
        rot?: [number, number, number],
      ) => {
        const temp = new THREE.Group();
        moveChildren(sock, temp);
        sock.removeFromParent();
        sock.position.set(...pos);
        sock.rotation.set(...(rot ?? [0, 0, 0]));
        sock.scale.setScalar(compensateScale ? invScale : 1);
        parent.add(sock);
        moveChildren(temp, sock);
      };

      mountSocket(sockets.head, headBone ?? glbHolder, headBone ? [0, 0.25 * invScale, 0] : [0, targetH * 0.92, 0], Boolean(headBone));
      mountSocket(sockets.faceFront, headBone ?? glbHolder, headBone ? [0, 0.1 * invScale, 0.22 * invScale] : [0, targetH * 0.84, 0.22], Boolean(headBone));
      mountSocket(sockets.neck, spineBone ?? glbHolder, spineBone ? [0, 0.22 * invScale, 0] : [0, targetH * 0.68, 0], Boolean(spineBone));
      mountSocket(sockets.back, spineBone ?? glbHolder, spineBone ? [0, 0.06 * invScale, -0.26 * invScale] : [0, targetH * 0.48, -0.28], Boolean(spineBone));
      mountSocket(sockets.waist, glbHolder, [0, targetH * 0.38, 0], false);
      mountSocket(
        sockets.handR,
        rightHandBone ?? glbHolder,
        rightHandBone ? [0, 0.08 * invScale, 0.02 * invScale] : [0.42, targetH * 0.45, 0.14],
        Boolean(rightHandBone),
        rightHandBone ? [Math.PI * 0.12, 0, Math.PI * 0.15] : undefined,
      );
      mountSocket(sockets.handL, leftHandBone ?? glbHolder, leftHandBone ? [0, 0.06 * invScale, 0.04 * invScale] : [-0.42, targetH * 0.45, 0.14], Boolean(leftHandBone));
      mountSocket(sockets.carry, glbHolder, [0, targetH * 0.48, 0.38], false);
      mountSocket(sockets.shoulderPet, glbHolder, [0.48, targetH * 0.84, 0.04], false);
      mountSocket(sockets.trail, glbHolder, [0, 0.08, -0.18], false);
      mountSocket(sockets.footAura, glbHolder, [0, 0.02, 0], false);

      // Bind real skeletal animations if provided
      mixer = new THREE.AnimationMixer(clone);
      if (walkClip) {
        walkAction = mixer.clipAction(walkClip);
        walkAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (runClip) {
        runAction = mixer.clipAction(runClip);
        runAction.setLoop(THREE.LoopRepeat, Infinity);
      }

      // Hide procedural fallback & mount sculpted GLB seamlessly
      procRig.root.visible = false;
      outerRoot.add(glbHolder);
      glbMounted = true;
      source.onReady?.();
    })
    .catch(() => {
      // Graceful fallback: keep procedural cartoon-outlined Direction A avatar active!
    });

  return {
    root: outerRoot,
    sockets,
    rig: procRig,
    recipe: resolved,
    setAction(next) {
      if (next !== currentAction) {
        currentAction = next;
        actionTime = 0;
      }
      procAnimator.setAction(next);
    },
    getAction() {
      return currentAction;
    },
    setExpression(expr) {
      currentExpr = expr;
      procAnimator.setExpression(expr);
    },
    setLookTarget(yawRad, pitchRad = 0) {
      lookYaw = Math.max(-0.65, Math.min(0.65, yawRad));
      lookPitch = Math.max(-0.35, Math.min(0.35, pitchRad));
      procAnimator.setLookTarget(yawRad, pitchRad);
    },
    update(dtSec, moveSpeedNormalized = 1) {
      const dt = Math.min(0.05, Math.max(0.001, dtSec));
      elapsed += dt;
      actionTime += dt;

      if (!glbMounted || !glbHolder) {
        procAnimator.update(dt, moveSpeedNormalized);
        return;
      }

      const speed = Math.max(0.35, Math.min(2.0, moveSpeedNormalized));
      if (currentAction === "run" && (runAction || walkAction)) {
        switchSkeletalClip(runAction ?? walkAction, runAction ? speed : speed * 1.35);
      } else if ((currentAction === "walk" || currentAction === "carry") && (walkAction || runAction)) {
        switchSkeletalClip(walkAction ?? runAction, speed);
      } else {
        switchSkeletalClip(null);
      }

      mixer?.update(dt);

      // Expressive toy-figurine root & bone polish across idle / jump / carry / swing / celebrate!
      let targetY = 0;
      let targetPitch = 0;
      let targetYaw = 0;
      let targetScaleY = 1;
      let targetLeftDown = 1.08;
      let targetRightDown = 1.0;
      let targetLeftFwd = 0.06;
      let targetRightFwd = 0.2;

      if (currentAction === "idle") {
        const breathe = Math.sin(elapsed * 2.8);
        targetScaleY = 1 + breathe * 0.015;
        targetLeftDown = 1.08 + breathe * 0.04;
        targetRightDown = 0.98 + breathe * 0.04;
        targetRightFwd = 0.24;
      } else if (currentAction === "jump") {
        targetY = 0.14;
        targetPitch = -0.08;
        targetLeftDown = -0.45;
        targetRightDown = -0.45;
      } else if (currentAction === "carry") {
        targetPitch = 0.08;
        targetLeftDown = 0.52;
        targetRightDown = 0.52;
        targetLeftFwd = 0.92;
        targetRightFwd = 0.92;
      } else if (currentAction === "swing") {
        const wave = Math.sin(Math.min(1, actionTime * 4.5) * Math.PI);
        targetYaw = -0.35 + wave * 0.85;
        targetPitch = 0.12 * wave;
        targetLeftDown = 1.05;
        targetRightDown = 0.35;
        targetRightFwd = -0.45 + wave * 1.65;
      } else if (currentAction === "celebrate") {
        targetY = Math.abs(Math.sin(elapsed * 6.8)) * 0.16;
        targetYaw = Math.sin(elapsed * 4.2) * 0.22;
        targetLeftDown = -0.78 + Math.sin(elapsed * 12) * 0.14;
        targetRightDown = -0.78 - Math.sin(elapsed * 12) * 0.14;
      }

      glbHolder.position.y = damp(glbHolder.position.y, targetY, 16, dt);
      glbHolder.rotation.x = damp(glbHolder.rotation.x, targetPitch, 14, dt);
      glbHolder.rotation.y = damp(glbHolder.rotation.y, targetYaw, 14, dt);
      glbHolder.scale.y = damp(glbHolder.scale.y, targetScaleY, 12, dt);

      // Apply exact parent-space arm quaternion poses when not driven by full Mixamo walk/run clips (or overlay arms during carry)
      if (!activeClipAction || currentAction === "carry") {
        leftArmAngleDown = damp(leftArmAngleDown, targetLeftDown, 14, dt);
        rightArmAngleDown = damp(rightArmAngleDown, targetRightDown, 14, dt);
        leftArmAngleFwd = damp(leftArmAngleFwd, targetLeftFwd, 14, dt);
        rightArmAngleFwd = damp(rightArmAngleFwd, targetRightFwd, 14, dt);

        if (leftArmBone) {
          tmpQuatA.setFromAxisAngle(leftDownAxis, leftArmAngleDown);
          tmpQuatB.setFromAxisAngle(leftFwdAxis, leftArmAngleFwd);
          leftArmBone.quaternion.copy(baseLeftArmQuat).premultiply(tmpQuatA).premultiply(tmpQuatB);
        }
        if (rightArmBone) {
          tmpQuatA.setFromAxisAngle(rightDownAxis, rightArmAngleDown);
          tmpQuatB.setFromAxisAngle(rightFwdAxis, rightArmAngleFwd);
          rightArmBone.quaternion.copy(baseRightArmQuat).premultiply(tmpQuatA).premultiply(tmpQuatB);
        }
      }

      if (headBone && !activeClipAction) {
        tmpQuatA.setFromEuler(new THREE.Euler(lookPitch, lookYaw, 0, "YXZ"));
        headBone.quaternion.copy(baseHeadQuat).multiply(tmpQuatA);
      }
      if (spineBone && currentExpr === "excited" && currentAction === "idle") {
        spineBone.rotation.y = Math.sin(elapsed * 4) * 0.08;
      }
    },
    dispose() {
      disposed = true;
      mixer?.stopAllAction();
      outerRoot.removeFromParent();
      clonedMaterials.forEach((m) => m.dispose());
      clonedMaterials.length = 0;
      disposeBag(bag);
    },
  };
}
