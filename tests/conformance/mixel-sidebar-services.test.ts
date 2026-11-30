import assert from "node:assert/strict";
import { test } from "node:test";
import { readFriendList } from "../../src/shared/mixel-friends.ts";
import { isSupportMailDraft, MIXEL_SUPPORT_MAILTO, supportMailDraft } from "../../src/shared/feedback.ts";
import { feedbackAvailable, sendProductFeedback, type FeedbackSources } from "../../src/main/feedback.ts";

test("a closed friends service does not request a list, and rejects an unknown capability", async () => {
  const paths: string[] = [];
  const result = await readFriendList("alice", async path => {
    paths.push(path);
    return { enabled: false, contractVersion: 1 };
  });
  assert.deepEqual(result, { status: "disabled" });
  assert.deepEqual(paths, ["friends/capabilities"]);
  await assert.rejects(readFriendList("alice", async () => ({})));
});

test("an open roster accepts an empty list only for its owner", async () => {
  const read = (id: string) => (path: string) => Promise.resolve(path === "friends/capabilities"
    ? { enabled: true, contractVersion: 1 } : { viewerId: id, contractVersion: 1, items: [] });
  assert.deepEqual(await readFriendList("alice", read("alice")), { status: "ready", items: [] });
  await assert.rejects(readFriendList("alice", read("bob")));
});

test("Mixel reports carry only opted-in fields and require a Mixel acknowledgement", async () => {
  const requests: string[] = [];
  let response = Response.json({ accepted: true }, { status: 202 });
  const sources: FeedbackSources = {
    app: { version: "test", packaged: true }, os: { platform: "win32", release: "test", arch: "x64" }, home: "",
    diagnostics: async () => assert.fail(), chatEvents: async () => assert.fail(),
    fetch: async (input, init) => {
      requests.push(String(input));
      assert.equal(JSON.parse(String(init?.body)).logs, undefined);
      assert.equal(init?.redirect, "error");
      return response;
    },
  };
  const draft = { text: "Window feedback", screen: "home", appLogs: false, chatId: null };
  await sendProductFeedback(draft, () => sources);
  assert.deepEqual(requests, ["https://mixel.games/backend/api/desktop/feedback"]);
  response = new Response("<html>Sign in</html>");
  await assert.rejects(sendProductFeedback(draft, () => sources));
});

test("mail fallback permits only feedback to the support inbox", () => {
  assert.ok(isSupportMailDraft(supportMailDraft("菜单不能打开 & ?")));
  assert.equal(supportMailDraft("界".repeat(5000)), MIXEL_SUPPORT_MAILTO);
  for (const url of ["mailto:someone@example.com", MIXEL_SUPPORT_MAILTO + "?cc=someone@example.com",
    supportMailDraft("issue") + "&bcc=someone@example.com", supportMailDraft("issue") + "%"])
    assert.equal(isSupportMailDraft(url), false);
});

test("the direct form appears only when the account's Mixel service advertises it", async () => {
  for (const [response, expected] of [
    [Response.json({ available: true }), true], [Response.json({ available: false }), false],
    [new Response("Missing", {status: 404}), false], [new Response("<html/>"), false],
  ] as const) {
    assert.equal(await feedbackAvailable(async (url, init) => {
      assert.equal(String(url), "https://mixel.games/backend/api/desktop/feedback/capabilities");
      assert.equal(init?.credentials, "include");
      assert.equal(init?.redirect, "error");
      return response;
    }), expected);
  }
});
