# Contributing to Mixel Studio Desktop & Open-Core SDK

Thank you for helping build an open, zero-lock-in AI game development ecosystem!

## Development Workflow

1. Fork and clone `https://github.com/mixel-games/mixel-desktop.git`.
2. Install dependencies with Node.js >= 22:
   ```sh
   npm install
   ```
3. Run the verification suite before opening a PR:
   ```sh
   npm run audit
   npm run typecheck
   npm test
   npm run build:desktop
   ```

## Non-Negotiable Architecture Rules

- **Sandbox isolation**: Game preview iframes must never grant `allow-same-origin` and Electron BrowserWindows must preserve `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- **Zero forced SDK**: Uploaded and exported HTML/ZIP games must remain playable standalone without requiring `@mixel/sdk` or `@mixel/avatar-3d`.
- **Open Core boundary**: Do not commit proprietary SDKs (`claude-agent-sdk`), API keys, paid 3D cosmetic `.glb` assets, or closed-source server billing code. Every contribution must pass `npm run audit`.
- **Small footprint**: Keep `apps/desktop` thin so packaged Windows/macOS installers remain strictly under `150 MB`.
