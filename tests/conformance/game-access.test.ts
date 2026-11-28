import assert from "node:assert/strict";
import test from "node:test";
import { gameAccessMode, gameAccessModes, PermissionMode } from "../../src/shared/permissions.ts";
import { EngineId } from "../../src/shared/providers.ts";
import { threadStartParams, turnStartParams } from "../../src/substrate/engines/codex-turns.ts";

test("game access has three scopes and full access belongs to the confirmed harness", () => {
  assert.deepEqual(gameAccessModes, ["read-only", "auto", "bypassPermissions"]);
  for (const engine of [EngineId.Codex, EngineId.DeepSeekHarness]) {
    assert.equal(gameAccessMode(engine, undefined, null), PermissionMode.Auto);
    assert.equal(gameAccessMode(engine, PermissionMode.Bypass, undefined), PermissionMode.Auto);
    assert.equal(gameAccessMode(engine, PermissionMode.Bypass, engine), PermissionMode.Bypass);
    assert.equal(gameAccessMode(engine, PermissionMode.Bypass, "other"), PermissionMode.Auto);
    assert.equal(gameAccessMode(engine, PermissionMode.ReadOnly, "other"), PermissionMode.ReadOnly);
    assert.equal(gameAccessMode(engine, PermissionMode.Plan, null), PermissionMode.ReadOnly);
  }
});

test("Codex passes native read-only to the server at both thread and turn creation", () => {
  const policy = { cwd: "game", bypass: false, readOnly: true, approvals: false };
  assert.equal(threadStartParams({ ...policy, tools: [] }).sandbox, "read-only");
  assert.deepEqual(turnStartParams(policy, ["inspect"], []).sandboxPolicy, { type: "readOnly" });
});
