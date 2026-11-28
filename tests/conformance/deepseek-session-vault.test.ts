import assert from "node:assert/strict";
import { pending } from "../../src/substrate/engines/deepseek-warm-selection.ts";
import { link, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { zstdCompressSync } from "node:zlib";
import {
  deepSeekProjectDirectory,
  openDeepSeekTaskHome,
  prepareDeepSeekVaultRoot,
} from "../../src/substrate/engines/deepseek-session-vault.mjs";

it("creates a physical vault before SRT starts, and preserves a previous empty SRT placeholder only at the dedicated desktop location", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-vault-root-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const vault = path.join(root, "dsh-sessions");
  const unrelated = path.join(root, "unrelated");
  await writeFile(unrelated, "");
  await assert.rejects(prepareDeepSeekVaultRoot(unrelated), /occupied/);
  await link(unrelated, vault);
  await assert.rejects(prepareDeepSeekVaultRoot(vault), /occupied/);
  await rm(vault);
  await writeFile(vault, "user data");
  await assert.rejects(prepareDeepSeekVaultRoot(vault), /occupied/);
  assert.equal(await readFile(vault, "utf8"), "user data");
  await writeFile(vault, "");
  await Promise.all([prepareDeepSeekVaultRoot(vault), prepareDeepSeekVaultRoot(vault)]);
  assert((await lstat(vault)).isDirectory());
  const backups = (await readdir(root)).filter((entry) => entry.startsWith("dsh-sessions.srt-placeholder-"));
  assert.equal(backups.length, 1);
  assert.equal(await readFile(path.join(root, backups[0]!), "utf8"), "");
  const fresh = path.join(root, "private");
  await prepareDeepSeekVaultRoot(fresh);
  assert((await lstat(fresh)).isDirectory());
});

const id = "session-" + "a".repeat(32);
const other = "session-" + "b".repeat(32);
const log = "session.v4.jsonl.zstd";
const bytes = (cwd: string, note: string) =>
  zstdCompressSync(
    Buffer.from(
      JSON.stringify({ type: "session", version: 4, id, cwd }) +
        "\n" +
        JSON.stringify({ type: "turn/end", seq: 1, data: { note } }) +
        "\n",
    ),
  );

it("validates every independent DSH log frame with the pinned Node before publishing a bookmark", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-native-frames-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, "game");
  const opts = {
    cwd,
    liveRoot: path.join(root, "live"),
    projectVault: path.join(root, "private"),
    decoderNode: process.execPath,
  };
  const first = await openDeepSeekTaskHome(opts);
  const file = (home: string) => path.join(home, "sessions", deepSeekProjectDirectory(cwd), id, log);
  await mkdir(path.dirname(file(first.home)), { recursive: true });
  const head = bytes(cwd, "first");
  const valid = Buffer.concat([head, zstdCompressSync(Buffer.from('{"type":"turn/end","seq":2}\n'))]);
  await writeFile(file(first.home), valid);
  await first.save(id);
  await writeFile(file(first.home), Buffer.concat([head, zstdCompressSync(Buffer.from("invalid JSON\n"))]));
  await assert.rejects(first.save(id));
  await first.clean();
  const restored = await openDeepSeekTaskHome({ ...opts, resume: id });
  assert.deepEqual(await readFile(file(restored.home)), valid);
  await restored.clean();
});

