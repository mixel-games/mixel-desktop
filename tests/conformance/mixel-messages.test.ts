import assert from "node:assert/strict";
import test from "node:test";
import { hostedMessagesFetch } from "../../src/substrate/engines/mixel-messages.ts";

test("signed-in model keeps its tool calls across both SDK formats and retries only one paid request", async () => {
  for (const model of ["opus-5.5", "fable-5.2", "deepseek-flash", "mixel-agent"]) {
    const calls: number[] = [];
    const turn = new AbortController();
    const sdk = hostedMessagesFetch(
      model,
      async ({ body, sequence }) => {
        calls.push(sequence);
        assert.equal(body.model, model);
        assert.deepEqual(body.tools, [
          { type: "function", name: "edit_file", description: "Edit game", parameters: { type: "object" } },
        ]);
        if (sequence === 2)
          assert.deepEqual((body.input as unknown[]).slice(-2), [
            { type: "function_call", call_id: "call1", name: "edit_file", arguments: '{"file":"game.cs"}' },
            { type: "function_call_output", call_id: "call1", output: "edited" },
          ]);
        return {
          status: "completed",
          id: "resp_fixture",
          usage: { input_tokens: 2, output_tokens: 3 },
          output:
            sequence === 1
              ? [{ type: "function_call", call_id: "call1", name: "edit_file", arguments: '{"file":"game.cs"}' }]
              : [{ type: "message", content: [{ type: "output_text", text: "Ready to play" }] }],
        };
      },
      turn.signal,
    );
    const messages: unknown[] = [{ role: "user", content: "Edit my project." }];
    const request = (stream: boolean, chosen = model) =>
      sdk("https://api.deepseek.com/anthropic/v1/messages", {
        method: "POST",
        body: JSON.stringify({
          model: chosen,
          messages,
          tools: [{ name: "edit_file", description: "Edit game", input_schema: { type: "object" } }],
          stream,
        }),
      });
    await assert.rejects(request(false, "other-model"));
    const first = await (await request(false)).json();
    assert.equal(first.stop_reason, "tool_use");
    assert.deepEqual(first.content, [{ type: "tool_use", name: "edit_file", id: "call1", input: { file: "game.cs" } }]);
    assert.match(await (await request(true)).text(), /input_json_delta/);
    messages.push(
      { role: "assistant", content: first.content },
      {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: "call1", content: [{ type: "text", text: "edited" }] }],
      },
    );
    const completed = await (await request(true)).text();
    assert.match(completed, /Ready to play/);
    assert.match(completed, /message_stop/);
    assert.deepEqual(calls, [1, 2]);
    turn.abort();
    await assert.rejects(request(false));
  }
});
