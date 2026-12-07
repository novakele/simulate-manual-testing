import type { Request } from "caido:utils";
import type { Result, SentRecord, SimConfig, SimStatus } from "shared";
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

function randomDelay(config: SimConfig): number {
  const min = Math.max(MIN_INTERVAL_FLOOR_MS, config.intervalMinMs);
  const max = Math.max(min, config.intervalMaxMs);
  return Math.floor(min + Math.random() * (max - min));
}

async function collectSeeds(
  sdk: BackendSDK,
  config: SimConfig,
): Promise<Request[]> {
  const limit = Math.min(Math.max(1, config.seedLimit), MAX_SEED_LIMIT);
  const connection = await sdk.requests
    .query()
    .descending("req", "created_at")
    .first(limit)
    .execute();

  const scopes = config.scopeId !== undefined ? [config.scopeId] : undefined;
  const seeds: Request[] = [];
  for (const item of connection.items) {
    const req = item.request;
    const inScope =
      scopes !== undefined
        ? sdk.requests.inScope(req, scopes)
        : sdk.requests.inScope(req);
    if (inScope) {
      seeds.push(req);
    }
  }
  return seeds;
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
  state.timer = setTimeout(() => {
    void tick(sdk, config);
  }, randomDelay(config));
}

async function tick(sdk: BackendSDK, config: SimConfig): Promise<void> {
  if (!state.running) {
    return;
  }

  if (state.sent >= Math.min(config.maxRequests, MAX_REQUESTS_CEILING)) {
    stopInternal(sdk, "reached request cap");
    return;
  }

  if (state.skips >= MAX_CONSECUTIVE_SKIPS) {
    stopInternal(sdk, "no injectable requests among seeds");
    return;
  }

  const seed = pick(state.seeds);
  const spec = seed.toSpec();
  const targets = applicableTargets(spec, config.targets);
  if (targets.length === 0) {
    state.skips += 1;
    schedule(sdk, config);
    return;
  }

  const target = pick(targets);
  const payload = pick(config.payloads);
  const param = mutate(spec, target, payload);
  if (param === undefined) {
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
  if (config.payloads.length === 0) {
    return err("No payloads configured.");
  }
  if (config.targets.length === 0) {
    return err("No injection targets selected.");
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

export function stop(sdk: BackendSDK): Result<SimStatus> {
  return ok(stopInternal(sdk, "user requested"));
}

export function getStatus(): Result<SimStatus> {
  return ok(status());
}
