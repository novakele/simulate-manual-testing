import type { SentRecord, SimStatus } from "./api";

/** Events the backend emits to the frontend via `sdk.api.send(...)`. */
export type Events = {
  "smt:sent": (record: SentRecord) => void;
  "smt:status": (status: SimStatus) => void;
  "smt:log": (line: {
    level: "info" | "warn" | "error";
    message: string;
  }) => void;
};
