import { createHash } from "node:crypto";
import { readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { create, list } from "tar";

const archiveName = "sdk-development.tar";
const declaration = /\.d\.(ts|mts|cts)$/;
const sourceMap = /\.(?:js|mjs|cjs|ts|mts|cts)\.map$/;

// Only compiler products with a corresponding module are references. A declaration without
// a compiled sibling can be an input template. TypeScript and @types ship declarations as data.
function isReference(file, siblings, relative) {
  if (sourceMap.test(file)) return siblings.has(file.slice(0, -4));
  if (!declaration.test(file)) return false;
  const stem = file.replace(declaration, "");
  return (
    [".js", ".mjs", ".cjs"].some((ext) => siblings.has(stem + ext)) ||
    /^node_modules\/@deepseek-ai\/[^/]+\/lib\/types(?:\/|$)/.test(relative)
  );
}

async function collect(directory, relative, names) {
  const entries = await readdir(directory, { withFileTypes: true });
  const siblings = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));
  for (const entry of entries) {
    const name = relative + "/" + entry.name;
    if (entry.isDirectory()) {
      if (/(?:^|\/)node_modules\/(?:typescript|@types)$/.test(name)) continue;
      await collect(path.join(directory, entry.name), name, names);
    } else if (entry.isFile() && isReference(entry.name, siblings, relative)) {
      names.push(name);
    }
  }
}

/** Package debug maps and type metadata together so NTFS grants one file for their bytes.
 * All executable modules, SDK source exports, native libraries and compiler inputs stay physical.
 * This runs only on the builder's private staging copy, after copyDeepSeekTree validated its inventory. */
export async function packDesktopReferences(stage) {
  const names = [];
  await collect(path.join(stage, "node_modules"), "node_modules", names);
  if (!names.length) return;
  names.sort();
  const file = path.join(stage, archiveName);
  await create({ cwd: stage, file, portable: true, noMtime: true, strict: true }, names);
  const saved = new Map();
  await list({
    file,
    strict: true,
    onReadEntry(entry) {
      const hash = createHash("sha256");
      entry.on("data", (chunk) => hash.update(chunk));
      entry.on("end", () => saved.set(entry.path, hash.digest("hex")));
    },
  });
  if (saved.size !== names.length) throw new Error("Incomplete DeepSeek reference archive.");
  for (let start = 0; start < names.length; start += 24) {
    await Promise.all(
      names.slice(start, start + 24).map(async (name) => {
        const source = path.join(stage, name);
        const digest = createHash("sha256")
          .update(await readFile(source))
          .digest("hex");
        if (saved.get(name) !== digest) throw new Error("DeepSeek reference bytes differ from the packaged copy.");
        await unlink(source);
      }),
    );
  }
}
