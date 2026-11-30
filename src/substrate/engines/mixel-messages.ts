import { createHash } from "node:crypto";

type Row = Record<string, unknown>;
function object(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid hosted message.");
  return value as Row;
}
function string(value: unknown): string {
  if (typeof value !== "string") throw Error("Invalid hosted text.");
  return value;
}
function textBlocks(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) throw Error("Unsupported hosted content.");
  return value
    .map((raw) => {
      const part = object(raw);
      if (part.type !== "text") throw Error("Only project text can be shared with this model.");
      return string(part.text);
    })
    .join("\n");
}
function messageInput(raw: unknown): Row[] {
  const message = object(raw);
  if (message.role !== "user" && message.role !== "assistant") throw Error("Invalid message role.");
  if (typeof message.content === "string") {
    return [{ role: message.role, content: message.content }];
  }
  if (!Array.isArray(message.content)) throw Error("Invalid hosted content.");
  return message.content.flatMap((rawPart) => inputBlock(message.role, object(rawPart)));
}
function inputBlock(role: unknown, part: Row): Row[] {
  if (part.type === "text") return [{ role, content: string(part.text) }];
  if (part.type === "tool_use" && role === "assistant")
    return [
      {
        type: "function_call",
        call_id: string(part.id),
        name: string(part.name),
        arguments: JSON.stringify(object(part.input)),
      },
    ];
  if (part.type === "tool_result" && role === "user")
    return [
      {
        type: "function_call_output",
        call_id: string(part.tool_use_id),
        output: (part.is_error ? "Tool error: " : "") + textBlocks(part.content ?? ""),
      },
    ];
  if (part.type === "thinking" || part.type === "redacted_thinking") return [];
  throw Error("Unsupported hosted content.");
}
function inferenceRequest(model: string, body: Row) {
  if (body.model !== model || !Array.isArray(body.messages)) throw Error("Hosted model selection changed.");
  const input = body.messages.flatMap(messageInput);
  const tools = (Array.isArray(body.tools) ? body.tools : []).map((raw) => {
    const tool = object(raw);
    return {
      type: "function",
      name: string(tool.name),
      description: string(tool.description ?? ""),
      parameters: object(tool.input_schema),
    };
  });
  return {
    model,
    input,
    tools,
    ...(body.system === undefined ? {} : { instructions: textBlocks(body.system) }),
    store: false,
    stream: false,
  };
}
function outputBlocks(value: unknown): Row[] {
  const item = object(value);
  if (item.type === "message" && Array.isArray(item.content)) {
    return item.content
      .map(object)
      .filter((part) => part.type === "output_text")
      .map((part) => ({ type: "text", text: string(part.text) }));
  }
  if (item.type === "function_call")
    return [
      {
        type: "tool_use",
        id: string(item.call_id),
        name: string(item.name),
        input: object(JSON.parse(string(item.arguments))),
      },
    ];
  throw Error("Unsupported hosted reply.");
}
function messageReply(model: string, raw: Row, stream: boolean) {
  if (raw.status !== "completed" || !Array.isArray(raw.output)) throw Error("Unconfirmed hosted response.");
  const content = raw.output.flatMap(outputBlocks);
  if (!content.length) throw Error("Empty hosted reply.");
  const usage = object(raw.usage);
  const message = {
    type: "message",
    id: string(raw.id),
    model,
    role: "assistant",
    content,
    stop_reason: content.some((x) => x.type === "tool_use") ? "tool_use" : "end_turn",
    stop_sequence: null,
    usage: { input_tokens: usage.input_tokens, output_tokens: usage.output_tokens },
  };
  if (!stream) return Response.json(message);
  const events: Row[] = [
    {
      type: "message_start",
      message: { ...message, content: [], stop_reason: null, usage: { ...message.usage, output_tokens: 0 } },
    },
  ];
  for (const [index, item] of content.entries()) {
    const tool = item.type === "tool_use";
    events.push(
      { type: "content_block_start", index, content_block: tool ? { ...item, input: {} } : { type: "text", text: "" } },
      {
        type: "content_block_delta",
        index,
        delta: tool
          ? { type: "input_json_delta", partial_json: JSON.stringify(item.input) }
          : { type: "text_delta", text: item.text },
      },
      { type: "content_block_stop", index },
    );
  }
  events.push(
    {
      type: "message_delta",
      delta: { stop_reason: message.stop_reason, stop_sequence: null },
      usage: { output_tokens: message.usage.output_tokens },
    },
    { type: "message_stop" },
  );
  return new Response(events.map((e) => "event: " + e.type + "\ndata: " + JSON.stringify(e) + "\n\n").join(""), {
    headers: { "content-type": "text/event-stream" },
  });
}

export type MixelInference = (call: { sequence: number; body: Row; signal: AbortSignal }) => Promise<Row>;
function sdkPost(url: RequestInfo | URL, init?: RequestInit): init is RequestInit & { body: string } {
  return (
    url === "https://api.deepseek.com/anthropic/v1/messages" && init?.method === "POST" && typeof init.body === "string"
  );
}
/** The packaged DeepSeek SDK emits Messages via its existing restricted pipe. Only Studio holds the account transport. */
export function hostedMessagesFetch(model: string, forward: MixelInference, turn: AbortSignal): typeof fetch {
  let sequence = 0,
    active = false;
  let last: { digest: string; response?: Row } | undefined;
  const seen = new Set<string>();
  return async (url, init) => {
    if (!sdkPost(url, init)) throw Error("Unknown SDK request.");
    const signal = init.signal ? AbortSignal.any([turn, init.signal]) : turn;
    signal.throwIfAborted();
    if (active) return new Response(null, { status: 409 });
    active = true;
    try {
      if (Buffer.byteLength(init.body) > 2 * 1024 * 1024) return new Response(null, { status: 413 });
      const body = object(JSON.parse(init.body)),
        request = inferenceRequest(model, body);
      const digest = createHash("sha256").update(JSON.stringify(request)).digest("hex");
      if (last?.digest !== digest) {
        if (seen.has(digest) || seen.size >= 256) return new Response(null, { status: 409 });
        seen.add(digest);
        sequence++;
        last = { digest };
      }
      last.response ??= await forward({ sequence, body: request, signal });
      signal.throwIfAborted();
      return messageReply(model, last.response, body.stream === true);
    } finally {
      active = false;
    }
  };
}
