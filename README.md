<p align="center"><img src="src/renderer/media/mixel-mark.png" width="72" alt=""></p>
<h1 align="center">Mixel Studio</h1>
<p align="center"><strong>Build, playtest, and remix games with AI on your desktop.</strong></p>
<p align="center"><a href="docs/media/mixel-studio-hero.jpg"><img src="docs/media/mixel-studio-hero.jpg" width="100%" alt="Mixel Studio’s three game worlds and mascot. Codex and DeepSeek Harness are the lab7 agents. Three.js is part of its web workflow. Unreal Engine, Unity, Godot, and Roblox are upstream connectors. Tripo and Meshy are external 3D generators."></a></p>
<p align="center">Windows x64 source preview · 0.2.11-lab7 · <a href="LICENSE">MIT license</a></p>
<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#agents">Agents</a> ·
  <a href="#showcase">Showcase</a> ·
  <a href="#engines-and-asset-tools">Engines &amp; 3D tools</a> ·
  <a href="#publishing">Publishing</a> ·
  <a href="#development">Development</a>
</p>
<p align="center"><strong>English</strong> · <a href="README.zh-Hans.md">简体中文</a> · <a href="https://mixel.games/create">Mixel web studio</a></p>

Mixel Studio is an open-source game development workspace based on Genex Desktop. Open a local web game, ask **Codex** or **DeepSeek Harness** for a change, then play the result in **Live** without leaving the project.

## What Mixel adds

- **Two agents, one project.** Switch between Codex and DeepSeek Harness while working on the same files. Studio keeps each agent’s session and can resume it when you switch back.
- **You choose what the agent can change.** Use **Read-only** to discuss the game, **Project edits** for changes inside the workspace, or **Full access** after confirming it for the selected agent. New chats start with Project edits by default.
- **Plan, build, and playtest side by side.** Review a plan before building, follow work in **Builds**, capture ideas in **Design**, and try the result in **Live**.
- **A path from your desktop to Mixel.** The optional Publisher prepares a private web build for preview and review.

## Quick start

### Work in the Windows app

1. Start the Windows app from an existing lab7 installation or use the source demo below. The previously built lab7 installer is an unsigned preview and is distributed separately from this source checkout.
2. Open a local web project or start a new game. In **Settings → Model Providers**, connect [Codex or DeepSeek](#agents).
3. Pick the model in the game chat, request a small change, and open **Live** to check it.

> Add **R** to restart the current level. Keep the existing controls and tell me how to verify the change in Live.

### Try it from source without signing in

Open PowerShell in this checkout on Windows x64 with Git and **Node.js 24.x** installed.

```powershell
npm ci
$env:STUDIO_FIXTURE_INTERACTIVE = '1'
npm run studio:dev -- start --profile readme-demo --providers fixture --fixture app-basics
```

The demo opens an isolated workspace with scripted model replies. Stop it with `npm run studio:dev -- stop --profile readme-demo`. For a live provider profile, see the [developer field guide](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md).

## Agents

| Agent | Connect in lab7 |
| --- | --- |
| **Codex** | Install the Codex CLI and sign in with your own account. When it shows as connected in **Settings → Model Providers**, pick a Codex model in the game chat. |
| **DeepSeek Harness** | Add your own DeepSeek API key in **Settings → Model Providers**, then pick a DeepSeek model in the same chat menu. Live requests use your DeepSeek API balance. |

After upgrading the Windows app to lab7, **GPT-6.2-Sol** and **DeepSeek-V4.1-Flash** returned live responses in the same project using the existing Codex sign-in and saved DeepSeek configuration. Full access is confirmed separately for each agent.

## Showcase

### Signal Garden

In this small web puzzle, tapping a flower changes its neighbors. DeepSeek Harness added **R** to retry, Codex added **U** to undo, and DeepSeek Harness added **N** to advance after solving a level. The changes were tried in Live as work moved between agents.

<p align="center"><img src="docs/media/signal-garden-playtest.png" width="420" alt="Signal Garden running in a playtest, with a three-by-three grid of flowers."></p>

The cover is concept art inspired by Mixel games. Try playable 3D examples such as Gulp City and Sunskiff in the [Mixel web studio](https://mixel.games/create).

## Engines and asset tools

| Area | What lab7 supports |
| --- | --- |
| **Web and Three.js** | Work on local HTML/JavaScript or Three.js projects and play them in the desktop **Live** preview. |
| **Unreal Engine, Unity, Godot, Roblox Studio** | Genex Desktop includes the source for these connectors. Their native plugins are outside the reviewed lab7 plugin catalog. See [Genex Desktop](https://github.com/genex-games/genex-desktop#what-it-does) for the upstream workflows. |
| **Tripo and Meshy** | Generate models in [Tripo](https://www.tripo3d.ai/) or [Meshy](https://www.meshy.ai/) and export them as GLB. Place the file in your project’s `assets/` or `public/assets/` folder to preview it in **Assets**, then reference it from the game. Each generator runs as a separate service. |

## Publishing

The lab7 app can prepare private candidates for eligible web projects using the optional reviewed Publisher. The Publisher package is supplied separately. From this checkout you can still build and preview a web game locally. See [Mixel for developers](https://mixel.games/developers) for browser uploads and agent workflows.

## Development

- Use the [developer field guide](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md) for owned profiles, build diagnostics, and live development. From source on Windows x64, `npm run deps:deepseek` restores the pinned DeepSeek Harness dependencies for a live profile.
- Run `npm run typecheck` for the application and harness. Use `npm test -- <test-file>` for a focused check.

### License and credit

Mixel Studio builds on [Genex Desktop v0.2.11](https://github.com/genex-games/genex-desktop/releases/tag/v0.2.11), with upstream development changes through `3673aca158db8320df26a6053d64448ee2ab7d58`. Thanks to the Genex contributors for the desktop foundation. The [MIT license](LICENSE) preserves the upstream copyright. Vendored code, assets and product marks have the terms and attribution listed in [third-party notices](THIRD-PARTY-NOTICES.md).

See [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), and [Desktop data and privacy](PRIVACY.md).
