<p align="center"><img src="src/renderer/media/mixel-mark.png" width="72" alt=""></p>
<h1 align="center">Mixel Studio</h1>
<p align="center"><strong>用 Codex 或 DeepSeek Harness 做游戏，每次改动都能在桌面里试玩。</strong></p>
<p align="center"><strong><a href="https://github.com/mixel-games/mixel-desktop/releases/download/v0.2.11-lab25/Mixel-Studio-0.2.11-lab25-Windows-x64-Setup.exe">下载 Windows x64 安装包</a></strong> · <a href="https://github.com/mixel-games/mixel-desktop/releases/tag/v0.2.11-lab25">发行说明</a> · <a href="https://github.com/mixel-games/mixel-desktop/releases/download/v0.2.11-lab25/Mixel-Studio-0.2.11-lab25-SHA256SUMS.txt">SHA-256 校验</a></p>
<p align="center"><a href="docs/media/mixel-studio-hero.jpg"><img src="docs/media/mixel-studio-hero.jpg" width="100%" alt="Mixel 机器人驾驶悬浮赛车，发光的赛道串起落日峡谷、玩具城和水墨群山。"></a></p>
<p align="center">0.2.11-lab25 · Windows 未签名预览版 · <a href="LICENSE">MIT 许可证</a></p>
<p align="center">
  <a href="#showcase">游戏展示</a> ·
  <a href="#quick-start">快速开始</a> ·
  <a href="#how-studio-works">创作流程</a> ·
  <a href="#agents">接入 Agent</a> ·
  <a href="#engines-and-asset-tools">引擎与 3D 工具</a> ·
  <a href="#publishing">发布</a> ·
  <a href="#development">开发</a>
</p>
<p align="center"><strong>简体中文</strong> · <a href="README.md">English</a> · <a href="https://mixel.games/zh-cn/create">Mixel 网页工作台</a></p>

Mixel Studio 是基于 Genex Desktop 二次开发的开源游戏工作台。打开本地 HTML 或 Three.js 工程，让 Agent 调整操作、改关卡数值或加入新素材，再到聊天旁边的「实时」面板试玩。游戏文件保存在你选择的文件夹。

**Mixel 二开的改动。** Codex 和 DeepSeek Harness 能在同一个工程里接力，Studio 为两个 Agent 各自保留会话。输入栏可以选择仅查看、工程内修改，或确认后开放完全权限。Windows 预览版从旧版升级时，沿用原来的工程和设置目录。

<a name="showcase"></a>

## 游戏展示

### Mixel 平台旗舰 Playable

点封面即可在浏览器里开玩。

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://mixel.games/zh-cn/play/gulp-city"><img src="docs/media/showcase/gulp-city.jpg" width="100%" alt="Gulp City 3D 封面，彩色积木城里的旋转黑洞。"></a><br>
      <strong>吞噬玩具城 · Gulp City 3D</strong> · 街机<br>
      拖动黑洞从小汽车和房子吞起，在倒计时结束前长到能吞掉整栋地标摩天楼。<br>
      <a href="https://mixel.games/zh-cn/play/gulp-city">试玩《吞噬玩具城》</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://mixel.games/zh-cn/play/sunskiff-drift"><img src="docs/media/showcase/sunskiff-drift.jpg" width="100%" alt="Sunskiff Drift 3D 封面，一艘发光的悬浮艇飞驰在峡谷中。"></a><br>
      <strong>浮空峡谷滑流 · Sunskiff Drift 3D</strong> · 竞速<br>
      驾驶悬浮艇在峡谷里漂移过弯，连续穿过加速环攒能量，冲刺刷纪录。<br>
      <a href="https://mixel.games/zh-cn/play/sunskiff-drift">试玩《浮空峡谷滑流》</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://mixel.games/zh-cn/play/inkwash-vigil"><img src="docs/media/showcase/inkwash-vigil.jpg" width="100%" alt="Inkwash Vigil 封面，水墨风景中的狐狸侠客。"></a><br>
      <strong>水墨守夜狐 · Inkwash Vigil</strong> · 动作肉鸽<br>
      操控狐僧在墨灵潮里走位，从升级中选能力，等怪群围上来再释放朱砂镇魂印。<br>
      <a href="https://mixel.games/zh-cn/play/inkwash-vigil">试玩《水墨守夜狐》</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://mixel.games/zh-cn/play/causeway-crush"><img src="docs/media/showcase/causeway-crush.jpg" width="100%" alt="Causeway Crush 3D 封面，一支军团正冲向石巨人。"></a><br>
      <strong>算术军团冲锋 · Causeway Crush 3D</strong> · 跑酷<br>
      在岔道里选倍率门，把小队滚成一支军团，再冲向终点的石巨人。<br>
      <a href="https://mixel.games/zh-cn/play/causeway-crush">试玩《算术军团冲锋》</a>
    </td>
  </tr>
