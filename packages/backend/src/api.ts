import type { Result, ScopeInfo } from "shared";
import { ok } from "shared";

import type { BackendSDK } from "./types";

export async function listScopes(
  sdk: BackendSDK,
): Promise<Result<ScopeInfo[]>> {
  const scopes = await sdk.scope.getAll();
  return ok(scopes.map((scope) => ({ id: scope.id, name: scope.name })));
}
