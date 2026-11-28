# Contributing to Mixel Studio

Use Git and Node.js 24.x. The [README quick start](README.md#quick-start) gets the Windows source
preview running with a scripted model and a disposable profile. The [developer field guide](docs/STUDIO-DEVELOPER-FIELD-GUIDE.md#run-an-owned-development-profile)
covers the development tools and the [product overview](docs/agent/context.md) maps the code.

## Set up

Run `npm ci` at the repository root. Start an isolated demo profile with
`npm run studio:dev -- start --profile docs-demo --fixture app-basics`. On Windows, set
`$env:STUDIO_FIXTURE_INTERACTIVE = '1'` before starting to display its window.

## Make a change

- Follow [AGENTS.md](AGENTS.md) and the [code of conduct](CODE_OF_CONDUCT.md).
- Run `npm run typecheck` and the focused tests for the area you change. Include the commands and results in your change description.
- Use synthetic fixtures. Keep credentials, local paths, account data and personal project files out of changes and reports.
- Contribute material you have permission to share. Preserve copyright notices, document third-party material in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), and describe the origin of any copied or generated assets.

Send suspected vulnerabilities through the [private reporting instructions](SECURITY.md).
