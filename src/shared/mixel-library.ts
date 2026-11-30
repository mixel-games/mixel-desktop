import { workspacePages } from "./workspace-links.ts";

export interface MixelQuery { query: string; category: string; offset: number }
export interface MixelGame { id: string; title: string; description: string; creator: string; cover: string | null }
export interface MixelCatalog { games: MixelGame[]; categories: string[]; hasMore: boolean }
export type MixelSurface = { page: "game" | "profile"; id: string } | { page: "friends" | "membership" | "usage" };
export interface MixelBounds { x: number; y: number; width: number; height: number }
export interface MixelViewRequest { surface: MixelSurface; bounds: MixelBounds | null }
const origin = new URL(workspacePages.website).origin;
const validId = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);

/** The desktop uses the same public shelf and paging as the web catalog. */
export function catalogPath(input: MixelQuery): string {
  if (!input || typeof input.query !== "string" || typeof input.category !== "string" ||
    !Number.isSafeInteger(input.offset) || input.offset < 0) throw new Error("Invalid catalog query");
  const params = new URLSearchParams({ kind: "web", limit: "24", offset: String(input.offset) });
  if (input.query.trim()) params.set("q", input.query.trim().slice(0, 100));
  if (input.category) params.set("category", input.category.slice(0, 40));
  return "/backend/api/games?" + params;
}

/** Only official player and account routes can become guest views. */
export function surfacePath(surface: MixelSurface): string {
  switch (surface?.page) {
    case "game": if (validId(surface.id)) return "/play/" + surface.id; break;
    case "profile": if (validId(surface.id)) return "/u/" + surface.id; break;
    case "friends": return "/friends";
    case "membership": return "/account?tab=billing";
    case "usage": return "/account?tab=usage";
  }
  throw new Error("Invalid Mixel destination");
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function coverUrl(cover: unknown): string | null {
  if (!record(cover) || typeof cover.url !== "string" || !cover.url) return null;
  try {
    const url = new URL(cover.url, origin);
    if (url.origin !== origin) return null;
    // Cover URLs use the same media rewrites as the platform game library.
    return url.href;
  } catch { return null; }
}

/** Keep the renderer's catalog small and reject malformed responses. */
export function parseCatalog(response: unknown): MixelCatalog {
  if (!record(response) || !Array.isArray(response.games) || typeof response.hasMore !== "boolean")
    throw new Error("Invalid Mixel catalog");
  const games: MixelGame[] = [];
  for (const game of response.games) {
    if (!record(game) || !validId(game.id) || typeof game.title !== "string") continue;
    games.push({ id: game.id, title: game.title, description: String(game.description ?? ""),
      creator: String(game.creatorName ?? ""), cover: coverUrl(game.cover) });
  }
  const categories = record(response.facets) && record(response.facets.category) ? response.facets.category : {};
  return { games, categories: Object.keys(categories).filter(key => Number(categories[key]) > 0), hasMore: response.hasMore };
}
