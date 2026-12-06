<div align="center">

# Mixel Studio Desktop & オープンコア 3D トイゲーム・スタック

### **軽量オープンソース AI ゲームスタジオ（< 120 MB）— 手元の Coding Agent（0 クレジット）で 2D/3D マルチプレイ Web ゲームを制作・公開・共有**

<p>
  <a href="./README.md">English</a> · <a href="./README.zh-CN.md">简体中文</a> · <strong>日本語</strong>
</p>

**Claude Code / Codex / Cursor / OpenCode / DeepSeek をプラットフォームクレジット消費ゼロ（BYOA）で直結。**  
**87 種のゲーム開発スキル、48+ アートスタイル図鑑、3D デザイナートイ・アバター（`@mixel/avatar-3d`）、3 秒 AI 補完付き L2 マルチプレイ（`MIXEL.room`）、リロード不要の `tuning.json` 調整、およびマルチチャネル書き出し（HTML5 / itch.io / WeChat / TapTap / [mixel.games](https://mixel.games/ja)）を 1 つの軽量デスクトップに統合。**

[Mixel で遊ぶ・つくる](https://mixel.games/ja) · [SDK 不要でゲームを公開・共有](https://mixel.games/ja/publish-games) · [3D アバター衣装室](https://mixel.games/ja/wardrobe) · [Remix ライブラリ](https://mixel.games/ja/remix) · [開発者・MCP](https://mixel.games/ja/developers)

</div>

---

## 内蔵 3D トイテンプレート＆ローカルマルチプレイ実機画面

| 3D トイ・キャニオン（HDR + リアルタイム着せ替え） | 3D L2 マルチプレイ（ローカル WS + 3 秒 AI 補完） | 3D ネオン・フォージ（HDR 衝撃波バトル） |
| :---: | :---: | :---: |
| ![3D Toy Canyon](./docs/screenshots/3d-toy-canyon.png) | ![3D L2 Room Lab](./docs/screenshots/3d-multiplayer-room.png) | ![3D Neon Forge](./docs/screenshots/3d-forge-arena.png) |

---

## 1 行で AI コーディングエージェントを接続

```text
set up https://mixel.games/SKILL.md
```

```sh
npx @mixel/cli setup
npx @mixel/cli bridge --dir ./my-game
```

## パッケージ構成（MIT / Apache-2.0 オープンコア）

- `apps/desktop` (`@mixel/studio-desktop`, MIT) — Win x64（約 115 MB）/ macOS arm64 / Linux x64 対応のフレームレス Electron シェル＋アバターデバッガー＋2 画面マルチプレイラボ
- `packages/protocol` (`@mixel/protocol`, MIT) — `tuning.json` v1・Unified Diff＆安全な取り消し・4 チャネル書き出し・`MixelRoom` 同期プロトコル
- `packages/bridge-core` (`@mixel/bridge-core`, MIT) — パス境界ガード・Git チェックポイント・ローカルプレビュー・BYOA CLI ドライバー
- `packages/avatar-3d` (`@mixel/avatar-3d`, MIT) — Three.js 向け 3D トイアバターレンダラー・11 ソケット・7 状態アニメ・`hdr-kit` / `brick-kit`（有料衣装アセットはサーバー側閉源）
- `packages/sdk` (`@mixel/sdk`, MIT) — 任意導入のブラウザゲーム SDK（HTML5 / Three.js / Phaser / Unity WebGL / Godot 4 Web は **SDK 不要**でそのまま公開・共有可能）
- `packages/cli` (`@mixel/cli`, MIT) & `packages/skills` (`@mixel/skills`, MIT AND Apache-2.0)

## クイックスタート

```sh
git clone https://github.com/mixel-games/mixel-desktop.git
cd mixel-desktop
npm install
npm run audit && npm run typecheck && npm test
npm run build:desktop
```

公式リンク：[mixel.games/ja](https://mixel.games/ja) · [ゲーム公開ガイド](https://mixel.games/ja/publish-games) · [llms.txt](https://mixel.games/llms.txt) · [Discord](https://discord.gg/B3UbbRAKg) · [X (@mixelgames1)](https://x.com/mixelgames1) · [SECURITY.md](./SECURITY.md)
