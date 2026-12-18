import type { RequestSpec } from "caido:utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { applicableTargets, headerFor, mutate } from "../src/mutate";

/** The few RequestSpec methods the mutations use. */
function spec({ query = "", path = "/", body = "" } = {}) {
  const state = { query, path, body, headers: {} as Record<string, string> };
  const fake = {
    getQuery: () => state.query,
    setQuery: (q: string) => (state.query = q),
    getPath: () => state.path,
    setPath: (p: string) => (state.path = p),
    getBody: () =>
      state.body === "" ? undefined : { toText: () => state.body },
    setBody: (b: string) => (state.body = b),
    setHeader: (name: string, value: string) => (state.headers[name] = value),
  };
  return { spec: fake as unknown as RequestSpec, state };
}
const first = () => vi.spyOn(Math, "random").mockReturnValue(0);
const last = () => vi.spyOn(Math, "random").mockReturnValue(0.999);
afterEach(() => vi.restoreAllMocks());

describe("query", () => {
  it("replaces one value, keeps the others in order, and encodes the payload", () => {
    last();
    const { spec: s, state } = spec({ query: "q=keyboard&page=1&flag" });
    expect(mutate(s, "query", "' OR '1'='1")).toBe("flag");
    expect(state.query).toBe("q=keyboard&page=1&flag='%20OR%20'1'%3D'1");
  });
  it("does nothing without a query", () => {
    const { spec: s, state } = spec();
    expect(mutate(s, "query", "x")).toBeUndefined();
    expect(state.query).toBe("");
  });
});

describe("body", () => {
  it("replaces a form value", () => {
    first();
    const { spec: s, state } = spec({ body: "user=admin&pass=x" });
    expect(mutate(s, "body", "<svg onload=alert(1)>")).toBe("user");
    expect(state.body).toBe("user=%3Csvg%20onload%3Dalert(1)%3E&pass=x");
  });
  it("replaces a JSON string or number, never an object or array", () => {
    first();
    const { spec: s, state } = spec({ body: '{"tags":["a"],"meta":{},"id":7}' });
    expect(mutate(s, "body", "{{7*7}}")).toBe("id");
    expect(JSON.parse(state.body)).toEqual({ tags: ["a"], meta: {}, id: "{{7*7}}" });
  });
  it("gives up on a JSON body without scalar values", () => {
    const { spec: s } = spec({ body: '{"a":[1],"b":null}' });
    expect(mutate(s, "body", "x")).toBeUndefined();
  });
});

describe("path and headers", () => {
  it("adds an encoded segment to the path", () => {
    expect(mutate(spec({ path: "/api/" }).spec, "path", ";id")).toBe("path");
    const { spec: s, state } = spec({ path: "/api/" });
    mutate(s, "path", "../etc/passwd");
    expect(state.path).toBe("/api/..%2Fetc%2Fpasswd");
  });
  it("puts an address payload in a forwarding header", () => {
    first();
    const { spec: s, state } = spec();
    expect(mutate(s, "headers", "169.254.169.254")).toBe("X-Forwarded-For");
    expect(state.headers).toEqual({ "X-Forwarded-For": "169.254.169.254" });
  });
  it("puts a path payload in a URL-override header", () => {
    first();
    const { spec: s, state } = spec();
    expect(mutate(s, "headers", "/admin")).toBe("X-Original-URL");
    expect(state.headers).toEqual({ "X-Original-URL": "/admin" });
  });
});

describe("headerFor", () => {
  it("routes by payload shape: paths to URL headers, the rest to address headers", () => {
    expect(headerFor("/admin")).toContain("X-Original-URL");
    expect(headerFor("/admin")).not.toContain("X-Forwarded-For");
    expect(headerFor("127.0.0.1")).toContain("X-Forwarded-For");
    expect(headerFor("127.0.0.1")).not.toContain("X-Original-URL");
  });
});

describe("applicableTargets", () => {
  const all = ["query", "body", "path", "headers"] as const;
  it("offers only what the request can carry", () => {
    expect(applicableTargets(spec().spec, [...all])).toEqual(["path", "headers"]);
    expect(applicableTargets(spec({ query: "a=1", body: '{"x":"y"}' }).spec, [...all])).toEqual([...all]);
    expect(applicableTargets(spec({ body: "plain text" }).spec, ["body"])).toEqual([]);
    expect(applicableTargets(spec({ body: "[1,2]" }).spec, ["body"])).toEqual([]);
  });
  it("keeps to the targets the user chose", () => {
    expect(applicableTargets(spec({ query: "a=1" }).spec, ["headers"])).toEqual(["headers"]);
  });
});
