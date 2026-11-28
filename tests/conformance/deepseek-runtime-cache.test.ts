import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { DeepSeekHarnessEngine } from "../../src/substrate/engines/deepseek-harness.ts";
import {
  deepSeekTreeDigest,
  inspectDeepSeekDevRuntime,
  prepareDeepSeekDevRuntime,
} from "../../src/substrate/engines/deepseek-runtime-cache.mjs";

it("publishes one physical dev runtime per content digest and detects tampering before use", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-runtime-cache-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const resources = path.join(root, "resources");
  await mkdir(resources);
  const bundle = path.join(root, "staging");
  const modules = path.join(bundle, "node_modules", "lib");
  const cache = path.join(root, "cache");
  await mkdir(modules, { recursive: true });
  await writeFile(path.join(bundle, "node.exe"), "test-binary");
  await writeFile(path.join(modules, "index.js"), "export default 1;");
  const stage = await prepareDeepSeekDevRuntime(resources, cache, bundle);
  assert.deepEqual(await readdir(resources), ["deepseek-harness.dev.json"]);
  assert.match(path.basename(stage), /^[0-9a-f]{64}$/);
  assert.equal(await prepareDeepSeekDevRuntime(resources, cache, bundle), stage);
  assert.deepEqual(await readdir(cache), [path.basename(stage)]);
  await writeFile(path.join(stage, "node_modules", "lib", "index.js"), "tampered");
  const located = await inspectDeepSeekDevRuntime(resources, cache);
  assert.equal(located.deepSeekRuntime, stage);
  await assert.rejects(located.deepSeekRuntimeCheck(), /does not match/);
  await writeFile(path.join(stage, "node_modules", "lib", "index.js"), "export default 1;");
  assert.equal(await located.deepSeekRuntimeCheck(), stage);
  const marker = path.join(resources, "deepseek-harness.dev.json");
  const original = await readFile(marker, "utf8");
  await writeFile(marker, JSON.stringify({ digest: "../other" }));
  await assert.rejects(inspectDeepSeekDevRuntime(resources, cache), /Invalid DeepSeek build digest/);
  await writeFile(marker, original);
  await symlink(cache, path.join(bundle, "redirect"), process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(deepSeekTreeDigest(bundle), /reparse|linked/);
  await rm(path.join(bundle, "redirect"), { recursive: true, force: true });
  await link(path.join(bundle, "node.exe"), path.join(bundle, "duplicate.exe"));
  await assert.rejects(deepSeekTreeDigest(bundle), /private physical copies/);
});

it("keeps other engines' status requests responsive while checking local DeepSeek resources", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-status-cache-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const shim = path.join(root, "sdk.mjs");
  await writeFile(shim, "");
  await writeFile(path.join(root, "versions.json"), JSON.stringify({ sdk: "0.2.3-alpha.2", harness: "0.2.3-alpha.2" }));
  let resolve!: () => void;
  const pending = new Promise<void>((done) => {
    resolve = done;
  });
  let checks = 0,
    notifications = 0;
  const engine = new DeepSeekHarnessEngine({
    engineHome: root,
    sdkEntry: shim,
    helperPath: shim,
    nodePath: process.execPath,
    protectedPaths: [],
    apiKey: () => "test-only",
    verifyRuntime: () => {
      checks++;
      return pending;
    },
    onStatusChanged: () => {
      notifications++;
    },
  });
  assert.equal((await engine.status()).code, "not_running");
  assert.equal((await engine.status()).code, "not_running");
  resolve();
  assert.equal((await engine.status()).code, "ready");
  assert.equal(checks, 1);
  assert.equal(notifications, 1);
});
