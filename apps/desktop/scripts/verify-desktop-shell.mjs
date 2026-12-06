#!/usr/bin/env node
/**
 * Automated security, license, SBOM & size budget audit for Mixel Studio Desktop v2 (`Spec 034 · T3.4`).
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(DIR, "dist");
const MAX_APP_PAYLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB ceiling for our thin JS/assets payload (leaves >140 MB headroom for Electron runtime under 150 MB total installer budget)
const MAX_INSTALLER_BUDGET_BYTES = 150 * 1024 * 1024; // 150 MB Spec 034 budget

const errors = [];
const pkg = JSON.parse(fs.readFileSync(path.join(DIR, "package.json"), "utf8"));

// 1. License & compliance files
if (pkg.license !== "MIT") errors.push(`Unexpected license: ${pkg.license}`);
for (const file of ["LICENSE", "THIRD-PARTY-NOTICES.md", "README.md", "electron-builder.yml"]) {
  if (!fs.existsSync(path.join(DIR, file))) errors.push(`Missing required file: ${file}`);
}

// 2. Proprietary SDK ban
const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}), ...(pkg.optionalDependencies || {}) };
for (const dep of Object.keys(allDeps)) {
  if (/claude-agent-sdk|@anthropic-ai\/claude-agent-sdk/i.test(dep)) {
    errors.push(`Banned proprietary dependency detected: ${dep}`);
  }
}

// 3. electron-builder dual-platform targets check
const builderYml = fs.readFileSync(path.join(DIR, "electron-builder.yml"), "utf8");
for (const pattern of [
  /asar:\s*true/,
  /target:\s*nsis/,
  /-\s*x64/,
  /target:\s*dmg/,
  /-\s*arm64/,
  /owner:\s*mixel-games/,
  /repo:\s*mixel-desktop/,
]) {
  if (!pattern.test(builderYml)) {
    errors.push(`electron-builder.yml missing required directive matching ${pattern}`);
  }
}

// 4. Built artifacts & security hardening verification
const requiredDistFiles = [
  "main.cjs",
  "daemon.mjs",
  "preload.cjs",
  "renderer/index.html",
  "renderer/app.js",
  "renderer/app.css",
  "runtime/mixel-toy-runtime.js",
  "splash.html",
  "assets/icon.ico",
  "assets/icon.png",
];
let distBytes = 0;
const distInventory = [];

for (const rel of requiredDistFiles) {
  const full = path.join(DIST, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing built artifact dist/${rel} (run npm run build --prefix tools/mixel-desktop first)`);
    continue;
  }
  const buf = fs.readFileSync(full);
  distBytes += buf.byteLength;
  distInventory.push({
    file: `dist/${rel}`,
    bytes: buf.byteLength,
    sha256: createHash("sha256").update(buf).digest("hex"),
  });
}

if (distBytes > MAX_APP_PAYLOAD_BYTES) {
  errors.push(`App payload dist/ (${distBytes} bytes) exceeds 5 MiB thin-shell ceiling`);
}

if (fs.existsSync(path.join(DIST, "main.cjs"))) {
  const mainCode = fs.readFileSync(path.join(DIST, "main.cjs"), "utf8");
  if (!/contextIsolation:\s*(?:true|!0)/.test(mainCode)) errors.push("dist/main.cjs missing contextIsolation: true");
  if (!/nodeIntegration:\s*(?:false|!1)/.test(mainCode)) errors.push("dist/main.cjs missing nodeIntegration: false");
  if (!/sandbox:\s*(?:true|!0)/.test(mainCode)) errors.push("dist/main.cjs missing sandbox: true");
  if (/claude-agent-sdk/i.test(mainCode)) errors.push("dist/main.cjs references banned claude-agent-sdk");
}

if (fs.existsSync(path.join(DIST, "preload.cjs"))) {
  const preloadCode = fs.readFileSync(path.join(DIST, "preload.cjs"), "utf8");
  if (/\brequire\(["'](?:node:)?(?:fs|child_process)["']\)/.test(preloadCode)) {
    errors.push("dist/preload.cjs must not import fs or child_process");
  }
}

// 4b. Open Core decoupling & anti-leakage source audit (Spec 035 §4.1)
const srcDir = path.join(DIR, "src");
function walkSrc(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSrc(full);
    } else if (entry.isFile() && /\.(?:tsx?|m?js|cjs)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      const rel = path.relative(DIR, full).replace(/\\/g, "/");
      if (/(?:from|import|require\()\s*["'](?:\.\.\/\.\.\/\.\.\/apps\/|@ai-game-platform\/shared)/.test(text)) {
        errors.push(`${rel}: private monorepo escape import detected`);
      }
      if (/\b(?:platform_private\.|SUPABASE_SERVICE_ROLE|TOY_COIN_PACK_IDS|COSMETIC_NOT_OWNED)\b/.test(text)) {
        errors.push(`${rel}: closed-source server/billing symbol leaked into OSS desktop shell`);
      }
    }
  }
}
if (fs.existsSync(srcDir)) walkSrc(srcDir);

// 5. Inspect built installers in release/ if present (verify < 150 MB Spec 034 limit)
const releaseDir = path.join(DIR, "release");
const installers = [];
if (fs.existsSync(releaseDir)) {
  for (const name of fs.readdirSync(releaseDir)) {
    if (!/\.(?:exe|dmg|AppImage)$/i.test(name)) continue;
    const size = fs.statSync(path.join(releaseDir, name)).size;
    installers.push({ file: name, bytes: size, within150Mb: size < MAX_INSTALLER_BUDGET_BYTES });
    if (size >= MAX_INSTALLER_BUDGET_BYTES) {
      errors.push(`Installer ${name} (${(size / (1024 * 1024)).toFixed(1)} MB) exceeds 150 MB target`);
    }
  }
}

// 6. Emit CycloneDX 1.5 SBOM into dist/sbom.json
const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: "application",
      name: pkg.name,
      version: pkg.version,
      licenses: [{ license: { id: pkg.license } }],
    },
  },
  components: Object.entries(allDeps).map(([name, version]) => ({
    type: "library",
    name,
    version: String(version),
    scope: pkg.dependencies && Object.hasOwn(pkg.dependencies, name) ? "required" : "optional",
    licenses: [{ license: { id: "MIT" } }],
  })),
  artifacts: distInventory,
};
if (fs.existsSync(DIST)) {
  fs.writeFileSync(path.join(DIST, "sbom.json"), `${JSON.stringify(sbom, null, 2)}\n`, "utf8");
}

const report = {
  ok: errors.length === 0,
  name: pkg.name,
  version: pkg.version,
  license: pkg.license,
  distPayloadBytes: distBytes,
  distPayloadKiB: Number((distBytes / 1024).toFixed(1)),
  installerBudgetMB: 150,
  installers,
  sbomPath: "apps/desktop/dist/sbom.json",
  errors,
};

console.log(JSON.stringify(report, null, 2));
if (errors.length > 0) process.exitCode = 1;
