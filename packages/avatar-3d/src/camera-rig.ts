import * as THREE from "three";

/**
 * Mixel Standardized Roblox-Style 3D Orbit Camera Controller (`@mixel/avatar-3d`):
 * - Right Mouse Button (`e.button === 2`) drag rotates camera yaw (360°) & pitch smoothly.
 * - Mouse Wheel zooms camera distance within safe min/max bounds.
 * - Left Mouse Button is NEVER intercepted for ground movement (reserved for gameplay & UI; PC moves via WASD).
 * - Automatically suppresses browser context menu on the 3D viewport.
 * - `getMoveVector(forward, right)` aligns WASD movement seamlessly with the rotated camera yaw!
 */

export interface MixelCameraControllerOptions {
  /** Initial horizontal yaw in radians (0 = camera sits at +Z looking toward -Z). */
  defaultYaw?: number;
  /** Initial vertical elevation angle in radians above horizon. */
  defaultPitch?: number;
  /** Initial orbit distance from target. */
  defaultDistance?: number;
  minPitch?: number;
  maxPitch?: number;
  minDistance?: number;
  maxDistance?: number;
  /** Optional look-at Y height offset above ground target. */
  targetHeightOffset?: number;
  /** Horizontal sensitivity in radians per pixel. */
  yawSensitivity?: number;
  /** Vertical sensitivity in radians per pixel. */
  pitchSensitivity?: number;
  /** Wheel zoom sensitivity. */
  zoomSensitivity?: number;
  /** Exponential damping factor (higher = snappier). */
  damping?: number;
  /** Optional predicate returning false when camera orbit should be ignored (e.g. modal open). */
  isEnabled?: () => boolean;
}

export interface MixelCameraController {
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  isOrbiting: () => boolean;
  setAngles: (yaw: number, pitch?: number, distance?: number, immediate?: boolean) => void;
  reset: () => void;
  update: (dt: number) => void;
  /**
   * Converts camera-space directional input (`forward = W - S`, `right = D - A`)
   * into normalized world-space `{ x, z }` movement vector aligned with current camera yaw!
   */
  getMoveVector: (forward: number, right: number) => { x: number; z: number };
  /** Computes camera world position and lookAt target around `(targetX, targetY, targetZ)`. */
  computeOrbitCamera: (
    targetX: number,
    targetY: number,
    targetZ: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface MixelViewportGuardOptions {
  /** Allow native browser context menu on editable text inputs/textareas (default true). */
  allowEditable?: boolean;
  /** Suppress mouse Back/Forward side buttons (button 3 & 4) that can accidentally navigate away (default true). */
  blockHistoryButtons?: boolean;
}

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "image",
]);

function isEditableContextTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === "undefined" || !(target instanceof Element)) return false;
  if (target.closest("[data-allow-contextmenu]")) return true;
  if (typeof HTMLInputElement !== "undefined" && target instanceof HTMLInputElement) {
    return !NON_TEXT_INPUT_TYPES.has((target.type || "text").toLowerCase());
  }
  if (typeof HTMLTextAreaElement !== "undefined" && target instanceof HTMLTextAreaElement) {
    return true;
  }
  return (target as HTMLElement).isContentEditable === true;
}

interface GuardEntry {
  count: number;
  cleanup: () => void;
}

const VIEWPORT_GUARDS = new WeakMap<Window, GuardEntry>();

/**
 * Unified PC Browser-Game Right-Click & History-Button Guard (`@mixel/avatar-3d`):
 * - Installs capture-phase listeners on `window` so right-clicking ANYWHERE in the game
 *   (3D canvas, open Toy-Pop / Console modals, HUD drawers, side rails, or releasing a RMB
 *   camera drag over a button) NEVER pops up the browser context menu or triggers browser
 *   right-click gestures/navigation.
 * - Preserves native right-click copy/paste inside real text inputs (`<input>`, `<textarea>`,
 *   `contenteditable`) and elements marked `[data-allow-contextmenu]`.
 * - Reference-counted & idempotent across camera rigs, UI kits, and modals.
 */
