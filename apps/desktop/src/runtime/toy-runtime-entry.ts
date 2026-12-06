/**
 * Self-contained MIT browser runtime bundle for Mixel Studio Desktop 3D Toy templates.
 * Exposes `window.THREE`, `window.MixelAvatar3D`, and `window.MIXEL` so scaffolded
 * 3D games run 100% offline inside C-07 sandboxed iframes and export cleanly with zero CDN calls.
 */
import * as THREE from "three";
import * as MixelAvatar3D from "@mixel/avatar-3d";
import MIXEL from "@mixel/sdk";

declare global {
  interface Window {
    THREE: typeof THREE;
    MixelAvatar3D: typeof MixelAvatar3D;
    MIXEL: typeof MIXEL;
  }
}

if (typeof window !== "undefined") {
  window.THREE = THREE;
  window.MixelAvatar3D = MixelAvatar3D;
  window.MIXEL = MIXEL;
}
