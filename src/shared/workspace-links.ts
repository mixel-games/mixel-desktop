import identity from "./product-identity.json" with { type: "json" };
/** Public platform pages. Browser sessions handle sign-in; desktop credentials never enter a link. */
export const workspacePages = {
  website: identity.website,
  catalog: new URL("/discover", identity.website).href,
  account: new URL("/account", identity.website).href,
  privacy: new URL("/privacy", identity.website).href,
  terms: new URL("/terms", identity.website).href,
} as const;
