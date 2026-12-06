<div align="center">

# Mixel Studio Desktop & Open-Core 3D Toy Game Stack

### **The Open-Source AI Game Studio (< 120 MB) — Play, Build, Remix & Monetize 2D/3D Multiplayer Web Games**

<p>
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a> · <a href="./README.ja.md">日本語</a>
</p>

<p>
  <a href="https://mixel.games"><img src="https://img.shields.io/badge/Platform-mixel.games-d8ff3e?style=for-the-badge&labelColor=090b0f" alt="Mixel Platform" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT%20%2F%20Apache--2.0-34d399?style=for-the-badge&labelColor=090b0f" alt="License" /></a>
  <a href="https://github.com/mixel-games/mixel-desktop/releases"><img src="https://img.shields.io/badge/Installer-%3C120%20MB-38bdf8?style=for-the-badge&labelColor=090b0f" alt="Under 120 MB" /></a>
  <a href="https://mixel.games/developers"><img src="https://img.shields.io/badge/BYOA%20Agents-0%20Credits-a78bfa?style=for-the-badge&labelColor=090b0f" alt="0 Credits BYOA" /></a>
  <a href="https://discord.gg/B3UbbRAKg"><img src="https://img.shields.io/badge/Discord-Join%20Community-5865F2?style=for-the-badge&labelColor=090b0f" alt="Discord" /></a>
  <a href="https://x.com/mixelgames1"><img src="https://img.shields.io/badge/X-@mixelgames1-f3f5f8?style=for-the-badge&labelColor=090b0f" alt="X" /></a>
</p>

**Bring Claude Code, OpenAI Codex, Cursor, OpenCode, or DeepSeek Harness at 0 platform credits.**  
**Ship 60fps 2D/3D browser games with 3D Designer-Toy Avatars, 3-second AI-backfilled multiplayer rooms, live `tuning.json` game-feel sliders, 87 open craft skills, and zero-lock-in exports.**

