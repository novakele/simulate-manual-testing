import type { Result } from "./result";

/** Where in a request a payload can be injected. */
export type Target = "query" | "body" | "path" | "headers";

/** A scope as surfaced to the frontend dropdown. */
export type ScopeInfo = {
  id: string;
  name: string;
};

/**
 * Configuration for a simulation run. Mirrors Burp's "manual testing
 * simulator": it replays mutated copies of in-scope history requests at
 * irregular intervals. It never analyses responses.
 */
export type SimConfig = {
  /** Scope ID to constrain seed requests to. `undefined` = current scope. */
  scopeId?: string;
  /** Request locations payloads may be injected into. */
  targets: Target[];
  /** Minimum delay between requests, milliseconds (floored server-side). */
  intervalMinMs: number;
  /** Maximum delay between requests, milliseconds. */
  intervalMaxMs: number;
  /** Hard cap on requests per run; the run stops when reached (ceiling applied). */
  maxRequests: number;
  /** How many recent history requests to pull as the seed pool. */
  seedLimit: number;
  /** Payload strings sent as test probes. */
  payloads: string[];
};

/** One emitted record per request the simulator sends. */
export type SentRecord = {
  seq: number;
  ts: number;
  method: string;
  url: string;
  target: Target;
  param: string;
  payload: string;
  status?: number;
  error?: string;
};

/** Live state of the simulator. */
export type SimStatus = {
  running: boolean;
  sent: number;
  seeds: number;
  startedAt?: number;
};

export type API = {
  listScopes: () => Promise<Result<ScopeInfo[]>>;
  start: (config: SimConfig) => Promise<Result<SimStatus>>;
  stop: () => Result<SimStatus>;
  getStatus: () => Result<SimStatus>;
};
