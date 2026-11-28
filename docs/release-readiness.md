# Release readiness

The [README](../README.md) describes the supported source workflows and the Windows x64 lab7
preview. [Release operations](release-operations.md) describes the separate packaging scope.

## Distribution and open source

The root [MIT license](../LICENSE) retains Genex's copyright and permission notice. Component
licenses, artwork credit and trademark use are documented in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).
The source preview includes an independent history starting with a reviewed snapshot. Local app
profiles, private Publisher inputs, installer outputs and signing automation are kept separately.

Signing, installer component notices and provider terms apply at binary distribution time. See the
[upstream release readiness](https://github.com/genex-games/genex-desktop/blob/dev/docs/release-readiness.md)
for the upstream platform and packaging boundaries.

## Hardening gates

Use the lockfile, Node.js 24, a disposable fixture profile and the
[verification scope](agent/verification.md#choose-the-verification-scope) for checks. Use the
[security reporting procedure](../SECURITY.md) for suspected credential exposure, permission
problems, and unsafe project or plugin boundaries.
