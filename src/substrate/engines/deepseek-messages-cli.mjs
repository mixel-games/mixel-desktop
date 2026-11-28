// Official DSH SDK dshBin entry. Only this process installs the Messages transport.
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const endpoint = "https://messages.mixel.invalid/v1/messages";
const nativeFetch = globalThis.fetch;
const token = process.env.DEEPSEEK_API_KEY;
const prefix = "mixel-messages/";
const pending = new Map();
let replies;

function request(params) {
  // The SDK ignores response IDs it did not issue. Only ours reach these readers.
  if (!replies) {
    replies = createInterface({ input: process.stdin, crlfDelay: Infinity });
    replies.on("line", (line) => {
      if (!line.includes(prefix)) return;
      let frame;
      try {
        frame = JSON.parse(line);
      } catch {
        return;
      }
      const call = pending.get(frame.id);
      if (!call) return;
      pending.delete(frame.id);
      if (frame.error) call.reject(new Error("Studio Messages connection closed."));
      else call.resolve(frame.result);
    });
    replies.on("close", () => {
      for (const call of pending.values()) call.reject(new Error("Studio closed the Messages stream."));
      pending.clear();
    });
  }
  const id = prefix + randomUUID();
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    process.stdout.write(
      JSON.stringify({ jsonrpc: "2.0", id, method: "mixel/messages", params: { ...params, token } }) + "\n",
    );
  });
}

globalThis.fetch = async function messagesFetch(url, init) {
  if (String(url) !== endpoint) return nativeFetch(url, init);
  const headers = new Headers(init?.headers);
  if (init?.method !== "POST" || headers.get("x-api-key") !== token || typeof init.body !== "string") {
    throw new Error("Invalid Studio Messages request.");
  }
  const id = randomUUID(),
    signal = init.signal;
  signal?.throwIfAborted();
  const cancel = () => {
    void request({ id, op: "cancel" }).catch(() => {});
  };
  const done = () => signal?.removeEventListener("abort", cancel);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const safeHeaders = {};
    for (const key of ["accept", "anthropic-version", "anthropic-beta"]) {
      if (headers.has(key)) safeHeaders[key] = headers.get(key);
    }
    const opened = await request({ id, op: "open", route: "/v1/messages", headers: safeHeaders, body: init.body });
    if (opened.end || !opened.contentType) {
      done();
      return new Response(null, { status: opened.status });
    }
    const body = new ReadableStream({
      async pull(stream) {
        try {
          const part = await request({ id, op: "read" });
          if (part.end) {
            done();
            stream.close();
          } else if (typeof part.data === "string") stream.enqueue(Buffer.from(part.data, "base64"));
          else throw new Error("Studio could not read the Messages response.");
        } catch (error) {
          done();
          cancel();
          stream.error(error);
        }
      },
      cancel() {
        done();
        cancel();
      },
    });
    return new Response(body, { status: opened.status, headers: { "content-type": opened.contentType } });
  } catch (error) {
    done();
    cancel();
    throw error;
  }
};

const manifest = fileURLToPath(import.meta.resolve("@deepseek-ai/dsh/package.json"));
const cli = path.join(path.dirname(manifest), "lib", "bin.js");
process.argv[1] = cli;
const { runCli } = await import(pathToFileURL(cli).href);
await runCli();
