<p align="center"><img src="src/renderer/media/mixel-mark.png" width="72" alt=""></p>
<h1 align="center">Mixel Studio</h1>
<p align="center"><strong>Build games with Codex or DeepSeek Harness. Play every change on your desktop.</strong></p>
<p align="center"><strong><a href="https://github.com/mixel-games/mixel-desktop/releases/download/v0.2.11-lab25/Mixel-Studio-0.2.11-lab25-Windows-x64-Setup.exe">Download for Windows x64</a></strong> · <a href="https://github.com/mixel-games/mixel-desktop/releases/tag/v0.2.11-lab25">Release notes</a> · <a href="https://github.com/mixel-games/mixel-desktop/releases/download/v0.2.11-lab25/Mixel-Studio-0.2.11-lab25-SHA256SUMS.txt">SHA-256</a></p>
<p align="center"><a href="docs/media/mixel-studio-hero.jpg"><img src="docs/media/mixel-studio-hero.jpg" width="100%" alt="The Mixel mascot races along a glowing track through a desert canyon, a toy city, and ink-wash mountains."></a></p>
<p align="center">0.2.11-lab25 · Unsigned Windows preview · <a href="LICENSE">MIT license</a></p>
<p align="center">
  <a href="#showcase">Showcase</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-studio-works">Workflow</a> ·
  <a href="#agents">Agents</a> ·
  <a href="#engines-and-asset-tools">Engines &amp; 3D tools</a> ·
  <a href="#publishing">Publishing</a> ·
  <a href="#development">Development</a>
</p>
<p align="center"><strong>English</strong> · <a href="README.zh-Hans.md">简体中文</a> · <a href="https://mixel.games/create">Mixel web studio</a></p>

Mixel Studio is an open-source game development workspace based on Genex Desktop. Open a local HTML or Three.js project, ask an agent to change the controls, balance a level, or add an asset, then play the result in **Live** beside the conversation. Your game files stay in the folder you choose.

**What Mixel adds.** Codex and DeepSeek Harness can work on the same project while Studio keeps a separate session for each. The prompt bar lets you choose whether the agent can read the project, edit inside it, or use full access after confirmation. The Windows preview keeps the existing game and settings profile when upgrading an earlier installation.

## Showcase

### Flagship games on Mixel

Click any cover to play in your browser.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://mixel.games/play/gulp-city"><img src="docs/media/showcase/gulp-city.jpg" width="100%" alt="Gulp City 3D cover, a swirling black hole in a colorful toy-block city."></a><br>
      <strong>Gulp City 3D</strong> · Arcade<br>
      Swallow cars and houses with a growing black hole, then try to eat the city's tallest building before time runs out.<br>
      <a href="https://mixel.games/play/gulp-city">Play Gulp City 3D</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://mixel.games/play/sunskiff-drift"><img src="docs/media/showcase/sunskiff-drift.jpg" width="100%" alt="Sunskiff Drift 3D cover, a glowing hovercraft in a canyon."></a><br>
      <strong>Sunskiff Drift 3D</strong> · Racing<br>
      Drift a hovercraft through canyon turns, chain boost rings, and spend the charge on a fast run.<br>
      <a href="https://mixel.games/play/sunskiff-drift">Play Sunskiff Drift 3D</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://mixel.games/play/inkwash-vigil"><img src="docs/media/showcase/inkwash-vigil.jpg" width="100%" alt="Inkwash Vigil cover, a fox warrior in an ink-wash landscape."></a><br>
      <strong>Inkwash Vigil</strong> · Action roguelite<br>
      Weave a fox monk through waves of ink spirits, choose upgrades, and save a vermilion seal for a crowded screen.<br>
      <a href="https://mixel.games/play/inkwash-vigil">Play Inkwash Vigil</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://mixel.games/play/causeway-crush"><img src="docs/media/showcase/causeway-crush.jpg" width="100%" alt="Causeway Crush 3D cover, a crowd charging toward a stone giant."></a><br>
      <strong>Causeway Crush 3D</strong> · Runner<br>
      Pick multiplier gates, grow your squad, and send it charging into a stone giant.<br>
      <a href="https://mixel.games/play/causeway-crush">Play Causeway Crush 3D</a>
    </td>
  </tr>
</table>

### Find a game to remix

