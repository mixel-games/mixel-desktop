# Release operations

This checkout is a source preview based on Mixel Studio lab7. The tested Windows x64 installer,
the separately supplied Publisher, signing credentials and automated publishing configuration
are separately managed. See [release readiness](release-readiness.md) for the distribution scope.

## Source verification

Use Node.js 24.x and the lockfile. Run `npm ci`, `npm run typecheck`, the tests for the affected
surface, and `npm run build`. For a runnable desktop demo without provider credentials, use the
[fixture instructions](../README.md#quick-start).

## Automatic updates

Automatic application updates are disabled in this preview. About continues to identify the
current product and version.
