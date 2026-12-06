# Mixel Visual v5.2 标准：防漂白高饱和积木 PBR、统一右键视角与纯 WASD 操控、Neo-Blocky 3.0 潮玩体系

制作或翻新 Mixel 3D 潮玩游戏（及含 3D 展示台/世界牌面的作品）时，统一遵守以下九条硬原则，并在目标浏览器画幅里截图逐项核对：

1. **防漂白高饱和积木 PBR 世界渲染（`@mixel/avatar-3d` 内置 `brick-kit` & `hdr-kit`）**
   - 场景积木世界统一采用 **“丝缎高饱和微倒角 ABS 积木 × 深祖母绿草地 × 可可暖褐山崖 × 24K 镀金件”** 的 Roblox 级舒适明亮视觉，所有积木颗粒必须为**纯空白微倒角光滑圆柱**，严格零 `LEGO` 或任何第三方文字商标。
   - **严禁地面泛白“漂白”**：大面积水平地面、草皮、地板与墙面禁止叠加高 `clearcoat`（反射 `RoomEnvironment` 纯白顶灯导致全屏泛白），统一复用 `@mixel/avatar-3d` 的防漂白材质工厂（`createEmeraldStudGrassMaterial` 8×8 细密深祖母绿颗粒、`createCliffDirtMaterial` 暖可可土色崖壁、`createBoutiqueFloorMaterial` 温润焦糖橡木地板、`createWoodPlankMaterial`、`createWindowFacadeMaterial`），水平面材质标定为 `MeshStandardMaterial`（`roughness: 0.50~0.68`、`envMapIntensity: 0.13~0.20`），立体装饰积木（`makeAbsBrickMaterial`）清漆收敛至 `clearcoat: 0.20~0.28`、`envMapIntensity: 0.16~0.22`。
   - **曝光与三点布光红线**：白天场景 `renderer.toneMappingExposure` 控制在 `0.80~0.84`（暗黑熔炉 `0.84~0.86`），`HemisphereLight <= 0.42`、主平行太阳光 `<= 1.26`、补光 `<= 0.26`；配合 `createMixelHdrPipeline` 内置 `uGamma` 中间调浓郁度曲线（`1.06~1.11`）与 `bloomThreshold >= 1.82`（`bloomStrength <= 0.22`），彻底消除 ACES 高光去饱和泛白。
   - **角色脚环与场景道具禁白雾**：角色脚下分段光环（`createSegmentedNeonBrickRing`）禁止使用 `AdditiveBlending + toneMapped: false` 强叠加白斑；货架/墙体/台面禁止使用纯白 `#ffffff` 或苍白粉彩，优先使用高饱和宝石色玩具配色与温润石板/砂岩中性面。
   - 水体/海洋大面积场景优先使用 1-Draw-Call **1×1 透明绿松石积木片海洋 Shader**（`createBrickOceanShaderMaterial`），配合柔和接触阴影（`createSoftContactShadow`）。

2. **Neo-Blocky 3.0 模块化潮玩角色骨架（11 挂点 + 闭口方块拳 + 反差材质）**
   - 严禁继续使用老旧红帽幼态素体或任何 C 形卡钳爪（规避 3D 立体商标风险）。统一采用 `@mixel/avatar-3d` 约 3.0 头身街头潮玩骨架 + **闭合圆角方块拳**。
   - **世界高光 vs 角色哑光材质反差**：角色面部/头部采用顺滑软胶或植绒哑光（`roughness ~0.60~0.76`），水洗卫衣/工装机能马甲采用干爽哑光织物（`roughness ~0.88~0.92` + 织物微法线），与周围高光 ABS 积木形成一眼锁定的电影主体分层。
   - 标准化 11 槽位挂点（`head` / `faceFront` / `neck` / `back` / `waist` / `handR` / `handL` / `carry` / `shoulderPet` / `trail` / `footAura`）与双层穿搭（L1 2D 经典 UV 印花卫衣 + L2 3D 立体外套/背饰），并支持游戏内一键呼出 3D 换装台（`createAvatarWardrobeModal` + 跨游戏共享存储 `loadSavedAvatarRecipe` / `saveAvatarRecipe`）。

