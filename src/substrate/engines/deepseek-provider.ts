import type { CompleteRequest, CompleteResponse } from "./types.ts";
import { markDeepSeekTime } from "./deepseek-timing.mjs";
import { randomBytes } from "node:crypto";

const ENDPOINT = "https://api.deepseek.com/anthropic/v1/messages";
// The CLI translates this exact model route to its inherited SDK transport. No listener binds a machine port.
export const deepSeekMessagesBase = "https://messages.mixel.invalid";
const MAX_BODY = 64 * 1024 * 1024;
const CHUNK = 32 * 1024;

interface Exchange {
  controller: AbortController;
  reader?: ReadableStreamDefaultReader<Uint8Array>;
  rest?: Uint8Array;
  reading?: boolean;
}

function validBody(body: string, model: string) {
  try {
    const parsed = JSON.parse(body);
    return parsed?.model === model && Array.isArray(parsed.messages);
  } catch {
    return false;
  }
}

function providerHeaders(apiKey: string, headers: unknown) {
  const result = new Headers({ "content-type": "application/json", "x-api-key": apiKey });
  for (const name of ["accept", "anthropic-version", "anthropic-beta"]) {
    const value = (headers as Record<string, unknown> | undefined)?.[name];
    if (typeof value !== "string" || value.length >= 1024) continue;
    const printable = [...value].every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127);
    if (printable) result.set(name, value);
  }
  return result;
}

/** Per-turn Messages capability. The host chooses the sole destination, model, headers and spending limit. */
export function openDeepSeekProvider(
  apiKey: string,
  model: string,
  maxTurns?: number,
  fetchModel: typeof fetch = fetch,
  token = randomBytes(32).toString("hex"),
) {
  return new MessagesProvider(apiKey, model, Math.min(Math.max(1, maxTurns ?? 256), 256), fetchModel, token);
}

class MessagesProvider {
  readonly baseURL = deepSeekMessagesBase;
  readonly token: string;
  readonly #active = new Map<string, Exchange>();
  readonly #ceiling: number;
  readonly #apiKey: string;
  readonly #model: string;
  readonly #fetchModel: typeof fetch;
  #closed = false;
  #calls = 0;
  #limited = false;
  constructor(apiKey: string, model: string, ceiling: number, fetchModel: typeof fetch, token: string) {
    this.token = token;
    this.#apiKey = apiKey;
    this.#model = model;
    this.#ceiling = ceiling;
    this.#fetchModel = fetchModel;
  }
  get limited() {
    return this.#limited;
  }
  get calls() {
    return this.#calls;
  }
  async close() {
    this.abort();
  }
  #cancel(id: string) {
    const x = this.#active.get(id);
    if (x?.reader) markDeepSeekTime("provider-stream-closed");
    this.#active.delete(id);
    x?.controller.abort();
    void x?.reader?.cancel().catch(() => {});
  }
  abort() {
    this.#closed = true;
    for (const id of this.#active.keys()) this.#cancel(id);
  }
  async #read(id: string, current: Exchange | undefined) {
    if (!current?.reader || current.reading) return { status: 409 };
    current.reading = true;
    try {
      let data = current.rest;
      if (!data?.length) {
        const part = await current.reader.read();
        if (part.done) {
          markDeepSeekTime("provider-stream-end");
          this.#active.delete(id);
          return { end: true };
        }
        data = part.value;
      }
      current.rest = data.subarray(CHUNK);
      return { data: Buffer.from(data.subarray(0, CHUNK)).toString("base64") };
    } catch {
      this.#cancel(id);
      return { status: 502 };
    } finally {
      current.reading = false;
    }
  }
  async handle(p: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (this.#closed || p.token !== this.token || typeof p.id !== "string" || !/^[\da-f-]{36}$/.test(p.id))
      return { status: 403 };
    const id = p.id;
    const current = this.#active.get(id);
    if (p.op === "cancel") {
      this.#cancel(id);
      return { end: true };
    }
    if (p.op === "read") return this.#read(id, current);
    if (
      p.op !== "open" ||
      p.route !== "/v1/messages" ||
      typeof p.body !== "string" ||
      Buffer.byteLength(p.body) > MAX_BODY
    )
      return { status: 400 };
    if (current || this.#active.size >= 8) return { status: 409 };
    if (!validBody(p.body, this.#model)) return { status: 400 };
    if (this.#calls >= this.#ceiling) {
      this.#limited = true;
      return { status: 429 };
    }
    return this.#open(id, p.body, p.headers);
  }
  async #open(id: string, body: string, requestHeaders: unknown) {
    const headers = providerHeaders(this.#apiKey, requestHeaders);
    const exchange: Exchange = { controller: new AbortController() };
    this.#active.set(id, exchange);
    this.#calls++;
    try {
      markDeepSeekTime("provider-request");
      const response = await this.#fetchModel(ENDPOINT, {
        method: "POST",
        body,
        headers,
        signal: exchange.controller.signal,
        redirect: "error",
      });
      markDeepSeekTime("provider-headers");
      if (this.#closed || this.#active.get(id) !== exchange) {
        void response.body?.cancel().catch(() => {});
        return { status: 499 };
      }
      if (!response.body) {
        this.#active.delete(id);
        return { status: response.status, end: true };
      }
      exchange.reader = response.body.getReader();
      return { status: response.status, contentType: response.headers.get("content-type") ?? "application/json" };
    } catch {
      this.#cancel(id);
      return { status: 502 };
    }
  }
}

/** Review drafts use the selected model with no filesystem, shell or other tool attached. */
export async function requestDeepSeekPlan(
  request: CompleteRequest,
  model: string,
  key: string,
  send: typeof fetch = fetch,
): Promise<CompleteResponse> {
  if (request.tools?.length || request.messages.some((message) => message.images?.length))
    throw new Error("DeepSeek plan review supports text requests only.");
  const response = await send(ENDPOINT, {
    method: "POST",
    headers: providerHeaders(key, { "anthropic-version": "2023-06-01" }),
    redirect: "error",
    signal: request.signal,
    body: JSON.stringify({
      model,
      system: request.systemPrompt,
      max_tokens: request.maxTokens ?? 4096,
      messages: request.messages.map(({ role, content }) => ({ role, content })),
    }),
  });
  if (!response.ok) throw new Error(`DeepSeek plan request failed (HTTP ${response.status}).`);
  const data = (await response.json()) as {
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    stop_reason?: string;
  };
  const content = data.content
    ?.filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
    .trim();
  if (!content) throw new Error("DeepSeek returned an empty plan.");
  return {
    engine: "deepseek-harness",
    model,
    message: { role: "assistant", content },
    usage: data.usage ?? {},
    stopReason: data.stop_reason ?? "completed",
  };
}
