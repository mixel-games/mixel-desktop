import { lstat, realpath } from "node:fs/promises";
import path from "node:path";

export const DEFAULT_STUDIO_ORIGIN = "https://mixel.games";
export const ALLOWED_PRODUCTION_HOSTS = new Set(["mixel.games", "www.mixel.games"]);

export interface HardenedWebPreferences {
  preload: string;
  contextIsolation: true;
  nodeIntegration: false;
  sandbox: true;
  webSecurity: true;
  allowRunningInsecureContent: false;
  navigateOnDragDrop: false;
  spellcheck: boolean;
}

/**
 * Returns mandatory hardened Electron webPreferences (Spec 034 · §3.4 / T3.1).
 * `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` are non-negotiable.
 */
export function buildHardenedWebPreferences(preloadPath: string): HardenedWebPreferences {
  return {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    navigateOnDragDrop: false,
    spellcheck: false,
  };
}

export function resolveStudioOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.MIXEL_STUDIO_URL?.trim();
  if (!raw) return DEFAULT_STUDIO_ORIGIN;
  try {
    const parsed = new URL(raw);
    const isLoopback =
      parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "::1";
    if (parsed.protocol === "https:" && ALLOWED_PRODUCTION_HOSTS.has(parsed.hostname)) {
      return parsed.origin;
    }
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && isLoopback) {
      return parsed.origin;
    }
  } catch {
    // Fall back to official HTTPS origin on invalid env input.
  }
  return DEFAULT_STUDIO_ORIGIN;
}

/**
 * Strict navigation allowlist for the main BrowserWindow.
 * Permits only the configured Mixel Studio origin, official mixel.games HTTPS hosts,
 * and local splash/loopback preview URLs.
 */
export function isAllowedNavigationUrl(targetUrl: string, studioOrigin: string, splashFileUrl?: string): boolean {
  if (splashFileUrl && (targetUrl === splashFileUrl || targetUrl.startsWith(`${splashFileUrl}?`))) {
    return true;
  }
  try {
    const parsed = new URL(targetUrl);
    const studio = new URL(studioOrigin);
    if (parsed.origin === studio.origin) return true;
    if (parsed.protocol === "https:" && ALLOWED_PRODUCTION_HOSTS.has(parsed.hostname)) return true;
    return false;
  } catch {
    return false;
  }
}

export function isAllowedExternalUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol === "https:") {
      return (
        ALLOWED_PRODUCTION_HOSTS.has(parsed.hostname) ||
        parsed.hostname === "github.com" ||
        parsed.hostname === "itch.io"
      );
    }
    if (parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Validates a user-selected or dragged workspace directory path:
 * rejects symlinks/junctions, non-directories, and filesystem root drives.
 */
export async function validateDesktopWorkspaceDir(inputPath: string): Promise<string> {
  const trimmed = inputPath.trim();
  if (!trimmed || trimmed.includes("\0")) {
    throw new Error("INVALID_WORKSPACE_PATH");
  }
  const resolved = path.resolve(trimmed);
  const parsed = path.parse(resolved);
  if (resolved === parsed.root) {
    throw new Error("WORKSPACE_ROOT_DRIVE_REJECTED");
  }
  const info = await lstat(resolved);
  if (info.isSymbolicLink()) {
    throw new Error("WORKSPACE_SYMLINK_REJECTED");
  }
  if (!info.isDirectory()) {
    throw new Error("WORKSPACE_NOT_DIRECTORY");
  }
  return realpath(resolved);
}