3. **4 通道 PBR 精雕部件热插拔（离网沙箱 CSP 安全 + 网页 URL 双模式）**
   - 精雕头部/背饰资产（如 `head:wolf-cyber`、`head:frost-axolotl`、`head:shark-rook`、`head:frog-moss`、`back:galaxy-wings`）通过 `sculpted-parts.ts` 挂载：单文件离线游戏调用 `registerSculptedParts(base64Map)`，主站页面（如 `/wardrobe`）调用 `registerSculptedPartUrls(DEFAULT_PUBLIC_SCULPTED_PART_URLS)`。
   - 离网 CSP（`connect-src 'none'`）环境下，直接从 glTF 二进制块按通道解包（Albedo/Emissive 用 `SRGBColorSpace`，Normal/MetallicRoughness 用 `NoColorSpace`）并通过 `createImageBitmap(Blob)` 解码，杜绝 `fetch(blob:)` 失败与法线/粗糙度通道丢失。
   - 打包精雕 GLB 时遵循 `scripts/pack-avatar-glb.mjs` 压缩管线（Albedo 1024px Q88 + Normal/MR 512px Q92，单件控制在 ~150~320 KB）。

4. **全站 3D HiDPI 高帧率渲染管线与 60fps 性能红线（禁止 1× 模糊、禁止未合批/每帧爆内存）**
   - WebGL 渲染器设 `antialias: false`（由 `EffectComposer` 离屏 `HalfFloatType` `samples: 2` 统一抗锯齿，避免双层 MSAA 拷贝）、`renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))`（720p 视口即达 1080p 锐度同时省下 44% 像素填充率），并在初始化时调用 `setBrickKitAnisotropy(renderer.capabilities.getMaxAnisotropy())`；实时阴影默认 `1024×1024` + `THREE.PCFShadowMap`（小型杂物关闭 `castShadow`）。
   - 使用 `EffectComposer`（统一复用 `createMixelHdrPipeline`）时：主场景 RT 乘以 `dpr` 且 HiDPI 自适应 `samples: dpr > 1.25 ? 2 : 4`，`UnrealBloomPass` 必须锁定 **半 CSS 分辨率**（`bloomPass.setSize(w * 0.5, h * 0.5)` 且在 `composer.setSize` 之后重新锁定，避免 5 级模糊在 2× DPR 下暴涨 16× 像素开销），并将 ACES ToneMapping + sRGB 输出与 ColorGrade 合并为单趟全屏后处理。
   - **静态合批 + 实例化 + 材质池**：所有静态山崖、围栏、树木、广场建筑统一调用 `mergeStaticMeshes()` 合批；大批量同类可交互道具（如 50+ 路锥/汽车/树木）必须使用 `THREE.InstancedMesh` + 共享材质池，严禁在循环内为每个物件 `new MeshPhysicalMaterial`；实时场景总 Draw Calls 控制在 `<= 160` 以内。
   - **零主线程抖动红线**：被动 HUD 刷新节流至 `5–6 Hz`（排行榜等 `innerHTML` 仅在签名变化时重写）；动态悬浮文字/门牌统一通过 `updateOutlinedTextTexture()` 原地重绘既有 Canvas（禁止每秒反复 `new CanvasTexture` 上传 GPU）；`localStorage` 存档防抖至 `>= 3s` 或局末写入，严禁每次吃道具/得分同步写盘。
   - 选择性 HDR Bloom 阈值保持 `>= 1.82`（`bloomStrength <= 0.22`），仅 `toneMapped: false` 的核心发光物件触发干净辉光，避免整屏泛白。

5. **3D 场景内 UI（World-UI：木牌 / 排行榜 / 悬浮字 / 头顶名牌）高清不偏色**
   - 所有 3D 牌面、金榜、头顶名牌与悬浮提示必须用 `2×` Retina 画布（重要交互木牌 ≥ `1024px`，排行榜 ≥ `1280px`，悬浮名牌 ≥ `920×232`），启用 `SRGBColorSpace` 与最高 `16×` 各向异性过滤（`anisotropy`）。
   - 牌面材质与文字精灵一律设 `toneMapped: false`（复用 `createCrispWorldSurfaceMaterial` / `createCrispWorldSpriteMaterial` / `drawToyPopWorldPlaque`），避免 ACES 色调映射把纯白字压灰或把亮底小字压糊。
   - 亮底木牌副标题必须加高对比深色胶囊底衬与粗墨边（`#0b0e14`），门牌定位须预留安全留白并高于门柱，禁止模型穿插遮挡文字。

