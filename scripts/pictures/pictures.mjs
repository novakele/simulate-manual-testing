/**
 * Retake Simulate Manual Testing's README pictures into docs/images/.
 *
 *   node pictures.mjs            every picture, in order
 *   node pictures.mjs main run   only these steps (install must have run once)
 *
 * Steps: install main payloads run demo
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { installPlugin, openCaido } from "./lib/caido.mjs";
import { click, mark, move, recorder, unmark } from "./lib/record.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const zip = path.join(repo, "dist/plugin_package.zip");
const out = (name) => path.join(repo, "docs/images", name);

const { context, page: p, go, testid: t } = await openCaido();
const still = async (name) => {
  await p.waitForTimeout(300);
  await p.screenshot({ path: out(`${name}.png`) });
};
const rest = async () => {
  await p.mouse.move(1430, 60);
  await p.waitForTimeout(200);
};

/** Choose the Shop scope and the usual pace, ready to run. */
async function settings() {
  await go("/simulate-manual-testing");
  await p.waitForTimeout(800);
  // A just-installed plugin registers its page only after a reload.
  if ((await t("scope").count()) === 0) {
    await p.reload();
    await p.waitForTimeout(3000);
    await go("/simulate-manual-testing");
    await p.waitForTimeout(1000);
  }
  await t("scope").selectOption({ label: "Shop" });
  await p.waitForTimeout(300);
}

const steps = {
  /** install.png, installed.png. */
  async install() {
    await go("/plugins");
    const side = p
      .locator("a,button,div")
      .filter({ hasText: /^Plugins$/ })
      .first();
    const button = p.getByRole("button", { name: "Install Package" });
    await side.scrollIntoViewIfNeeded();
    await mark(p, side, "1", "right");
    await mark(p, button, "2");
    await still("install");
    await unmark(p);
    // Install through the API: a native file chooser cannot be driven reliably
    // across Caido versions. The still above shows the button to click.
    await installPlugin(zip);
    await go("/plugins");
    await p.waitForTimeout(1500);
    await still("installed");
  },

  /** main.png: the settings panel, numbered to match the README table. */
  async main() {
    await settings();
    await rest();
    await mark(p, t("scope"), "1");
    await mark(p, p.getByText("Change", { exact: true }).first(), "2", "right");
    await mark(p, t("payloads-button"), "3");
    await mark(p, p.getByText("Pace", { exact: true }).first(), "4", "right");
    await mark(p, t("toggle"), "5");
    await still("main");
    await unmark(p);
  },

  /** payloads.png: the two payload lists open over the panel. */
  async payloads() {
    await settings();
    await t("payloads-button").click();
    await p.waitForTimeout(500);
    await rest();
    await still("payloads");
    await t("payloads-back").click();
  },

  /** run.png: a short run, so the table has rows. */
  async run() {
    await settings();
    await t("delay").fill("0.4");
    await t("delay").press("Tab");
    await t("jitter").fill("0.2");
    await t("jitter").press("Tab");
    await t("stop-count").fill("12");
    await t("stop-count").press("Tab");
    await t("toggle").click();
    await p.waitForTimeout(8000);
    await rest();
    await still("run");
    if ((await t("state").innerText()) === "Running") await t("toggle").click();
  },

  /** stop.gif: the Stop picker swapping its field for count, time and clock. */
  async stop() {
    await settings();
    await rest();
    const gif = recorder(p, out("stop.gif"));
    await gif.start();
    await gif.caption("Stop after a number of requests");
    await move(p, t("stop-mode-requests"));
    await p.waitForTimeout(1400);
    await gif.caption("…or after a while");
    await click(p, t("stop-mode-duration"));
    await p.waitForTimeout(1600);
    await gif.caption("…or at a time of day");
    await click(p, t("stop-mode-time"));
    await p.waitForTimeout(1800);
    await gif.caption("");
    await click(p, t("stop-mode-requests"));
    await p.waitForTimeout(600);
    // The Pace group only.
    await gif.stop({ width: 560, crop: { x: 196, y: 452, w: 312, h: 186 } });
  },

  /** payloads-gif: open the two lists over the panel and go back. */
  async payloadsGif() {
    await settings();
    await rest();
    const gif = recorder(p, out("payloads.gif"));
    await gif.start();
    await gif.caption("Two payload lists: open them");
    await click(p, t("payloads-button"));
    await p.waitForTimeout(1600);
    await gif.caption("Headers have their own, edit either");
    await move(p, t("header-payloads-text"));
    await p.waitForTimeout(1800);
    await gif.caption("");
    await click(p, t("payloads-back"));
    await p.waitForTimeout(700);
    // The settings column only.
    await gif.stop({ width: 540, crop: { x: 196, y: 92, w: 320, h: 664 } });
  },

  /** demo.gif: choose a scope, start, watch the list fill, stop. */
  async demo() {
    await settings();
    await t("delay").fill("0.6");
    await t("delay").press("Tab");
    await t("jitter").fill("0.2");
    await t("jitter").press("Tab");
    await t("stop-count").fill("200");
    await t("stop-count").press("Tab");
    await t("clear").click().catch(() => {});
    const gif = recorder(p, out("demo.gif"));
    await gif.start();
    await gif.caption("1. Send only to a scope you may test");
    await move(p, t("scope"));
    await p.waitForTimeout(1200);
    await gif.caption("2. Press Start");
    await click(p, t("toggle"));
    await gif.caption("3. Copies go out at an irregular pace");
    await p.waitForTimeout(4200);
    await gif.caption("4. Stop whenever you like");
    await click(p, t("toggle"));
    await p.waitForTimeout(700);
    await gif.caption("");
    // The whole plugin, from just right of Caido's sidebar (so the account
    // status icon is left out) through the footer: settings on the left, the
    // sent-requests table filling on the right, and the counter in the header.
    await gif.stop({ width: 1000, crop: { x: 196, y: 56, w: 1244, h: 712 } });
  },
};

const order = ["install", "main", "payloads", "payloadsGif", "stop", "run", "demo"];
const chosen = process.argv.slice(2).filter((name) => order.includes(name));
const run = chosen.length === 0 ? order : chosen;
// The install step installs it itself; for any other subset, make sure it is
// installed, ignoring the "already installed" refusal.
if (!run.includes("install")) {
  await installPlugin(zip).catch((e) => {
    if (!/PERMISSION_DENIED/.test(String(e))) throw e;
  });
}
for (const name of order) {
  if (!run.includes(name)) continue;
  console.log(`# ${name}`);
  await steps[name]();
}
await context.close();
