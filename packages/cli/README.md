# @mixel/cli

A Node.js 20+ command-line client for Mixel creators. The MIT-licensed CLI packages static game exports, installs the Mixel Craft Skills and talks to the versioned creator API.

```sh
npx @mixel/cli setup
npx @mixel/cli skills add .
npx @mixel/cli init --root ./game
npx @mixel/cli check ./game --json
npx @mixel/cli validate ./game --jsonl
MIXEL_BRIDGE_TOKEN="mxl_brg_..." npx @mixel/cli bridge --api https://mixel.games --dir ./game
```

`bridge` connects your local workspace and installed coding agents (`opencode`, `codex`, `claude`, `dsh`) to Mixel Studio V2 over an outbound-only HTTPS/SSE tunnel (zero inbound ports, zero credential upload, and zero Mixel platform credits charged for BYOA runs). Issue a one-time pairing token from Studio V2, supply it via `MIXEL_BRIDGE_TOKEN` or `--token-stdin` (never `--token`), and revoke it anytime from the web UI.

`setup` discovers Claude Code, Codex, Cursor and OpenCode user directories. `skills add .` installs into the current project. Use `--agent claude|codex|cursor|opencode` to select one target. A release manifest binds all installed files to SHA-256 checksums. Repeating setup updates managed files and reports local edit conflicts. The shared fallback is `.agents/skills`.

`init` inspects static filenames, package metadata and the exported HTML for Three.js, Babylon.js, Phaser, Godot, Unity or plain WebAssembly. It preserves an existing manifest. Raw HTML and ZIP games can still be hosted without a manifest or SDK.

`check` and `validate` inspect the exact bytes supplied for upload. Findings include the check name, confidence, fault owner, redacted evidence, fix, verification and retry instructions. Correct the reported files and repeat the command. Use JSONL to read one event per line. Exit status is 0 for success, 1 for a game requiring correction, 2 for invalid arguments, 3 for authentication or permission, 4 for rate limiting and 5 for a platform, filesystem or network failure. Static checks do not run the game.

## Private upload and review

Provide a scoped creator token through `NEWGAMES_TOKEN` or pipe a secret manager's output to `login --token-stdin`. Select a local server with `--api http://127.0.0.1:PORT`, or supply the service's HTTPS origin. The client keeps operation recovery records under `.newgames/operations/`. Keep the project root separate from the static export.

```sh
mixel login
mixel doctor
mixel upload ./game --title "Signal Garden" --description "Tune three beacons to complete a round."
mixel status --game GAME_ID
mixel submit --game GAME_ID --build BUILD_ID --revision REVISION --visibility unlisted
mixel status --game GAME_ID
mixel withdraw --game GAME_ID --build BUILD_ID --revision LATEST_REVISION
```

Take the build ID and current revision from each status response. The server requires a clean scan before submission. Submission requests review. For an uncertain network response, retry the same operation with the same idempotency key. `upload` reads deployment limits from the API. Offline defaults are 100 MiB per ZIP, 250 MiB expanded, 600 files and 25 MiB per standalone HTML. Hosting operators can set `MAX_UPLOAD_BYTES`, `MAX_UNZIPPED_BYTES`, `MAX_ZIP_FILES` and `MAX_UPLOAD_HTML_BYTES`.

## Source checkout

Run `npm ci` at the repository root, then `npm run build -w @mixel/cli`. The command implementation lives in `apps/mcp/src`; `apps/mcp/bin/newgames.mjs` remains available for existing consumers. Run `npm test -w @ai-game-platform/mcp` and `npm test -w @mixel/skills` before packing the CLI and skills workspaces.

## Assets Staging & Optimization

Candidate images or generated files stored under `.mixel/assets/` are automatically excluded from published packages until explicitly promoted with `mixel assets adopt`.

```sh
npx @mixel/cli assets list --dir ./game
npx @mixel/cli assets adopt cand_123456 assets/hero.png --dir ./game
npx @mixel/cli assets prune --dir ./game
npx @mixel/cli check ./game --optimize --json
```

`--optimize` strips PNG metadata (`eXIf`/`tEXt`/`iTXt`/`tIME`) and JPEG EXIF/IPTC segments and losslessly re-deflates PNGs before packaging, while reporting large files (`>= 512 KiB`).

---

## 中文快速上手

`@mixel/cli`（MIT 协议）是 Mixel 官方开源命令行工具，支持一行命令安装游戏开发技能、将本机 AI CLI（`OpenCode` / `Codex` / `Claude Code` / `DSH`）零端口接入 Mixel Studio V2（自带账号模式 0 平台积分）、静态体检、`.mixel/assets/` 候选素材瘦身与发布：

```sh
# 1. 自动识别本机已装 AI CLI 并安装 Mixel Craft Skills
npx @mixel/cli setup

# 2. 将本机工程目录接入 Mixel Studio V2（出站 SSE，凭据不离机）
MIXEL_BRIDGE_TOKEN="mxl_brg_..." npx @mixel/cli bridge --api https://mixel.games --dir ./my-game

# 3. 发布前静态体检 + 无损压图/剥离 EXIF + 大文件体检
npx @mixel/cli check ./dist --optimize --json
```

## 日本語クイックスタート

`@mixel/cli`（MIT ライセンス）は Mixel 公式のオープンソース CLI です。スキル導入・ローカル AI CLI 接続（`bridge`、アウトバウンド SSE・認証情報の機外送信なし・プラットフォーム消費 0）・静的チェックと PNG 無劣化最適化を 1 コマンドで実行できます。

```sh
npx @mixel/cli setup
MIXEL_BRIDGE_TOKEN="mxl_brg_..." npx @mixel/cli bridge --api https://mixel.games --dir ./my-game
npx @mixel/cli check ./dist --optimize --json
```