6. **NPC 同屏零断层 + Open Core 商业边界**
   - 禁止让粗糙光头球形人偶或老红帽克隆体与精雕主角同屏。NPC、在线邻居与顾客默认通过 `recipeFromSeed` 混编免费精雕盲盒头（霜白极简角兽、电光毒箭蛙、全息方糖、像素电视、Orb-Bot）与赛博碎发街头潮人。
   - 严格守住 Open Core 权限边界：`recipeFromSeed` 与游戏内免费预设永远不私自授予未购买的付费背饰/跟宠（`backKind: "none"`, `petKind: "none"`）；正式付费装扮权益与闭源 GLB 下载一律由服务端校验裁决。

7. **游戏 UI 与网页 UI 分离：双皮肤标准与头像统一**
   - **亮色潮玩 / 休闲 / 动作世界与主站 `/wardrobe` 潮玩衣柜**统一采用 **`Mixel Toy Pop`**（`installMixelToyPopStyles()`）：明亮蓝天与祖母绿空白积木展示台、`2.5–3.5px #0b0e14` 粗黑漫画描边、彩色稀有度色条与大尺寸实时 3D 离屏缩略图卡片、果冻立体按压按钮，并接入 `MixelUiAudio` 拟音音效。
   - **暗黑首领战 / 霓虹竞技舞台**采用 **`Mixel Obsidian Console`**，禁止在任何游戏或展示页内堆砌平淡 SaaS 网页按钮或细边框文字列表。
   - 游戏内排行榜头像、水族馆/基地皇冠名牌、商店卡片主图统一使用实时 3D 离屏头像或 Mixel 潮玩矢量头像（`renderToyPortraitDataUrl` / `renderToyPopArtDataUrl`），禁止使用低清方块脸或裸系统 Emoji 充当主视觉。

8. **PC 端统一 Roblox 级操控与宽景远距缩放规范（`@mixel/avatar-3d` `createMixelCameraController`）**
   - **默认右键旋转视角 + Roblox 比例宽景滚轮缩放**：所有 3D 游戏视口统一接入 `createMixelCameraController(container, opts)`，按住鼠标右键（`e.button === 2`）拖拽可 360° 水平旋转 + 安全限位俯仰控制相机；滚轮采用 **按当前距离指数比例缩放**（`tgtDist * exp(deltaY * 0.0014)`），最大视距放宽至 **Roblox 鸟瞰级全景范围**（广场/岛屿类 `>= 48–72m`，吞噬城 `>= 3.4×` 视距倍率，配合 `camera.far >= 360` 与远雾延后，让玩家 6–8 格滚轮即可丝滑拉远纵览全场）。
   - **全视口捕获阶段禁用网页右键菜单与侧键返回（严防功能菜单误触返回）**：`@mixel/avatar-3d` 的 `createMixelCameraController`、`installMixelToyPopStyles`、`createAvatarWardrobeModal` 以及 `@mixel/sdk`、`PlayerShell` 与 `/world` 均统一接入 `installMixelGameContextMenuGuard()`，在 `window` 捕获阶段全局拦截 `contextmenu` 及鼠标侧键前进/后退（`button === 3/4`），仅放行文本输入框（`<input>` / `<textarea>` / `contenteditable`）与 `[data-allow-contextmenu]`；确保玩家打开任意游戏内商店/背包/图鉴/换装弹窗或松开右键落在 HUD 按钮上时，绝不弹出浏览器原生右键菜单或误触发网页返回。
   - **PC 端禁用左键点击/拖拽地面移动**：桌面端移动统一使用 **WASD / 方向键**，且必须通过 `cameraRig.getMoveVector(forward, right)` 随当前相机偏航角实时对齐前进方向。鼠标左键严格保留给界面按钮与玩法交互（点击 3D 木牌、敲铁砧、开镜抛竿等）；虚拟摇杆与触控拖拽仅对 `e.pointerType === "touch"` 生效。

9. **2× HiDPI 实机同机位验片与操控回归**
   - 每次视觉、角色、操控或 UI 改动后，必须在真实浏览器（`deviceScaleFactor: 2`，含平台 iframe 沙箱）中截取默认视角、换装台与关键 3D 牌面特写并逐张读图核验：确认 0 控制台报错、画面通透饱满不漂白、左键点击/拖拽地面不触发角色位移、右键拖拽稳定转视角、WASD 正常响应、无文字穿插、无面部贴图接缝、无老红帽残留、无 1× 模糊，再合入交付。
