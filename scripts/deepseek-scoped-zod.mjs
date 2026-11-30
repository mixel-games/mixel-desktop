import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { lstat, mkdir, readFile, readdir, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";

// Called only on the packager's exclusive physical copy, before its final integrity digest.
// Node searches @deepseek-ai/node_modules before the top-level node_modules for scoped consumers.
// Keeping the top-level Zod untouched preserves the other vendors' independently locked version.
export async function shareScopedZod(stage, packages) {
  const modules = path.join(await realpath(stage), "node_modules");
  const scope = path.join(modules, "@deepseek-ai");
  // npm leaves other platforms' optional packages in the lock even when they were never installed.
  const installed = new Set(await readdir(scope));
  const owners = Object.keys(packages).filter(key =>
    /^node_modules\/@deepseek-ai\/[a-z0-9-]+$/.test(key) && installed.has(path.basename(key)));
  const nested = owners.filter(key => packages[key + "/node_modules/zod"]);
  if (nested.length < 2) return;
  const first = packages[nested[0] + "/node_modules/zod"];
  if (!first.integrity || first.dependencies || first.optionalDependencies || first.peerDependencies) return;
  // A future SDK can keep a different private Zod. Never shadow an existing declared top-level consumer.
  if (owners.some(key => {
    const pkg = packages[key];
    return !packages[key + "/node_modules/zod"] && [pkg.dependencies, pkg.optionalDependencies, pkg.peerDependencies]
      .some(deps => deps && Object.hasOwn(deps, "zod"));
  })) return;
  const copies = nested.filter(key => packages[key + "/node_modules/zod"].integrity === first.integrity);
  if (copies.length < 2) return;
  const local = key => path.join(scope, path.basename(key), "node_modules", "zod");
  const sharedParent = path.join(scope, "node_modules");
  const shared = path.join(sharedParent, "zod");
  const original = local(copies[0]);
  const expected = await fingerprint(original);
  // Lockfile integrity identifies the npm tarball. Check the bytes actually being packaged too.
  for (const key of copies) {
    const dir = local(key);
    if (await realpath(dir) !== dir || !dir.startsWith(scope + path.sep) || (dir !== original && await fingerprint(dir) !== expected))
      throw Error("DeepSeek Zod copies differ: " + key);
  }
  await mkdir(sharedParent);
  await rename(original, shared);
  for (const key of copies.slice(1)) await rm(local(key), { recursive: true });
  for (const key of copies) {
    const fromPlugin = createRequire(path.join(scope, path.basename(key), "package.json"));
    if (fromPlugin.resolve("zod/package.json") !== path.join(shared, "package.json"))
      throw Error("Incorrect shared Zod resolution: " + key);
  }
}

async function fingerprint(root) {
  const hash = createHash("sha256");
  async function walk(dir) {
    for (const name of (await readdir(dir)).sort()) {
      const file = path.join(dir, name);
      const entry = await lstat(file);
      const relative = path.relative(root, file).split(path.sep).join("/");
      if (entry.isDirectory()) {
        hash.update("dir\0" + relative + "\0");
        await walk(file);
      } else if (entry.isFile() && entry.nlink === 1) {
        hash.update("file\0" + relative + "\0" + entry.size + "\0");
        hash.update(await readFile(file));
      } else throw Error("Unexpected Zod package entry: " + relative);
    }
  }
  await walk(root);
  return hash.digest("hex");
}
