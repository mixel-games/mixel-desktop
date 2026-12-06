# Security Policy

## Reporting a Vulnerability

Please **do not** open public GitHub issues for security vulnerabilities.
Report suspected vulnerabilities privately via GitHub Security Advisories on `mixel-games/mixel-desktop` or email `security@mixel.games` with reproduction steps and affected versions.

## Security Boundaries Enforced in This Repository

1. **Electron Renderer Isolation**:
   - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `navigateOnDragDrop: false`.
   - Strict origin allowlist in `will-navigate` and `setWindowOpenHandler`.
2. **Untrusted Game Sandbox**:
   - Local playtest previews run on a dedicated loopback origin inside `<iframe sandbox="allow-scripts allow-pointer-lock allow-forms">` (never `allow-same-origin`).
3. **Local Compute Daemon (`127.0.0.1:0`)**:
   - Binds strictly to IPv4 loopback, requires a per-launch 256-bit random Bearer token verified with `crypto.timingSafeEqual`, and validates all workspace paths with `realpath` + symlink/root-drive rejection.
4. **Credential Hygiene & BYOA**:
   - Local CLI credentials never leave the user's machine; Mixel platform tokens are stripped before spawning child CLIs (`sanitizedChildEnv`) and stored via OS `safeStorage` encryption.
5. **Open Core Anti-Tamper Boundary**:
   - Paid 3D toy cosmetics, inventories, Player Platform Coins (MC), and creator payouts are enforced exclusively by Mixel's authoritative servers. Modifying or recompiling the open-source client cannot grant paid items or alter server-side balances.
