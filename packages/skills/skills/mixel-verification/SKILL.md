---
name: mixel-verification
description: Verify cold start, input and console behavior in the sandboxed player. Diagnose first-spawn hitches and sustained frame drops on the target device.
---

# Observe a real play session

Use the approved player URL and the exact build under review. Start with a clean browser context, play through the visible menu, direct focus to the game, and send the same key or touch a player would use. Capture the change on screen. A direct call to a game start function, a successful build or a game-reported score cannot substitute for that observation.

[The browser helper](helpers/browser-evidence.mjs) accepts a Playwright Browser supplied by the reviewer. It creates and closes its own browser context. It collects cold-start console and page error counts, visible menu reachability, directional movement after a real key, and p95 animation-frame intervals from the game frame. Its checks report passed, failed or unverified. Provide a frame budget chosen for the target and the device/renderer used to obtain it. These sampled intervals describe the browser run; a physical GPU or mobile device needs its own measurement.

For slow starts, stalls on first asset use or missed frame budgets during play, read [frame timing and controlled comparisons / 定位加载与帧耗时](references/frame-cost.md).

```js
import { collectBrowserEvidence } from "./helpers/browser-evidence.mjs";

const report = await collectBrowserEvidence(browser, {
  open: page => page.goto(localPlayerURL),
  frameSelector: "iframe.player-iframe",
  start: game => game.getByRole("button", { name: "Start run" }).click(),
  playing: game => game.locator(".runner").isVisible(),
  readPosition: async game => {
    const box = await game.locator(".runner").boundingBox();
    return box && { x: box.x, y: box.y };
  },
  key: "ArrowRight", axis: "x", direction: 1, minDistancePx: 3,
  frameBudgetMs: 34
});
if (!report.passed) throw Error(JSON.stringify(report.checks));
```

For a Canvas/WebGL game, measure the visible sprite's centroid in a trusted screenshot region using the project's image tools. A stationary canvas bounding box measures the canvas element, not the actor. A puzzle may use an independently observed tile-state change with its own action-specific test. If a particular check has no observable signal, report it as unverified and record the replacement test. In a platform review, keep the opaque sandbox and normal storage/message bridge. Keep secrets and signed player URLs out of saved reports.

Run a known-broken control, such as an inert key handler, against the same observer. Require the intended check to turn red. Review the menu, input, result and restart screenshots along with the measurements. Manually check audio, touch, reduced motion and intentional creative choices where these have not been independently measured.
