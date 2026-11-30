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

## Contribute a Mixel skill

The complete official package is in `vendor/mixel-skills`. Edit the matching Mixel guide under `skills/mixel-*` or add a short reference and link it from the relevant guide. For a rigging issue, for example, describe what to check in the reference image and how to confirm the fix during animation. Include a reproducible example or a before-and-after comparison when possible.

From the repository root, run these commands with Node 24:

```sh
node vendor/mixel-skills/scripts/update-manifest.mjs
npm --prefix vendor/mixel-skills run check
node --test tests/conformance/mixel-craft.test.ts
```

For package tests, install its development dependencies with `npm --prefix vendor/mixel-skills install --no-package-lock` and run `npm --prefix vendor/mixel-skills test`. The browser tests use Chromium, or the browser named in `E2E_BROWSER`. Include regenerated files and test results in your pull request. Open **Plugins → Skills → Studio** in a new build to check the guide.

The imported library under `skills/mixel-router/library` preserves its upstream files and Apache-2.0 notices. Mixel-specific advice lives alongside that library. To verify the imported bytes from this Desktop checkout, run `python vendor/mixel-skills/scripts/import-gamedev.py /path/to/upstream-checkout --check`. A refresh reviews the new upstream revision, updates the importer pin, regenerates the catalog and manifest, and includes the catalog and license diff. The [package README](vendor/mixel-skills/README.md) also documents commands for the platform monorepo. The [Mixel developer guide](https://mixel.games/en/developers#skills) links to the current distribution.
