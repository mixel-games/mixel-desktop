import assert from "node:assert/strict";
import { test } from "node:test";
import type { NativeImage, WebContents } from "electron";
import { captureDevImage } from "../../src/main/dev/capture-image.ts";
import { DevSurface } from "../../src/main/dev/protocol.ts";
import { captureCompositor, COMPOSITOR_RETRY_MS } from "../../src/main/preview-compositor.ts";

/** A page-only capture: its marker stands for the DOM pixels the canvas cannot contain. */
function fixture(results: Array<"page" | "empty" | Error>) {
  const events: string[] = [];
  const optionsSeen: Array<Parameters<WebContents["capturePage"]>[1]> = [];
  const image = { isEmpty: () => false, toPNG: () => Buffer.from("DOM page") } as NativeImage;
  const target = {
    async capturePage(_rect?: Electron.Rectangle, options?: Parameters<WebContents["capturePage"]>[1]) {
      events.push("capture");
      optionsSeen.push(options);
      const result = results.shift();
      if (result instanceof Error) throw result;
      if (result === "empty") return { isEmpty: () => true } as NativeImage;
      assert.equal(result, "page", "capture attempts stay bounded");
      return image;
    },
  };
  const compositor = {
    capture: (options?: Parameters<WebContents["capturePage"]>[1]) => target.capturePage(undefined, options),
    awaitPresent: async () => void events.push("present"),
    invalidate: () => void events.push("invalidate"),
    wait: async (ms: number) => void events.push(`wait:${ms}`),
  };
  const preview = {
    async capturePage() {
      const captured = await captureCompositor(compositor, { stayHidden: true, stayAwake: true });
      assert.ok(captured, "no page compositor frame");
      return captured;
    },
  };
  return { target, preview, compositor, events, optionsSeen, image };
}

test("developer game capture recovers a transient UnknownVizError with the preview's page strategy", async () => {
  const f = fixture([new Error("UnknownVizError"), "page"]);
  assert.equal(await captureDevImage(DevSurface.Game, f.target, f.preview), f.image);
  assert.deepEqual(f.events, ["present", "capture", "invalidate", `wait:${COMPOSITOR_RETRY_MS}`, "present", "capture"]);
  assert.deepEqual(f.optionsSeen, [
    { stayHidden: true, stayAwake: true },
    { stayHidden: true, stayAwake: true },
  ]);
});

test("the existing normal preview page strategy recovers that same transient failure", async () => {
  const f = fixture([new Error("UnknownVizError"), "page"]);
  assert.equal(await captureCompositor(f.compositor), f.image);
  assert.equal(f.events.filter((event) => event === "capture").length, 2);
  assert.deepEqual(f.optionsSeen, [undefined, undefined], "normal preview keeps its existing capture options");
});

test("developer game capture preserves permanent failure and never substitutes canvas pixels", async () => {
  const failure = new Error("UnknownVizError");
  const f = fixture([failure, failure]);
  await assert.rejects(captureDevImage(DevSurface.Game, f.target, f.preview), (error) => error === failure);
  assert.equal(f.events.filter((event) => event === "capture").length, 2);
});

test("empty compositor frames are retried and then refused as page evidence", async () => {
  const f = fixture(["empty", "empty"]);
  await assert.rejects(captureDevImage(DevSurface.Game, f.target, f.preview), /no page compositor frame/);
  assert.equal(f.events.filter((event) => event === "capture").length, 2);
});

test("an empty first compositor frame can recover without losing the DOM", async () => {
  const f = fixture(["empty", "page"]);
  const image = await captureDevImage(DevSurface.Game, f.target, f.preview);
  assert.equal(image.toPNG().toString(), "DOM page");
});

test("a compositor that cannot invalidate still receives the one paced retry", async () => {
  const f = fixture([new Error("surface lost"), "page"]);
  f.compositor.invalidate = () => {
    f.events.push("invalidate");
    throw new Error("offscreen only");
  };
  assert.equal(await captureCompositor(f.compositor), f.image);
  assert.equal(f.events.filter((event) => event === "capture").length, 2);
});

test("a healthy game page is captured once after presentation", async () => {
  const f = fixture(["page"]);
  assert.equal(await captureDevImage(DevSurface.Game, f.target, f.preview), f.image);
  assert.deepEqual(f.events, ["present", "capture"]);
});

test("desktop and Play surfaces keep their direct hidden-safe capture contract", async () => {
  for (const surface of [DevSurface.Desktop, DevSurface.PlayBar, DevSurface.PlayGame]) {
    const f = fixture(["page"]);
    const target = {
      async capturePage(rect?: Electron.Rectangle, options?: Parameters<WebContents["capturePage"]>[1]) {
        assert.equal(rect, undefined);
        assert.deepEqual(options, { stayHidden: true, stayAwake: true });
        return f.target.capturePage();
      },
    };
    assert.equal(await captureDevImage(surface, target, f.preview), f.image);
    assert.deepEqual(f.events, ["capture"]);
  }
});
