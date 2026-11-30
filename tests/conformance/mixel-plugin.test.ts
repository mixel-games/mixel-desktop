import assert from "node:assert/strict";
import { test } from "node:test";
import { tmpdir } from "node:os";
import path from "node:path";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { accountModels } from "../../src/shared/mixel-plugin.ts";
import { verifyMixelPlugin } from "../../src/substrate/plugins/reviewed-mixel.ts";
import { PluginRegistry } from "../../src/substrate/plugins/registry.ts";
import { PLUGIN_SDK_BACKEND } from "../helpers/plugins.ts";
import { validateManifest } from "../../src/substrate/plugins/manifest.ts";
import manifest from "../../src/plugins/mixel/plugin.json" with {type:"json"};

const source = fileURLToPath(new URL("../../src/plugins/mixel/", import.meta.url));
test("Mixel account models follow the live web pool and worker availability", () => {
  const catalog = {automatic: true, manual:["opus-5.5", "opus-5.5"], models:[
    {id:"opus-5.5",name:"Claude Opus 5.5"}, {id:"other",name:"Hidden"}]};
  assert.deepEqual(accountModels(catalog, {enabled:true,route:"jobs"}).models,
    [{id:"mixel-agent",name:"Mixel Agent"},{id:"opus-5.5",name:"Claude Opus 5.5"}]);
  assert.deepEqual(accountModels(catalog,{enabled:false}).models,[]);
  assert.equal(accountModels(catalog,{enabled:false,reason:"WORKSHOP_WORKER_OFFLINE"}).unavailable,"service");
  assert.equal(accountModels(catalog,{enabled:false,reason:"WORKSHOP_INVITATION_REQUIRED"}).unavailable,"account");
  assert.deepEqual(accountModels({automatic:false,manual:[]},{enabled:true,route:"jobs"}).models,[]);
  assert.throws(() => accountModels({automatic:true,manual:[{}]},{enabled:true,route:"jobs"}));
});
test("only the shipped Mixel seed can request its account-scoped services", async () => {
  assert.equal(validateManifest(manifest).id, "mixel");
  await verifyMixelPlugin(source);
  const tmp = await mkdtemp(path.join(tmpdir(),"mixel-plugin-"));
  try {
    const copy = path.join(tmp, "seed");
    await cp(source,copy,{recursive:true});
    await writeFile(path.join(copy,"other.mjs"), "");
    await assert.rejects(verifyMixelPlugin(copy));
    await rm(path.join(copy,"other.mjs"));
    await writeFile(path.join(copy,"backend.mjs"), "export function activate(){}");
    await assert.rejects(verifyMixelPlugin(copy));
  } finally { await rm(tmp,{recursive:true,force:true}); }
});

test("the bundled Mixel plugin dispatches through its real child and disabling it removes its tools", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mixel-registry-"));
  const seeds = path.join(root, "seeds");
  await cp(source, path.join(seeds,"mixel"), {recursive:true});
  const registry = new PluginRegistry(path.join(root,"plugins"), seeds, PLUGIN_SDK_BACKEND,
    async () => { throw new Error("Unexpected plugin service"); });
  registry.reviewedPublisherOnly = true;
  registry.mixelService = async (method, args) => ({method, args});
  try {
    await registry.init();
    const binding = {project:"game", directory:root};
    assert.deepEqual((await registry.tool("mixel__models",{},binding)), {method:"mixel.models",args:{}});
    assert.deepEqual((await registry.tool("mixel__games",{query:" puzzle "},binding)), {method:"mixel.games",args:{query:"puzzle"}});
    const paid = {instruction:"Change the title",model:"mixel-agent"};
    await assert.rejects(registry.tool("mixel__edit",paid,binding));
    assert.deepEqual(await registry.tool("mixel__edit",paid,{...binding,threadId:"current"}),{method:"mixel.edit",args:paid});
    assert.deepEqual(await registry.action("mixel","models",{}),{method:"mixel.models",args:{}});
    await registry.setEnabled("mixel",false);
    assert.equal(registry.tools().some(t => t.name.startsWith("mixel__")),false);
    await assert.rejects(registry.tool("mixel__models",{},binding));
    assert.throws(() => registry.assertInstallable(manifest,{kind:"local", directory:source}));
    await registry.remove("mixel");
    await registry.restore("mixel");
    assert.deepEqual(await registry.action("mixel","models",{}),{method:"mixel.models",args:{}});
  } finally {
    registry.cancel();
    await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});
