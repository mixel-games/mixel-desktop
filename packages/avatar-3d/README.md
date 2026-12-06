# `@mixel/avatar-3d`

Modular **Direction A+ Designer Vinyl Toy 3D Avatar** renderer, 11-socket attachment rig, 7-state animation machine, `hdr-kit` (Selective HDR Bloom + Studs/SmoothPlastic/Neon materials), `brick-kit`, and GLB loader for Three.js games.

- **Optional by design**: Games on Mixel never require `@mixel/avatar-3d` to run. Opt in to display players' cross-game 3D toy avatars and earn 15% official toy affiliate commissions in Mixel's creator economy.
- **Open Core clean (MIT)**: Ships the complete open-source renderer + free starter presets; paid cosmetic catalogs and server-authoritative ownership verification stay server-side.

## Quickstart (EN)

```ts
import { createToyAvatar, recipeFromSeed } from "@mixel/avatar-3d";

const avatar = createToyAvatar(recipeFromSeed(player.id));
scene.add(avatar.root);

// In your animation loop:
avatar.setAction("run");
avatar.update(dt);
```

## 快速上手（中文）

`@mixel/avatar-3d` 是 Mixel 全平台 3D 潮玩虚拟形象的开源 Three.js 渲染底座，内置 11 大防穿模挂点、7 状态动作机、HDR 积木世界材质包（`hdr-kit` / `brick-kit`）与离线沙盒安全的 GLB 加载器（零 CSP 报错）。

- 严格遵守 **Open Core 边界**：仅包含渲染器与免费基础潮玩素体，未授权种子不会授予付费槽位；接入后可自动同步玩家在 `mixel.games/wardrobe` 穿戴的权威 3D 潮玩外观。

## クイックスタート（日本語）

`@mixel/avatar-3d` は Three.js 向けのオープンソース 3D デザイナートイ・アバターレンダラー（MIT ライセンス）です。3 行のコードでアバターの生成・7 状態アニメーション・HDR ブロック世界マテリアル（`hdr-kit` / `brick-kit`）を導入できます。
