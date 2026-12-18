import type { Result } from "./result";

/** Where in a request a payload can be injected. */
export type Target = "query" | "body" | "path" | "headers";

/** A scope as surfaced to the frontend dropdown. */
export type ScopeInfo = {
  id: string;
  name: string;
};

/**
 * When a run stops on its own:
 * - `requests`: after `count` requests have been sent;
 * - `duration`: after `ms` milliseconds have passed;
 * - `time`: once the clock reaches `atMs` (epoch milliseconds, resolved by the
 *   frontend from the chosen time of day).
 * A hard ceiling on total requests always applies on top of this.
 */
export type Stop =
  | { mode: "requests"; count: number }
  | { mode: "duration"; ms: number }
  | { mode: "time"; atMs: number };

/**
 * Configuration for a simulation run. It replays mutated copies of in-scope
 * history requests at irregular intervals, to look like someone testing by
 * hand. It never analyses responses.
 */
export type SimConfig = {
  /**
   * The Caido scope that every request must match. Required: with no scope,
   * Caido counts every host as in scope.
   */
  scopeId: string;
  /** Request locations payloads may be injected into. */
  targets: Target[];
  /** Base wait between two requests, milliseconds (floored server-side). */
  delayMs: number;
  /** Random amount added to or taken from the delay, milliseconds. */
  jitterMs: number;
  /** When the run stops on its own. */
  stop: Stop;
  /** How many recent history requests to pull as the seed pool. */
  seedLimit: number;
  /** Payloads for query, body and path. */
  payloads: string[];
  /**
   * Payloads for request headers. Kept apart from `payloads` because the
   * strings that make sense in a header (spoofed IPs, host and URL overrides)
   * are not the ones that make sense in a URL or body, and the other way
   * round: a path-traversal string in `X-Forwarded-For` tests nothing.
   */
  headerPayloads: string[];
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
