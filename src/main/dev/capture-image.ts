import type { NativeImage, WebContents } from "electron";
import { DevSurface } from "./protocol.ts";

/** The full page image that a developer capture records, without a canvas substitute. */
export async function captureDevImage(
  surface: DevSurface,
  target: Pick<WebContents, "capturePage">,
  preview: { capturePage(): Promise<NativeImage> },
): Promise<NativeImage> {
  if (surface === DevSurface.Game) return preview.capturePage();
  return target.capturePage(undefined, { stayHidden: true, stayAwake: true });
}
