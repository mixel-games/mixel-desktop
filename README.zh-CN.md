<div align="center">

# Mixel Studio Desktop & 开源 3D 潮玩游戏底座

### **轻量开源 AI 游戏工作台（< 120 MB）— 本地 0 积分直驱顶级 Coding Agent，做 2D/3D 联机爆款、零锁定多端分发**

<p>
  <a href="./README.md">English</a> · <strong>简体中文</strong> · <a href="./README.ja.md">日本語</a>
</p>

<p>
  <a href="https://mixel.games/zh-cn"><img src="https://img.shields.io/badge/官方网站-mixel.games-d8ff3e?style=for-the-badge&labelColor=090b0f" alt="Mixel 官网" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/开源许可-MIT%20%2F%20Apache--2.0-34d399?style=for-the-badge&labelColor=090b0f" alt="License" /></a>
  <a href="https://github.com/mixel-games/mixel-desktop/releases"><img src="https://img.shields.io/badge/安装包体积-%3C120%20MB-38bdf8?style=for-the-badge&labelColor=090b0f" alt="120MB以内" /></a>
  <a href="https://mixel.games/zh-cn/developers"><img src="https://img.shields.io/badge/本机%20BYOA-0%20平台积分-a78bfa?style=for-the-badge&labelColor=090b0f" alt="0 平台积分" /></a>
  <a href="https://discord.gg/B3UbbRAKg"><img src="https://img.shields.io/badge/Discord-加入社区-5865F2?style=for-the-badge&labelColor=090b0f" alt="Discord" /></a>
</p>

**一行命令接入 Claude Code、Codex、Cursor、OpenCode 与 DeepSeek Harness（BYOA 模式恒为 0 平台积分）。**  
**自带 87 项游戏工艺技能、48+ 美术风格圣经、方向 A+ 3D 潮玩虚拟形象引擎（`@mixel/avatar-3d`）、3 秒 AI 补位轻联机实验室（`MIXEL.room`）、零重载 `tuning.json` 手感滑块与 4 渠道反锁定导出。**

