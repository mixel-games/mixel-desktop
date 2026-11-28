import assert from "node:assert/strict";
import { test } from "node:test";
import { startFakeResponses } from "../helpers/fake-openai-responses.ts";

test("the local CLI fixture ignores non-Responses payloads and rejects malformed Responses JSON", async () => {
  const fake = await startFakeResponses(["node", "unused.mjs"]);
  try {
    const telemetry = await fetch(`${fake.baseUrl}/telemetry`, {
      method: "POST",
      body: "non-JSON diagnostic payload",
      signal: AbortSignal.timeout(2000),
    });
    assert.equal(telemetry.status, 200);
    assert.equal(fake.requests.length, 0);
    const malformed = await fetch(`${fake.baseUrl}/responses`, {
      method: "POST",
      body: '{"input":',
      signal: AbortSignal.timeout(2000),
    });
    assert.equal(malformed.status, 400);
    assert.equal(fake.requests.length, 0);
  } finally {
    await fake.close();
  }
});
