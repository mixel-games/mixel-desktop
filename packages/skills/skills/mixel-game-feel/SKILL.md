---
name: mixel-game-feel
description: Tune control feedback, spring response, hitstop and camera shake, or diagnose keyboard focus, canceled drags and touch targeting after viewport changes.
---

# Tune the action boundary

Acknowledge accepted input immediately, telegraph the committed action and show the consequence at contact. Keep hitstop bounded, preserve buffered input once, and offer a stationary feedback cue when motion is reduced.

Record the delay from an input to the first visible response, from contact to the impact cue, and from impact back to control. Prioritize the local response on action acceptance. A short anticipation on a large attack can communicate its risk. Give the input button an immediate pressed state during anticipation.

When a key sticks after focus changes, touch selects the wrong tile, or a resized viewport shifts hit targets, use [input and viewport playtests / 输入与视口验收](references/input-and-viewport.md).

Use [the feel helpers](helpers/spring.js) in the existing update loop. `stepSpring({value, velocity}, target, frequencyHz, dtSeconds)` integrates a critically damped spring in seconds. Apply it to recoil, UI travel or camera offset. Keep the collision shape and simulation position authoritative.

```js
const jump = createInputBuffer(0.1);
function onJumpDown(event) {
  if (!event.repeat) jump.press(performance.now() / 1000);
}
function update(nowSeconds, dtSeconds) {
  if (grounded && jump.consume(nowSeconds)) launch();
  camera = stepSpring(camera, targetX, 5, dtSeconds);
}
```

Track hitstop in real time using `createHitstop()`. A confirmed heavy hit may request a brief freeze; continue sampling input and drawing the impact while the simulation receives zero or reduced delta. Keep the first animation frame after resume small. Call `clear()` on blur or restart for transient feedback and queued inputs. For shake, feed `shakeAmplitude(trauma, maxPixels, reducedMotion)` into a zero-centered camera offset. Decay trauma with time and restore the base transform each frame. Use color, outline or a brief pose when motion is reduced.

In Phaser, convert scene update delta from milliseconds once. In Three.js or Babylon use the renderer's delta in the units the helper expects. In Canvas2D, save and restore the drawing transform around the world, then draw the HUD. Compare 30/60/120 Hz updates with the same elapsed time. Verify a buffered input fires at most once, a missed hit has no hitstop, and pause/restart clears residual movement.