[进入 Mixel 平台](https://mixel.games/zh-cn) · [桌面端主页](https://mixel.games/zh-cn/desktop) · [3D 潮玩衣柜](https://mixel.games/zh-cn/wardrobe) · [玩法拆解 Remix](https://mixel.games/zh-cn/remix) · [48+ 美术图鉴](https://mixel.games/zh-cn/atlas) · [零 SDK 免费托管](https://mixel.games/zh-cn/publish-games)

</div>

---

## 内置 3D 潮玩与本地联机实机画面（100% 离线可玩）

桌面端内置离线 MIT 3D 潮玩运行时（`vendor/mixel-toy-runtime.js`，零外链 CDN、零 CSP 报错），开箱即享 **Selective HDR Bloom 阳光积木世界**、**实时 `mixel-avatar-sync` 换装/7 状态动作调试** 与 **本地双视口分屏 L2 联机实验室**：

| 3D 潮玩积木峡谷（HDR 积木 + 实时换装） | 3D 轻联机潮玩大亨（本地 WS + 3 秒 AI 潮玩补位） | 3D 霓虹熔炉竞技台（黑曜 HDR + 震荡波连击） |
| :---: | :---: | :---: |
| ![3D 潮玩积木峡谷](./docs/screenshots/3d-toy-canyon.png) | ![3D 轻联机实验室](./docs/screenshots/3d-multiplayer-room.png) | ![3D 霓虹熔炉竞技台](./docs/screenshots/3d-forge-arena.png) |

---

## 核心优势：为什么独立开发者与 AI 创作者选择 Mixel

- **极轻无边框原生桌面体验（`~115 MB` / `< 200 ms` 冷启动）**：通体暗色无边框 Electron 壳 + 本地打包 React 19 App Shell，内置 **`游玩 | 创作`** 一体化切换与 `Ctrl+K` 全局命令面板，断网同样秒开。
- **本机 BYOA 算力零积分**：原生驱动本机 `OpenCode`、`Codex CLI`、`Claude Code`、`DSH`，凭据永不出机，不抽成、不强制绑定云端套餐；也支持在 [mixel.games/create](https://mixel.games/zh-cn/create) 按透明实时 Token 计费使用云端托管沙箱（失败无产出自动退款）。
- **Roblox 式 3D 潮玩生态 + 零强制开源组件**：3 行代码接入 [`@mixel/avatar-3d`](./packages/avatar-3d) 同步玩家 12 槽位 3D 潮玩形象；接入 [`@mixel/sdk`](./packages/sdk) 获得 10Hz `MixelRoom` 轻联机与 **3 秒 AI 潮玩邻居防鬼服补位**（桌面端内置环回 Room Lab，支持单窗双视口同屏实测）。
- **零重载调参与冲突安全 Git 撤销**：侧边拖动 `tuning.json` 滑块 0 ms 实时调整重力/移速/泛光，每轮 AI 改动自动打 Git 检查点、展开逐文件 Unified Diff，撤销时自动保护作者手改不覆盖。
- **反锁定导出 + 透明商业分成**：随时一键导出 **离线 HTML/ZIP、`itch.io`、微信小游戏预检包、TapTap H5 包**；发布到 [mixel.games](https://mixel.games/zh-cn/publish-games) 零 SDK 免费托管，商业化净收入分成高达 **游戏内购 70%–80%**、**官方 3D 潮玩带货佣金 15%**、**开源母版 Remix 版税 10%**。

---

## 一行命令把你的 AI Coding Agent 接入 Mixel

直接对 **Claude Code / Codex / Cursor / OpenCode / TRAE / WorkBuddy** 说：

```text
set up https://mixel.games/SKILL.md
```

或在终端运行：

```sh
# 安装 87 项 Mixel 游戏工艺技能与 MCP 配置
npx @mixel/cli setup

# 启动本机出站 SSE 桥接（零入站端口、0 平台积分）
npx @mixel/cli bridge --dir ./my-game
```

---

## 单仓目录结构（Open-Core Monorepo）

| 路径 | 包名 | 许可证 | 核心职责 |
| :--- | :--- | :--- | :--- |
| `apps/desktop` | `@mixel/studio-desktop` | MIT | 跨平台暗色无边框 Electron 客户端（Win x64 / macOS arm64 / Linux x64）+ 潮玩调试器 + 双视口联机实验室 |
| `packages/protocol` | `@mixel/protocol` | MIT | 零依赖开放协议：`tuning.json` v1、Unified Diff 与冲突安全撤销、4 渠道导出器、`MixelRoom` 同步协议 |
| `packages/bridge-core` | `@mixel/bridge-core` | MIT | 路径越界与符号链接守卫、Git 检查点、本地沙箱预览与本机 AI CLI 驱动层 |
| `packages/avatar-3d` | `@mixel/avatar-3d` | MIT | Three.js 方向 A+ 3D 潮玩渲染器、11 大挂点、7 状态动作机、`hdr-kit`、`brick-kit` 与 `glb-loader` |
| `packages/sdk` | `@mixel/sdk` | MIT | 可选浏览器 SDK（`MIXEL.room`、榜单、身份、Pin-to-Fix），裸包上传绝不强制接入 |
| `packages/cli` | `@mixel/cli` | MIT | `mixel bridge` / `playtest` / `validate` / `upload` 开发者命令行 |
| `packages/skills` | `@mixel/skills` | MIT AND Apache-2.0 | 8 大模块化 AI 游戏工艺与浏览器自动化验玩技能包 |
| `templates/` | — | MIT | 含标准 `tuning.json` v1 的开源可玩 HTML5 母版 |

> **Open Core 安全红线**：本仓库仅包含开源框架、免费基础潮玩素体与 MIT 母版；全部官方付费 3D 潮玩 GLB 资产、库存与穿戴权威校验（`403 COSMETIC_NOT_OWNED`）、玩家 MC 币钱包与结算账本均严格保留在服务端闭源层，确保公平与防篡改。

---

## 本地克隆、验收与打包

```sh
git clone https://github.com/mixel-games/mixel-desktop.git
cd mixel-desktop
npm install

npm run audit          # Open Core 合规与防泄漏审计
npm run typecheck      # 全工作区 TypeScript 严格检查
npm test               # 全量单测（含真实 WebSocket 联机与浏览器验玩）
npm run build:desktop  # 构建桌面壳、React 19 界面与离线 3D 潮玩运行时

# 打包原生安装包（< 150 MB）
npm run pack:win
npm run pack:mac
npm run pack:linux
```

官方入口：[Mixel 首页](https://mixel.games/zh-cn) · [发现游戏](https://mixel.games/zh-cn/discover) · [派对大厅 Arena](https://mixel.games/zh-cn/arena) · [Mixel World](https://mixel.games/zh-cn/world) · [开发者与 MCP](https://mixel.games/zh-cn/developers) · [llms.txt](https://mixel.games/llms.txt) · [安全策略](./SECURITY.md) · [贡献指南](./CONTRIBUTING.md)
