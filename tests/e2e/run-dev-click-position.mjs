/** Isolated Electron component check; builds only DesktopControl and the synthetic iframe fixture. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { build } from "esbuild";

const checkout = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const evidence = path.join(checkout, ".studio-dev/evidence");
await fs.mkdir(evidence, { recursive: true });
const root = await fs.mkdtemp(path.join(evidence, "dev-click-position-"));
const bundle = path.join(root, "test.cjs");
const require = createRequire(import.meta.url);
const executable = process.env.GENEX_TEST_ELECTRON || require("electron");
const electronVersion = require("electron/package.json").version;
assert.ok(path.isAbsolute(executable), "Electron executable must be absolute");
await build({
  entryPoints: [path.join(checkout, "tests/e2e/dev-click-position.ts")],
  outfile: bundle,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron"],
  logLevel: "warning",
});
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(executable, [bundle, root, electronVersion], {
  cwd: checkout,
  env,
  stdio: "inherit",
  windowsHide: true,
});
const exit = await new Promise((resolve, reject) => {
  child.once("error", reject);
  child.once("exit", (code) => resolve(code ?? 1));
});
console.log(JSON.stringify({ report: path.join(root, "report.json") }));
process.exitCode = Number(exit);
