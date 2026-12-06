---
name: mixel-quality-bar
description: Review a playable build for clarity, feedback and depth with an independent 90-second first-player test.
---

# Review the first ninety seconds

Give the opening screen a legible objective, an intentional start control and a visible response to the first meaningful input. Have an independent observer enter, play and restart the candidate. Record each tested action and leave unobserved behavior unverified.

Start from the same player URL and build as the proposed delivery. Invite someone unfamiliar with the controls, or run a separate browser observer and record that the human test is still open. Give the human only the published instructions. Timestamp their first intentional action, first understood consequence and first independent retry. The reviewer owns the observations. The builder supplies the build, target device, known issues and controls.

| Time | Observe | Evidence worth keeping |
| --- | --- | --- |
| First 15 seconds | Can the player identify the goal, actor and start control? | The initial frame, first action and time spent searching |
| 15–60 seconds | Can they tell why something happened and change their approach? | Two inputs with visibly different outcomes, plus a missed or failed input |
| 60–90 seconds | Can they finish or fail, explain one choice and try again? | Result screen, one sentence in their own words and the reset state |

Flag a blank stage, unreadable target, browser-default controls with ambiguous meaning, web/SaaS-style flat UI chrome inside a game, blurry 1x 3D signboards or ACES-washed world text, plastic-gloss characters or low-poly NPC quality cliffs beside a sculpted hero, an accepted action with no visible consequence, a fake start screen which goes nowhere, completion by repeated indiscriminate input, and an unintended silent action. For 3D visual clarity, avatar/NPC material parity and Mixel Toy Pop / Obsidian Console game UI standards, cross-check against [Mixel Visual v3.5 standard](../mixel-router/references/visual-standard.md). Test the reported failure in context. A sparse aesthetic can be deliberate; ask whether the missing distinction prevents the stated action or decision. Reduced-motion and mute settings must preserve the timing cues players rely on.

For each finding identify the build, device, action, expected observation and actual observation. Separate a measured failure from an untested route. A single screenshot, a builder's summary or source inspection cannot establish that gameplay feels responsive.