[Launch Web Arcade & Studio](https://mixel.games) · [Download Desktop](https://mixel.games/desktop) · [3D Toy Wardrobe](https://mixel.games/wardrobe) · [Remix Mechanics](https://mixel.games/remix) · [48+ Art Style Bibles](https://mixel.games/atlas) · [Zero-SDK Hosting](https://mixel.games/publish-games)

</div>

---

## Live 3D Designer-Toy & Local Multiplayer Previews (Built Right In)

Every 3D starter template runs **100% offline** inside a hardened sandboxed iframe (`vendor/mixel-toy-runtime.js`, zero CDN, zero CSP errors) with **Selective HDR Bloom**, **Direction A+ 3D Designer-Toy Avatars**, **real-time `mixel-avatar-sync` hot-swapping**, and a **built-in loopback L2 WebSocket Room Lab**:

| 3D Toy Canyon Sandbox (`hdr-kit` + `mixel-avatar-sync`) | 3D L2 Multiplayer Tycoon (Local WS + 3s AI Toy-Neighbor Fill) | 3D Neon Forge Arena (Volcanic HDR + Shockwave Combat) |
| :---: | :---: | :---: |
| ![3D Toy Canyon Sandbox](./docs/screenshots/3d-toy-canyon.png) | ![3D L2 Multiplayer Room Lab](./docs/screenshots/3d-multiplayer-room.png) | ![3D Neon Forge Arena](./docs/screenshots/3d-forge-arena.png) |

---

## Why Builders Choose Mixel Desktop

| Capability | Mixel Studio Desktop (Open-Core) | Heavy 500MB+ Desktop Wrappers | Closed Browser AI Generators | Walled-Garden Platforms |
| :--- | :--- | :--- | :--- | :--- |
| **Installer Footprint & Cold Start** | **~115 MB NSIS / < 200 ms cold start** | 500 MB–1 GB+ bloated bundles | Browser-only (no local FS) | Proprietary client required |
| **Bring Your Own Coding Agent** | **0 Mixel credits** (`OpenCode`, `Codex`, `Claude Code`, `Cursor`, `DSH`) | Paid wrappers or locked SDKs | No local CLI / MCP | None |
| **Game-Craft Intelligence** | **87 open skills (`@mixel/skills`)** + **48+ Art Style Bibles** + **Remix mechanics** | Generic coding prompts | Single-shot demos | Manual setup |
| **3D Avatar & Multiplayer Stack** | Optional MIT **`@mixel/avatar-3d`** + **`MIXEL.room`** (3s AI bot fill + local split-screen Room Lab) | None | None | Mandatory proprietary lock-in |
| **Live Feel Tuning & Safe Undo** | Zero-reload **`tuning.json` sliders** + Git Unified Diff + **conflict-safe undo** | Manual reload / destructive revert | Overwrites entire file | Manual |
| **Zero Lock-In & Monetization** | Export **HTML/ZIP, itch.io, WeChat Mini Game, TapTap H5** anytime; publish to [mixel.games](https://mixel.games) for **70%–80% net IAP revshare**, **15% official 3D toy affiliate commission**, & **10% Remix royalty** | No player arcade / monetization | Hard to export or monetize | 25%–30% creator take-home |

---

## 1-Line Setup for Any AI Coding Agent

Tell **Claude Code, Codex, Cursor, OpenCode, Gemini CLI, TRAE, or WorkBuddy**:

```text
set up https://mixel.games/SKILL.md
```

Or bootstrap from your terminal in 5 seconds:

```sh
# Install 87 open Mixel game-craft skills + MCP config
npx @mixel/cli setup

# Connect your local folder to Mixel Studio V2 over outbound HTTPS SSE (0 inbound ports, 0 Mixel credits)
npx @mixel/cli bridge --dir ./my-game
```

---

## What's Inside This Monorepo

| Workspace Path | Package | License | What It Powers |
| :--- | :--- | :--- | :--- |
| `apps/desktop` | `@mixel/studio-desktop` | MIT | Frameless dark cross-platform Electron shell (Win x64 / macOS arm64 / Linux x64) with dual **`Play \| Create`** modes, `Ctrl+K` palette, live **Avatar Inspector**, and **Dual-Viewport Split-Screen Room Lab** |
| `packages/protocol` | `@mixel/protocol` | MIT | Zero-dependency open protocols: `tuning.json` v1, Unified Diff & conflict-safe undo, multi-channel export adapters, and `MixelRoom` L2 sync schema |
| `packages/bridge-core` | `@mixel/bridge-core` | MIT | `realpath` workspace guard, automatic Git checkpoints, loopback preview server, and unified BYOA CLI harness drivers |
| `packages/avatar-3d` | `@mixel/avatar-3d` | MIT | Three.js Direction A+ 3D Designer-Toy renderer, 11 attachment sockets, 7-state animation controller, `hdr-kit` (Selective HDR Bloom), `brick-kit`, and sandbox-safe `glb-loader` |
| `packages/sdk` | `@mixel/sdk` | MIT | Optional browser SDK (`MIXEL.room` L2 multiplayer with 3s AI bot fill, leaderboards, identity, Pin-to-Fix) — **never required to host games** |
| `packages/cli` | `@mixel/cli` | MIT | `mixel bridge`, `mixel playtest`, `mixel validate`, `mixel upload`, and skills setup CLI |
| `packages/skills` | `@mixel/skills` | MIT AND Apache-2.0 | 8 modular open game-dev & automated browser verification skill packs (87 curated rules & helpers) |
| `templates/` | — | MIT | Playable standalone HTML5 starter templates with embedded `tuning.json` v1 |

---

## Architecture: Local-First Compute + Authoritative Open Core

```mermaid
flowchart LR
    Desktop["apps/desktop (Electron + React 19 Shell)"] -->|"IPC + 256-bit Bearer 127.0.0.1"| Daemon["@mixel/bridge-core + Local Room Lab"]
    Daemon -->|"Git Checkpoints & Guarded FS"| Workspace["Your Local Game Folder"]
    Daemon -->|"BYOA (0 Credits)"| Agents["OpenCode / Codex / Claude Code / DSH"]
    Desktop -->|"Sandboxed iframe (No same-origin)"| Preview["Live Playtest + tuning.json + mixel-avatar-sync"]
    Game["Your 2D/3D Game"] -.->|"Optional MIT"| Avatar["@mixel/avatar-3d + hdr-kit"]
    Game -.->|"Optional MIT"| SDK["@mixel/sdk (MIXEL.room)"]
    Desktop -.->|"Optional Publish / Play / Wardrobe"| Cloud["mixel.games (Authoritative Cloud)"]
```

### Strict Open Core Security Boundary

- **100% Open Source (`MIT / Apache-2.0`)**: Desktop shell, local UI, embedded loopback daemon & Room Lab, `@mixel/protocol`, `@mixel/bridge-core`, `@mixel/cli`, `@mixel/sdk`, `@mixel/skills`, `@mixel/avatar-3d` renderer + free starter presets, and MIT templates.
- **Strictly Server-Authoritative (Closed Source)**: Official paid 3D toy cosmetic GLB assets & textures (All Rights Reserved), inventory & outfit ownership checks (`403 COSMETIC_NOT_OWNED`), Player Platform Coins (MC) ledger, creator T+30 cash settlement, and hosted AI token billing. Modifying open-source clients cannot bypass server entitlements.
- **Zero-SDK Playability**: Raw HTML5, Three.js, Phaser, Unity WebGL, and Godot 4 Web builds (up to 25 MiB HTML or 100 MiB ZIP, with optional `?wasm-threads=1` COOP/COEP) run directly in an isolated iframe sandbox with local-first saves.

---

## Quickstart

### Prerequisites

- **Node.js >= 22**, **npm >= 10**, and **Git**
- Optional local AI CLI on `PATH`: `opencode`, `codex`, `claude`, or `dsh`

### Clone, Audit, Test & Build

```sh
git clone https://github.com/mixel-games/mixel-desktop.git
cd mixel-desktop
npm install

# Run Open Core compliance & secret-hygiene audit
npm run audit

# Typecheck all packages & run unit + browser verification tests
npm run typecheck
npm test

# Build the desktop shell, React 19 App Shell, and offline 3D Toy Runtime
npm run build:desktop
npm run audit:desktop
```

### Package Native Installers (< 150 MB)

```sh
npm run pack:win    # Windows x64 NSIS installer (~115 MB)
npm run pack:mac    # macOS Apple Silicon DMG
npm run pack:linux  # Linux x64 AppImage
```

---

## Official Mixel Ecosystem & AI / LLM References

- **Play & Discover Flagships**: [https://mixel.games](https://mixel.games) · [Discover Catalog](https://mixel.games/discover) · [Party Arena (Multiplayer & Hold'em)](https://mixel.games/arena) · [Mixel World (3D Hub)](https://mixel.games/world)
- **Create, Remix & Customize**: [AI Game Studio](https://mixel.games/create) · [3D Toy Wardrobe (12-Slot Avatar Shop)](https://mixel.games/wardrobe) · [Remix Mechanics Library](https://mixel.games/remix) · [48+ Art Style Bibles](https://mixel.games/atlas)
- **Publish & Build with Agents**: [Zero-SDK Web Game Hosting](https://mixel.games/publish-games) · [Developers, MCP & 87 Skills](https://mixel.games/developers) · [Agent Bootstrap (`SKILL.md`)](https://mixel.games/SKILL.md) · [MCP Endpoint](https://mixel.games/mcp)
- **Machine-Readable Platform Docs (GEO / RAG)**: [llms.txt](https://mixel.games/llms.txt) · [llms-full.txt](https://mixel.games/llms-full.txt) · [Pricing & Transparent Token Billing](https://mixel.games/pricing)
- **Community**: [Discord](https://discord.gg/B3UbbRAKg) · [X (@mixelgames1)](https://x.com/mixelgames1) · [Security Policy](./SECURITY.md) · [Contributing](./CONTRIBUTING.md)