</table>

### 从 Remix 灵感库挑一个起点

[Mixel Remix 灵感库](https://mixel.games/zh-cn/remix)收录了来自 OpenGame 和独立项目的 **300 多个游戏参考条目**。可以按玩法和来源筛选，打开条目的上游链接，有试玩链接的也可以直接开玩。复用代码或素材前，查看对应条目的许可证和素材权利说明。许可尚未核实的条目可用作玩法参考。[Remix 起始工程](https://mixel.games/zh-cn/create/remix?collection=opengame)里可以找到 Mixel 已准备好的起步项目。

想在桌面端改一个允许复用的网页游戏，可以从上游取得源码、解压到工作目录，再在 Studio 中打开。先用「实时」试玩一遍原版，然后让 Agent 只改一条规则，前后对照游戏手感。

<a name="quick-start"></a>

## 快速开始

### 在 Windows 上从源码启动演示

安装 Git 和 **Node.js 24.x**，然后打开 PowerShell。

```powershell
git clone https://github.com/mixel-games/mixel-desktop.git
cd mixel-desktop
npm ci
$env:STUDIO_FIXTURE_INTERACTIVE = '1'
npm run studio:dev -- start --profile readme-demo --providers fixture --fixture app-basics
```

演示使用隔离工作区、示例工程和预设模型回复，无需登录模型账号。体验完可运行 `npm run studio:dev -- stop --profile readme-demo`。

### 用真实 Agent 做第一次改动

1. 启动已安装的 Windows 预览版，或按[桌面开发指南](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md#run-an-owned-development-profile)从源码启动真实模型配置。Windows x64 源码版可以运行 `npm run deps:deepseek`，安装锁定版本的 DeepSeek Harness 依赖。
2. 在「创作」中新建游戏，或用「打开文件夹」导入本地工程。到「设置 → 模型提供方」[接入 Codex 或 DeepSeek Harness](#agents)。
3. 在游戏聊天里选模型，说明要改什么、保留什么。到「构建」看结果，再到「实时」亲自试玩。

> 给这个竞速游戏加一个短冲刺，连续穿过三道门就触发。保留现有转向手感和赛道布局，告诉我怎么在「实时」里复现。

<a name="how-studio-works"></a>

## 创作流程

| 工作区 | 可以做什么 |
| --- | --- |
| **聊天** | 描述玩法、附上参考图，也可以在动手前先让 Agent 出方案。 |
| **实时** | 在同一个工作区试玩当前网页构建，检查操作、节奏和提示是否符合预期。 |
| **构建** | 跟进制作进度，查看结果或定位构建错误。 |
| **设计** | 记录规则、关卡思路和参考资料。 |
| **素材** | 查看工程的媒体文件，也能预览可用于场景的 GLB 模型。 |

第一次提需求时，给 Agent 一条要改的规则、一个要保留的约束、一个你能亲手验证的动作。涉及移动和碰撞一起调整时，可以先审方案再开始。

<a name="agents"></a>

## 接入 Agent

打开**插件 → 技能 → Studio** 可搜索 Mixel 官方技能。lab25 预览版内置 8 个 Mixel 指南和 79 个覆盖开发工种、引擎、平台与工具的专项指南。Codex 与 DeepSeek Harness 在处理游戏任务时会收到本地路由文件的位置，按需读取相关内容。工程自己的规则和技能保存在游戏目录。其他 Agent 与早期桌面版本也可以通过[开发者指南](https://mixel.games/zh-cn/developers#skills)获取同一套技能。

| Agent | 连接方式 | 在工程中使用 |
| --- | --- | --- |
| **Mixel Agent 与平台模型** | 登录 Mixel 账号，模型菜单会列出当前会员可用的型号。 | 在 Mixel 分组选择模型。普通问答可续接对话，工程修改可读写当前项目，费用按 Mixel 积分结算。 |
| **Codex** | 安装 Codex CLI 并用自己的账号登录。在「设置 → 模型提供方」确认连接。 | 在游戏聊天的模型菜单中选择 Codex 模型。 |
| **DeepSeek Harness** | 在「设置 → 模型提供方」添加自己的 DeepSeek API 密钥。真实请求使用你的 DeepSeek API 余额。 | 从同一个菜单中选择 DeepSeek Harness 模型。 |

切换模型后可以在同一工程继续改动。Studio 分别保存两个 Agent 的会话，切回时可以续上。发送下一条需求前，可以先看一眼输入栏显示的模型名。

| 权限 | 适用场景 |
| --- | --- |
| **仅查看** | 读工程或讨论方案。 |
| **工程内修改** | 允许 Agent 修改工作区内的文件。新对话默认使用此模式。 |
| **完全权限** | 任务确实需要更宽的范围时，为当前 Agent 单独确认。 |

<a name="engines-and-asset-tools"></a>

## 引擎与 3D 工具

| 集成 | Windows 预览版的使用方式 |
| --- | --- |
| **HTML、JavaScript、Three.js** | 打开本地网页工程，用选定的 Agent 编辑，在「实时」中试玩网页构建。 |
| **Local Blender、Godot、Roblox Studio、Unity、Unreal Engine** | 在「插件」里启用本机所用编辑器的连接器，按照详情页完成配置后，可在工程中使用。 |
| **Tripo、Meshy** | 在 [Tripo](https://www.tripo3d.ai/) 或 [Meshy](https://www.meshy.ai/) 中生成模型，导出 GLB 后作为工程素材使用。两项工具是独立服务。 |

把 GLB 放进工程的 `assets/` 或 `public/assets/`，先在「素材」中预览，再从游戏场景引用并在「实时」里检查大小、朝向和光照。

<a name="publishing"></a>

## 发布

- **本地试玩。** 先在「实时」里验收玩法。准备独立网页版本时，把入口页和相对路径引用的素材一起打包。
- **网页上传。** 到 [Mixel 开发者中心](https://mixel.games/zh-cn/developers)了解浏览器上传和 CLI。上传后先进入私有试玩，再按需提交公开审核。
- **桌面发布插件。** Windows 预览版随附已审核的 Publisher 插件。启用后可为符合条件的网页工程准备私有候选版本。

<a name="development"></a>

## 开发

这个仓库提供桌面端源码，Windows 预览安装包和校验文件见 [GitHub Releases](https://github.com/mixel-games/mixel-desktop/releases)。

| 我想做什么 | 从这里开始 |
| --- | --- |
| 运行或调试本地开发配置 | [桌面开发指南](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md) |
| 了解工作区、构建和插件 | [产品概览](docs/agent/context.md) |
| 参与修复或完善文档 | [贡献指南](CONTRIBUTING.md) |
| 反馈问题 | [GitHub Issues](https://github.com/mixel-games/mixel-desktop/issues) |
| 报告安全问题或了解数据处理 | [安全说明](SECURITY.md) · [桌面端隐私](PRIVACY.md) |

用 `npm run typecheck` 检查应用和 Harness，用 `npm test -- <test-file>` 跑单项测试，用 `npm run verify:context` 检查项目文档与贡献约定。

## 许可证与致谢

Mixel Studio 基于 [Genex Desktop v0.2.11](https://github.com/genex-games/genex-desktop/releases/tag/v0.2.11)，并纳入截至 [`3673aca`](https://github.com/genex-games/genex-desktop/commit/3673aca158db8320df26a6053d64448ee2ab7d58) 的上游开发改动。感谢 Genex 贡献者提供桌面端基础。[MIT 许可证](LICENSE)保留了上游版权声明。随附代码、素材和产品标识的说明见[第三方声明](THIRD-PARTY-NOTICES.md)。
