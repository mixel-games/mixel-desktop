import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { childEnv } from "../../src/substrate/child-env.ts";
import { srtWinPath as runtimePath } from "../../src/substrate/windows-sandbox.ts";
import { srtWinPath as setupPath } from "../../src/substrate/windows-sandbox-setup.ts";
import { tmpDir } from "../helpers/tmp.ts";
import {
  NEWGAMES_SRT_EXECUTABLE,
  resolveSrtExecutable,
  SRT_X64_SHA256,
  type SrtExecutableChecks,
} from "../../src/substrate/windows-srt-executable.ts";

const bundled = "C:\\app\\vendor\\srt-win.exe";
const installed = "C:\\Trusted Runtime\\srt-win.exe";
function fixture(hashes: Record<string, string> = {}) {
  const calls: string[] = [];
  const checks: SrtExecutableChecks = {
    plainFile(file) {
      calls.push(`path:${file}`);
    },
    sha256(file) {
      calls.push(`hash:${file}`);
      return hashes[file] ?? SRT_X64_SHA256;
    },
  };
  return { calls, checks, platform: "win32" as const, arch: "x64", env: { [NEWGAMES_SRT_EXECUTABLE]: installed } };
}

describe("NewGames host SRT executable", () => {
  it("keeps the default untouched and ignores the override off Windows", () => {
    const options = fixture();
    assert.equal(resolveSrtExecutable(bundled, { ...options, env: {} }), bundled);
    assert.equal(resolveSrtExecutable(bundled, { ...options, platform: "darwin" }), bundled);
    assert.deepEqual(options.calls, []);
  });
  it("accepts only a fixed-digest override and matching bundled original", () => {
    const options = fixture();
    assert.equal(resolveSrtExecutable(bundled, options), installed);
    assert.deepEqual(options.calls, [`path:${installed}`, `hash:${installed}`, `hash:${bundled}`]);
  });
  for (const unsafe of [
    "",
    "srt-win.exe",
    "C:srt-win.exe",
    "\\srt-win.exe",
    "\\\\server\\share\\srt.exe",
    "\\\\?\\C:\\srt.exe",
    "C:\\srt.exe:stream",
    "C:\\folder\\..\\srt.exe",
    "C:\\folder.\\srt.exe",
  ]) {
    it(`rejects an ambiguous or nonlocal override ${JSON.stringify(unsafe)} before file access`, () => {
      const options = fixture();
      assert.throws(() => resolveSrtExecutable(bundled, { ...options, env: { [NEWGAMES_SRT_EXECUTABLE]: unsafe } }));
      assert.deepEqual(options.calls, []);
    });
  }
  it("refuses an unreviewed architecture without fallback", () => {
    const options = fixture();
    assert.throws(() => resolveSrtExecutable(bundled, { ...options, arch: "arm64" }));
    assert.deepEqual(options.calls, []);
  });
  it("fails closed when the path is absent, nonregular or a reparse path", () => {
    for (const reason of ["missing", "directory", "symlink", "ancestor reparse"]) {
      const options = fixture();
      options.checks.plainFile = () => {
        throw new Error(reason);
      };
      assert.throws(() => resolveSrtExecutable(bundled, options), new RegExp(reason));
      assert.deepEqual(options.calls, []);
    }
  });
  for (const [label, hashes] of [
    ["override changed", { [installed]: "0".repeat(64) }],
    ["bundle changed", { [bundled]: "0".repeat(64) }],
    ["both changed identically", { [installed]: "0".repeat(64), [bundled]: "0".repeat(64) }],
  ] as const) {
    it(`refuses ${label} without fallback`, () => assert.throws(() => resolveSrtExecutable(bundled, fixture(hashes))));
  }
  for (const base of ["sandbox", "contractor"] as const) {
    it(`strips host configuration from ${base}, including keep/set and mixed case`, () => {
      const lower = NEWGAMES_SRT_EXECUTABLE.toLowerCase();
      const parent = { PATH: "toolchain", [NEWGAMES_SRT_EXECUTABLE]: installed, [lower]: installed };
      const env = childEnv(parent, {
        base,
        vendor: "codex",
        keep: [NEWGAMES_SRT_EXECUTABLE],
        set: { [lower]: installed },
      });
      assert.equal(env[NEWGAMES_SRT_EXECUTABLE], undefined);
      assert.equal(env[lower], undefined);
      assert.equal(parent[NEWGAMES_SRT_EXECUTABLE], installed);
    });
  }
});

describe("NewGames SRT real path checks (no broker execution)", { skip: process.platform !== "win32" }, () => {
  it("reads and validates the installed bundled bytes without executing them", () => {
    const packageDir = path.dirname(
      createRequire(import.meta.url).resolve("@anthropic-ai/sandbox-runtime/package.json"),
    );
    const file = path.join(packageDir, "vendor", "srt-win", "x64", "srt-win.exe");
    assert.equal(resolveSrtExecutable(file, { env: { [NEWGAMES_SRT_EXECUTABLE]: file }, arch: "x64" }), file);
  });
  it("rejects actual missing files, directories, wrong bytes and linked ancestors", async () => {
    const root = await tmpDir();
    const ordinary = path.join(root, "ordinary.txt");
    await writeFile(ordinary, "synthetic non-executable fixture");
    const folder = path.join(root, "folder");
    await mkdir(folder);
    const linked = path.join(root, "linked");
    await symlink(folder, linked, "junction");
    for (const file of [path.join(root, "missing"), folder, ordinary, linked]) {
      assert.throws(() => resolveSrtExecutable(ordinary, { env: { [NEWGAMES_SRT_EXECUTABLE]: file } }));
    }
    await writeFile(path.join(folder, "child.txt"), "synthetic");
    assert.throws(() =>
      resolveSrtExecutable(ordinary, { env: { [NEWGAMES_SRT_EXECUTABLE]: path.join(linked, "child.txt") } }),
    );
  });
  it("both runtime and setup refuse the same invalid explicit override", async () => {
    const before = process.env[NEWGAMES_SRT_EXECUTABLE];
    process.env[NEWGAMES_SRT_EXECUTABLE] = "relative.exe";
    try {
      assert.throws(() => runtimePath());
      await assert.rejects(setupPath());
    } finally {
      if (before === undefined) delete process.env[NEWGAMES_SRT_EXECUTABLE];
      else process.env[NEWGAMES_SRT_EXECUTABLE] = before;
    }
  });
});
