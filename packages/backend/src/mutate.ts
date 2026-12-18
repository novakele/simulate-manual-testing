import type { RequestSpec } from "caido:utils";
import type { Target } from "shared";

// Headers that carry a client address or origin, for spoofed IPs and hosts.
const ADDRESS_HEADERS = [
  "X-Forwarded-For",
  "X-Real-IP",
  "X-Originating-IP",
  "True-Client-IP",
  "X-Client-IP",
  "X-Forwarded-Host",
  "Forwarded",
];
// Headers that carry a URL or path, for routing and access-control overrides.
const URL_HEADERS = ["X-Original-URL", "X-Rewrite-URL", "X-Forwarded-Prefix"];

/**
 * Which header to put a payload in. A value that starts with `/` is a path, so
 * it goes in a URL-override header; anything else is treated as an address or
 * host and goes in a forwarding header. This keeps a payload in a header where
 * it means something.
 */
export function headerFor(payload: string): string[] {
  return payload.startsWith("/") ? URL_HEADERS : ADDRESS_HEADERS;
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

/** Split `a=1&b=2` into ordered [key, value] pairs, keeping shape. */
function parsePairs(raw: string): Array<[string, string]> {
  if (raw.length === 0) {
    return [];
  }
  return raw
    .split("&")
    .filter((part) => part.length > 0)
    .map((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) {
        return [part, ""] as [string, string];
      }
      return [part.slice(0, eq), part.slice(eq + 1)] as [string, string];
    });
}

function serializePairs(pairs: Array<[string, string]>): string {
  return pairs.map(([key, value]) => `${key}=${value}`).join("&");
}

/** Detect whether a seed can carry a payload in the given target. */
export function applicableTargets(
  spec: RequestSpec,
  enabled: Target[],
): Target[] {
  const bodyText = spec.getBody()?.toText() ?? "";
  const hasQuery = parsePairs(spec.getQuery()).length > 0;
  const hasBody = bodyText.length > 0 && bodyFieldKeys(bodyText).length > 0;

  return enabled.filter((target) => {
    if (target === "query") {
      return hasQuery;
    }
    if (target === "body") {
      return hasBody;
    }
    // path and headers are always injectable
    return true;
  });
}

/** Keys of a form or JSON body whose scalar value can be replaced. */
function bodyFieldKeys(text: string): string[] {
  const json = tryJson(text);
  if (json !== undefined) {
    return Object.keys(json).filter((key) => {
      const value = json[key];
      return typeof value === "string" || typeof value === "number";
    });
  }
  if (text.includes("=")) {
    return parsePairs(text).map(([key]) => key);
  }
  return [];
}

function tryJson(text: string): Record<string, unknown> | undefined {
  const trimmed = text.trimStart();
  if (!trimmed.startsWith("{")) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Inject `payload` into `spec` at `target`, mutating it in place.
 * Returns the name of the parameter/segment that was mutated, or `undefined`
 * if the target turned out not to be applicable to this seed.
 */
export function mutate(
  spec: RequestSpec,
  target: Target,
  payload: string,
): string | undefined {
  if (target === "query") {
    const pairs = parsePairs(spec.getQuery());
    if (pairs.length === 0) {
      return undefined;
    }
    const index = Math.floor(Math.random() * pairs.length);
    const key = pairs[index]![0];
    pairs[index] = [key, encodeURIComponent(payload)];
    spec.setQuery(serializePairs(pairs));
    return key;
  }

  if (target === "path") {
    const path = spec.getPath();
    const base = path.endsWith("/") ? path.slice(0, -1) : path;
    spec.setPath(`${base}/${encodeURIComponent(payload)}`);
    return "path";
  }

  if (target === "headers") {
    const name = pick(headerFor(payload));
    spec.setHeader(name, payload);
    return name;
  }

  // body
  const text = spec.getBody()?.toText() ?? "";
  const json = tryJson(text);
  if (json !== undefined) {
    const keys = Object.keys(json).filter((key) => {
      const value = json[key];
      return typeof value === "string" || typeof value === "number";
    });
    if (keys.length === 0) {
      return undefined;
    }
    const key = pick(keys);
    json[key] = payload;
    spec.setBody(JSON.stringify(json));
    return key;
  }

  const pairs = parsePairs(text);
  if (pairs.length === 0) {
    return undefined;
  }
  const index = Math.floor(Math.random() * pairs.length);
  const key = pairs[index]![0];
  pairs[index] = [key, encodeURIComponent(payload)];
  spec.setBody(serializePairs(pairs));
  return key;
}
