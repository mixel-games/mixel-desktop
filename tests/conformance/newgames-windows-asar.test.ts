import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const packager = createRequire(require.resolve("@electron/packager"));
const { createPackageWithOptions } = await import(pathToFileURL(packager.resolve("@electron/asar")).href);

test("runtime helpers are real files even when the packager uses a hidden staging folder", async (context) => {
  const { rm } = await import("node:fs/promises");
  const temp = await mkdtemp(path.join(os.tmpdir(), "newgames-asar-"));
  context.after(() => rm(temp, { recursive: true, force: true }));
  const source = path.join(temp, ".builder", "app");
  const archive = path.join(temp, "app.asar");
  const files = [
    "dist/resources/harness-boot/bootstrap.mjs",
    "dist/resources/.fixture/helper",
    "node_modules/node-pty/prebuilds/win32-x64/pty.node",
    "node_modules/@anthropic-ai/sandbox-runtime/vendor/srt-win/x64/srt-win.exe",
  ];
  const entry = "dist/main/app.mjs";
  for (const name of [...files, entry]) {
    await mkdir(path.dirname(path.join(source, name)), { recursive: true });
    await writeFile(path.join(source, name), name);
  }
  await createPackageWithOptions(source, archive, require("../../forge.config.cjs").packagerConfig.asar);
  for (const name of files) assert.equal(await readFile(path.join(archive + ".unpacked", name), "utf8"), name);
  await assert.rejects(readFile(path.join(archive + ".unpacked", entry)), { code: "ENOENT" });
});
