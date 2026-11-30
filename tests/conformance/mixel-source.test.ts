import assert from "node:assert/strict";
import { mkdtemp, mkdir, link, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { readMixelSource } from "../../src/main/core/mixel-source.ts";

test("a paid edit reads the selected authored file, and refuses linked or multi-file sources", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mixel-edit-"));
  try {
    const file = path.join(root, "index.html");
    await writeFile(file, "<!doctype html><title>Demo</title>");
    const baseline = await readMixelSource(root);
    assert.match(baseline.sha256, /^[a-f0-9]{64}$/);
    assert.equal(baseline.file, file);
    await writeFile(path.join(root, "studio.json"), JSON.stringify({name:"garden",contractVersion:1}));
    await mkdir(path.join(root, "references"));
    await writeFile(path.join(root, "references", "README.md"), "Private notes never sent to Mixel");
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "src", "main.js"), "// The game's code: index.html loads this module.\r\n");
    assert.deepEqual((await readMixelSource(root)).bytes, baseline.bytes);
    await writeFile(path.join(root, "studio.json"), JSON.stringify({entry:"dist/index.html",build:"npm run build"}));
    await assert.rejects(readMixelSource(root));
    await writeFile(path.join(root, "studio.json"), "{}");
    await writeFile(path.join(root, "src", "main.js"), "function startGame() {}");
    await assert.rejects(readMixelSource(root));
    await rm(path.join(root, "src"), { recursive: true });
    await link(file,path.join(root,"README.md"));
    await assert.rejects(readMixelSource(root));
  } finally { await rm(root,{recursive:true,force:true}); }
});
