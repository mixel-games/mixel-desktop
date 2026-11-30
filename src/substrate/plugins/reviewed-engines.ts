import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

export const localEngineIds = ["blender", "godot", "roblox", "unity", "unreal"] as const;
export function isLocalEngine(id: string) {
  return localEngineIds.some((engine) => engine === id);
}

// Substituted in the main bundle. An unpackaged process has no trusted engine releases.
declare const __MIXEL_ENGINE_PINS__: Record<string, string>;
const releasePins = typeof __MIXEL_ENGINE_PINS__ === "undefined" ? {} : __MIXEL_ENGINE_PINS__;

/** Bind file names and contents, including panel, helper and editor scripts copied to the user's project. */
export async function engineDigest(directory: string): Promise<string> {
  const hash = createHash("sha256");
  async function walk(dir: string, prefix: string) {
    if (!(await lstat(dir)).isDirectory()) throw new Error("Invalid engine plugin directory");
    for (const name of (await readdir(dir)).sort()) {
      const file = path.join(dir, name);
      const relative = prefix + name;
      const stat = await lstat(file);
      if (stat.isDirectory()) await walk(file, relative + "/");
      else if (stat.isFile()) {
        const digest = createHash("sha256")
          .update(await readFile(file))
          .digest("hex");
        hash.update(JSON.stringify([relative, digest]) + "\n");
      } else throw new Error("Invalid engine plugin entry");
    }
  }
  await walk(directory, "");
  return hash.digest("hex");
}
export async function verifyEngineRelease(id: string, directory: string, pins: Record<string, string> = releasePins) {
  if (!isLocalEngine(id) || !Object.hasOwn(pins, id) || (await engineDigest(directory)) !== pins[id])
    throw new Error("Unrecognized bundled engine plugin release.");
}
