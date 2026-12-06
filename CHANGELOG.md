# Changelog

## v2.0.0-alpha.3 (2026-12-06)

- **3D Designer-Toy Starters (Milestone A)**: Added 3 offline-playable 3D templates powered by `@mixel/avatar-3d` + `hdr-kit` + `brick-kit` + `@mixel/sdk` (`toy-canyon-sandbox`, `toy-tycoon-room`, `toy-forge-arena`) with automatic offline `vendor/mixel-toy-runtime.js` vendoring (zero CDN, zero CSP errors).
- **Live Avatar Inspector (`mixel-avatar-sync`)**: Added side-by-side Workbench debugger for testing Direction A+ free starter presets, expressions, 7-state actions, and streetwear palettes in real time with zero reload.
- **Local L2 Room Lab & Split-Screen Multiplayer**: Added zero-dependency RFC 6455 loopback WebSocket simulator (`/l2/room/:gameId/:roomId`) with 10 Hz `state_batch`, 3-second AI Toy-Neighbor bot backfill, human-replaces-bot swap, and 1-click Dual-Viewport Player 1 + Player 2 testing.

## v2.0.0-alpha.2 (2026-12-06)

- **Unified Open-Core Monorepo**: Consolidated `@mixel/studio-desktop`, `@mixel/protocol`, `@mixel/bridge-core`, `@mixel/avatar-3d`, `@mixel/sdk`, `@mixel/cli`, and `@mixel/skills` into a single MIT / Apache-2.0 open-source workspace.
- **Frameless Dark Desktop App Shell (Route B)**: Upgraded Electron shell to frameless native dark chrome (`titleBarStyle: hidden` + `titleBarOverlay`, zero default menu bar) with locally bundled React 19 App Shell (~115 MB Windows x64 NSIS installer, < 200 ms cold start).
- **Play | Create Dual Mode**: Added Genex-inspired persistent sidebar with `Play | Create` toggle, OhMyGame-inspired `Ctrl+K` command palette, local workspace manager, live `tuning.json` sliders, Git Unified Diff & conflict-safe undo, and 4-channel exports.
- **Open Core Audit Guardrails**: Automated anti-leakage verification ensuring zero paid 3D cosmetic assets, zero proprietary SDKs, zero leaked secrets, and CycloneDX 1.5 SBOM emission.
