import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { GameWorkspaces } from "../../src/substrate/game-workspace.ts";
import { isMixelTemplate, mixelTemplates } from "../../src/shared/mixel-templates.ts";
import { readMixelSource } from "../../src/main/core/mixel-source.ts";

test("Live recognises a served starter until either its page or its boot module is authored", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "mixel-first-preview-"));
  const games = new GameWorkspaces({
    root: base, templateDir: path.resolve(import.meta.dirname, "../../src/game-template"),
    vendorDir: path.join(base, "vendor"), indexFile: path.join(base, "index.json"),
    userData: path.join(base, "user"), homeDir: base,
  });
  try {
    const game = await games.scaffold("gomoku");
    const html = await readFile(path.join(game.dir, "index.html"), "utf8");
    assert.equal(await games.isStarterPage(game.name, html), true);
    assert.equal(await games.isStarterPage(game.name, "<main>Gomoku</main>"), false);
    await writeFile(path.join(game.dir, "src/main.js"), "document.body.append('Gomoku');");
    assert.equal(await games.isStarterPage(game.name, html), false);
  } finally { await rm(base, { recursive: true, force: true }); }
});

test("Mixel templates create independent playable, hosted-editable local projects", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "mixel-templates-"));
  const resources = path.resolve(import.meta.dirname, "../../src");
  const games = new GameWorkspaces({root:path.join(base,"library"),templateDir:path.join(resources,"game-template"),
    vendorDir:path.join(base,"vendor"),indexFile:path.join(base,"index.json"),userData:path.join(base,"user"),homeDir:base});
  try {
    const custom = path.join(base, "custom");
    await mkdir(custom);
    for (const template of mixelTemplates) {
      const game = await games.create(template.name,{mixelTemplate:template.id, ...(template.id === "party-board" && {parent:custom})});
      const source = await readMixelSource(games.dirFor(game.name));
      assert.deepEqual(source.bytes,await readFile(path.join(resources,"mixel-templates",template.id+".html")));
      const manifest = JSON.parse(await readFile(path.join(source.root,"studio.json"),"utf8"));
      assert.deepEqual(manifest.mixelTemplate,{id:template.id,version:1,publisher:"Mixel",sha256:source.sha256});
      if (template.id === "party-board") assert.equal(path.dirname(source.root),custom);
      await writeFile(source.file,"my edited game");
      const second = await games.create(template.name,{mixelTemplate:template.id});
      assert.notEqual(games.dirFor(second.name),source.root);
      assert.equal(await readFile(source.file,"utf8"),"my edited game");
    }
    assert.equal(isMixelTemplate("../other"),false);
  } finally { await rm(base,{recursive:true,force:true}); }
});
