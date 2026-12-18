import { describe, expect, it } from "vitest";

import { nextDelay, reachedStop } from "../src/engine";

describe("nextDelay", () => {
  it("is the delay when there is no jitter", () => {
    expect(nextDelay(5000, 0, 0.5)).toBe(5000);
  });
  it("moves down at rnd 0 and up at rnd near 1", () => {
    expect(nextDelay(5000, 3000, 0)).toBe(2000);
    expect(nextDelay(5000, 3000, 1)).toBe(8000);
  });
  it("never goes below the 250 ms floor", () => {
    expect(nextDelay(300, 1000, 0)).toBe(250);
  });
});

describe("reachedStop", () => {
  it("counts requests", () => {
    const stop = { mode: "requests", count: 200 } as const;
    expect(reachedStop(stop, 199, 0, 0)).toBe(false);
    expect(reachedStop(stop, 200, 0, 0)).toBe(true);
  });
  it("measures elapsed time for a duration", () => {
    const stop = { mode: "duration", ms: 60_000 } as const;
    expect(reachedStop(stop, 5, 1000, 60_000)).toBe(false);
    expect(reachedStop(stop, 5, 1000, 61_000)).toBe(true);
  });
  it("waits for the clock for a time", () => {
    const stop = { mode: "time", atMs: 100_000 } as const;
    expect(reachedStop(stop, 5, 0, 99_999)).toBe(false);
    expect(reachedStop(stop, 5, 0, 100_000)).toBe(true);
  });
});
