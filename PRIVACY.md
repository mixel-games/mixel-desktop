# Desktop data and privacy

Mixel Studio stores games in the folder you select. The desktop profile contains settings,
conversation history, logs, workspace snapshots and plugin state. Windows upgrades from the lab
builds reuse the existing `NewGames Studio` profile. Git snapshots may retain earlier file versions.

## Model providers

Codex uses the sign-in configured for the Codex CLI. DeepSeek Harness uses the DeepSeek API key
configured in Model Providers, held in the operating system's encrypted credential storage.
The selected provider receives the context required for your request. This can include prompts,
tool results, and project files or screenshots used by the agent. Provider accounts and requests
follow the provider's own terms and privacy practices.

## Web and publishing

Account, discovery, and policy links open on the [Mixel website](https://mixel.games/). The optional
Publisher uses its own sign-in and prepares a web build for upload and review when you request it.
Its package is distributed separately.

## Play

The source preview runs local games in Live and opens discovery in the browser. The upstream Genex
account and hosted workspace are disabled.

## Analytics and shared build metrics

The Mixel preview disables the upstream desktop analytics and build-metrics upload paths.

## Send feedback

The upstream feedback upload path is disabled. If you choose to contact support, review any logs
or screenshots before attaching them.

See [Mixel's website privacy policy](https://mixel.games/privacy) for the website and service.
Use [Mixel support](mailto:support@auth.mixel.games) for privacy questions.
