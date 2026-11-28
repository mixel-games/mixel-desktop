import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ChatCheckpoints } from "../../src/main/chat-checkpoints.ts";
import { bookmarkKey, gameHandoff, type GameBookmark } from "../../src/main/core/game-harness-handoff.ts";
import { ensureRepo } from "../../src/substrate/snapshots.ts";
import { bookmarkedGameSession } from "../../src/harness-seed/loop/chat-session.ts";
import { joinKindOf, JoinKind } from "../../src/harness-seed/loop/steer-switch.ts";
import { ConversationService } from "../../src/main/core/conversation.ts";
import { DispatchActionType } from "../../src/shared/protocol.ts";
import { runDelegatedTurn } from "../../src/harness-seed/loop/delegated-turn.ts";
import { ctxRecorder } from "../helpers/ctx-recorder.ts";

const dsh = "deepseek-harness";
const saved = (engine: string, sessionId: string, project = "pond") => ({
  data: { type: "custom", event_type: "contractor_session", payload: { project, engine, sessionId } },
});

test("a returned DSH turn uses its own bookmark and hears the intervening Codex turn", async () => {
  const events = [saved(dsh, "d1"), saved("codex", "c1")];
  const messages = [
    { role: "user", content: "add a coin" },
    { role: "assistant", content: "added the coin" },
    { role: "user", content: "change jump height" },
    { role: "assistant", content: "jump is now 6" },
    { role: "user", content: "continue" },
  ];
  const recorder = ctxRecorder({
    unknown: { value: null },
    handlers: {
      "events.list": () => events,
      "events.messages": () => messages,
      "game.list": () => [
        { name: "pond", dir: "/games/pond", title: "Pond", facts: [{ id: "web-game", path: ".", source: "core" }] },
      ],
      "game.contentStamp": () => ({ all: "game", source: "game" }),
      "plugins.tools": () => ({ tools: [], guidance: "", revision: 1 }),
      "preview.ready": () => ({ ready: false }),
      "engine.delegate": () => ({ ok: true, engine: dsh, usage: {}, turns: 1, sessionId: "d1", summary: "continued" }),
    },
  });
  await runDelegatedTurn(
    recorder.ctx as never,
    {
      project: "pond",
      threadId: "chat",
      turnId: "turn3",
      text: "continue",
      engine: dsh,
      engineLabel: "DeepSeek Harness",
    } as never,
  );
  const [request] = recorder.paramsOf("engine.delegate");
  assert.equal(request?.resume, "d1");
  assert.equal(request.project, "pond");
  assert.match(JSON.stringify(request.notices), /jump is now 6/);
  assert.equal(bookmarkedGameSession([...events, saved(dsh, "other", "other-project")], dsh, "pond"), "d1");
  assert.equal(bookmarkedGameSession(events, dsh, "other-project"), null);
});

test("a change of game harness waits for its own turn, including while the first is stopping", () => {
  for (const [from, to] of [
    [dsh, "codex"],
    ["codex", dsh],
  ]) {
    assert.equal(joinKindOf({ engine: to, text: "make jump higher" }, { engine: from }), JoinKind.Own);
  }
});

test("Stop holds the queued next turn until both the writer and its background jobs have exited", async () => {
  const abort = new AbortController();
  let release!: () => void;
  let jobsClosed!: () => void;
  let sawJobs!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const jobs = new Promise<void>((resolve) => {
    jobsClosed = resolve;
  });
  const jobsStartedStopping = new Promise<void>((resolve) => {
    sawJobs = resolve;
  });
  const actions: string[] = [];
  const core = {
    options: {},
    store: { getRecord: async () => ({ metadata: { project: "pond" } }) },
    host: {
      dispatch: async (action: { type: string }) => {
        actions.push(action.type);
      },
      hasCapability: () => true,
    },
    jobs: {
      stopChat: async () => {
        sawJobs();
        await jobs;
      },
    },
  };
  const noop = () => {};
  const x = {
    rewind: { sendsLanded: noop },
    planReviews: { cancel: async () => {} },
    cancelConnectorCalls: noop,
    activeDelegations: new Map([["pond", { project: "pond", threadId: "chat", engine: dsh, abort, released }]]),
    activeCompletions: new Map(),
    consent: { cancel: noop },
    permissions: { cancel: noop, stopPersonMessages: noop },
  };
  const stopped = new Promise<void>((resolve) =>
    abort.signal.addEventListener("abort", () => resolve(), { once: true }),
  );
  const stopping = new ConversationService(core as never, x as never).stopThread("chat");
  await stopped;
  assert.deepEqual(actions, [DispatchActionType.Cancel]);
  release();
  await jobsStartedStopping;
  assert.deepEqual(actions, [DispatchActionType.Cancel]);
  jobsClosed();
  await stopping;
  assert.deepEqual(actions, [DispatchActionType.Cancel, DispatchActionType.QueueResume]);
});

test("handoff diffs current files against each seat's checkpoint without disturbing manual or other edits", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mixel-handoff-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(root, "pond");
  await mkdir(dir);
  await ensureRepo(dir);
  const checkpoints = new ChatCheckpoints(path.join(root, "indexes"));
  const compare = (id: string, phase: "before" | "after") => checkpoints.changesForHandoff(dir, "chat", id, phase);
  const a: GameBookmark = {
    project: "pond",
    cwd: dir,
    engine: dsh,
    scope: "account-a/version-1",
    sessionId: "d1",
    messageId: "m1",
  };
  const b: GameBookmark = { ...a, engine: "codex", sessionId: "c1", messageId: "m2" };
  await checkpoints.take(dir, "chat", "m1", "before");
  await writeFile(path.join(dir, "coin.js"), "export const coins = 4;");
  await checkpoints.take(dir, "chat", "m1", "after");
  const first = await gameHandoff({ contractor: a, [bookmarkKey(dsh)]: a }, b, undefined, compare);
  assert.match(first.notice ?? "", /coin\.js/);
  await writeFile(path.join(dir, "jump.js"), "export const jump = 6;");
  await writeFile(path.join(dir, "manual.txt"), "keep my change");
  const meta = { contractor: b, [bookmarkKey(dsh)]: a, [bookmarkKey("codex")]: b };
  const back = await gameHandoff(meta, a, "d1", compare);
  assert.equal(back.invalid, undefined);
  assert.match(back.notice ?? "", /manual\.txt/);
  assert.match(back.notice ?? "", /jump\.js/);
  assert.doesNotMatch(back.notice ?? "", /coin\.js/);
  assert.deepEqual(await gameHandoff(meta, a, "d1", compare), back);
  for (const wrong of [
    { scope: "different-account-or-version" },
    { scope: null },
    { cwd: root },
    { project: "another" },
  ])
    assert.match((await gameHandoff(meta, { ...a, ...wrong }, "d1", compare)).invalid ?? "", /Cannot resume/);
  assert.match((await gameHandoff(meta, a, "c1", compare)).invalid ?? "", /Cannot resume/);
  assert.equal(await readFile(path.join(dir, "manual.txt"), "utf8"), "keep my change");
  assert.equal(await readFile(path.join(dir, "jump.js"), "utf8"), "export const jump = 6;");
});
