# Simulate Manual Testing

A Caido plugin that makes your proxy traffic look like someone testing by hand.

It takes requests you have already proxied, makes a copy of each with one value
changed to a common test payload, and sends the copies to a scope you choose, at
an irregular pace. It **never looks at the responses** and reports no findings:
its only job is to produce realistic-looking activity.

![Choosing a scope, pressing Start, and copies going out one by one](docs/images/demo.gif)

Use it to keep an engagement looking active, to fill logs, or to see how a SOC,
WAF or rate limiter reacts to a slow trickle of hand-shaped probes.

> **Authorized use only.** This sends real attack payloads. Run it only against
> systems you are allowed to test, and keep a tight Caido scope so the traffic
> never leaves the target.

## Install

1. Download `plugin_package.zip` from the [latest release][releases].
2. In Caido, open **Plugins** (1), then **Install Package** (2) and choose the
   file.

![The Plugins page, with the sidebar entry and the Install Package button marked](docs/images/install.png)

Caido verifies the package signature and adds **Simulate Manual Testing** to the
sidebar.

![Simulate Manual Testing installed and listed](docs/images/installed.png)

[releases]: https://github.com/novakele/simulate-manual-testing/releases/latest

## First run

1. Open Caido's **Scope** page and make a scope for the site you are testing,
   for example one that allows `shop.test`. The plugin will not run without one,
   because with no scope Caido counts every host as in scope.
2. Browse the target through Caido for a minute, so **HTTP History** has some
   requests to copy from.
3. Open **Simulate Manual Testing** from the sidebar.
4. Under **Send only to**, pick your scope.
5. Press **Start**.

Copies begin going out, one every few seconds, and appear in the **Sent
requests** list on the right. Press **Stop** whenever you like; the run also
stops on its own when it reaches the limit you set, and when you switch Caido
projects.

![A run in progress: each copy, what it changed, the payload and the status](docs/images/run.png)

## The settings

![The settings panel, with each group numbered](docs/images/main.png)

| # | Setting | What it does |
|---|---------|--------------|
| 1 | **Send only to** | The Caido scope every request must match. Required. Below it, **Copy from the last N requests** sets how far back in HTTP History to look for requests to copy. |
| 2 | **Change** | What the plugin may alter in each copy: **Query parameters**, **Body parameters** (form and JSON), **Path**, and **Headers**. Turn off the ones you do not want touched. |
| 3 | **Payloads…** | Opens the two payload lists (see below). The button shows how many are in each. |
| 4 | **Pace** | **Delay** is the base wait between requests; **Jitter** is a random amount added to or taken from it, so the timing looks human. **Stop** chooses when a run ends — see [Stopping a run](#stopping-a-run). |
| 5 | **Start / Stop** | Begins or ends a run. Start is greyed out until you choose a scope. |

Every setting is remembered between uses.

## Payloads

Each copy carries one payload, picked at random. There are two lists, because a
header is not a URL.

![Opening the two payload lists over the settings panel](docs/images/payloads.gif)

- **Query, body and path** holds the usual probes — SQL and template markers,
  XSS strings, path traversal, command injection and the like.
- **Headers** holds the values that mean something in a header: spoofed client
  addresses, cloud metadata IPs, and host or URL overrides. A value that starts
  with `/` is treated as a path and goes into a URL-override header such as
  `X-Original-URL`; anything else goes into a forwarding header such as
  `X-Forwarded-For`. A path-traversal string in `X-Forwarded-For` tests nothing,
  so the lists are kept apart.

Edit either list freely, one payload per line. **Reset to defaults** restores
both.

## Stopping a run

Under **Pace**, **Stop** has three modes:

- **Count** — stop after a number of requests.
- **Duration** — stop after a number of minutes.
- **Clock** — stop at a time of day.

![The Stop picker swapping its field for each mode](docs/images/stop.gif)

A run also stops when you press Stop, when you switch Caido projects, and at a
built-in safety ceiling of 5000 requests.

## Before you start — a checklist

- [ ] You are authorized to test the target.
- [ ] A Caido scope is set to the target's hosts, and chosen in **Send only to**.
- [ ] HTTP History holds some in-scope requests to copy from.
- [ ] The pace is slow enough for the engagement.

## Troubleshooting

**Start is greyed out.** No scope is chosen. Pick one under **Send only to**, or
create one on Caido's Scope page first.

**"No in-scope requests found in HTTP history."** The plugin copies only proxied
requests that match your scope. Browse the target through Caido first, or pick a
scope that matches what is already in your history.

**It stops quickly with "no injectable or in-scope requests."** The seeds have
nothing the chosen targets can change (for example, every one is a bare GET and
only Body is on), or the payload list for a chosen target is empty. Turn on more
targets, or widen the history it copies from.

**Nothing reaches the target.** Check that the scope matches the host, and that
Caido can route it.

## Build from source

Requires [pnpm](https://pnpm.io) 10 and Node 24 (both pinned with
[mise](https://mise.jdx.dev)).

```bash
pnpm install
pnpm build          # writes dist/plugin_package.zip
```

The same checks CI runs:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Install the resulting `dist/plugin_package.zip` through **Plugins → Install
Package**.

The README pictures are retaken by script; see
[scripts/pictures](scripts/pictures/).

## How it works, in short

- Seeds are pulled from HTTP History, limited to proxied traffic
  (`source:"intercept"`) so a run never copies the requests an earlier run sent.
- Every seed and every mutated copy is checked against the chosen scope, just
  before it is sent, so nothing leaves the scope even if the scope changes
  mid-run.
- The pace is a base delay moved up or down by the jitter, floored at 250 ms.
- Responses are never read.

## Licence

[MIT](LICENSE) © Réparation Langlois.
