# Mixel Studio product overview

Mixel Studio adapts Genex for local game projects. Creators describe changes, review builds and
play their game. On Windows, Codex and DeepSeek Harness can work in the same project.

## What the app contains

The sidebar's **Play** runs published games; **Create** opens games, Plugins and
Settings. Each game has one conversation on the left and a stage on the right. The stage
switches between **Live** (the playable
game), **Builds** (work and results), **Design** ([pages](../design-board.md)) and **Assets** (media).

The prompt bar chooses the model, permissions, planning, references and tools; the chat's agent
decides whether a request needs a Loop. Chat shows replies, questions, compact status and results; details expand on demand.

Studio pairs an assistant with Activity to review runs and instruction improvements. Settings owns
the games folder, appearance, provider/model setup and saved permissions. Accounts, local projects and installed harness edits
must survive application changes.

## Read the part you are changing

| Part | What it covers |
| --- | --- |
| [Workspace and games](../product/workspace.md) | Navigation, Play, library, new/open games, settings and export |
| [Chat and questions](../product/chat.md) | Messages, streaming, statuses, plans, questions and long history |
| [Builds and Live](../product/builds-live.md) | Loops, workers, progress, playback, checks and outcomes |
| [Models and context](../product/models-context.md) | Models, permissions, saved preferences, accounts and context |
| [Assets and plugins](../product/assets-plugins.md) | Media, previews, tools, plugin setup and permissions |
| [Projects and engines](../product/projects-engines.md) | Project kinds, engines, plugins on or off, ports |
| [Studio and learning](../product/studio-learning.md) | Studio chat, Activity, instruction proposals and rollback |

Product pages describe visible behavior, references mechanisms; code and tests resolve
discrepancies.

## For the developer

Fork status: [Mixel Studio desktop identity and release switches](../newgames-internal.md).

[AGENTS.md](../../AGENTS.md) owns development rules and PR policy, the
[design workflow](design.md) visual conventions, [verification](verification.md#choose-the-verification-scope)
the checks and the [field guide](../STUDIO-DEVELOPER-FIELD-GUIDE.md) running the app.
