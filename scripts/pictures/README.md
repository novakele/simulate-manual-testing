# README pictures

Retakes every picture and GIF in the README from a real Caido, with made-up data
on `shop.test`. Retake them whenever visible text or layout changes.

`lib/` is copied from the `tools/readme-media` folder of the `caido-plugin-design`
repo, which explains the tools and the rules for pictures. Improve them there,
then copy them here again.

## Once

```bash
cd scripts/pictures
pnpm install --ignore-workspace
pnpm exec playwright install chromium
```

Start a test Caido with guests allowed, never one with client data. Use one
linked to a Caido account, or every picture shows a red **Offline** icon at the
bottom left:

```bash
caido-cli --listen 127.0.0.1:8080 --allow-guests --no-open --data-path "$(mktemp -d)"
```

## Every time

From `scripts/pictures`, after `pnpm build` at the root of the repo:

```bash
node server.mjs &          # answers with what it received, on 127.0.0.1:9080
node prepare.mjs           # scope "Shop", shop.test history; uninstalls the plugin
node pictures.mjs          # installs the plugin, then takes every picture
node lib/check.mjs ../../README.md
```

`node pictures.mjs main run` retakes only those steps. The steps, in order:
`install main payloads run demo`.

Settings: `CAIDO` (default `http://127.0.0.1:8080`), `CAIDO_TOKEN` if guests are
not allowed, `SHOP_IP` (where Caido sends `shop.test`, default `127.0.0.1`),
`SHOP_PORT` (default 9080), and `HOST` / `PORT` for `server.mjs`. If Caido runs
on another machine, start the server with `HOST=0.0.0.0` and set `SHOP_IP` to
this machine's address.
