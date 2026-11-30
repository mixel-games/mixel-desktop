import path from "node:path";
import { realpath } from "node:fs/promises";
import { hostedMessagesFetch } from "../../substrate/engines/mixel-messages.ts";
import { setTimeout as delay } from "node:timers/promises";
import { workspacePages } from "../../shared/workspace-links.ts";
import { readMixelSource, sourceHash } from "./mixel-source.ts";
import { mixelCreationModels, readMixelAccount, workshopSession } from "./mixel-workshop.ts";

const origin = new URL(workspacePages.website).origin;
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
function row(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid Mixel response.");
  return Object.fromEntries(Object.entries(value));
}
function id(value: unknown): string {
  if (typeof value !== "string" || !idPattern.test(value)) throw new Error("Invalid Mixel identifier.");
  return value;
}
function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Invalid Mixel receipt.");
  return value;
}
async function api(route: string, signal: AbortSignal, body?: object) {
  const response = await workshopSession().fetch(new URL("/backend/api/ai/" + route, origin).href, {
    method: body ? "POST" : "GET",
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    headers: body ? { origin, "content-type": "application/json" } : {},
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  const result = row(await response.json());
  if (!response.ok) {
    const err = typeof result.error === "object" && result.error ? row(result.error) : result;
    if (err.code === "INSUFFICIENT_CREDITS") {
      const details = err.details && typeof err.details === "object" ? row(err.details) : {};
      const { required, balance } = details;
      const amount =
        typeof required === "number" &&
        Number.isSafeInteger(required) &&
        required >= 0 &&
        typeof balance === "number" &&
        Number.isSafeInteger(balance) &&
        balance >= 0
          ? `本次需要预留 ${required} 积分，当前可用 ${balance} 积分。`
          : "当前可用积分不足。";
      throw new Error(amount + "请到账户补充积分后重试。");
    }
    throw new Error(
      typeof err.message === "string" ? err.message.slice(0, 300) : "Mixel request failed (" + response.status + ").",
    );
  }
  return result;
}
export type MixelCommit = (input: {
  file: string;
  workspaceRoot: string;
  expectedVersion: string;
  expectedBefore: Buffer;
  newBytes: Buffer;
  signal: AbortSignal;
}) => Promise<void>;
export type NativeMixelTurn = (details: {
  accountId: string;
  model: string;
  prompt: string;
  providerFetch: typeof fetch;
  signal: AbortSignal;
}) => Promise<{ ok: boolean; summary: string }>;

type NativeBinding = {
  thread: string;
  checkChat?: () => Promise<void>;
  messageId: () => Promise<string>;
  prepare: () => Promise<NativeMixelTurn>;
};
type Edit = {
  directory: string;
  message: string;
  model: string;
  account: { id: string };
  signal: AbortSignal;
  owner: () => Promise<void>;
};
type Project = {
  route: string;
  baselineId: string;
  revision: number;
  native: boolean;
  recheck: () => Promise<void>;
};
type Row = Record<string, unknown>;
type Admission = { requestId: string; job?: string; state: Row };
type NativeReply = { ok: boolean; summary: string; projectRequested?: boolean };

/** Start the signed-in plugin only for a model present in this account's current catalog. */
export async function editMixelProject(
  directory: string,
  input: unknown,
  signal: AbortSignal,
  demandWritable: () => Promise<void>,
  commit: MixelCommit,
  native?: NativeBinding,
) {
  const args = row(input);
  const message = typeof args.instruction === "string" ? args.instruction.trim() : "";
  const model = args.model;
  if (typeof model !== "string" || !/^[a-z][a-z0-9.-]{0,63}$/.test(model)) throw Error("所选 Mixel 模型无效。");
  if (!message || message.length > 1200) throw new Error("请输入 1–1200 个字符的消息。");
  const checkChat = native?.checkChat ?? demandWritable;
  await checkChat();
  const account = await readMixelAccount();
  if (account.status !== "connected") throw new Error("请登录 Mixel 账号。");
  const catalog = await mixelCreationModels(signal, account);
  const selected = catalog.models.find((item) => item.id === model);
  if (!selected || !("desktopEdits" in catalog && catalog.desktopEdits))
    throw new Error("当前账号或服务暂不支持使用这个模型修改桌面工程。");
  const owner = async () => {
    signal.throwIfAborted();
    const current = await readMixelAccount();
    if (current.status !== "connected" || current.id !== account.id) throw new Error("Mixel 账号已更改，请重新确认。");
    await checkChat();
  };

  const edit = { directory, message, model, signal, account, owner };
  const greeting = /^(?:hi|hello|hey|你好|您好|嗨|哈喽|こんにちは)[\s!.！。?？👋]*$/iu.test(message.normalize("NFKC"));
  if (greeting && (!native || !("requestMetering" in catalog && catalog.requestMetering)))
    throw Error("平台尚未启用短对话计费。这条消息未提交，未预留积分。");
  if (!native || (!greeting && !("dialogue" in catalog && catalog.dialogue)))
    throw Error("平台尚未启用普通问答按量计费。消息未提交，未预留积分。");
  const messageId = await native.messageId();
  const answer = await editNative(edit, native, greeting ? "greeting" : "dialogue", messageId);
  if (!answer.projectRequested) return { ...answer, mixelConversation: answer.ok };
  const projectEdit = {
    ...edit,
    owner: async () => {
      await owner();
      await demandWritable();
    },
  };
  await projectEdit.owner();
  return !("nativeHarness" in catalog && catalog.nativeHarness)
    ? editHtml(projectEdit, commit)
    : editNative(projectEdit, native, "project", messageId);
}

async function editNative(
  edit: Edit,
  native: NativeBinding,
  phase: "greeting" | "dialogue" | "project",
  messageId: string,
): Promise<NativeReply> {
  const { directory, message, model, account, signal, owner } = edit;
  const root = await realpath(directory);
  const run = phase === "project" ? await native.prepare() : undefined;
  // The sessions endpoint checks expectedViewerId; admission rechecks the
  // account and the current folder immediately before reserving any credits.
  signal.throwIfAborted();
  const baselineId =
    "desktop_" +
    sourceHash(
      JSON.stringify([
        account.id,
        root,
        native.thread,
        messageId,
        model,
        message,
        ...(phase === "dialogue" ? ["dialogue"] : []),
      ]),
    );
  const project = row(
    (
      await api("sessions", signal, {
        requestId: baselineId,
        desktopSource: {
          format: "native-harness",
          ...(phase === "dialogue" && { conversation: true }),
          title: path.basename(root).slice(0, 40),
          workspace: sourceHash(JSON.stringify([root, native.thread])),
          edit: message,
          expectedViewerId: account.id,
        },
      })
    ).session,
  );
  const route = "sessions/" + id(project.id);

  const admitted = await admit(edit, {
    route,
    baselineId,
    revision: count(project.revision),
    native: true,
    recheck: owner,
  });
  if (!admitted.job) {
    const state = phase === "project" ? admitted.state : await settlement(edit, route, admitted);
    if (phase !== "project" && state.state === "succeeded" && state.desktopJobId) {
      const saved = await api(route + "/jobs/" + id(state.desktopJobId) + "/desktop/calls/1", signal);
      await owner();
      return nativeReceipt(conversationReply(checkedReply(saved.reply, 1), phase === "dialogue"), state, true);
    }
    return priorNativeResult(state);
  }
  const result = await executeNative(edit, run, route + "/jobs/" + admitted.job + "/desktop", phase === "dialogue");
  if (phase !== "project" && result.ok && !result.projectRequested) return result;
  const state = await settlement(edit, route, admitted);
  return nativeReceipt(result, state, phase !== "project");
}

function priorNativeResult(prior: Row) {
  if (prior.state === "succeeded") {
    return {
      ok: false,
      summary: "这条工程请求已处理，请查看工程中的实际修改。",
    };
  }
  if (prior.state === "failed")
    throw Error("之前的调用已结束，已结算 " + count(prior.creditsCharged) + " 积分。请发送新消息继续。");
  throw Error("这条工程消息已有托管任务在处理，请在 Mixel 创作记录中查看。");
}

function checkedReply(value: unknown, sequence: number) {
  const reply = row(value);
  if (
    reply.sequence !== sequence ||
    typeof reply.text !== "string" ||
    sourceHash(reply.text) !== reply.hash ||
    reply.contentType !== "application/json"
  )
    throw Error("模型结果校验失败。");

  return row(JSON.parse(reply.text));
}

function conversationReply(reply: Row, dialogue: boolean): NativeReply {
  if (!Array.isArray(reply.output)) throw Error("模型未返回有效答复。");
  const calls = reply.output.filter((item) => item.type === "function_call");
  if (calls.length) {
    if (
      !dialogue ||
      calls.length !== 1 ||
      calls[0].name !== "open_current_project" ||
      Object.keys(row(JSON.parse(calls[0].arguments))).length
    )
      throw Error("模型请求了不支持的工具。");
    return { ok: true, projectRequested: true, summary: "已识别为当前工程任务。" };
  }
  const texts: string[] = [];
  for (const item of reply.output)
    if (item.type === "message" && item.role === "assistant" && Array.isArray(item.content))
      for (const part of item.content)
        if (part.type === "output_text" && typeof part.text === "string") texts.push(part.text);
  const summary = texts.join("\n").trim();
  if (!summary) throw Error("模型未返回文本。");
  return { ok: true, summary };
}
async function executeNative(edit: Edit, run: NativeMixelTurn | undefined, calls: string, dialogue: boolean) {
  const { model, message, owner, signal, account } = edit;
  let last = 0;
  const forward: Parameters<typeof hostedMessagesFetch>[1] = async (call) => {
    // A conversation only submits its already admitted message to this owner's
    // scoped job. Real project calls can introduce new file content.
    if (run) await owner();
    const endpoint = calls + "/calls/" + call.sequence;
    await api(endpoint, call.signal, call.body);
    let pollMs = run ? 850 : 200;
    while (true) {
      const state = await api(endpoint, call.signal);
      if (state.state === "ready") {
        await owner();
        const reply = checkedReply(state.reply, call.sequence);
        last = call.sequence;
        return reply;
      }
      if (state.state !== "pending") throw Error("本轮模型调用已结束，请查看 Mixel 账单。");
      await delay(pollMs, undefined, { signal: call.signal });
      pollMs = Math.min(pollMs * 2, 850);
    }
  };
  let result: NativeReply | undefined;
  try {
    if (run) {
      result = await run({
        accountId: account.id,
        model,
        prompt: message,
        providerFetch: hostedMessagesFetch(model, forward, signal),
        signal,
      });
    } else {
      const reply = await forward({
        sequence: 1,
        signal,
        body: {
          model,
          input: message,
          max_output_tokens: dialogue ? 512 : 128,
          store: false,
          stream: false,
        },
      });
      result = conversationReply(reply, dialogue);
    }
  } catch {
    signal.throwIfAborted();
    result = { ok: false, summary: run ? "本机工程执行器已中断，请检查工程中的修改。" : "未收到模型回复。" };
  } finally {
    // The worker caps a conversation at one call and settles its verified
    // delivery even when the desktop disconnects. Multi-call projects and
    // interrupted attempts still need the explicit end of their call stream.
    if (run || last !== 1 || !result?.ok) {
      const cleanup = AbortSignal.timeout(8000);
      const current = await readMixelAccount().catch(() => null);
      if (current?.status === "connected" && current.id === account.id)
        await api(calls + "/finish", cleanup, { last }).catch(() => {});
    }
  }

  return result;
}

function nativeReceipt(result: NativeReply, state: Row, conversation: boolean) {
  if (state.state !== "succeeded") {
    const charged = count(state.creditsCharged);
    throw Error((conversation ? "本轮问答未完成。" : "本轮工程修改未完成。") +
      (charged ? "已结算 " + charged + " 积分，可在账户账单中查看。" : "本次未扣积分。"));
  }
  const usage = row(row(state.result).usage),
    charged = count(usage.creditsCharged),
    balance = count(usage.creditsBalance),
    receipt = id(usage.usageId);
  const summary = (result.ok || conversation ? "" : "本地执行未完成。") + result.summary;
  return { ...result, summary, usageId: receipt, creditsCharged: charged, creditsBalance: balance };
}

async function editHtml(edit: Edit, commit: MixelCommit) {
  const { directory, account, model, message, signal, owner } = edit;
  const source = await readMixelSource(directory);
  await owner();
  const baselineId = "desktop_" + sourceHash(JSON.stringify([account.id, source.root, source.sha256, message, model]));
  const project = row(
    (
      await api("sessions", signal, {
        requestId: baselineId,
        desktopSource: {
          format: "single-html",
          title: path.basename(source.root).slice(0, 40),
          html: source.html,
          sha256: source.sha256,
          edit: message,
          expectedViewerId: account.id,
        },
      })
    ).session,
  );

  const route = "sessions/" + id(project.id);
  const recheck = async () => {
    await owner();
    if ((await readMixelSource(directory)).sha256 !== source.sha256) throw Error("工程已经变化，请重新发送修改要求。");
  };
  const admitted = await admit(edit, {
    route,
    baselineId,
    revision: count(project.revision),
    native: false,
    recheck,
  });
  const state = await settlement(edit, route, admitted);
  if (state.state !== "succeeded") throw Error("任务未完成。已结算 " + count(state.creditsCharged) + " 积分。");
  return commitHtml(edit, commit, route, source, state);
}

async function commitHtml(
  edit: Edit,
  commit: MixelCommit,
  sessionPath: string,
  source: Awaited<ReturnType<typeof readMixelSource>>,
  state: Row,
) {
  const { owner, signal } = edit;
  const version = id(state.deliveredVersionId);
  const result = await api(sessionPath + "/code?versionId=" + version, signal);
  const usage = row(row(state.result).usage);
  const receipt = id(usage.usageId),
    charged = count(usage.creditsCharged),
    balance = count(usage.creditsBalance);
  if (
    result.versionId !== version ||
    typeof result.html !== "string" ||
    Buffer.byteLength(result.html) > 512 * 1024 ||
    sourceHash(result.html) !== result.artifactHash
  )
    throw new Error("交付版本校验失败，已保存在 Mixel 创作记录中。");
  await owner();
  await commit({
    file: source.file,
    workspaceRoot: source.root,
    expectedVersion: source.expectedVersion,
    expectedBefore: source.bytes,
    newBytes: Buffer.from(result.html),
    signal,
  });
  return {
    summary: "已更新 index.html。",
    usageId: receipt,
    creditsCharged: charged,
    creditsBalance: balance,
  };
}

function validateQuote(quote: Row, project: Project, edit: Edit, requestId: string) {
  if (
    quote.requestId !== requestId ||
    quote.message !== edit.message ||
    quote.sessionId !== project.route.slice("sessions/".length) ||
    quote.baseRevision !== project.revision ||
    (project.native && quote.modelChoice !== edit.model)
  )
    throw Error("制作条件已变化，请重新发送修改要求。");
  const max = count(quote.maxCredits),
    initial = quote.initialHoldCredits === undefined ? max : count(quote.initialHoldCredits);
  if (initial > max) throw Error("积分报价无效。");
  return { max, initial };
}
async function startJob(edit: Edit, project: Project, requestId: string, quote: Row) {
  const { max, initial } = validateQuote(quote, project, edit, requestId);
  await project.recheck();
  const data = await api(project.route + "/jobs", edit.signal, {
    requestId,
    message: edit.message,
    expectedRevision: project.revision,
    quoteId: id(quote.id),
    authorizedMaxCredits: max,
    ...(quote.initialHoldCredits !== undefined && { initialHoldCredits: initial }),
  });
  return id(row(data.job).id);
}
async function admit(edit: Edit, project: Project): Promise<Admission> {
  const { signal, message, model } = edit;
  let requestId = project.baselineId,
    previousExpiry = 0;
  for (;;) {
    const status = () => api(project.route + "/generations/" + requestId, signal);
    const state = await status();
    if (state.state !== "not_started") return { state, requestId };
    const rolling = project.native || (await api("execution-capabilities?desktop=1", signal)).billingMode === "rolling";
    const quote = row(
      (
        await api(project.route + (rolling ? "/start-terms" : "/execution-quotes"), signal, {
          requestId,
          message,
          expectedRevision: project.revision,
          modelChoice: model,
        })
      ).quote,
    );
    validateQuote(quote, project, edit, requestId);
    const expiry = Date.parse(String(quote.expiresAt));
    if (!Number.isFinite(expiry) || expiry <= previousExpiry) throw Error("暂时无法开始制作，请稍后重试。");
    if (expiry > Date.now()) return { requestId, job: await startJob(edit, project, requestId, quote), state };
    const latest = await status();
    if (latest.state !== "not_started") return { state: latest, requestId };
    previousExpiry = expiry;
    requestId = "desktop_" + sourceHash(JSON.stringify([project.baselineId, id(quote.id), quote.expiresAt]));
  }
}
async function settlement(edit: Edit, route: string, admission: Admission) {
  const status = () => api(route + "/generations/" + admission.requestId, edit.signal);
  let state = admission.job ? await status() : admission.state;
  while (["running", "recovering", "not_started"].includes(String(state.state))) {
    if (state.recovery && ["paused", "expired"].includes(String(row(state.recovery).state)))
      throw Error("任务已暂停，请在 Mixel 创作记录中查看工程和用量。");
    await delay(1500, undefined, { signal: edit.signal });
    await edit.owner();
    state = await status();
  }
  return state;
}
