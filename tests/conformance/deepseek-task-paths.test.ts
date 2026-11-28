import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { assertDeepSeekTaskPaths, windowsDeepSeekTaskRoot } from "../../src/substrate/engines/deepseek-task-paths.ts";

const profile = "I:/workspace/.studio-dev/profiles/dual/core";
const game = "I:/workspace/.studio-dev/profiles/dual/games/garden";
const account = "C:/Users/StudioUser";
const runtime = path.win32.join(account, "AppData/Local/NewGamesStudio/Runtime/deepseek-harness/123");
const old = path.win32.join(profile, "dsh-task-homes");
const hostFiles = [
  old,
  ...["dsh-sessions", "secrets", "engine-homes", "exoharness", "settings.json"].map((f) => path.win32.join(profile, f)),
];
const liveRoot = windowsDeepSeekTaskRoot(profile, account);
const privateArea = path.win32.dirname(liveRoot);
const settings = { cwd: game, liveRoot, privateArea, readable: [runtime], protectedPaths: hostFiles };
const check = (overrides: Partial<typeof settings> = {}) =>
  assertDeepSeekTaskPaths({ ...settings, ...overrides }, path.win32);

test("the Windows desktop uses a separate transient folder for each Studio profile", () => {
  assert.equal(liveRoot, windowsDeepSeekTaskRoot(profile.toUpperCase(), account));
  assert.notEqual(liveRoot, windowsDeepSeekTaskRoot(profile + "2", account));
  assert.equal(privateArea, path.win32.join(account, "AppData/Local/NewGamesStudio/Tasks/DeepSeek"));
  check();
  assert.throws(() => check({ liveRoot: old }), /protected/);
});

test("a protected project, task directory or ancestor fails closed", () => {
  for (const guarded of [game, path.win32.dirname(game), liveRoot.toUpperCase(), privateArea, "I:/"]) {
    assert.throws(() => check({ protectedPaths: [...hostFiles, guarded] }), /protected/);
  }
  check({ protectedPaths: [...hostFiles, game + "/.git"] });
});

test("a game or extra read cannot expose temporary homes of this profile or another profile", () => {
  const other = windowsDeepSeekTaskRoot(profile + "2", account);
  for (const granted of [liveRoot, privateArea, liveRoot + "/another-task", other + "/another-task", account]) {
    assert.throws(() => check({ readable: [runtime, granted] }), /private/);
  }
  assert.throws(() => check({ cwd: liveRoot + "/game" }), /private/);
  assert.throws(() => check({ cwd: path.win32.dirname(privateArea) }), /private/);
  check({ readable: [runtime, privateArea + "-different"] });
});
