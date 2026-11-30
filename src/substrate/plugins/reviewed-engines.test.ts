import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { engineDigest, verifyEngineRelease } from "./reviewed-engines.ts";

test("only exact packaged engine files match the release digest", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "mixel-engine-"));
  try {
    await mkdir(path.join(dir, "skills"));
    await writeFile(path.join(dir, "skills", "readme"), "first");
    const pins = { godot: await engineDigest(dir) };
    await verifyEngineRelease("godot", dir, pins);
    await assert.rejects(verifyEngineRelease("genex", dir, pins));
    await assert.rejects(verifyEngineRelease("unity", dir, pins));
    await writeFile(path.join(dir, "skills", "readme"), "second");
    await assert.rejects(verifyEngineRelease("godot", dir, pins));
    await writeFile(path.join(dir, "skills", "readme"), "first");
    await writeFile(path.join(dir, "extra.mjs"), "");
    await assert.rejects(verifyEngineRelease("godot", dir, pins));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
