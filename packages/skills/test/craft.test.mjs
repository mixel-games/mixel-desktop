import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Ajv from "ajv";
import { packageRoot, verifyManifest } from "../index.mjs";
import { craftGuidance, remixSkillMarkdown } from "../guidance.mjs";
import { stepSpring, createHitstop, createInputBuffer, shakeAmplitude } from "../skills/mixel-game-feel/helpers/spring.js";

test("the published schema, manifest and each installed skill agree; the four hosted directives match their source", async () => {
  const schema = JSON.parse(await readFile(path.join(packageRoot, "manifest.schema.json"), "utf8"));
  const validate = new Ajv().compile(schema);
  const manifest = await verifyManifest();
  assert.equal(validate(manifest), true, JSON.stringify(validate.errors));
  assert.equal(remixSkillMarkdown, await readFile(path.join(packageRoot, "skills/mixel-remix/SKILL.md"), "utf8"));
  const wrongVersion = { ...manifest, schemaVersion: 2 };
  assert.equal(validate(wrongVersion), false);
  for (const [name, directive] of Object.entries(craftGuidance)) {
    const content = await readFile(path.join(packageRoot, "skills", name, "SKILL.md"), "utf8");
    assert.ok(content.includes(directive), name);
  }
});

test("every local Markdown link resolves in the installed pack and each skill can reach its reference pages", async () => {
  const { skills } = await verifyManifest();
  const installed = new Set(skills.flatMap(skill => skill.files.map(file => file.path)));
  const linksByPage = new Map();
  for (const file of installed) {
    if (!file.endsWith(".md")) continue;
    const markdown = await readFile(path.join(packageRoot, file), "utf8");
    const prose = markdown.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "")
      .replace(/(`+)[^`\n]*?\1/g, "");
    const links = [];
    // Skill docs use inline Markdown links and may use reference definitions.
    for (const match of prose.matchAll(/(?:\]\(\s*|^ {0,3}\[[^\]\n]+\]:[ \t]*)(?:<([^>\n]+)>|([^\s)]+))/gm)) {
      const href = match[1] ?? match[2];
      if (/^(?:https?:|mailto:|\/\/)/i.test(href)) continue;
      const local = decodeURIComponent(href.split(/[?#]/, 1)[0]);
      if (!local) continue;
      assert.ok(!path.posix.isAbsolute(local), `${file} links to an absolute path: ${href}`);
      const target = path.posix.join(path.posix.dirname(file), local);
      assert.ok(installed.has(target), `${file} links to a file outside the installed manifest: ${href}`);
      links.push(target);
    }
    linksByPage.set(file, links);
  }

  for (const skill of skills) {
    const reached = new Set();
    const pending = [`skills/${skill.name}/SKILL.md`];
    while (pending.length) {
      const page = pending.pop();
      if (reached.has(page)) continue;
      reached.add(page);
      pending.push(...(linksByPage.get(page) ?? []));
    }
    for (const file of skill.files.filter(file => file.path.startsWith(`skills/${skill.name}/references/`))) {
      assert.ok(reached.has(file.path), `${skill.name}/SKILL.md cannot reach ${file.path}`);
    }
    if (skill.name === "mixel-router") {
      const catalog = JSON.parse(await readFile(path.join(packageRoot, "catalog.json"), "utf8"));
      const specialties = skill.files.filter(file => /\/library\/skills\/[^/]+\/[^/]+\/SKILL\.md$/.test(file.path));
      assert.deepEqual(new Set(catalog.entries.map(entry => entry.path)), new Set(specialties.map(file => file.path)));
      for (const entry of catalog.entries) {
        assert.ok(reached.has(entry.path), `official router cannot reach ${entry.id}`);
      }
    }
  }
});

test("a modified helper and an unlisted file independently invalidate the installable pack", async t => {
  const parent = path.resolve(tmpdir());
  const copy = await mkdtemp(path.join(parent, "mixel-pack-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(copy)), parent);
    assert.match(path.basename(copy), /^mixel-pack-/);
    await rm(copy, { recursive: true, force: true });
  });
  await cp(path.join(packageRoot, "skills"), path.join(copy, "skills"), { recursive: true });
  await cp(path.join(packageRoot, "manifest.json"), path.join(copy, "manifest.json"));
  await cp(path.join(packageRoot, "catalog.json"), path.join(copy, "catalog.json"));
  const helper = path.join(copy, "skills/mixel-game-feel/helpers/spring.js");
  const original = await readFile(helper);
  await writeFile(helper, "// wrong contents\n");
  await assert.rejects(verifyManifest(copy), /digest/);
  await writeFile(helper, original);
  const manifestFile = path.join(copy, "manifest.json");
  const release = await readFile(manifestFile, "utf8");
  const partial = JSON.parse(release);
  const router = partial.skills.find(skill => skill.name === "mixel-router");
  const license = router.files.find(file => file.path.endsWith("/library/NOTICE"));
  const notice = await readFile(path.join(copy, license.path));
  router.files = router.files.filter(file => file !== license);
  await rm(path.join(copy, license.path));
  await writeFile(manifestFile, JSON.stringify(partial));
  await assert.rejects(verifyManifest(copy), /pinned upstream/);
  await writeFile(path.join(copy, license.path), notice);
  await writeFile(manifestFile, release);
  await writeFile(path.join(copy, "skills/mixel-game-feel/helpers/extra.js"), "0");
  await assert.rejects(verifyManifest(copy), /unlisted/);
});

function expectCritical(step) {
  const frequency = 2;
  for (const rate of [30, 60, 120]) {
    let s = {value: 0, velocity: 0};
    for (let i = 0; i < rate / 2; i++) s = step(s, 10, frequency, 1 / rate);
    const w = 2 * Math.PI * frequency;
    assert.ok(Math.abs(s.value - 10 * (1 - (1 + w * 0.5) * Math.exp(-w * 0.5))) < 1e-9,
      "critical step position disagrees with the continuous solution");
    assert.ok(Math.abs(s.velocity - 10 * w * w * 0.5 * Math.exp(-w * 0.5)) < 1e-9);
  }
}

test("spring matches the independent analytic trajectory at 30/60/120 Hz; an injected dropped timestep fails", () => {
  expectCritical(stepSpring);
  assert.throws(() => expectCritical((s, target, hz) => stepSpring(s, target, hz, 1/60)), /critical step position/);
  assert.deepEqual(stepSpring({value: 2, velocity: -3}, 5, 3, 0), { value: 2, velocity: -3 });
  assert.throws(() => stepSpring({value: 2, velocity: -3}, 5, 3, -1), RangeError);
});

test("the input buffer consumes once and expires; hitstop preserves leftover time; reduced motion disables shake", () => {
  const buffer = createInputBuffer(0.1);
  buffer.press(4); assert.equal(buffer.consume(4.08), true); assert.equal(buffer.consume(4.09), false);
  buffer.press(5); assert.equal(buffer.consume(5.2), false);
  buffer.press(6); buffer.clear(); assert.equal(buffer.consume(6), false);
  const hitstop = createHitstop(0.09);
  hitstop.request(0.6); hitstop.request(0.07);
  assert.equal(hitstop.advance(0.06), 0);
  assert.ok(Math.abs(hitstop.advance(0.05) - 0.02) < 1e-12);
  hitstop.request(0.04); hitstop.clear(); assert.equal(hitstop.advance(0.01), 0.01);
  assert.equal(shakeAmplitude(0.5, 4), 1);
  assert.equal(shakeAmplitude(100, 4), 4);
  assert.equal(shakeAmplitude(1, 4, true), 0);
});
