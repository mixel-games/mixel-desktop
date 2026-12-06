---
name: mixel-router
description: Route a Mixel game task by its engine, player-facing change and delivery target. Use for gameplay prototypes, art families, animated GLBs or Meshy characters, controls, performance, Remix and playable review.
---

# Route a playable change

Start at the game or export the author named. Identify the affected scene, its engine/version, the player's action and the target device. In a mixed repository or an editor-to-web handoff, use [engine and export identification](references/engine-and-export.md) if ownership is unclear. For a design-only question, start at the decision in the table.

Open the most specific matching row. Follow a second reference when a finding changes the problem: a torn sleeve warrants a rig check, a hitch on the first enemy spawn warrants a loading trace. Platform account or billing work goes to the platform project.

For engine APIs, genre mechanics or production tasks, choose a specialty from the [offline game-development catalog](references/gamedev-catalog.md). All 79 specialties, their tools and the [upstream dispatcher](library/router/SKILL.md) are installed with Mixel. Open the relevant engine and task files for the selected game. Paths written as `skills/<group>/…` inside the upstream dispatcher start in this router's `library/` directory.

When a specialty overlaps an official Mixel workflow, combine its engine details with the Mixel test for the observed issue. For example, use the GLB loader supported by the game's locked Three.js version, then test independently animated actors in the exported player. For hit-stop, preserve pause and the chosen game speed when the effect ends. The game-feel specialty's fixed restore-to-1 example assumes normal speed. Mixel hosting, Remix provenance and paid Studio work continue through the project's own contracts.

| Situation | Work from | First observable proof |
| --- | --- | --- |
| New loop, level or balance change | [One playable encounter and genre-specific tests](../mixel-depth/references/scenario-playtests.md) | Two choices from the same starting state lead to explainable outcomes |
| Gameplay Remix or cross-genre combination | [Remix](../mixel-remix/SKILL.md), the selected sources and the requested change | Replay the same decision with the changed rule |
| Broken export | A clean copy of the actual HTML or ZIP output | Reproduce the precise finding with `mixel check --json`, then repeat after the repair |
| Weak feedback, timing or hitstop | [Game feel](../mixel-game-feel/SKILL.md) | Compare the accepted action, impact and return to control |
| A drag sticks, a rotated phone hits the wrong tile, or an action needs keyboard access | [Input and viewport checks](../mixel-game-feel/references/input-and-viewport.md) | Cancel or resume the same gesture in the actual player |
| Several enemies, tiles or towers need one visual style | [Build an asset family from one in-game sample](references/asset-families.md) | Recognize the sample and its neighbor at normal gameplay size |
| 3D HiDPI clarity, Scheme A ABS brick materials, Neo-Blocky 3.0 modular avatars & 4-channel PBR parts, 3D signboards, or Game UI styling (Toy Pop vs Obsidian Console) | [Mixel Visual v5.0 standard](references/visual-standard.md) | Compare live 2x HiDPI viewport, Scheme A glossy blank-stud ABS bricks, Neo-Blocky 3.0 matte-cloth/4-channel PBR parts, zero-cliff NPCs and Toy Pop modals |
| Preparing a biped reference for image-to-3D, checking a Meshy white model before rigging, or diagnosing clothing pulled by a moving limb | [Reference images and rig checks for animated bipeds / 双足角色制图与绑骨检查](references/rig-ready-characters.md) | Swing one arm with the pelvis still. The hand clears the belt and the waist fastening stays with the hips |
| A GLB imports at the wrong scale, instances share a pose, or feet slide on the path | [Animated GLB scene checks](references/animated-glb.md) | Pause one actor and change the other's speed at a marked point on the path |
| Slow start, first-spawn hitch or sustained frame drops | [Measure load and frame cost](../mixel-verification/references/frame-cost.md) | Change one variable and compare the same encounter on the target device |

For sound or mute, open [Audio](../mixel-audio/SKILL.md). For an optional host feature, open [SDK](../mixel-sdk/SKILL.md). For release review, [Quality Bar](../mixel-quality-bar/SKILL.md) defines what a new player should be able to see and do; [Verification](../mixel-verification/SKILL.md) captures it from the exported build. A narrow repair can reuse the existing encounter.

Keep the engine, entry path, package layout and uncommitted sources of the selected project. Work from licensed source or the author's own assets. Preserve asset credits and the input/save behavior outside the requested change. Plain uploaded HTML plays without SDK integration. A local diagnosis uses the author's existing build tools. Creating a paid Studio job still requires the normal quote and the author's confirmation.
