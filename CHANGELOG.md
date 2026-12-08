# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2026-12-08

### Added

- Build now also emits `dist/simulate-manual-testing-<version>.zip`, a
  descriptively named copy of `plugin_package.zip` (whose name `caido-dev`
  hardcodes), via a new `zip:rename` script run at the end of `pnpm build`.
- README: a **Toolchain** section documenting the `mise`-based setup (and a
  `corepack` fallback), plus clarified build outputs.

### Changed

- CI release step now publishes the versioned
  `simulate-manual-testing-<version>.zip` instead of re-deriving the name from
  the tag, keeping the local and released asset names identical.

## [0.1.0] - 2026-12-07

### Added

- Initial release: a Caido plugin recreating Burp Suite Pro's **Manual Testing
  Simulator**. Replays mutated copies of in-scope HTTP-history requests at
  irregular intervals to mimic manual-pentest traffic; does not analyse
  responses.
- Backend engine: seeds from in-scope HTTP history (`sdk.requests.query` +
  `sdk.requests.inScope`); payload injection into query parameters, body
  parameters (urlencoded forms + JSON), URL path, and common headers
  (`User-Agent`, `Referer`, `X-Forwarded-For`); randomised `setTimeout` send
  loop.
- Safety rails: 250 ms minimum-interval floor, per-run request cap (≤ 5000),
  seed-pool limit (≤ 2000), and automatic stop when no seed is injectable.
- Frontend "Manual Sim" page (Vue + PrimeVue): scope picker, injection-target
  toggles, min/max delay, request cap, seed limit, editable payload list, and a
  live activity table. Configuration is persisted via plugin storage.
- Forgejo Actions CI (`.forgejo/workflows/ci.yml`): lint, typecheck, and build
  on push to `main` and pull requests; release-asset upload on `v*` tags.

[Unreleased]: https://git.breakme.ca/novak/caido-simulate-manual-testing/compare/v0.1.1...HEAD
[0.1.1]: https://git.breakme.ca/novak/caido-simulate-manual-testing/compare/v0.1.0...v0.1.1
[0.1.0]: https://git.breakme.ca/novak/caido-simulate-manual-testing/releases/tag/v0.1.0
