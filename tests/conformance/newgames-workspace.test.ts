import assert from "node:assert/strict";
import { test } from "node:test";
import { workspaceAccount } from "../../src/main/core/workspace-account.ts";
import { workspacePages } from "../../src/shared/workspace-links.ts";
import { needsPublisherSetup, workspaceEntries } from "../../src/renderer/panels/workspace-toolbar.ts";
import { sendProductFeedback } from "../../src/main/feedback.ts";
import { CoreFact, FolderHolds } from "../../src/shared/project-facts.ts";
import type { PluginInfo } from "../../src/shared/plugins.ts";
import { GenexAccountStatus } from "../../src/shared/genex-account.ts";
import { GENEX_PLUGIN_ID, GENEX_PUBLISH_PANEL } from "../../src/shared/genex.ts";
import { EngineId } from "../../src/shared/providers.ts";
import { PermissionMode } from "../../src/shared/permissions.ts";
import { DeepSeekHarnessEngine } from "../../src/substrate/engines/deepseek-harness.ts";
import { pending } from "../../src/substrate/engines/deepseek-warm-selection.ts";
import { coreLite } from "../helpers/core-lite.ts";

test("invalid product feedback never collects logs or posts", async () => {
  let reads = 0;
  await assert.rejects(
    sendProductFeedback({}, () => {
      reads++;
      throw new Error("collected");
    }),
    /Feedback needs its text/,
  );
  assert.equal(reads, 0);
});
test("platform handoffs contain only a fixed HTTPS origin and the public page path", () => {
  assert.deepEqual(workspacePages, {
    website: "https://mixel.games",
    catalog: "https://mixel.games/discover",
    account: "https://mixel.games/account",
    privacy: "https://mixel.games/privacy",
    terms: "https://mixel.games/terms",
  });
});

test("switching to Codex commits its access while the previous DeepSeek sandbox retires", {
  timeout: 15000,
}, async (t) => {
  const warning = pending<string>();
  const lite = await coreLite({
    onLog: (line) => {
      if (/DeepSeek.*release/i.test(line)) warning.resolve(line);
    },
  });
  const { core } = lite;
  const retiring = pending<void>();
  const deepSeek = new DeepSeekHarnessEngine({
    engineHome: lite.userData,
    protectedPaths: [],
    nodePath: process.execPath,
    sdkEntry: "unused-fixture",
    helperPath: "unused-fixture",
    apiKey: () => null,
  });
  const select = t.mock.method(deepSeek, "selectGame", async (chat?: string) => {
    if (!chat) await retiring.promise;
  });
  core.engines.register(deepSeek);
  const thread = await core.store.createThread({
    title: "Harness switch",
    metadata: { kind: "game", project: "switch-harness" },
  });
  await core.setPermissionMode(thread, null, EngineId.DeepSeekHarness);
  await core.setPermissionMode(thread, PermissionMode.Bypass, EngineId.DeepSeekHarness);

  t.signal.addEventListener("abort", () => retiring.reject(new Error("Fixture release deadline")), { once: true });
  try {
    await core.setPermissionMode(thread, null, EngineId.Codex);
    assert.deepEqual(select.mock.calls.at(-1)?.arguments, [], "the previous sandbox is retiring");
    const { metadata } = await core.store.getRecord(thread);
    assert.ok(metadata);
    assert.equal(metadata.permissionEngine, EngineId.Codex);
    assert.equal(metadata.permissionMode, PermissionMode.Auto, "DeepSeek's full access does not transfer");

    retiring.reject(new Error("Windows did not confirm sandbox release"));
    assert.match(await warning.promise, /DeepSeek.*release/i);
    assert.equal((await core.store.getRecord(thread)).metadata?.permissionEngine, EngineId.Codex);
  } finally {
    retiring.resolve();
    await lite.close();
  }
});
const web = [{ id: CoreFact.WebGame, path: "." }];
function plugin(id: string, enabled: boolean, panel = "publisher"): PluginInfo {
  return {
    manifest: {
      apiVersion: 3,
      id,
      version: "0.1.0",
      name: id,
      publisher: "test",
      description: "",
      backend: "backend.mjs",
      capabilities: [],
      tools: [],
      skills: [],
      panels: [{ id: panel, title: "Publish", file: "panel.html", placement: "project" }],
      settings: [],
      actions: [],
      toolbar: [{ id: "publish", label: "Publish", ariaLabel: "Publish", target: { kind: "panel", id: panel } }],
    },
    source: "local",
    enabled,
    removed: false,
    health: "stopped",
    state: enabled ? "enabled" : "disabled",
  };
}
test("NewGames host never creates a Genex account, reads its credential, opens sign-in or clears its session", async () => {
  const account = workspaceAccount(() => {
    throw new Error("Upstream account was constructed");
  });
  const out = { status: GenexAccountStatus.SignedOut };
  assert.deepEqual(await account.view(), out);
  assert.equal(await account.token(), undefined);
  await assert.rejects(account.signIn(), /Manage your Mixel account in your browser/);
  await assert.rejects(
    account.build(() => {
      throw new Error("page callback ran");
    }),
    /Manage your Mixel account in your browser/,
  );
  account.refused("synthetic");
  assert.deepEqual(await account.cancel(), out);
  assert.deepEqual(await account.signOut(), out);
});
test("the web workbench cannot resurrect upstream Publish and offers the enabled NewGames panel only for a Web game", () => {
  const publisher = plugin("newgames-publish", true);
  assert.equal(needsPublisherSetup([], null, true), false);
  assert.equal(needsPublisherSetup([], "native", false), false);
  assert.equal(needsPublisherSetup([], "garden", true), true);
  assert.equal(needsPublisherSetup(workspaceEntries([publisher], "garden", web), "garden", true), false);
  for (const enabled of [false, true]) {
    const list = [plugin(GENEX_PLUGIN_ID, enabled, GENEX_PUBLISH_PANEL), publisher];
    assert.deepEqual(
      workspaceEntries(list, "garden", web).map((e) => e.plugin.manifest.id),
      ["newgames-publish"],
    );
  }
  for (const unavailable of [
    { ...publisher, enabled: false },
    { ...publisher, removed: true },
    { ...publisher, unlisted: true },
  ]) {
    assert.deepEqual(workspaceEntries([unavailable], "garden", web), []);
  }
  assert.deepEqual(workspaceEntries([publisher], null, web), []);
  assert.deepEqual(workspaceEntries([publisher], "native", [], FolderHolds.OwnFiles), []);
  const local = plugin("local-art", true);
  assert.deepEqual(
    workspaceEntries([local], "native", [], FolderHolds.OwnFiles).map((e) => e.plugin.manifest.id),
    ["local-art"],
  );
});
