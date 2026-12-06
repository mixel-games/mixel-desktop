# Third-Party Notices — Mixel Studio Desktop v2

Mixel Studio Desktop v2 (`tools/mixel-desktop/`) is licensed under the MIT License (`LICENSE`).

## Direct Runtime & Packaging Dependencies

| Component | License | Purpose |
| --- | --- | --- |
| Electron | MIT (Chromium BSD-3-Clause / Blink / V8 notices shipped by Electron) | Cross-platform desktop shell (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) |
| `fflate` | MIT | Deterministic ZIP generation for offline & channel preflight exports |
| `electron-builder` (build-time only) | MIT | Windows NSIS, macOS DMG, and Linux AppImage packaging |

## Explicit Exclusions (Spec 034)

- **No proprietary agent SDKs bundled**: `claude-agent-sdk` and closed-source native agent binaries are strictly excluded. Local CLI coding agents (`opencode`, `codex`, `claude`, `dsh`) are discovered on the user's machine and invoked with scrubbed platform tokens.
- **No duplicate browser binaries bundled**: Desktop v2 reuses the Electron runtime and Mixel Studio V2 web frontend without bundling separate Playwright Chromium archives.