Browse **300+ game references** from OpenGame and independent projects in the [Mixel Remix library](https://mixel.games/remix). Filter by genre or origin, follow the upstream link, and try games with a play link. Check the entry's license and asset notes before reusing code or art. When the license is unverified, use the entry as a design reference. Use [Remix starters](https://mixel.games/create/remix?collection=opengame) to find projects that Mixel makes available as starting points.

To remix an eligible web game locally, get its source from the upstream project, extract it to a working folder and open that folder in Studio. Take a baseline lap in **Live** before asking the agent to change a rule. This makes it easier to tell which parts of the feel survive the change.

## Quick start

### Start the Windows preview from source

Install Git and **Node.js 24.x**, then open PowerShell.

```powershell
git clone https://github.com/mixel-games/mixel-desktop.git
cd mixel-desktop
npm ci
$env:STUDIO_FIXTURE_INTERACTIVE = '1'
npm run studio:dev -- start --profile readme-demo --providers fixture --fixture app-basics
```

The demo opens an isolated workspace with sample projects and scripted model replies, so you can try the interface without a provider account. Stop it with `npm run studio:dev -- stop --profile readme-demo`.

### Make your first change with a live agent

1. Start the installed Windows preview or use a live profile from the [developer field guide](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md#run-an-owned-development-profile). On Windows x64, source builds can run `npm run deps:deepseek` to install the pinned DeepSeek Harness dependencies.
2. Open **Create** to start a game or **Open a folder…** to bring an existing project. In **Settings → Model Providers**, connect [Codex or DeepSeek Harness](#agents).
3. Choose a model in the game chat. Describe one change and what you want to preserve, review the result in **Builds**, and try it in **Live**.

> In this racing game, add a short boost when the player clears three gates in a row. Keep the steering and track layout. Tell me how to trigger the boost and check it in Live.

## How Studio works

| Part of Studio | Use it for |
| --- | --- |
| **Chat** | Describe a mechanic, attach a reference, or ask for a plan before committing to a change. |
| **Live** | Play the current web build inside the workspace and check how a change affects controls, timing, or readability. |
| **Builds** | Follow the run and review its results or build errors while the agent works. |
| **Design** | Capture decisions about rules, levels, or references alongside the project. |
| **Assets** | Inspect the project's media, including GLB models you can use in a scene. |

A good first request gives the agent one rule to change, one constraint to keep, and a test the player can perform. Ask for a plan before changes that affect several systems, such as rewriting both movement and collision.

## Agents

Open **Plugins → Skills → Studio** to search the official Mixel Skills. Preview lab25 includes eight Mixel guides and 79 specialist guides covering disciplines, engines, platforms and tooling. Codex and DeepSeek Harness receive the path to the offline router when working on your game. Project-specific instructions and skills stay in your game folder. The [developer guide](https://mixel.games/en/developers#skills) has the same library for other agents and older Studio releases.

| Agent | Connect | Use in a project |
| --- | --- | --- |
| **Mixel Agent and hosted models** | Sign in to your Mixel account. The model menu lists models available to your membership. | Select a model in the Mixel group. Questions use the conversation history. Edit requests can change the open project and draw on your Mixel credits. |
| **Codex** | Install the Codex CLI and sign in with your own account. Confirm the connection in **Settings → Model Providers**. | Select a Codex model from the game chat's model menu. |
| **DeepSeek Harness** | Add your DeepSeek API key in **Settings → Model Providers**. Live requests use your DeepSeek API balance. | Select a DeepSeek Harness model from the same menu. |

Switch models from the same game chat to hand off work on the same files. Studio keeps each agent's session and can resume it when you switch back. After switching, check the model name in the prompt bar before sending the next request.

| Permission | When to use it |
| --- | --- |
| **Read-only** | Inspect the game or discuss a change before editing. |
| **Project edits** | Let the agent change files inside the project. This is the default for new chats. |
| **Full access** | Confirm broader access separately for the selected agent when the task requires it. |

## Engines and asset tools

| Integration | What to expect in the Windows preview |
| --- | --- |
| **HTML, JavaScript, and Three.js** | Open a local web project, work on it with the selected agent, and play the web build in **Live**. |
| **Local Blender, Godot, Roblox Studio, Unity and Unreal Engine** | Open Plugins to enable the connector for the editor installed on this computer. Check the connector's setup instructions before using it in a project. |
| **Tripo and Meshy** | Generate a model in [Tripo](https://www.tripo3d.ai/) or [Meshy](https://www.meshy.ai/), export a GLB, and bring it into Studio as a project asset. The generators run as separate services. |

For a model import, put the GLB in `assets/` or `public/assets/` and inspect it in **Assets**. Then reference the file from the scene and check its scale, orientation, and lighting in **Live**.

## Publishing

- **Local iteration.** Playtest your project in **Live** first. For a standalone web build, keep the entry page and its relative asset paths together.
- **Web upload.** Use the browser upload or the CLI workflow in [Mixel for developers](https://mixel.games/developers). The workflow goes from an upload to a private playable preview, followed by a submission for public review.
- **Optional desktop Publisher.** The Windows preview includes the reviewed Publisher package. You can enable it to prepare a private candidate for an eligible web project.

## Development

This repository contains the desktop app source. Windows preview builds and their checksums are available on [GitHub Releases](https://github.com/mixel-games/mixel-desktop/releases).

| I want to… | Start here |
| --- | --- |
| Run or debug a local desktop profile | [Developer field guide](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md) |
| Understand the workspace, builds, and plugins | [Product overview](docs/agent/context.md) |
| Contribute a fix or documentation | [Contributing](CONTRIBUTING.md) |
| Report a problem | [GitHub Issues](https://github.com/mixel-games/mixel-desktop/issues) |
| Report a security issue or understand data handling | [Security](SECURITY.md) · [Desktop privacy](PRIVACY.md) |

Run `npm run typecheck` to check the application and harness, `npm test -- <test-file>` for a focused test, or `npm run verify:context` for documentation and contributor guidance checks.

## License and credits

Mixel Studio builds on [Genex Desktop v0.2.11](https://github.com/genex-games/genex-desktop/releases/tag/v0.2.11), with upstream development changes through [`3673aca`](https://github.com/genex-games/genex-desktop/commit/3673aca158db8320df26a6053d64448ee2ab7d58). Thanks to the Genex contributors for the desktop foundation. The [MIT license](LICENSE) retains the upstream copyright. See [third-party notices](THIRD-PARTY-NOTICES.md) for accompanying code, artwork, and product marks.
