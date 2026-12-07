import { listScopes } from "./api";
import { getStatus, start, stop } from "./engine";
import type { BackendSDK } from "./types";

export function init(sdk: BackendSDK) {
  sdk.api.register("listScopes", listScopes);
  sdk.api.register("start", start);
  sdk.api.register("stop", stop);
  sdk.api.register("getStatus", getStatus);
}
