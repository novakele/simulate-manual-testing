import type { Request } from "caido:utils";
import type { Result, SentRecord, SimConfig, SimStatus, Stop } from "shared";
import { err, ok } from "shared";

import { applicableTargets, mutate } from "./mutate";
import type { BackendSDK } from "./types";

// Safety rails: this tool emits attack-shaped traffic, so pace and cap it.
const MIN_INTERVAL_FLOOR_MS = 250;
const MAX_REQUESTS_CEILING = 5000;
const MAX_SEED_LIMIT = 2000;
const MAX_CONSECUTIVE_SKIPS = 50;

type State = {
  running: boolean;
  timer?: Timeout;
  sent: number;
  skips: number;
  seeds: Request[];
  config?: SimConfig;
  startedAt?: number;
};

const state: State = {
  running: false,
  sent: 0,
  skips: 0,
  seeds: [],
};

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

function status(): SimStatus {
  return {
    running: state.running,
    sent: state.sent,
    seeds: state.seeds.length,
    startedAt: state.startedAt,
  };
}

/**
 * A wait of `delayMs`, moved up or down by up to `jitterMs`, so the timing
 * looks like a person working. Never shorter than the floor. Pure, so it can
 * be tested with a fixed `rnd` in [0, 1).
 */
export function nextDelay(
  delayMs: number,
  jitterMs: number,
  rnd: number,
): number {
  const spread = (rnd * 2 - 1) * Math.max(0, jitterMs);
  return Math.max(MIN_INTERVAL_FLOOR_MS, Math.round(delayMs + spread));
}

/**
 * Whether a run has reached its chosen stop condition. The request ceiling is
 * checked by the caller on top of this. Pure, for testing.
 */
export function reachedStop(
  stop: Stop,
  sent: number,
  startedAt: number,
  now: number,
): boolean {
  if (stop.mode === "requests") {
    return sent >= stop.count;
  }
  if (stop.mode === "duration") {
    return now - startedAt >= stop.ms;
  }
  return now >= stop.atMs;
}

/**
 * Seeds come from proxied traffic only (HTTP History), never from the
 * requests this plugin, Replay or Automate sent: otherwise a second run would
 * stack payloads on the first run's mutated copies.
 */
export const SEED_FILTER = 'source:"intercept"';

async function collectSeeds(
  sdk: BackendSDK,
  config: SimConfig,
): Promise<Request[]> {
  const limit = Math.min(Math.max(1, config.seedLimit), MAX_SEED_LIMIT);
  const connection = await sdk.requests
    .query()
    .filter(SEED_FILTER)
    .descending("req", "created_at")
    .first(limit)
    .execute();

  return connection.items
    .map((item) => item.request)
    .filter((req) => sdk.requests.inScope(req, [config.scopeId]));
}

/** The payload pool a target draws from: headers have their own. */
function poolFor(config: SimConfig, target: string): string[] {
  return target === "headers" ? config.headerPayloads : config.payloads;
}

function stopInternal(sdk: BackendSDK, reason: string): SimStatus {
  if (state.timer !== undefined) {
    clearTimeout(state.timer);
    state.timer = undefined;
  }
  const wasRunning = state.running;
  state.running = false;
  if (wasRunning) {
    sdk.api.send("smt:log", {
      level: "info",
      message: `Simulation stopped: ${reason}`,
    });
    sdk.api.send("smt:status", status());
  }
  return status();
}

function schedule(sdk: BackendSDK, config: SimConfig): void {
  state.timer = setTimeout(
    () => {
      void tick(sdk, config);
    },
    nextDelay(config.delayMs, config.jitterMs, Math.random()),
  );
}

async function tick(sdk: BackendSDK, config: SimConfig): Promise<void> {
  if (!state.running) {
    return;
  }

  if (state.sent >= MAX_REQUESTS_CEILING) {
    stopInternal(sdk, "reached the safety ceiling");
    return;
  }

  if (reachedStop(config.stop, state.sent, state.startedAt ?? 0, Date.now())) {
    stopInternal(sdk, "reached the stop you set");
    return;
  }

  if (state.skips >= MAX_CONSECUTIVE_SKIPS) {
    stopInternal(sdk, "no injectable or in-scope requests among the seeds");
    return;
  }

  const seed = pick(state.seeds);
  const spec = seed.toSpec();
  const targets = applicableTargets(spec, config.targets).filter(
    (target) => poolFor(config, target).length > 0,
  );
  if (targets.length === 0) {
    state.skips += 1;
    schedule(sdk, config);
    return;
  }

  const target = pick(targets);
  const payload = pick(poolFor(config, target));
  const param = mutate(spec, target, payload);
  if (param === undefined) {
    state.skips += 1;
    schedule(sdk, config);
    return;
  }

  // The scope can change during a run, and a mutated path can leave it.
  if (!sdk.requests.inScope(spec, [config.scopeId])) {
    state.skips += 1;
    schedule(sdk, config);
    return;
  }

  state.skips = 0;
  state.sent += 1;
  const record: SentRecord = {
    seq: state.sent,
    ts: Date.now(),
    method: spec.getMethod(),
    url: spec.getUrl(),
    target,
    param,
    payload,
  };

  try {
    const res = await sdk.requests.send(spec);
    record.status = res.response.getCode();
  } catch (e) {
    record.error = e instanceof Error ? e.message : String(e);
  }

  sdk.api.send("smt:sent", record);
  sdk.api.send("smt:status", status());

  if (state.running) {
    schedule(sdk, config);
  }
}

export async function start(
  sdk: BackendSDK,
  config: SimConfig,
): Promise<Result<SimStatus>> {
  if (config.targets.length === 0) {
    return err("Choose at least one thing to change.");
  }
  const needsGeneral = config.targets.some((target) => target !== "headers");
  if (needsGeneral && config.payloads.length === 0) {
    return err(
      "Add some payloads for query, body and path, or turn those off.",
    );
  }
  if (
    config.targets.includes("headers") &&
    config.headerPayloads.length === 0
  ) {
    return err("Add some header payloads, or turn Headers off.");
  }
  // Without a scope, Caido counts every host as in scope: never run without one.
  const scopes = await sdk.scope.getAll();
  if (!scopes.some((scope) => scope.id === config.scopeId)) {
    return err(
      "Choose a scope first. Create one in Caido's Scopes page if the list is empty.",
    );
  }

  // Restart cleanly if already running.
  stopInternal(sdk, "restart");

  const seeds = await collectSeeds(sdk, config);
  if (seeds.length === 0) {
    return err(
      "No in-scope requests found in HTTP history. Proxy some in-scope traffic first, or pick a scope that matches your history.",
    );
  }

  state.config = config;
  state.seeds = seeds;
  state.sent = 0;
  state.skips = 0;
  state.running = true;
  state.startedAt = Date.now();

  sdk.api.send("smt:log", {
    level: "info",
    message: `Simulation started with ${seeds.length} seed request(s).`,
  });
  sdk.api.send("smt:status", status());

  schedule(sdk, config);
  return ok(status());
}

/** Requests belong to a project: a run never carries over to another one. */
export function stopForProjectChange(sdk: BackendSDK): void {
  stopInternal(sdk, "project changed");
  state.seeds = [];
}

export function stop(sdk: BackendSDK): Result<SimStatus> {
  return ok(stopInternal(sdk, "user requested"));
}

export function getStatus(): Result<SimStatus> {
  return ok(status());
}
