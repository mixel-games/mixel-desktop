import { test } from "node:test";
import assert from "node:assert/strict";
import { mixelFriendsPreview } from "./mixel-friends.ts";
test("sidebar accepts confirmed friends belonging to the active account", () => {
  const page = {
    contractVersion: 1,
    viewerId: "me",
    items: [{ id: "you", name: "Jane", relationship: { state: "friends" } }],
  };
  assert.deepEqual(mixelFriendsPreview(page, "me"), [{ id: "you", name: "Jane" }]);
  assert.throws(() => mixelFriendsPreview(page, "other"));
  assert.throws(() => mixelFriendsPreview({ ...page, items: null }, "me"));
  assert.deepEqual(
    mixelFriendsPreview(
      {
        ...page,
        items: [
          { id: "bad/path", name: "A", relationship: { state: "friends" } },
          { id: "blocked", name: "B", relationship: { state: "blocked" } },
        ],
      },
      "me",
    ),
    [],
  );
});
