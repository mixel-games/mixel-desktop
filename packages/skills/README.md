# Mixel Craft Skills v1

Eight Mixel skills support game development, platform integration and independent playtesting. A single installation includes 79 engine, discipline, genre and workflow specialties from the pinned game-development collection, its dispatcher and the tools and examples shipped with each specialty.

```sh
mixel setup
mixel skills add .
```

Start with the [task router](skills/mixel-router/SKILL.md) in the game being changed. It links to seven on-demand references covering engine/export identification, genre playtests, art families, biped rigging, animated GLBs, input/viewport behavior and frame-cost diagnosis. For example, a belt pulled by a wolf's hand routes to rigging, two wolves sharing a pose to animation instances, and a hitch on their first appearance to load measurement. The installed game-feel and verification folders also contain their own helpers. The verification helper accepts an existing Playwright Browser and a reviewer-authored plan for a specific game. See the usage example in its [skill](skills/mixel-verification/SKILL.md).

For an engine or genre question, open the [offline specialty catalog](skills/mixel-router/references/gamedev-catalog.md) from the same router. Read the matching specialty, then verify the result in the project's engine and target player. Windows, macOS and Linux clients can use `catalog.json` for the same IDs, groups, titles, descriptions and installable paths. Optional example tools require their documented interpreter, engine or dependencies.

Mixel's authored files use the [MIT license](LICENSE). The integrated files from [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/93d39af1870675611f2542b4aa417cd42b2314a0) retain the [Apache-2.0 license](skills/mixel-router/library/LICENSE), [copyright notice](skills/mixel-router/library/NOTICE) and any resource-specific notices. The installed catalog and Mixel workflow guidance are maintained by Mixel. Collaboration and distribution information is available in the [Mixel developer guide](https://mixel.games/zh-cn/developers).

The manifest lists every installable file with its SHA-256. Call `await verifyManifest()` from `@mixel/skills` to check the published schema contract, required frontmatter, file membership and byte digests before copying. The four short directives in `@mixel/skills/guidance` are also present verbatim in their corresponding skill documents. That module has no filesystem dependencies.

For a source checkout, run `npm test -w @mixel/skills`. Set `E2E_BROWSER` to the Chromium executable or use a local Playwright Chromium installation. On Windows the test also detects the standard Microsoft Edge installation. Run `node packages/mixel-skills/scripts/update-manifest.mjs` after reviewing a skill edit, then rerun the schema and negative controls. Use `npm pack --workspace @mixel/skills` to create the independent npm archive.

To reproduce the integrated library, run `python packages/mixel-skills/scripts/import-gamedev.py /path/to/upstream-checkout --check`. The script reads the pinned Git archive without executing upstream code. For an update, review the new revision and count, update the pin in the importer, regenerate the library and catalogs, review the catalog digest in `index.mjs`, regenerate the manifest and run the package and CLI install tests. Upstream skill files keep their original bytes. Mixel-specific additions belong in the official router and references beside the library.

---

## 中文简介

`@mixel/skills`（`MIT AND Apache-2.0`）收录 8 项 Mixel 官方游戏工艺/试玩/SDK 技能与 79 项上游 Apache-2.0 游戏专项技能，所有文件均带 SHA-256 校验清单（`manifest.json`）：

```sh
npx @mixel/cli setup          # 自动安装到 Claude Code / Codex / Cursor / OpenCode
npx @mixel/cli skills add .   # 仅安装到当前游戏工程
```

## 日本語クイックスタート

`@mixel/skills`（`MIT AND Apache-2.0`）は、Mixel 公式のゲーム制作・自動検証スキル 8 種と、上流 Apache-2.0 専門カタログ 79 種を SHA-256 マニフェスト検証付きで提供します。

```sh
npx @mixel/cli setup
npx @mixel/cli skills add .
```
