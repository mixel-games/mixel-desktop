/**
 * Open multi-channel game export adapters (Spec 034 · T3.3).
 *
 * Pure isomorphic module shared by Web Studio, `@mixel/cli export`, and
 * Mixel Studio Desktop v2. Mixel Platform remains the default primary release
 * path; these adapters provide anti-lock-in standalone & channel preflight exports.
 */

export const EXPORT_CHANNEL_TARGETS = [
  "offline-zip",
  "itch-zip",
  "wechat-preflight",
  "taptap-h5",
] as const;

export type ExportChannelTarget = (typeof EXPORT_CHANNEL_TARGETS)[number];

export interface ExportChannelCheckItem {
  id: string;
  passed: boolean;
  severity: "info" | "warning" | "blocking";
  message: string;
}

export interface ChannelExportReport {
  ok: boolean;
  target: ExportChannelTarget;
  filename: string;
  fileCount: number;
  totalBytes: number;
  warnings: string[];
  blockingIssues: string[];
  checks: ExportChannelCheckItem[];
}

export interface ChannelExportResult {
  files: Record<string, Uint8Array>;
  report: ChannelExportReport;
}

const WECHAT_MAIN_BUDGET_BYTES = 4 * 1024 * 1024; // 4 MiB main package limit
const WECHAT_TOTAL_BUDGET_BYTES = 20 * 1024 * 1024; // 20 MiB total subpackage limit
const TAPTAP_H5_BUDGET_BYTES = 30 * 1024 * 1024;
const EXCLUDED_TOP_DIRS = new Set([".mixel", ".git", "node_modules", ".newgames", ".tmp", ".cache"]);

function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function slugifyTitle(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return clean || "mixel-game";
}

function normalizeCleanFiles(
  rawFiles: Readonly<Record<string, Uint8Array>>,
): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = Object.create(null);
  for (const [rawPath, bytes] of Object.entries(rawFiles)) {
    const clean = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!clean) continue;
    const parts = clean.split("/");
    if (parts.some((p) => !p || p === ".." || p === ".")) continue;
    if (EXCLUDED_TOP_DIRS.has(parts[0]!)) continue;
    out[clean] = bytes;
  }
  return out;
}

export function isExportChannelTarget(value: unknown): value is ExportChannelTarget {
  return typeof value === "string" && (EXPORT_CHANNEL_TARGETS as readonly string[]).includes(value);
}

/**
 * Transforms a static web game file map into a target-specific export file map +
 * honest preflight checklist. Never runs untrusted build scripts or weakens C-01.
 */
