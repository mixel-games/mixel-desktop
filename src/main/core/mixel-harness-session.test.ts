import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runMixelHarnessSession } from "./mixel-harness-session.ts";

test("hosted sessions resume only the same account, thread, directory and selected model", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "mixel-session-"));
  const key = { accountId: "alice", thread: "thread1", directory: home, model: "opus-5.5" };
  const id = "session-" + "2".repeat(32);
  try {
    for (const [binding, expected] of [[key, undefined], [key, id], [{...key, model:"grok-4.7"}, undefined],
      [{...key, accountId:"bob"}, undefined], [{...key, thread:"thread2"}, undefined]] as const) {
      await runMixelHarnessSession(home, binding, async ({resume}) => {
        assert.equal(resume, expected);
        return {ok:true, sessionId:id};
      });
    }
  } finally { await rm(home, {recursive:true, force:true}); }
});
