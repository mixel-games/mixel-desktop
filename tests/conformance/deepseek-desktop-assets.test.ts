import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { extract } from "tar";
import { packDesktopReferences } from "../../scripts/deepseek-desktop-assets.mjs";
import {
  inspectDeepSeekDevRuntime,
  prepareDeepSeekDevRuntime,
} from "../../src/substrate/engines/deepseek-runtime-cache.mjs";

it("keeps executable files, compiler inputs and source exports, and verifies the packed reference bytes at startup", async (t) => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "dsh-assets-"));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const stage = path.join(tmp, "stage");
  const files: Record<string, string> = {
    "sdk/lib/index.js": "export const answer=42;",
    "sdk/lib/index.d.ts": "export declare const answer: number;",
    "sdk/lib/index.d.ts.map": "{}",
    "sdk/src/bootstrap.ts": "export {};",
    "typescript/lib/lib.esnext.d.ts": "interface Symbol {}",
    "@types/node/index.d.ts": "declare var process: unknown;",
    "other/template.d.ts": "this is an input with no JS sibling",
    "sdk/native.node": "native",
  };
  for (const [name, bytes] of Object.entries(files)) {
    const file = path.join(stage, "node_modules", name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  await packDesktopReferences(stage);
  const recovered = path.join(tmp, "reference");
  await mkdir(recovered);
  const archive = "sdk-development.tar";
  await extract({ cwd: recovered, file: path.join(stage, archive), strict: true });
  for (const [name, bytes] of Object.entries(files)) {
    const packed = name.startsWith("sdk/lib/index.d.ts");
    assert.equal(await readFile(path.join(packed ? recovered : stage, "node_modules", name), "utf8"), bytes);
    if (packed) await assert.rejects(readFile(path.join(stage, "node_modules", name)), { code: "ENOENT" });
  }
  const resources = path.join(tmp, "resources");
  await mkdir(resources);
  const cached = await prepareDeepSeekDevRuntime(resources, path.join(tmp, "cache"), stage);
  const tampered = path.join(cached, archive);
  const bytes = await readFile(tampered);
  bytes[640] ^= 1;
  await writeFile(tampered, bytes);
  const runtime = await inspectDeepSeekDevRuntime(resources, path.join(tmp, "cache"));
  await assert.rejects(runtime.deepSeekRuntimeCheck(), /does not match/);
});