export function installMixelGameContextMenuGuard(
  targetWindow: Window | undefined = typeof window !== "undefined" ? window : undefined,
  opts: MixelViewportGuardOptions = {},
): () => void {
  if (!targetWindow) return () => {};
  const existing = VIEWPORT_GUARDS.get(targetWindow);
  if (existing) {
    existing.count += 1;
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      existing.count -= 1;
      if (existing.count <= 0) {
        existing.cleanup();
        VIEWPORT_GUARDS.delete(targetWindow);
      }
    };
  }

  const allowEditable = opts.allowEditable ?? true;
  const blockHistoryButtons = opts.blockHistoryButtons ?? true;

  const onContextMenu = (e: MouseEvent) => {
    if (allowEditable && isEditableContextTarget(e.target)) return;
    e.preventDefault();
  };

  const onHistoryButton = (e: MouseEvent | PointerEvent) => {
    if (!blockHistoryButtons) return;
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
    }
  };

  targetWindow.addEventListener("contextmenu", onContextMenu, { capture: true });
  targetWindow.addEventListener("mousedown", onHistoryButton, { capture: true });
  targetWindow.addEventListener("auxclick", onHistoryButton, { capture: true });

  const entry: GuardEntry = {
    count: 1,
    cleanup: () => {
      targetWindow.removeEventListener("contextmenu", onContextMenu, { capture: true });
      targetWindow.removeEventListener("mousedown", onHistoryButton, { capture: true });
      targetWindow.removeEventListener("auxclick", onHistoryButton, { capture: true });
    },
  };
  VIEWPORT_GUARDS.set(targetWindow, entry);

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    entry.count -= 1;
    if (entry.count <= 0) {
      entry.cleanup();
      VIEWPORT_GUARDS.delete(targetWindow);
    }
  };
}

