import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { it } from "node:test";
import { installLocalPlugin } from "../../src/main/plugin-local-install.ts";
import { PluginRegistry } from "../../src/substrate/plugins/registry.ts";
import { PLUGIN_SDK_BACKEND, EXAMPLE_PLUGIN } from "../helpers/plugins.ts";
import { closeBeforeCleanup, tmpDir } from "../helpers/tmp.ts";

const id = "newgames-publish";
const source = process.env.NEWGAMES_PUBLISHER_DIR?.trim();
const withPublisher = { skip: source ? false : "Requires the separately supplied reviewed Publisher package" };
async function profile() {
  const root = await tmpDir("newgames-publisher-policy-");
  const seeds = path.join(root, "seeds");
  await cp(EXAMPLE_PLUGIN, path.join(seeds, "example"), { recursive: true });
  const open = async () => {
    const r = new PluginRegistry(path.join(root, "installed"), seeds, PLUGIN_SDK_BACKEND, async () => null);
    r.reviewedPublisherOnly = true;
    closeBeforeCleanup(async () => r.cancel());
    await r.init();
    return r;
  };
  return { root, open, registry: await open() };
}
it("ships no automatic seeds and rejects an unreviewed package before asking for consent", async () => {
  const { registry: r } = await profile();
  assert.deepEqual(r.list(), []);
  assert.deepEqual(await r.catalog(), []);
  await assert.rejects(r.installLocal(EXAMPLE_PLUGIN, "github"), /reviewed/i);
  await assert.rejects(
    installLocalPlugin(r, EXAMPLE_PLUGIN, async () => assert.fail("consent requested")),
    /reviewed/i,
  );
  assert.deepEqual(r.list(), []);
});
it("the reviewed local release requires consent and first install stays off", withPublisher, async () => {
  assert.ok(source);
  const { registry: r } = await profile();
  let confirmations = 0;
  await installLocalPlugin(r, source, async () => {
    confirmations++;
    return false;
  });
  assert.equal(confirmations, 1);
  assert.deepEqual(r.list(), []);
  await installLocalPlugin(r, source, async () => {
    confirmations++;
    return true;
  });
  assert.equal(confirmations, 2);
  assert.equal(r.enabled(id), false);
  await r.setEnabled(id, true);
  assert.equal(r.enabled(id), true);
});
it(
  "rejects changed panels, executable bytes, hidden extras and missing files before asking",
  withPublisher,
  async () => {
    assert.ok(source);
    const { root, registry: r } = await profile();
    const mutations = [
      async (dir: string) => {
        const file = path.join(dir, "panel.html");
        const bytes = await readFile(file);
        bytes[bytes.length - 1] ^= 1;
        await writeFile(file, bytes);
      },
      (dir: string) => writeFile(path.join(dir, "backend.mjs"), "changed"),
      (dir: string) => mkdir(path.join(dir, ".git")),
      async (dir: string) => {
        const { unlink } = await import("node:fs/promises");
        await unlink(path.join(dir, "README.md"));
      },
      (dir: string) => writeFile(path.join(dir, "plugin.json"), "{}"),
    ];
    for (const [i, mutate] of mutations.entries()) {
      const copy = path.join(root, `case-${i}`);
      await cp(source, copy, { recursive: true });
      await mutate(copy);
      let asked = false;
      await assert.rejects(
        installLocalPlugin(r, copy, async () => {
          asked = true;
          return true;
        }),
        /reviewed/i,
      );
      assert.equal(asked, false);
    }
  },
);
it(
  "checks the staged bytes after review and the owned copy again on enable, panel access and restart",
  withPublisher,
  async () => {
    assert.ok(source);
    const { registry: r, open } = await profile();
    await assert.rejects(
      installLocalPlugin(r, source, async () => {
        const staging = path.join(r.root, "staging");
        const [holder] = await readdir(staging);
        await writeFile(path.join(staging, holder, "package", "panel.html"), "swapped during consent");
        return true;
      }),
      /reviewed/i,
    );
    assert.equal(r.list().length, 0);
    await installLocalPlugin(r, source, async () => true);
    const records = JSON.parse(await readFile(path.join(r.root, "installed.json"), "utf8"));
    await r.setEnabled(id, true);
    await writeFile(path.join(records[id].directory, "panel.html"), "altered after enable");
    await assert.rejects(r.panel(id, "publisher"), /reviewed/i);
    const reopened = await open();
    assert.equal(reopened.enabled(id), false);
    assert.ok(reopened.list().some((row) => row.manifest.id === id));
    await assert.rejects(reopened.setEnabled(id, true), /reviewed/i);
    assert.equal(await readFile(path.join(records[id].directory, "panel.html"), "utf8"), "altered after enable");
  },
);
