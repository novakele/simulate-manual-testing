# Simulate Manual Testing: guide for AI agents

Caido plugin. It copies requests from HTTP History, changes one value in each
copy to a test payload, and sends the copies to a chosen scope at an irregular
pace, to look like someone testing by hand. It never reads the responses. Read
`README.md` for what users see. Shared design rules for the maintainer's plugins
live in the `caido-plugin-design` repo (`DESIGN.md`); the README and this file
are the source of truth for the code.

## Rules

- **Users are not experts.** Keep the README a step-by-step guide with current
  pictures. If you change visible text or layout, retake the images that show it.
- **Safety first.** This sends real attack payloads. The core promise is that a
  run never sends outside the chosen scope: a scope is required, and every seed
  and every mutated copy is re-checked with `sdk.requests.inScope(…, [scopeId])`
  just before it is sent. Do not weaken this. `sdk.requests.inScope` with no
  scope returns true for every host, which is why a scope is mandatory.
- **This repo is public.** No real hosts, tokens, client data or private
  addresses in code, tests or images. Use `shop.test` and made-up values.
- **Caido store policy:** no telemetry, no network calls, no self-update, no
  loading assets from the internet, no obfuscation. Nothing may suggest that
  Caido made the plugin.
- **Do not push a version tag without the maintainer's approval.** It publishes
  a release that cannot be changed.
- Independent of the maintainer's other plugins. Code taken from them (for
  example `Switch.vue`) is copied, not imported.

## Commands

Node 24 and pnpm 10.20.0 (`mise install` provides both).

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build   # same checks as CI
```

`pnpm build` writes `dist/plugin_package.zip`. The backend and frontend import
the **built** `packages/shared/dist`: run `pnpm build:shared` after changing
shared code.

## Layout

| Path | Role |
|---|---|
| `packages/shared/src/api.ts` | The backend API and the wire types: `SimConfig` (scope, targets, delay/jitter, stop, two payload lists), `Stop` (requests / duration / time), `SentRecord`, `SimStatus` |
| `packages/backend/src/engine.ts` | The run loop. `start` validates and seeds; `tick` picks a seed, target and payload, mutates, re-checks scope, sends. Pure helpers `nextDelay` and `reachedStop` are unit-tested |
| `packages/backend/src/mutate.ts` | `applicableTargets` and `mutate`: inject a payload into query, body (form + JSON), path or a header. `headerFor` routes a payload to a URL-override or a forwarding header by its shape |
| `packages/backend/src/index.ts` | Registers the API and the project-change stop |
| `packages/frontend/src/views/App.vue` | The page: settings panel (Scope, Change, Pace; Payloads opens over it), sent-requests table, footer. Settings in `sdk.storage` |
| `packages/frontend/src/components/Switch.vue` | The one switch style: buttons in a row, one chosen. Copied from BetterScreenshot |
| `packages/frontend/src/payloads.ts` | The default payload lists (general, and headers) |
| `caido.config.ts` | Plugin ID, version, author, bundling |

## How a run works

- **Seeds** come from `sdk.requests.query().filter('source:"intercept"')`, newest
  first, up to the seed limit, then filtered to the scope. The `source:"intercept"`
  filter keeps a run from copying the requests it (or Replay, or Automate) sent.
- **Each tick** picks a random seed, a random applicable target, and a random
  payload from that target's pool (headers have their own). `mutate` changes one
  value in a copy of the seed (`req.toSpec()`), then the copy is re-checked
  against the scope before `sdk.requests.send`.
- **Pace**: `nextDelay(delayMs, jitterMs, rnd)` is the delay moved up or down by
  up to the jitter, floored at 250 ms.
- **Stopping**: `reachedStop` ends the run by count, elapsed time, or clock time;
  a safety ceiling of 5000 requests and `MAX_CONSECUTIVE_SKIPS` also stop it.
  The frontend resolves the clock time to an epoch before sending the config.
- Responses are never read; `SentRecord` keeps only the status code.
- **Hidden on purpose:** the Konami code (up up down down left right left right a
  b) on the page opens a "timesheet" modal with the lifetime request count and
  run time, and an hourly-rate cost joke. `lifetimeSent`/`lifetimeMs`/`hourlyRate`
  live in `sdk.storage`. It is an easter egg, not dead code — keep it.

## Caido behaviour to know

Seen on Caido 0.60.1.

- `sdk.requests.inScope(reqOrSpec, [scopeId])` accepts a `Request` or a
  `RequestSpec`. With no scope argument, or no scope defined, it returns true for
  every host.
- `source:"intercept"` works in the backend `sdk.requests.query().filter(...)`.
- `sdk.scope.getAll()` is singular `scope`, not `scopes`.
- `sdk.events.onProjectChange` exists in the backend.
- `setBody` updates Content-Length (checked in a receiving server's log).
- Reinstalling the same version through GraphQL fails with `PERMISSION_DENIED`:
  uninstall first.

## README pictures

Retake them with `scripts/pictures/` (see its README): `prepare.mjs` fills a
test Caido with a `Shop` scope and made-up `shop.test` history, `pictures.mjs`
takes every picture or the steps you name (`install main payloads run demo`),
`pnpm check` checks Caido's limits (WebP quality falls until each image fits in
100 KiB; a GIF over 40 million pixels or a README over 2 MiB fails the build).
The two files here are plugin-specific; the engine comes from the shared
`caido-pictures` package (`git.breakme.ca/reparationlanglois/caido-pictures`),
imported by name — fix the engine there, then bump its version in
`scripts/pictures/package.json`. Use a Caido linked to an account, or the
pictures show a red Offline icon.

## Versioning

Version is `MAJOR.MINOR.PATCH` (currently `0.X.Y`). A **new feature or capability** bumps the **minor** and resets the patch (`0.1.7 → 0.2.0`); a **fix** for an existing feature bumps the **patch** (`0.2.0 → 0.2.1`).

## Release

Forgejo (`git.breakme.ca/reparationlanglois/simulate-manual-testing`) is the
source. It mirrors to GitHub (`novakele/simulate-manual-testing`), where the
Caido store reads releases. **Never commit, merge or tag on GitHub:** the mirror
overwrites it.

1. Set the same version in `caido.config.ts` and every `package.json`.
2. Add a `## [x.y.z]` section to `CHANGELOG.md`. It becomes the release notes.
3. Push `main` to Forgejo and wait for **Validate** on GitHub.
4. With approval, push the tag `x.y.z` (no `v`) to Forgejo.

GitHub's `release.yml` builds, signs with the `PRIVATE_KEY` secret and publishes
`plugin_package.zip` and its `.sig`. Releases are immutable. The plugin ID
`simulate-manual-testing` and the signing key must never change.