export function createMixelCameraController(
  element: HTMLElement | null,
  opts: MixelCameraControllerOptions = {},
): MixelCameraController {
  const defaultYaw = opts.defaultYaw ?? 0;
  const defaultPitch = opts.defaultPitch ?? 0.46;
  const defaultDistance = opts.defaultDistance ?? 14;
  const minPitch = opts.minPitch ?? 0.16;
  const maxPitch = opts.maxPitch ?? 1.18;
  const minDistance = opts.minDistance ?? 5.5;
  const maxDistance = opts.maxDistance ?? 56;
  const targetHeightOffset = opts.targetHeightOffset ?? 1.2;
  const yawSensitivity = opts.yawSensitivity ?? 0.0065;
  const pitchSensitivity = opts.pitchSensitivity ?? 0.0052;
  // Multiplicative Roblox-style wheel zoom (smooth ~15% distance step per wheel notch from close-up to panoramic overview!)
  const zoomSensitivity = opts.zoomSensitivity ?? 0.0014;
  const damping = opts.damping ?? 14;
  const isEnabled = opts.isEnabled ?? (() => true);

  let curYaw = defaultYaw;
  let curPitch = clamp(defaultPitch, minPitch, maxPitch);
  let curDist = clamp(defaultDistance, minDistance, maxDistance);

  let tgtYaw = curYaw;
  let tgtPitch = curPitch;
  let tgtDist = curDist;

  let activePtrId: number | null = null;
  let lastX = 0;
  let lastY = 0;

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!isEnabled()) return;
    // Strictly Right Mouse Button (button === 2) for PC camera orbit — NEVER steal Left Click!
    if (e.pointerType === "mouse" && e.button === 2) {
      e.preventDefault();
      activePtrId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        element?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture rejection
      }
      try {
        window.focus();
      } catch {
        // Ignore focus rejection
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (activePtrId === null || e.pointerId !== activePtrId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    tgtYaw -= dx * yawSensitivity;
    tgtPitch = clamp(tgtPitch + dy * pitchSensitivity, minPitch, maxPitch);
  };

  const endOrbit = (e: PointerEvent) => {
    if (activePtrId === null || e.pointerId !== activePtrId) return;
    activePtrId = null;
    try {
      if (element?.hasPointerCapture(e.pointerId)) {
        element.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const onBlur = () => {
    activePtrId = null;
  };

  const onWheel = (e: WheelEvent) => {
    if (!isEnabled()) return;
    e.preventDefault();
    const clampedDelta = clamp(e.deltaY, -240, 240);
    const factor = Math.exp(clampedDelta * zoomSensitivity);
    tgtDist = clamp(tgtDist * factor, minDistance, maxDistance);
  };

  let disposeViewportGuard: (() => void) | null = null;
  if (element && typeof window !== "undefined") {
    disposeViewportGuard = installMixelGameContextMenuGuard(window);
    element.addEventListener("contextmenu", onContextMenu);
    element.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endOrbit);
    window.addEventListener("pointercancel", endOrbit);
    window.addEventListener("blur", onBlur);
    element.addEventListener("wheel", onWheel, { passive: false });
  }

  return {
    get yaw() {
      return curYaw;
    },
    get pitch() {
      return curPitch;
    },
    get distance() {
      return curDist;
    },
    isOrbiting: () => activePtrId !== null,
    setAngles(yaw: number, pitch?: number, distance?: number, immediate = false) {
      tgtYaw = yaw;
      if (pitch !== undefined) tgtPitch = clamp(pitch, minPitch, maxPitch);
      if (distance !== undefined) tgtDist = clamp(distance, minDistance, maxDistance);
      if (immediate) {
        curYaw = tgtYaw;
        curPitch = tgtPitch;
        curDist = tgtDist;
      }
    },
    reset() {
      tgtYaw = defaultYaw;
      tgtPitch = clamp(defaultPitch, minPitch, maxPitch);
      tgtDist = clamp(defaultDistance, minDistance, maxDistance);
    },
    update(dt: number) {
      const k = 1 - Math.exp(-damping * Math.max(0.001, dt));
      curYaw += (tgtYaw - curYaw) * k;
      curPitch += (tgtPitch - curPitch) * k;
      curDist += (tgtDist - curDist) * k;
    },
    getMoveVector(forward: number, right: number): { x: number; z: number } {
      if (forward === 0 && right === 0) return { x: 0, z: 0 };
      // Camera sits at (+sin(yaw), +cos(yaw)) relative to target, so camera forward is (-sin(yaw), -cos(yaw))
      // and camera right is (+cos(yaw), -sin(yaw)).
      const sinY = Math.sin(curYaw);
      const cosY = Math.cos(curYaw);
      let wx = -sinY * forward + cosY * right;
      let wz = -cosY * forward - sinY * right;
      const len = Math.hypot(wx, wz);
      if (len > 1) {
        wx /= len;
        wz /= len;
      }
      return { x: wx, z: wz };
    },
    computeOrbitCamera(
      targetX: number,
      targetY: number,
      targetZ: number,
      outPos: THREE.Vector3,
      outLook: THREE.Vector3,
    ) {
      const lookY = targetY + targetHeightOffset;
      const horiz = Math.cos(curPitch) * curDist;
      const vert = Math.sin(curPitch) * curDist;
      outPos.set(
        targetX + Math.sin(curYaw) * horiz,
        lookY + vert,
        targetZ + Math.cos(curYaw) * horiz,
      );
      outLook.set(targetX, lookY, targetZ);
    },
    dispose() {
      disposeViewportGuard?.();
      disposeViewportGuard = null;
      if (element && typeof window !== "undefined") {
        element.removeEventListener("contextmenu", onContextMenu);
        element.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", endOrbit);
        window.removeEventListener("pointercancel", endOrbit);
        window.removeEventListener("blur", onBlur);
        element.removeEventListener("wheel", onWheel);
      }
    },
  };
}