export function prepareChannelExport(params: {
  target: ExportChannelTarget;
  title?: string;
  files: Readonly<Record<string, Uint8Array>>;
  orientation?: "portrait" | "landscape";
}): ChannelExportResult {
  const title = (params.title ?? "Mixel Game").trim() || "Mixel Game";
  const orientation = params.orientation ?? "landscape";
  const files = normalizeCleanFiles(params.files);
  const checks: ExportChannelCheckItem[] = [];
  const warnings: string[] = [];
  const blockingIssues: string[] = [];

  const entryBytes = files["index.html"];
  if (!entryBytes) {
    blockingIssues.push("Missing root index.html entry file.");
    checks.push({
      id: "entry-index-html",
      passed: false,
      severity: "blocking",
      message: "Export requires index.html at package root.",
    });
  } else {
    checks.push({
      id: "entry-index-html",
      passed: true,
      severity: "info",
      message: "index.html present at archive root.",
    });
  }

  const html = entryBytes ? new TextDecoder().decode(entryBytes) : "";
  const totalBytes = Object.values(files).reduce((sum, data) => sum + data.byteLength, 0);
  const hasExternalUrl = /\b(?:src|href)\s*=\s*["'](?:https?:)?\/\//i.test(html);
  const hasRootAbsoluteAsset = /\b(?:src|href)\s*=\s*["']\/(?!\/)[^"']+["']/i.test(html);
  const hasViewportMeta = /<meta\b[^>]*name=["']viewport["']/i.test(html);
  const hasEvalOrDynamicFunction = /\b(?:eval\s*\(|new\s+Function\s*\()/i.test(html);
  const slug = slugifyTitle(title);

  if (hasExternalUrl) {
    warnings.push("index.html references external HTTP/HTTPS assets; verify offline availability or target platform allowlist.");
  }

  if (params.target === "offline-zip") {
    checks.push({
      id: "offline-self-contained",
      passed: !hasExternalUrl,
      severity: hasExternalUrl ? "warning" : "info",
      message: hasExternalUrl
        ? "External URLs detected; offline playback requires bundling remote assets locally."
        : "No external runtime URLs detected in index.html.",
    });
    files["README-OFFLINE.txt"] = utf8Bytes(
      [
        `${title} — Offline Standalone Web Export`,
        "",
        "Open index.html via any local static server (e.g. `npx serve .` or `python -m http.server`).",
        "No Mixel SDK, network connection, or platform account is required to play this export.",
      ].join("\n") + "\n",
    );
  } else if (params.target === "itch-zip") {
    checks.push({
      id: "itch-relative-paths",
      passed: !hasRootAbsoluteAsset,
      severity: hasRootAbsoluteAsset ? "warning" : "info",
      message: hasRootAbsoluteAsset
        ? "Detected root-absolute '/...' asset paths in index.html; convert them to relative './...' paths for itch.io iframe hosting."
        : "Asset paths in index.html are relative-path safe for itch.io.",
    });
    if (hasRootAbsoluteAsset) {
      warnings.push("Root-absolute '/...' links found in index.html; itch.io serves HTML5 games from a subpath.");
    }
    checks.push({
      id: "itch-viewport",
      passed: hasViewportMeta,
      severity: hasViewportMeta ? "info" : "warning",
      message: hasViewportMeta
        ? "Viewport meta tag detected."
        : "Consider adding <meta name=\"viewport\"> for responsive itch.io embeds.",
    });
    files["itch-export.json"] = utf8Bytes(
      `${JSON.stringify(
        {
          exportedBy: "mixel-export-adapter",
          target: "itch-zip",
          title,
          entry: "index.html",
          recommendedEmbed: { width: orientation === "portrait" ? 540 : 1280, height: orientation === "portrait" ? 960 : 720, fullscreenButton: true },
        },
        null,
        2,
      )}\n`,
    );
  } else if (params.target === "wechat-preflight") {
    const withinMainBudget = totalBytes <= WECHAT_MAIN_BUDGET_BYTES;
    const withinTotalBudget = totalBytes <= WECHAT_TOTAL_BUDGET_BYTES;
    checks.push({
      id: "wechat-main-budget",
      passed: withinMainBudget,
      severity: withinMainBudget ? "info" : "warning",
      message: withinMainBudget
        ? `Total size (${Math.ceil(totalBytes / 1024)} KiB) fits within the 4 MiB WeChat main-package limit.`
        : `Total size (${(totalBytes / (1024 * 1024)).toFixed(2)} MiB) exceeds the 4 MiB WeChat main-package limit; split large assets into subpackages.`,
    });
    if (!withinMainBudget) {
      warnings.push("Package exceeds 4 MiB WeChat MiniGame main-package budget; configure subpackages or remote CDN assets.");
    }
    if (!withinTotalBudget) {
      blockingIssues.push("Package exceeds 20 MiB WeChat MiniGame total package budget.");
    }
    checks.push({
      id: "wechat-no-eval",
      passed: !hasEvalOrDynamicFunction,
      severity: hasEvalOrDynamicFunction ? "warning" : "info",
      message: hasEvalOrDynamicFunction
        ? "Detected eval() / new Function(); WeChat MiniGame runtime prohibits dynamic code evaluation."
        : "No eval() or new Function() detected in entry HTML.",
    });
    if (hasEvalOrDynamicFunction) {
      warnings.push("WeChat MiniGame forbids eval() and new Function(). Replace dynamic code before importing into WeChat DevTools.");
    }
    files["game.json"] = utf8Bytes(
      `${JSON.stringify(
        {
          deviceOrientation: orientation,
          showStatusBar: false,
          networkTimeout: { request: 10000, connectSocket: 10000, uploadFile: 10000, downloadFile: 10000 },
        },
        null,
        2,
      )}\n`,
    );
    files["MIXEL-WECHAT-PREFLIGHT.md"] = utf8Bytes(
      [
        `# WeChat MiniGame Preflight Package — ${title}`,
        "",
        "This archive is a static preflight & scaffold bundle prepared by Mixel.",
        "Before submitting in WeChat DevTools:",
        "1. Bind your Canvas/WebGL entrypoint through `weapp-adapter` (WeChat MiniGame does not expose full browser DOM).",
        "2. Confirm main package <= 4 MiB and total subpackages <= 20 MiB.",
        "3. Remove any external CDN URLs or register legal request domains in the WeChat MiniGame console.",
        "4. Verify zero `eval()` / `new Function()` usage.",
      ].join("\n") + "\n",
    );
  } else if (params.target === "taptap-h5") {
    const withinBudget = totalBytes <= TAPTAP_H5_BUDGET_BYTES;
    checks.push({
      id: "taptap-viewport",
      passed: hasViewportMeta,
      severity: hasViewportMeta ? "info" : "warning",
      message: hasViewportMeta
        ? "Mobile viewport meta tag detected."
        : "Missing <meta name=\"viewport\"> for mobile TapTap H5 containers.",
    });
    if (!hasViewportMeta) {
      warnings.push("Add <meta name=\"viewport\" content=\"width=device-width,initial-scale=1,user-scalable=no\"> for TapTap H5.");
    }
    checks.push({
      id: "taptap-size-budget",
      passed: withinBudget,
      severity: withinBudget ? "info" : "warning",
      message: withinBudget
        ? `Bundle size (${(totalBytes / (1024 * 1024)).toFixed(2)} MiB) is within recommended 30 MiB H5 budget.`
        : `Bundle size (${(totalBytes / (1024 * 1024)).toFixed(2)} MiB) exceeds recommended 30 MiB mobile H5 load budget.`,
    });
    files["manifest.webmanifest"] = utf8Bytes(
      `${JSON.stringify(
        {
          name: title,
          short_name: title.slice(0, 16),
          start_url: "./index.html",
          display: "fullscreen",
          orientation,
        },
        null,
        2,
      )}\n`,
    );
    files["MIXEL-TAPTAP-H5.md"] = utf8Bytes(
      [
        `# TapTap H5 Preflight Package — ${title}`,
        "",
        "1. Upload the archive contents (keeping `index.html` at root) to your TapTap H5 distribution slot.",
        "2. Verify mobile touch controls and portrait/landscape safe areas.",
        "3. Confirm audio unlocks cleanly on first user tap.",
      ].join("\n") + "\n",
    );
  }

  const finalBytes = Object.values(files).reduce((sum, data) => sum + data.byteLength, 0);
  const filename = `${slug}-${params.target}.zip`;
  return {
    files,
    report: {
      ok: blockingIssues.length === 0,
      target: params.target,
      filename,
      fileCount: Object.keys(files).length,
      totalBytes: finalBytes,
      warnings,
      blockingIssues,
      checks,
    },
  };
}