it("persists only the exact root log and resists interrupted, repeated and concurrent writes", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-vault-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, "游戏 🌱"),
    projectVault = path.join(root, "vault"),
    liveRoot = path.join(root, "live");
  await mkdir(cwd);
  const opts = { cwd, projectVault, liveRoot };
  const part = deepSeekProjectDirectory(cwd);
  const file = (home: string, session = id) => path.join(home, "sessions", part, session, log);
  const folder = path.join(projectVault, "native-v1", id);
  const first = await openDeepSeekTaskHome(opts);
  await mkdir(path.dirname(file(first.home)), { recursive: true });
  await mkdir(path.dirname(file(first.home, other)), { recursive: true });
  await writeFile(file(first.home, other), "unrelated");
  await writeFile(path.join(first.home, ".credentials.yaml"), "foreign data");
  await writeFile(file(first.home), bytes(cwd, "initial"));
  await first.save(id);
  await first.save(id);
  await first.clean();
  assert.deepEqual(await readdir(folder), ["000000000001"]);
  assert.deepEqual(await readdir(path.join(projectVault, "native-v1")), [id]);
  const second = await openDeepSeekTaskHome({ ...opts, resume: id });
  const stale = await openDeepSeekTaskHome({ ...opts, resume: id });
  assert.notEqual(second.home, first.home);
  assert.deepEqual(await readdir(second.home), ["sessions"]);
  assert.deepEqual(await readFile(file(second.home)), bytes(cwd, "initial"));
  await writeFile(file(second.home), bytes(cwd, "updated"));
  await second.save(id);
  await writeFile(file(stale.home), bytes(cwd, "older writer"));
  await assert.rejects(stale.save(id), /newer DeepSeek session/);
  await writeFile(file(second.home), Buffer.from("interrupted compressed log"));
  await assert.rejects(second.save(id));
  await Promise.all([second.clean(), stale.clean()]);
  const restored = await openDeepSeekTaskHome({ ...opts, resume: id });
  assert.deepEqual(await readFile(file(restored.home)), bytes(cwd, "updated"));
  await restored.clean();
  assert.deepEqual(await readdir(liveRoot), []);
  assert.deepEqual(await readdir(folder), ["000000000001", "000000000002"]);
  await assert.rejects(openDeepSeekTaskHome({ ...opts, resume: "../other" }), /cannot be restored/);
  await assert.rejects(openDeepSeekTaskHome({ ...opts, resume: other }), /cannot be restored/);
});

it("imports a first-preview native bookmark without copying its profile or falling back to another project", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-legacy-session-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, "project"),
    projectVault = path.join(root, "private", "account", "project"),
    liveRoot = path.join(root, "live");
  const original = path.join(projectVault, "sessions", deepSeekProjectDirectory(cwd), id, log);
  await mkdir(path.dirname(original), { recursive: true });
  await writeFile(original, bytes(cwd, "legacy"));
  await writeFile(path.join(projectVault, ".env"), "not session history");
  const task = await openDeepSeekTaskHome({ cwd, projectVault, liveRoot, resume: id });
  assert.deepEqual(await readdir(task.home), ["sessions"]);
  await task.save(id);
  await task.clean();
  assert.deepEqual(await readFile(path.join(projectVault, "native-v1", id, "000000000001", log)), bytes(cwd, "legacy"));
  await assert.rejects(
    openDeepSeekTaskHome({ cwd: cwd + "-different", projectVault, liveRoot, resume: id }),
    /cannot be restored/,
  );
  assert.deepEqual(await readdir(liveRoot), []);
});

it("an overlapping copy must match the published revision before the SDK may resume", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-closed-turn-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, "game");
  const opts = { cwd, liveRoot: path.join(root, "live"), projectVault: path.join(root, "vault") };
  const previous = await openDeepSeekTaskHome(opts);
  const source = path.join(previous.home, "sessions", deepSeekProjectDirectory(cwd), id, log);
  await mkdir(path.dirname(source), { recursive: true });
  await writeFile(source, bytes(cwd, "first"));
  const revision = pending<Awaited<ReturnType<typeof previous.save>>>();
  const next = await openDeepSeekTaskHome({
    ...opts,
    resume: id,
    preceding: { copyTo: previous.copyClosedLog, published: revision.promise },
  });
  assert.equal(await next.current(), false);
  await writeFile(source, bytes(cwd, "changed before publication"));
  revision.resolve(await previous.save(id));
  assert.equal(await next.acceptPublication(), false);
  assert.equal(await next.current(), false);
  const matching = await openDeepSeekTaskHome({
    ...opts,
    resume: id,
    preceding: { copyTo: previous.copyClosedLog, published: revision.promise },
  });
  assert.equal(await matching.acceptPublication(), true);
  assert.equal(await matching.current(), true);
});
