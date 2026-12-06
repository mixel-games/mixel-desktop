---
name: mixel-remix
description: Design, implement and compare small playable games that combine mechanics from an open-ended collection of game inspirations. Use for cross-genre ideation, Mixel Remix, Genex projects and evolving a proven prototype.
---

# Find a combination worth playing

Start with the player's intended experience, target device, first meaningful choice and the author's required sources. Accept a growing collection with no fixed design limit. A selected game can contribute an entire interaction, a constraint, or an idea to revisit. Preserve all source IDs and pinned revisions in the project record even when the first build uses a subset. Keep a straightforward single-game edit focused on the author's request.

## Read the collection

Read the project's source manifest or the Mixel reference cards. For a large collection, retrieve it in batches, group equivalent mechanisms and keep the source IDs for each group. Read the leading candidates more deeply. Use an exported selection or project checkout when a conversation only contains a summary. State what evidence you actually inspected. For each distinct mechanic write a compact observation in player language: action → state change → consequence the player can see. Capture the resource, information, timing or space that another mechanic could change. Keep required ideas separate from preferences. The engineering parent supplies only its granted files; a gameplay reference supplies rules to implement with original code and assets. Preserve applicable credits.

## Search for a strategy

Before grouping, turn each author-required rule into an observable invariant. Preserve its exact trigger, state transition and visible outcome in the chosen design. Give it a near-miss test as well as a positive one. For example, if sand must settle and a single color must connect the two edges, a visually full row with disconnected colors must stay on the board. A broad label such as “line clearing” loses that distinction.

1. Trace the decision at the heart of the intended experience. List the alternatives, what the player knows before acting, and why either choice can win. Choose the engineering starting point independently of which game supplies that decision.
2. Sketch materially different combinations. Try a shared resource loop, a changing constraint on the same action, or feedback from one system into a later decision. Consider joint effects across three or more sources. If a combination needs a third source before the decision becomes interesting, keep those three together from the beginning. For a large pool, explore a few promising clusters and recombine the strongest; expand exploration when the results all suggest the same move.
3. Compare candidates on changed decisions, legibility before commitment, value of replay and effort to build a complete encounter within the author's budget. For each finalist describe a state where option A is preferable and a changed state where B becomes preferable. Prefer the easiest-to-test candidate when the evidence ties. Explain your choice, the strongest alternative and why a playtest could overturn it. Use qualitative evidence until real player measurements exist.
4. Account for each source or grouped set as active, folded into another rule, or deferred with a reason. Run a removal test on active rules: predict a concrete move or outcome that changes when the rule is removed. If the result is redundant, merge or defer it. When an explicitly required mechanic conflicts with the scope, surface that conflict and suggest the smallest test that honors it.
5. Hand back a concise brief in the author's language: the player's verb and dilemma, the rules and their source IDs, one visible encounter, two viable strategies, and a falsifiable playtest question. If the request is to build, continue into implementation in the current authorized workspace.

### Worked example with four inspirations

Take steering at a fork, access to the top cargo crate, a timed delivery order and a tide forecast. Two candidate loops are a race to the nearest matching pier and a race to deliver before the tide turns. In the second loop, using the crane reveals a requested crate but consumes time; time spent lifting can flip the current at the fork. Show both orders, the stack and the tide clock before the decision. With time to spare, lift and sail with the current. With a change imminent, keep the top crate and take the other pier. A lift with zero time cost should eliminate the timing tradeoff. Test that prediction against the simpler nearest-pier version. An extra source offering another inventory display can wait; an author-required fifth mechanic must receive its own testable role.

## Build and test the minimum playable round

When one input triggers multiple systems, write their settlement order in one line. Replay a boundary case where changing the order would change the result. Spend fuel, settle the rescue reward, then evaluate the return trip is a different game from evaluating the trip before the reward arrives.

Build an encounter at playable-ad scale: immediate intentional input, a visible state change, one consequential decision, an ending and one-action replay. Preserve the actual project engine and target input. Make the order of information and decision readable on phone and desktop. Keep the game portable in Mixel's isolated iframe and independently openable after export. Reuse common input, win conditions and scoring for variant comparisons. Use the same starting state or random seed when comparing.

Exercise the controls or give the host's independent playtester named actions. Compare two strategies, the baseline or a rule-removed variant, and one condition where the preferred move should flip. Record outcomes, failure, restart and any untested behavior. An automated win establishes feasibility; independent players trying different tactics or replaying voluntarily test the fun hypothesis. Return the playable candidate, editable baseline, source decisions and a concrete next experiment. In Genex preserve the Mixel project identity. Publication and paid work follow the author's scope.
