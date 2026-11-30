import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { stageMixelCraftPack } from "../../scripts/vendor-mixel-skills.mjs";
import { studioCraftSkills, withMixelCraft } from "../../src/main/mixel-craft.ts";

test("Studio serves the installed guides and dispatches their router through native read scope", async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), "mixel-craft-test-"));
  try {
    const root = path.join(base, "unpacked", "mixel-skills");
    await stageMixelCraftPack(root);
    const inventory = await studioCraftSkills(root);
    const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
    const catalog = JSON.parse(await readFile(path.join(root, "catalog.json"), "utf8"));
    assert.equal(inventory.length, manifest.skills.length + catalog.entries.length);
    assert.ok(inventory.some(row => row.name === "mixel-router" && row.text.includes("Meshy")));
    assert.ok(inventory.some(row => row.name === catalog.entries[0].id));
    const request = { cwd: base, prompt: "Fix our character rig", signal: new AbortController().signal,
      extraReads: [base], system: "Game rules" };
    const turn = withMixelCraft(request, root);
    assert.equal(turn.prompt, request.prompt);
    assert.deepEqual(turn.extraReads, [base, root]);
    assert.ok(turn.system?.startsWith(request.system));
    assert.ok(turn.system?.includes(JSON.stringify(path.join(root, "skills", "mixel-router", "SKILL.md"))));
    assert.equal(withMixelCraft(request), request);
    const reviewer = { ...request, reviewer: { reads: base } };
    assert.equal(withMixelCraft(reviewer, root), reviewer);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
