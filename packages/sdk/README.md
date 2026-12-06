# @mixel/sdk v1

Import `MIXEL` from `@mixel/sdk`, or use the injected `window.MIXEL` in a hosted game. Call `await MIXEL.init()` before reading the player's public display name and avatar. Standalone localhost pages may use `?mixel-dev-player=signed-in` for an in-memory development player.

```js
import MIXEL from "@mixel/sdk";
await MIXEL.init();
MIXEL.ready();
const board = MIXEL.leaderboard("waves");
await board.submitRun({ score: 24, columns: { combo: 3 }, variants: { mode: "normal" }, runId: crypto.randomUUID() });
```

Declare the board in the game's mixel.json. Pass a stable runId when retrying a submission. Pin snapshots must contain only public gameplay data. Avatar, ranks and local mock scores confer no financial entitlements.

## Radio

Mount a station selector in the game or bind the transport methods to your own controls. The host plays two original recordings per station and keeps playing as the player navigates between games. The player controls volume in the site's radio pill.

```js
const removePicker = MIXEL.radio.mountPicker(document.querySelector("#stations"));
playButton.onclick = () => MIXEL.radio.play({ station: "synthwave" });
pauseButton.onclick = () => MIXEL.radio.pause();
nextButton.onclick = () => MIXEL.radio.next();
const stopWatching = MIXEL.radio.onChange(({ playing, bpm, beatStartedAt }) => {
  if (playing && beatStartedAt !== null) syncBeat(bpm, beatStartedAt);
});
// Call removePicker() and stopWatching() when unmounting game UI.
```

`await MIXEL.radio.stations()` returns localized station labels and tempos. Station IDs are `synthwave`, `arcade`, `guofeng`, `lofi` and `boss`. A play request before user activation resolves with `playing: false, needsGesture: true`. After an explicit start the host can continue advancing the playlist across routes. The localhost developer fixture simulates transport state.
# Sharing a run

Call `await MIXEL.init()` on entry. A challenge link restores `MIXEL.challenge.current` for the same game and build. Its public fields include `name`, `avatarRecipe`, `score`, `seed` and `ghostData`. Games can use the score and the sampled inputs or positions to draw a rival. Signal Drift also receives the highest scoring shared run in `MIXEL.challenge.best`.

```js
const { url } = await MIXEL.challenge.create({ score, seed, ghostData: { samples } });
shareField.value = url;
```

Send public replay data only, up to 16 KiB of JSON. The seed may be a safe integer or a 1–64 character code made of letters, digits, hyphens and underscores. Scores are client-reported gameplay records. On receipt of an invitation, `MIXEL.invite.code` contains the room code. Use `MIXEL.invite.link(code)` after initialization to build a link back to the same game. The Toolbox friend-room example exchanges WebRTC descriptions directly.

---

## 中文简介

`@mixel/sdk`（MIT 协议、零依赖）是完全可选的浏览器端轻量 SDK——原始 HTML/ZIP 游戏无需接入 SDK 即可直接上传和游玩。需要居民身份、排行榜、Mixel Radio、影子挑战或好友邀请链接时，按需引入即可：

```js
import MIXEL from "@mixel/sdk";
await MIXEL.init();
MIXEL.ready();
```

## 日本語クイックスタート

`@mixel/sdk`（MIT ライセンス・依存ゼロ）は完全にオプショナルな軽量ブラウザ SDK です。素の HTML/ZIP ゲームは SDK なしでもそのまま公開・プレイ可能で、必要な場合のみランキング・アバター・Mixel Radio・ゴースト共有を組み込めます。
