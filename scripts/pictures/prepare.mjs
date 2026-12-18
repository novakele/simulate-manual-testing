/**
 * Prepare a test Caido for the pictures: route shop.test to the echo server, a
 * scope "Shop" that allows only shop.test, a handful of in-scope HTTP History
 * rows to copy from, and Simulate Manual Testing uninstalled so the install can
 * be shown. Run server.mjs first. Never use a Caido with client data.
 */
import {
  graphql,
  routeHost,
  sendThroughProxy,
  uninstallPlugin,
} from "./lib/caido.mjs";

const PORT = Number(process.env.SHOP_PORT ?? 9080);
const IP = process.env.SHOP_IP ?? "127.0.0.1";

await routeHost("shop.test", IP);
await ensureScope("Shop", ["shop.test"]);
await uninstallPlugin("simulate-manual-testing");

// In-scope History rows with different shapes, so every target has something.
const base = `http://shop.test:${PORT}`;
const agent = { "User-Agent": "Mozilla/5.0", Accept: "*/*" };
await sendThroughProxy({ url: `${base}/search?q=keyboard&page=1`, headers: agent });
await sendThroughProxy({ url: `${base}/products/42?ref=home`, headers: agent });
await sendThroughProxy({ url: `${base}/account/settings`, headers: agent });
await sendThroughProxy({
  method: "POST",
  url: `${base}/api/login`,
  headers: { ...agent, "Content-Type": "application/json" },
  body: '{"user":"alex.martin@shop.test","pass":"demo-pass"}',
});
await sendThroughProxy({
  method: "POST",
  url: `${base}/cart/add`,
  headers: { ...agent, "Content-Type": "application/x-www-form-urlencoded" },
  body: "sku=A-19&qty=1",
});

console.log(
  'Ready: scope "Shop" (shop.test), 5 HTTP History rows, plugin uninstalled',
);

/** Create the scope if one of that name is not already there. */
async function ensureScope(name, allowlist) {
  const { scopes } = await graphql("{ scopes { id name } }");
  if (scopes.some((scope) => scope.name === name)) {
    return;
  }
  await graphql(
    "mutation($i: CreateScopeInput!) { createScope(input: $i) { scope { id } } }",
    { i: { name, allowlist, denylist: [] } },
  );
}
