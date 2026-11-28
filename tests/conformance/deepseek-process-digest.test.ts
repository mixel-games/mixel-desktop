import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { copyFile, link, mkdir, mkdtemp, readFile, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { deepSeekProcessDigest, verifyInstalledDeepSeek } from "../../src/substrate/engines/deepseek-process-digest.ts";
import { inspectDeepSeekDevRuntime, verifierNodeName } from "../../src/substrate/engines/deepseek-runtime-cache.mjs";

it("checks the packaged SDK with the host-owned digest and verifier before prewarming", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-installed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const host = path.join(root, "host"),
    sdk = path.join(root, "sdk");
  await Promise.all([mkdir(host), mkdir(sdk)]);
  const source =
    'import {readFile} from "node:fs/promises";import {createHash} from "node:crypto";import path from "node:path";process.stdout.write(createHash("sha256").update(await readFile(path.join(process.argv[2],"asset"))).digest("hex"));';
  await writeFile(path.join(host, "deepseek-runtime-verifier.mjs"), source);
  await writeFile(path.join(host, "deepseek-installed.sha256"), createHash("sha256").update("original").digest("hex"));
  await writeFile(path.join(sdk, "asset"), "original");
  await verifyInstalledDeepSeek(sdk, host);
  await writeFile(path.join(sdk, "asset"), "altered");
  await assert.rejects(verifyInstalledDeepSeek(sdk, host), /does not match/);
});

it("refuses an altered build-owned verifier executable before loading the DSH tree", async (t) => {
  const resources = await mkdtemp(path.join(os.tmpdir(), "mixel-verifier-host-"));
  t.after(() => rm(resources, { recursive: true, force: true }));
  await writeFile(path.join(resources, verifierNodeName), "wrong bytes");
  await assert.rejects(deepSeekProcessDigest(resources, resources), /differs from the locked npm distribution/);
});

const pinnedNode = fileURLToPath(
  new URL("../../scripts/dsh-windows-x64/node_modules/node-win-x64/bin/node.exe", import.meta.url),
);

it("checks the complete physical runtime in another process before releasing the first turn", {
  skip: process.platform !== "win32" || !existsSync(pinnedNode),
}, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-dsh-verifier-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const resources = path.join(root, "resources");
  const hash = (bytes: string) => createHash("sha256").update(bytes).digest("hex");
  const expected = hash("dir\0empty\0file\0sdk.mjs\0" + hash("original") + "\0");
  const cache = path.join(root, "cache");
  const runtime = path.join(cache, expected);
  await mkdir(resources);
  await copyFile(pinnedNode, path.join(resources, verifierNodeName));
  const hashTree = (directory: string) => deepSeekProcessDigest(resources, directory);
  await mkdir(path.join(runtime, "empty"), { recursive: true });
  const sdk = path.join(runtime, "sdk.mjs");
  await writeFile(sdk, "original");
  await writeFile(path.join(resources, "deepseek-harness.dev.json"), JSON.stringify({ digest: expected }));
  assert.equal(await hashTree(runtime), expected);
  const timestamp = await stat(sdk);
  await writeFile(sdk, "modified");
  await utimes(sdk, timestamp.atime, timestamp.mtime);
  const located = await inspectDeepSeekDevRuntime(resources, cache, hashTree);
  await assert.rejects(located.deepSeekRuntimeCheck(), /does not match/);
  await writeFile(sdk, "original");
  const extra = path.join(runtime, "extra");
  await mkdir(extra);
  await assert.rejects(located.deepSeekRuntimeCheck(), /does not match/);
  await rm(extra, { recursive: true });
  await link(sdk, extra);
  await assert.rejects(located.deepSeekRuntimeCheck());
  await rm(extra);
  await symlink(resources, extra, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(located.deepSeekRuntimeCheck());
  await rm(extra, { recursive: true });
  assert.equal(await located.deepSeekRuntimeCheck(), runtime);
  assert.equal(await readFile(sdk, "utf8"), "original");
});
