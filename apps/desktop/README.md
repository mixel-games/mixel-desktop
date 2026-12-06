# Mixel Studio Desktop (`@mixel/studio-desktop`)

Ultra-thin, frameless dark cross-platform Electron desktop shell for **Mixel Studio** (Route B: local-bundled React 19 App Shell + embedded loopback local compute daemon + zero-lock-in exports).

- **Architecture**: [Spec 034 · Unified Studio Desktop & Open-Source Matrix](../../specs/034-unified-studio-desktop-bridge/spec.md) · [Spec 035 · Flagship 3D Toy Avatar & Open Core Boundary](../../specs/035-flagship-avatar-commerce/spec.md)
- **Target installer footprint**: `< 150 MB` (`~115 MB` measured on Windows x64 NSIS; `< 700 KiB` JS/UI payload)
- **Security & Open Core**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, C-07 sandboxed game preview iframes (no `allow-same-origin`), 256-bit Bearer token loopback daemon (`127.0.0.1`), OS `safeStorage` credential encryption, zero paid cosmetic GLBs or server billing secrets.

## Quickstart (EN)

```sh
npm run typecheck
npm test
npm run build
npm run audit
# Pack native installers (Windows x64 NSIS / macOS arm64 DMG / Linux AppImage)
npm run pack:win
npm run pack:mac
npm run pack:linux
```

## 快速上手（中文）

Mixel Studio Desktop 采用「双壳单核（路线 B）」架构：无边框暗色原生窗口壳直接加载本地打包的 React 19 桌面工作台（0 ms 离线秒开、内置 `游玩 | 创作` 切换、`Ctrl+K` 全局命令面板、本地 Git 检查点、零重载 `tuning.json` 手感调参、冲突安全撤销、4 渠道导出与本机 AI CLI 驱动 `OpenCode / Codex / Claude Code / DSH`），严守 Open Core 开源边界。

## クイックスタート（日本語）

Mixel Studio Desktop はローカル優先・フレームレスダーク UI のクロスプラットフォームデスクトップシェル（MIT）です。ローカル AI CLI（OpenCode / Codex / Claude Code / DSH）連携、リアルタイム `tuning.json` 調整、Git 差分・安全な取り消し、およびマルチチャネル書き出しに対応しています。
