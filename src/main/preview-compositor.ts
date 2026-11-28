import { setTimeout as sleep } from "node:timers/promises";
import type { WebContents } from "electron";

/** The existing preview retry pause after a compositor surface becomes unavailable. */
export const COMPOSITOR_RETRY_MS = 250;
const COMPOSITOR_CAPTURE_ATTEMPTS = 2;

/** Electron's capture options, including whether a capture may expose a hidden page. */
export type CompositorCaptureOptions = Parameters<WebContents["capturePage"]>[1];

/** The compositor operations shared by normal previews and strict developer evidence. */
export interface CompositorCapture<T> {
  capture(options?: CompositorCaptureOptions): Promise<T>;
  awaitPresent(): Promise<void>;
  invalidate(): void;
  wait?(ms: number): Promise<void>;
}

/** Try the presented page twice, preserving its DOM and never changing window visibility. */
export async function captureCompositor<T extends { isEmpty(): boolean }>(
  target: CompositorCapture<T>,
  options?: CompositorCaptureOptions,
): Promise<T | null> {
  let failure: unknown = null;
  for (let attempt = 0; attempt < COMPOSITOR_CAPTURE_ATTEMPTS; attempt++) {
    try {
      if (attempt > 0) {
        // A failed request itself can wake an occluded compositor; give it one paced retry.
        try {
          target.invalidate();
        } catch {
          /* offscreen-only in some Electron versions — the timed retry still stands alone */
        }
        await (target.wait ?? sleep)(COMPOSITOR_RETRY_MS);
      }
      await target.awaitPresent();
      const image = await target.capture(options);
      if (!image.isEmpty()) return image;
    } catch (err) {
      failure = err;
    }
  }
  if (failure) throw failure;
  return null;
}
