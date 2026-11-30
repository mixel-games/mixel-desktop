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

Signing in to Mixel also makes the models available to your membership visible in the project's
model menu. Selecting a Mixel model sends the conversation context to Mixel. Requests to edit a
project can also send relevant project files. The platform reserves credits and settles usage
against the signed-in Mixel account. Your account shows your balance and billing history.

## Web and publishing

The desktop account menu uses your Mixel session to look up membership, available credits,
and friends when the service is enabled. The optional Publisher prepares a web build for upload
and review when you request it.

## Play

Local games run in Live. Play loads the Mixel game catalog and opens eligible games inside Studio.

## Analytics and shared build metrics

The Mixel preview disables the upstream desktop analytics and build-metrics upload paths.

## Send feedback

The sidebar feedback form checks whether your Mixel account can submit a report directly.
Direct reports include your description, the current screen, app version and operating system.
The form lets you include diagnostic logs or recent chat as separate choices. When direct
submission is unavailable, Studio can open an email draft containing your description for you
to review and send to Mixel support.

See [Mixel's website privacy policy](https://mixel.games/privacy) for the website and service.
Use [Mixel support](mailto:support@auth.mixel.games) for privacy questions.
