import assert from "node:assert/strict";
import test from "node:test";
import { createIpcHandle, type IpcRegistrar } from "../../src/main/ipc-handle.ts";
import type { StudioInvokeChannel } from "../../src/shared/ipc-channels.ts";
import { EngineId, STUDIO_HARNESSES } from "../../src/shared/providers.ts";

test("internal build refuses disabled provider requests before any side effect", async () => {
  let calls = 0;
  const checks: [StudioInvokeChannel, unknown, boolean][] = [
    ["studio:claude-login.browser", undefined, false],
    ["studio:subscription.signin", { engine: EngineId.ClaudeCode }, false],
    ["studio:subscription.signin", {}, false],
    ["studio:subscription.accounts", { engine: EngineId.ClaudeCode }, false],
    ["studio:cli-install.start", { provider: EngineId.ClaudeCode }, false],
    ["studio:opencode.signin", undefined, false],
    ["studio:pi.signin", undefined, false],
    ["studio:antigravity.signin", undefined, false],
    ["studio:openrouter.key.save", { key: "test" }, false],
    ["studio:pull-model", {}, false],
    ["studio:codex-login.browser", undefined, true],
    ["studio:subscription.signin", { engine: EngineId.Codex }, true],
    ["studio:cli.update", { provider: EngineId.Codex }, true],
    ["studio:models.refresh", { provider: EngineId.DeepSeekHarness }, true],
    ["studio:subscription.signin", { engine: EngineId.DeepSeekHarness }, false],
    ["studio:cli.update", { provider: EngineId.DeepSeekHarness }, false],
    ["studio:deepseek.key.save", { key: "test" }, true],
    ["studio:deepseek.key.clear", undefined, true],
  ];
  for (const [channel, payload, allowed] of checks) {
    let invoke!: Parameters<IpcRegistrar["handle"]>[1];
    const handle = createIpcHandle(
      {
        handle: (_, fn) => {
          invoke = fn;
        },
      },
      { studioProvidersOnly: true, fixture: false, isStudioUi: () => true },
    );
    const before = calls;
    handle(channel, async () => {
      calls++;
      return true;
    });
    const result = await invoke({ sender: null, senderFrame: null }, payload);
    assert.equal(result.ok, allowed, channel);
    assert.equal(calls - before, Number(allowed), channel);
  }
});

test("reopening an old Claude game or Studio chat selects Codex without rewriting historical metadata", async () => {
  const { storedChatModel, STUDIO_CHAT_MODEL_KEY } = await import("../../src/renderer/stored-model.ts");
  const { ThreadKind } = await import("../../src/shared/event-log.ts");
  const { modelKey } = await import("../../src/renderer/model-key.ts");
  const { defaultModelKey } = await import("../../src/renderer/model-choices.ts");
  const legacy = modelKey(EngineId.ClaudeCode, "old-model");
  const saved = new Map<string, string>([[STUDIO_CHAT_MODEL_KEY, legacy]]);
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: () => assert.fail("read mutated storage"),
  };
  const meta = { kind: ThreadKind.Game, lastEngine: EngineId.ClaudeCode, lastModel: "old-model" };
  assert.equal(storedChatModel(storage, "old", meta), defaultModelKey(EngineId.Codex));
  assert.equal(storedChatModel(storage, "studio", { kind: ThreadKind.Studio }), defaultModelKey(EngineId.Codex));
  assert.equal(
    storedChatModel(storage, "old", { ...meta, lastEngine: EngineId.Codex }),
    modelKey(EngineId.Codex, "old-model"),
  );
  assert.equal(saved.get(STUDIO_CHAT_MODEL_KEY), legacy);
  assert.equal(
    storedChatModel(storage, "old", { ...meta, lastEngine: EngineId.DeepSeekHarness, lastModel: "deepseek-flash" }),
    modelKey(EngineId.DeepSeekHarness, "deepseek-flash"),
  );
  assert.equal(meta.lastEngine, EngineId.ClaudeCode);
});

test("the internal engine registry refuses a provider added after startup", async () => {
  const { EngineRegistry } = await import("../../src/substrate/engines/registry.ts");
  const { fixtureEngines } = await import("../../src/main/dev/fixture-engines.ts");
  const engines = fixtureEngines();
  const registry = new EngineRegistry({ allowed: STUDIO_HARNESSES });
  const codex = engines.find((e) => e.id === EngineId.Codex);
  const claude = engines.find((e) => e.id === EngineId.ClaudeCode);
  assert.ok(codex && claude);
  registry.register(codex);
  registry.register({ ...claude, id: EngineId.DeepSeekHarness });
  assert.deepEqual(registry.ids(), [EngineId.Codex, EngineId.DeepSeekHarness]);
  assert.deepEqual(await registry.fallbackFor(EngineId.DeepSeekHarness, { kind: "other" }), []);
  assert.deepEqual(await registry.fallbackFor(EngineId.Codex, { kind: "other" }), []);
  assert.throws(() => registry.register(claude), /disabled/);
  assert.equal(registry.has(EngineId.ClaudeCode), false);
  assert.equal(registry.get(EngineId.Codex).id, EngineId.Codex);
});
