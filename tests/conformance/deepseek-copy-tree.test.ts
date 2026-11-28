import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { copyDeepSeekTree } from "../../src/substrate/engines/deepseek-copy-tree.mjs";
import { assertDeepSeekPhysicalPath as assertPhysical } from "../../src/substrate/engines/deepseek-runtime-cache.mjs";

it("only copies a physical package to a new target; long names, empty directories and nested same-name packages survive", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-copy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, "源 目录");
  const to = path.join(root, "复制 成果");
  const long = path.join(...Array.from({ length: 11 }, (_, i) => "sdk-runtime-long-component-" + i));
  for (const relative of ["node-win-x64", "scope/node-win-x64", "empty", long]) {
    await mkdir(path.join(source, relative), { recursive: true });
  }
  await writeFile(path.join(source, long, "文件.js"), "exact bytes");
  await writeFile(path.join(source, "node-win-x64", "excluded"), "top level only");
  await copyDeepSeekTree(source, to, { assertPhysical, excludeRoot: "node-win-x64" });
  assert.equal(await readFile(path.join(to, long, "文件.js"), "utf8"), "exact bytes");
  assert.deepEqual(await readdir(path.join(to, "empty")), []);
  assert.deepEqual(await readdir(path.join(to, "scope/node-win-x64")), []);
  await assert.rejects(readdir(path.join(to, "node-win-x64")), { code: "ENOENT" });
  await assert.rejects(copyDeepSeekTree(source, to, { assertPhysical }), { code: "EEXIST" });
  assert.equal(await readFile(path.join(to, long, "文件.js"), "utf8"), "exact bytes");
  await assert.rejects(copyDeepSeekTree(source, path.join(source, "inside"), { assertPhysical }), /distinct/);
  await symlink(to, path.join(source, "redirect"), process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(copyDeepSeekTree(source, path.join(root, "bad"), { assertPhysical }), /reparse|physical/);
  await rm(path.join(source, "redirect"), { recursive: true, force: true });
  await link(path.join(source, long, "文件.js"), path.join(source, "alias"));
  await assert.rejects(copyDeepSeekTree(source, path.join(root, "linked"), { assertPhysical }), /physical/);
});
