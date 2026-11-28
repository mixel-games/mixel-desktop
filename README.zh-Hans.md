<p align="center"><img src="src/renderer/media/mixel-mark.png" width="72" alt=""></p>
<h1 align="center">Mixel Studio</h1>
<p align="center"><strong>用 AI 在桌面上做游戏，边玩边改。</strong></p>
<p align="center"><a href="docs/media/mixel-studio-hero.jpg"><img src="docs/media/mixel-studio-hero.jpg" width="100%" alt="Mixel Studio 的三个游戏世界和机器人。lab7 支持 Codex、DeepSeek Harness 与 Three.js 网页工作流。Unreal Engine、Unity、Godot、Roblox 是上游连接器，Tripo 和 Meshy 是外部 3D 生成工具。"></a></p>
<p align="center">Windows x64 源码预览 · 0.2.11-lab7 · <a href="LICENSE">MIT 许可证</a></p>
<p align="center">
  <a href="#quick-start">快速开始</a> ·
  <a href="#agents">接入 Agent</a> ·
  <a href="#showcase">游戏展示</a> ·
  <a href="#engines-and-asset-tools">引擎与 3D 工具</a> ·
  <a href="#publishing">发布</a> ·
  <a href="#development">开发</a>
</p>
<p align="center"><strong>简体中文</strong> · <a href="README.md">English</a> · <a href="https://mixel.games/create">Mixel 网页工作台</a></p>

Mixel Studio 是基于 Genex Desktop 二次开发的开源游戏工作台。打开本地网页游戏，请 **Codex** 或 **DeepSeek Harness** 改一个玩法，然后在同一个工程的「实时」面板里亲手试玩。

## Mixel 二开增加了什么

- **两个 Agent 共用一个工程。** Codex 和 DeepSeek Harness 在同一套文件上工作，Studio 分别保存会话，切回时可以接着做。
- **由你决定改动范围。** 「仅查看」适合讨论，「工程内修改」允许改动工作区内的文件，「完全权限」需要为当前 Agent 单独确认。新对话默认允许工程内修改。
- **设计、制作、试玩放在一起。** 可以先审方案再动手，在「构建」里跟进进度，在「设计」里整理想法，最后到「实时」里验证改动。
- **从桌面交到 Mixel。** 可选的发布插件可以准备私有网页构建，先预览，再提交审核。

<a name="quick-start"></a>

## 快速开始

### 使用 Windows 桌面端

1. 已安装 lab7 的用户可以直接启动桌面端，也可以按下文从源码启动演示。现有 lab7 安装包是单独提供的未签名预览版。
2. 打开已有网页工程或新建游戏，到「设置 → 模型提供方」[接入 Codex 或 DeepSeek](#agents)。
3. 在游戏聊天里选模型，试着改一个小功能，再打开「实时」面板验证。

> 加一个 **R** 键重开当前关卡。保留原有操作，并告诉我怎么在「实时」里验证。

### 从源码启动免登录演示

在装有 Git 和 **Node.js 24.x** 的 Windows x64 电脑上，在本仓库目录打开 PowerShell。

```powershell
npm ci
$env:STUDIO_FIXTURE_INTERACTIVE = '1'
npm run studio:dev -- start --profile readme-demo --providers fixture --fixture app-basics
```

演示使用隔离工作区和预设的模型回复。体验完可运行 `npm run studio:dev -- stop --profile readme-demo`。接入真实模型开发时，参见[桌面开发指南](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md)。

<a name="agents"></a>

## 接入 Agent

| Agent | 在 lab7 中接入 |
| --- | --- |
| **Codex** | 安装 Codex CLI 并用自己的账号登录。「设置 → 模型提供方」显示已连接后，在游戏聊天里选一个 Codex 模型。 |
| **DeepSeek Harness** | 在「设置 → 模型提供方」添加自己的 DeepSeek API 密钥，再在同一菜单里选 DeepSeek 模型。真实请求使用你的 DeepSeek API 余额。 |

在 Windows 上覆盖升级到 lab7 后，**GPT-6.2-Sol** 和 **DeepSeek-V4.1-Flash** 在同一个工程里都返回了真实回复，沿用的是原有的 Codex 登录和 DeepSeek 配置。两个 Agent 的完全权限需要分别确认。

<a name="showcase"></a>

## 游戏展示

### Signal Garden

点亮一朵花，会改变相邻花朵的状态。DeepSeek Harness 给这款网页解谜加了 **R** 重试，Codex 补上 **U** 撤销，切回 DeepSeek Harness 后又加了通关后按 **N** 继续。每次改动都在「实时」里试玩过。

<p align="center"><img src="docs/media/signal-garden-playtest.png" width="420" alt="Signal Garden 的实际试玩画面，显示三乘三的花朵棋盘。"></p>

封面是以 Mixel 游戏为灵感绘制的概念图。可以在 [Mixel 网页工作台](https://mixel.games/create) 试玩 Gulp City、Sunskiff 等 3D 示例。

<a name="engines-and-asset-tools"></a>

## 引擎与 3D 工具

| 范围 | lab7 支持情况 |
| --- | --- |
| **Web 与 Three.js** | 可以在桌面端制作本地 HTML／JavaScript 或 Three.js 工程，用「实时」面板试玩。 |
| **Unreal Engine、Unity、Godot、Roblox Studio** | 这些连接器的源码来自 Genex Desktop。原生插件未列入 lab7 已审核的插件目录，相关工作流可查阅 [Genex Desktop](https://github.com/genex-games/genex-desktop#what-it-does)。 |
| **Tripo 与 Meshy** | 可在 [Tripo](https://www.tripo3d.ai/) 或 [Meshy](https://www.meshy.ai/) 生成模型并导出 GLB。把文件放进工程的 `assets/` 或 `public/assets/`，就能在「素材」里预览，再从游戏代码引用。两项生成服务需单独使用。 |

<a name="publishing"></a>

## 发布

lab7 可通过可选的、经审核的发布插件，为符合条件的网页游戏准备私有候选版本。发布插件单独提供。从这份源码仍可在本地制作和预览网页游戏。网页上传和 Agent 工作流见 [Mixel 开发者中心](https://mixel.games/developers)。

<a name="development"></a>

## 开发

- [桌面开发指南](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md) 涵盖开发配置、构建排查和真实模型开发。Windows x64 的源码开发环境可用 `npm run deps:deepseek` 按锁文件恢复 DeepSeek Harness 依赖。
- 运行 `npm run typecheck` 检查应用和 Harness，用 `npm test -- <test-file>` 运行针对性测试。

### 许可证与致谢

Mixel Studio 基于 [Genex Desktop v0.2.11](https://github.com/genex-games/genex-desktop/releases/tag/v0.2.11)，并纳入截至 `3673aca158db8320df26a6053d64448ee2ab7d58` 的上游开发改动。感谢 Genex 贡献者提供桌面端基础。[MIT 许可证](LICENSE)保留了上游版权声明。随附代码、素材和产品标识的条款和署名见[第三方声明](THIRD-PARTY-NOTICES.md)。

另见[参与贡献](CONTRIBUTING.md)、[安全问题报告](SECURITY.md)和[桌面数据与隐私](PRIVACY.md)。
