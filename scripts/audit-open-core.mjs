#!/usr/bin/env node
/**
 * Standalone Open Core compliance, license, secret & boundary audit for mixel-games/mixel-desktop.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const ALLOWED_LICENSES = new Set(["MIT", "Apache-2.0", "(MIT AND Apache-2.0)"]);
const BANNED_DEP_RE = /(?:claude-agent-sdk|@anthropic-ai\/claude-agent-sdk)/i;
const SECRET_RULES = [
  { name: "private-key", re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/ },
  { name: "live-api-token", re: /\b(?:sk-(?:proj-|svcacct-|ant-)?[A-Za-z0-9_-]{20,}|(?:sk|rk)_live_[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{30,}|mxl_brg_[a-f0-9]{48,}|ngp_[A-Za-z0-9_-]{43})\b/ },
];
const OPEN_CORE_LEAK_RULES = [
  { name: "private-db-schema", re: /\bplatform_private\./ },
  { name: "supabase-service-role", re: /\bSUPABASE_SERVICE_ROLE(?:_KEY)?\b/ },
  { name: "private-r2-endpoint", re: /\.r2\.cloudflarestorage\.com\b/ },
  { name: "closed-source-billing-ledger", re: /\b(?:TOY_COIN_PACK_IDS|COSMETIC_NOT_OWNED|credit-wallet\.ts)\b/ },
  { name: "paid-cosmetic-price-field", re: /\bpriceCoins\s*:/ },
  { name: "private-monorepo-import", re: /(?:from|import|require\()\s*["'](?:\.\.\/\.\.\/\.\.\/apps\/|@ai-game-platform\/shared)/ },
];

const PACKAGES = [
  "apps/desktop",
  "packages/protocol",
  "packages/bridge-core",
  "packages/avatar-3d",
  "packages/sdk",
  "packages/cli",
  "packages/skills",
];

const errors = [];
const summary = [];

function walk(dir, out = { text: [], binaryAssets: [] }) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist" || entry.name === "release") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) {
      if (/\.(?:glb|gltf|vrm)$/i.test(entry.name)) out.binaryAssets.push(full);
      else if (/\.(?:m?js|cjs|tsx?|d\.m?ts|json|md|html|css|ya?ml)$/i.test(entry.name)) out.text.push(full);
    }
  }
  return out;
}

for (const reqRoot of ["README.md", "README.zh-CN.md", "README.ja.md", "LICENSE", "THIRD-PARTY-NOTICES.md", "CONTRIBUTING.md", "SECURITY.md", ".github/workflows/ci.yml", ".github/workflows/release.yml"]) {
  if (!fs.existsSync(path.join(ROOT, reqRoot))) errors.push(`Missing required repository file: ${reqRoot}`);
}

for (const rel of PACKAGES) {
  const dir = path.join(ROOT, rel);
  const pkgPath = path.join(dir, "package.json");
  if (!fs.existsSync(pkgPath)) { errors.push(`${rel}: missing package.json`); continue; }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  if (!ALLOWED_LICENSES.has(pkg.license)) errors.push(`${rel}: disallowed license "${pkg.license}"`);
  for (const f of ["LICENSE", "THIRD-PARTY-NOTICES.md", "README.md"]) {
    if (!fs.existsSync(path.join(dir, f))) errors.push(`${rel}: missing ${f}`);
  }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}), ...(pkg.peerDependencies || {}) };
  for (const d of Object.keys(deps)) {
    if (BANNED_DEP_RE.test(d)) errors.push(`${rel}: banned proprietary dependency "${d}"`);
  }
  const files = walk(dir);
  let hits = 0;
  for (const bin of files.binaryAssets) {
    errors.push(`${path.relative(ROOT, bin).replace(/\\/g, "/")}: closed-source 3D binary asset not permitted in OSS repo`);
    hits++;
  }
  for (const file of files.text) {
    const relFile = path.relative(ROOT, file).replace(/\\/g, "/");
    if (relFile.includes("/test/") || relFile.endsWith("/package-lock.json")) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const r of SECRET_RULES) {
      if (r.re.test(text)) { errors.push(`${relFile}: matched secret rule "${r.name}"`); hits++; }
    }
    if (/\.(?:tsx?|m?js|cjs)$/.test(relFile) && !relFile.includes("/scripts/")) {
      for (const r of OPEN_CORE_LEAK_RULES) {
        if (r.re.test(text)) { errors.push(`${relFile}: matched Open Core rule "${r.name}"`); hits++; }
      }
    }
  }
  summary.push({ package: pkg.name, version: pkg.version, license: pkg.license, scannedFiles: files.text.length, hits });
}

let tunedTemplates = 0;
const tplDir = path.join(ROOT, "templates");
if (fs.existsSync(tplDir)) {
  for (const fn of fs.readdirSync(tplDir).filter((f) => f.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(tplDir, fn), "utf8");
    const m = /<script\b[^>]*\bid\s*=\s*["']mixel-tuning["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
    if (!m?.[1]) { errors.push(`templates/${fn}: missing embedded tuning.json`); continue; }
    const parsed = JSON.parse(m[1]);
    if (parsed.schemaVersion === 1 && Array.isArray(parsed.params) && parsed.params.length >= 4) tunedTemplates++;
    else errors.push(`templates/${fn}: invalid tuning schema`);
  }
}

console.log(JSON.stringify({ ok: errors.length === 0, packages: summary, tunedTemplates, errors }, null, 2));
if (errors.length > 0) process.exitCode = 1;
