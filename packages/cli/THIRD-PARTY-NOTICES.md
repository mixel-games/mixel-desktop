# Third-Party Notices — `@mixel/cli`

`@mixel/cli` is licensed under the MIT License (see `LICENSE`).

This package depends on the following open-source libraries (installed as npm dependencies rather than vendored proprietary runtimes):

| Package | License | Purpose |
| --- | --- | --- |
| `@mixel/skills` | MIT AND Apache-2.0 | Verified Mixel craft skills & upstream Apache-2.0 specialty catalog |
| `@vercel/blob` | Apache-2.0 | Direct creator upload transport |
| `fflate` | MIT | Deterministic ZIP packaging & validation |
| `zod` | MIT | Schema & CLI argument validation |

No proprietary agent SDK binaries (such as `claude-agent-sdk`) are bundled into `@mixel/cli`. Local CLI adapters (`opencode`, `codex`, `claude`, `dsh`) invoke user-installed binaries via standard process I/O with scrubbed platform credentials.
