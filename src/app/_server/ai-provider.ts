import "server-only";

import { getEnv, serverAiProvider } from "@/lib/env";
import { sealingKey, sealSecret } from "@/lib/security";
import { languageModelFor, type ProviderDeps } from "@/modules/marking";

/**
 * The AI Provider as the server reaches it (ticket 30; ADR 0006): the real adapters, and the
 * sealing key from the deploy values. Tests replace this file; no test calls a real provider.
 */
export function providerDeps(): ProviderDeps {
  const env = getEnv();
  return {
    connect: languageModelFor,
    sealingKey: sealingKey(env.SETTINGS_ENCRYPTION_KEY),
    fromServer: serverAiProvider(env),
  };
}

/** Seals a key for storage, or null when the server has no sealing key. */
export function keySealer(): ((plain: string) => string) | null {
  const key = sealingKey(getEnv().SETTINGS_ENCRYPTION_KEY);
  return key === null ? null : (plain) => sealSecret(plain, key);
}
