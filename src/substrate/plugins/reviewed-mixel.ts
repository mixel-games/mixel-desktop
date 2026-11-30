import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";

export const MIXEL_PLUGIN_ID = "mixel";
const files = {
  "plugin.json": "f5642f8fe00c9d395e124f887638f3a40594b3776325844a249ba8f31e01a462",
  "backend.mjs": "22ce43e75d8b38671752c4ff9b4716f2075ae85851fdde88c9175815da490e50",
};

/** Check both the bundled seed and its installed copy before any plugin process can use the account. */
export async function verifyMixelPlugin(dir: string) {
  const failure = () => new Error("Unrecognized Mixel Agent plugin release.");
  if (!(await lstat(dir)).isDirectory()) throw failure();
  const entries = await readdir(dir, { withFileTypes: true });
  if (entries.length !== Object.keys(files).length) throw failure();
  for (const [name, sha] of Object.entries(files)) {
    if (!entries.some(entry => entry.name === name && entry.isFile())) throw failure();
    const filename = path.join(dir, name);
    if ((await lstat(filename)).size > 16384) throw failure();
    const source = (await readFile(filename, "utf8")).replaceAll("\r\n", "\n");
    if (createHash("sha256").update(source).digest("hex") !== sha) throw failure();
  }
}
