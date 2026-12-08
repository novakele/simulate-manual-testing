# Simulate Manual Testing — Caido plugin

A Caido plugin that recreates Burp Suite Professional's **Manual Testing
Simulator** (Engagement tools → *Simulate manual testing*).

It takes requests already captured in your **HTTP History**, makes mutated
copies with common test payloads injected into random parameters, and sends
them to **in-scope** targets at **irregular intervals** — producing traffic
whose shape resembles a human doing manual penetration testing.

Like Burp's tool, it **does not analyse responses** and surfaces no findings.
Its purpose is to generate realistic activity: to populate logs, keep an
engagement looking active, or exercise SOC/WAF detection.

> ⚠️ **Authorized use only.** This emits attack-shaped requests. Run it only
> against systems you are explicitly authorized to test, and keep a tight
> Caido scope so traffic never leaves the target.

## How it works

- **Seeds:** pulled from HTTP History via `sdk.requests.query()`, filtered to
  the selected Caido scope with `sdk.requests.inScope()`.
- **Injection targets:** query params, body params (form + JSON), URL path, and
  common headers (`User-Agent`, `Referer`, `X-Forwarded-For`).
- **Timing:** a recursive `setTimeout` with a random delay between the min/max
  you configure (floored at 250 ms).
- **Safety rails:** per-run request cap (max 5000), seed-pool limit (max 2000),
  and an automatic stop if seeds have nothing injectable.

## Project layout

```
packages/
  shared/    # API + event + Result types shared by both ends (built with tsdown)
  backend/   # simulator engine: seed collection, mutation, timed send loop
  frontend/  # Vue + PrimeVue "Manual Sim" sidebar page
```

## Toolchain

The exact Node and pnpm versions are pinned in [`mise.toml`](./mise.toml)
(Node 24, pnpm 10.20.0). The easiest way to get a matching environment is
[mise](https://mise.jdx.dev):

```bash
# One-time: install mise, then from the repo root
mise trust        # approve this repo's mise.toml
mise install      # installs the pinned Node + pnpm
```

Once installed, `mise` puts the pinned `node` and `pnpm` on your `PATH` inside
the project (automatically if mise is activated in your shell, otherwise prefix
commands with `mise exec --`, e.g. `mise exec -- pnpm install`).

Prefer not to use mise? Any Node 22+ works; enable pnpm with
`corepack enable && corepack prepare pnpm@10.20.0 --activate`.

## Build

```bash
pnpm install
pnpm typecheck   # optional
pnpm lint        # optional
pnpm build
```

`pnpm build` produces two files in `dist/`:

- `plugin_package.zip` — the fixed name emitted by `caido-dev`; the Caido
  dev server also serves it at this path during `pnpm watch`.
- `simulate-manual-testing-<version>.zip` — a copy with a descriptive,
  versioned name (e.g. `simulate-manual-testing-0.1.1.zip`), convenient for
  sharing and for release assets.

Install either zip in Caido via **Settings → Plugins → Install from file**.

For live development:

```bash
pnpm watch       # then connect from the Caido Devtools plugin
```

## CI / releases

`.forgejo/workflows/ci.yml` runs on every push to `main` and on pull requests:
it installs, lints, typechecks, builds, and uploads `plugin_package.zip` as a
build artifact. Pushing a `v*` tag additionally attaches the versioned
`simulate-manual-testing-<version>.zip` to a Forgejo release:

```bash
git tag v0.1.1 && git push origin v0.1.1
```

## Usage

1. Proxy some in-scope traffic so HTTP History has requests to seed from.
2. Open the **Manual Sim** page in the sidebar.
3. Choose a scope, the injection targets, delay range, request cap, and
   payload list.
4. Click **Start**. Watch sent requests stream into the activity table; click
   **Stop** at any time (it also stops automatically at the cap).
