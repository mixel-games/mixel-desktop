---
name: mixel-sdk
description: Integrate optional Mixel v1 avatar, declared leaderboards, Pin snapshots and independently mutable DNA in a browser game.
---

# Add a host hook to a playable game

Keep the game playable with or without the host. Use the optional v1 bridge for public Orb-Bot identity, declared run boards and read-only Pin state. Keep credentials, private saves and financial entitlements outside the game payload.

Plain HTML/ZIP works on its own. Within the hosted sandbox, initialize `window.MIXEL` before reading the player's display identity. Use `avatar.watchAvatar` and `avatar.portraitUrl(128, "png")` for the player's Orb-Bot. Dispose listeners when a scene ends; use anonymous texture loading for Canvas or 3D. Legacy builds can continue using `window.ARCADE` / `window.PLAYLAB` and `playlab-game` messages.

Place `mixel.json` next to the shipped `index.html`. Declare v1 leaderboards before submitting a score. For example, a time trial can declare a `best` board and ascending completion times. A career board can sum rescued pilots across runs. Give each completed attempt a stable `runId`, retain it across delivery retries, and supply the declared variant and column values. Keep display XP, AI credits, platform currency, home dust and creator payouts in their separate contracts.

```js
const sdk = window.MIXEL;
if (sdk) {
  await sdk.init();
  sdk.ready({ title: "Relay" });
  sdk.state(() => ({ stage: stage.id, gates: player.gates, phase }));
}
```

A Pin snapshot contains only the public play state needed to reproduce the moment and must fit 16 KiB of JSON. Supply an optional frame provider only for a capture intentionally produced by the game. Keep private inputs, tokens, email, save payloads and parent DOM outside this envelope. Test the original game, the SDK-enhanced host path, and a retry after a lost response.

Move author-approved mutable rules into versioned files under `dna/` and apply them at named game decisions. Keep source provenance, permitted range, default and a replayable observation with each gene. For example, change the parry window in rule data, then verify a just-early and just-late input from the same scene. The host SDK stays outside the rule calculation. A Remix inherits code and permitted content; publishing rights, wallet balances and platform rewards follow their own authorization.
