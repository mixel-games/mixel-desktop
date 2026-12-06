export const OFFICIAL_RELEASES_API = "https://api.github.com/repos/mixel-games/mixel-desktop/releases/latest";
const ALLOWED_DOWNLOAD_HOST = "github.com";

export interface UpdateCheckResult {
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string | null;
  checkedAt: string;
}

function parseSemverTuple(raw: string): [number, number, number] {
  const clean = raw.trim().replace(/^v/i, "").split("-")[0] ?? "0.0.0";
  const parts = clean.split(".").map((n) => Math.max(0, parseInt(n, 10) || 0));
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function isNewerSemver(current: string, candidate: string): boolean {
  const a = parseSemverTuple(current);
  const b = parseSemverTuple(candidate);
  for (let i = 0; i < 3; i++) {
    if (b[i]! !== a[i]!) return b[i]! > a[i]!;
  }
  // Treat stable release as newer than prerelease of same major.minor.patch.
  return current.includes("-") && !candidate.includes("-");
}

/**
 * Checks for official signed releases on `mixel-games/mixel-desktop`.
 * Strictly verifies HTTPS host origin and never executes unsigned binaries.
 */
export async function checkForDesktopUpdates(params: {
  currentVersion: string;
  endpoint?: string;
  fetchImpl?: typeof globalThis.fetch;
}): Promise<UpdateCheckResult> {
  const endpoint = params.endpoint ?? OFFICIAL_RELEASES_API;
  const parsedEndpoint = new URL(endpoint);
  if (parsedEndpoint.protocol !== "https:" || parsedEndpoint.hostname !== "api.github.com") {
    throw new Error("UNTRUSTED_UPDATE_ORIGIN");
  }
  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const res = await fetchFn(endpoint, {
    headers: { accept: "application/vnd.github+json", "user-agent": `mixel-studio-desktop/${params.currentVersion}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    return {
      updateAvailable: false,
      currentVersion: params.currentVersion,
      latestVersion: params.currentVersion,
      releaseUrl: null,
      checkedAt: new Date().toISOString(),
    };
  }
  const data = (await res.json()) as { tag_name?: string; html_url?: string };
  const latestVersion = typeof data.tag_name === "string" ? data.tag_name.replace(/^v/i, "") : params.currentVersion;
  let releaseUrl: string | null = null;
  if (typeof data.html_url === "string") {
    try {
      const u = new URL(data.html_url);
      if (u.protocol === "https:" && u.hostname === ALLOWED_DOWNLOAD_HOST && u.pathname.startsWith("/mixel-games/mixel-desktop/")) {
        releaseUrl = u.toString();
      }
    } catch {
      releaseUrl = null;
    }
  }
  return {
    updateAvailable: Boolean(releaseUrl) && isNewerSemver(params.currentVersion, latestVersion),
    currentVersion: params.currentVersion,
    latestVersion,
    releaseUrl,
    checkedAt: new Date().toISOString(),
  };
}
