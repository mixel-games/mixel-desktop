import { createHash } from "node:crypto";
import { lstat, open, readdir, realpath } from "node:fs/promises";
import path from "node:path";

const metadata = new Set([".git", ".genex", ".studio", ".gitignore", ".gitattributes", "README.md", "CLAUDE.md", "CLAUDE.own.md", "AGENTS.md"]);
const sizeLimit = 512 * 1024;
const starterScript = "// The game's code: index.html loads this module.";
const unsupported = () => new Error("Mixel 当前支持独立的 index.html。此工程还需要其他源文件或构建步骤。");
export const sourceHash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");

async function ordinaryFile(file: string, limit: number) {
  const initial = await lstat(file, { bigint: true });
  if (!initial.isFile() || initial.nlink !== 1n || initial.size > limit || path.relative(file, await realpath(file))) {
    throw unsupported();
  }
  const version = (s: typeof initial) => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(":");
  const expectedVersion = version(initial);
  const handle = await open(file, "r");
  try {
    const observed = await handle.stat({ bigint: true });
    if (version(observed) !== expectedVersion || observed.nlink !== 1n) throw unsupported();
    const bytes = Buffer.alloc(Number(initial.size));
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw unsupported();
      offset += bytesRead;
    }
    if (version(await handle.stat({ bigint: true })) !== expectedVersion || path.relative(file, await realpath(file))) {
      throw new Error("工程文件已变化，请重试。");
    }
    return { bytes, expectedVersion };
  } finally {
    await handle.close();
  }
}

/** Opening a standalone game in Studio adds bookkeeping and may add a comment-only starter module. */
export async function readMixelSource(directory: string) {
  const root = await realpath(directory);
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.name === "index.html" || metadata.has(entry.name)) continue;
    const file = path.join(root, entry.name);
    if (entry.name === "studio.json") {
      const record = JSON.parse((await ordinaryFile(file, 64 * 1024)).bytes.toString("utf8"));
      if (!record || typeof record !== "object" || Array.isArray(record) || record.build || record.install ||
          record.runtime || record.play || (record.entry && record.entry !== "index.html") ||
          (record.main && record.main !== "index.html" && record.main !== "src/main.js") ||
          (record.serve && record.serve !== ".")) throw unsupported();
      continue;
    }
    if (!entry.isDirectory() || (entry.name !== "src" && entry.name !== "references")) throw unsupported();
    const children = await readdir(file, { withFileTypes: true });
    const expected = entry.name === "src" ? "main.js" : "README.md";
    if (children.some(child => child.name !== expected || !child.isFile())) throw unsupported();
    if (entry.name === "src" && children.length &&
        (await ordinaryFile(path.join(file, expected), 128)).bytes.toString("utf8").trim() !== starterScript) throw unsupported();
  }
  const file = path.join(root, "index.html");
  const { bytes, expectedVersion } = await ordinaryFile(file, sizeLimit);
  const html = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  return { root, file, bytes, html, sha256: sourceHash(bytes), expectedVersion };
}
