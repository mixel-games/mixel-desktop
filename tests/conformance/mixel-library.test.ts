import assert from "node:assert/strict";
import test from "node:test";
import { catalogPath, parseCatalog, surfacePath } from "../../src/shared/mixel-library.ts";

test("catalog queries stay inside the public web-game shelf", () => {
  const url = new URL(catalogPath({ query: "r & b", category: "竞速", offset: 24 }), "https://mixel.games");
  assert.equal(url.pathname, "/backend/api/games");
  assert.equal(url.searchParams.get("q"), "r & b");
  assert.equal(url.searchParams.get("kind"), "web");
  assert.equal(url.searchParams.get("offset"), "24");
});

test("the native player's destinations are fixed and game ids cannot become navigation", () => {
  assert.equal(surfacePath({ page: "game", id: "g_123" }), "/play/g_123");
  assert.equal(surfacePath({ page: "usage" }), "/account?tab=usage");
  for (const id of ["", "../account", "x?admin", "https://other.invalid", "x/y"])
    assert.throws(() => surfacePath({ page: "game", id }));
});

test("invalid catalogs fail, covers must belong to Mixel", () => {
  assert.throws(() => parseCatalog({}));
  const response = parseCatalog({ games: [{ id: "g_1", title: "Hello", description: "Play", creatorName: "Author", category: "动作", cover: { url: "//example.com/img" }}], facets: {category: {"动作": 1}}, hasMore: false });
  assert.equal(response.games[0]?.cover, null);
  assert.deepEqual(response.categories, ["动作"]);
});
