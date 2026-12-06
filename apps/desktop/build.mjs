#!/usr/bin/env node
import { build } from "esbuild";
import fs from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(DIR, "..", "..");
const DIST = path.join(DIR, "dist");
const ASSETS_OUT = path.join(DIST, "assets");
const RENDERER_OUT = path.join(DIST, "renderer");
const RUNTIME_OUT = path.join(DIST, "runtime");
const NODE_SEARCH_PATHS = [path.join(DIR, "node_modules"), path.join(REPO_ROOT, "node_modules")].filter((p) =>
  fs.existsSync(p),
);

await mkdir(ASSETS_OUT, { recursive: true });
await mkdir(RENDERER_OUT, { recursive: true });
await mkdir(RUNTIME_OUT, { recursive: true });

const protocolEntry = path.join(REPO_ROOT, "packages/protocol/src/index.ts");
const bridgeCoreEntry = path.join(REPO_ROOT, "packages/bridge-core/src/index.ts");
const avatar3dEntry = path.join(REPO_ROOT, "packages/avatar-3d/src/index.ts");
const sdkEntry = path.join(REPO_ROOT, "packages/sdk/index.js");

const workspaceResolvePlugin = {
  name: "mixel-oss-workspace-resolve",
  setup(b) {
    b.onResolve({ filter: /^@mixel\/protocol$/ }, () => ({ path: protocolEntry }));
    b.onResolve({ filter: /^@mixel\/bridge-core$/ }, () => ({ path: bridgeCoreEntry }));
    b.onResolve({ filter: /^@mixel\/avatar-3d$/ }, () => ({ path: avatar3dEntry }));
    b.onResolve({ filter: /^@mixel\/sdk$/ }, () => ({ path: sdkEntry }));
  },
};

await build({
  entryPoints: [path.join(DIR, "src/main.ts")],
  outfile: path.join(DIST, "main.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  nodePaths: NODE_SEARCH_PATHS,
  plugins: [workspaceResolvePlugin],
});

await build({
  entryPoints: [path.join(DIR, "src/daemon.ts")],
  outfile: path.join(DIST, "daemon.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: ["electron"],
  nodePaths: NODE_SEARCH_PATHS,
  plugins: [workspaceResolvePlugin],
});

await build({
  entryPoints: [path.join(DIR, "src/preload.ts")],
  outfile: path.join(DIST, "preload.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  nodePaths: NODE_SEARCH_PATHS,
});

await build({
  entryPoints: [path.join(DIR, "src/renderer/main.tsx")],
  outfile: path.join(RENDERER_OUT, "app.js"),
  bundle: true,
  minify: true,
  platform: "browser",
  format: "iife",
  target: "chrome130",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  nodePaths: NODE_SEARCH_PATHS,
  plugins: [workspaceResolvePlugin],
});

await build({
  entryPoints: [path.join(DIR, "src/runtime/toy-runtime-entry.ts")],
  outfile: path.join(RUNTIME_OUT, "mixel-toy-runtime.js"),
  bundle: true,
  minify: true,
  platform: "browser",
  format: "iife",
  target: "chrome130",
  nodePaths: NODE_SEARCH_PATHS,
  plugins: [workspaceResolvePlugin],
});

await copyFile(path.join(DIR, "src/renderer/index.html"), path.join(RENDERER_OUT, "index.html"));
await copyFile(path.join(DIR, "src/splash.html"), path.join(DIST, "splash.html"));
await copyFile(path.join(DIR, "assets/icon.ico"), path.join(ASSETS_OUT, "icon.ico"));
await copyFile(path.join(DIR, "assets/icon.png"), path.join(ASSETS_OUT, "icon.png"));

if (process.platform === "win32") {
  const { execFileSync } = await import("node:child_process");
  const releaseDir = path.join(DIR, "release");
  await mkdir(releaseDir, { recursive: true });
  try {
    execFileSync("icacls", [releaseDir, "/setintegritylevel", "(OI)(CI)M"], { stdio: "ignore" });
  } catch {
    // Non-fatal on standard Windows environments.
  }
}

console.log("Built Mixel Studio Desktop v2 shell (dist/main.cjs, dist/daemon.mjs, dist/preload.cjs, dist/renderer/app.js, dist/runtime/mixel-toy-runtime.js).");
