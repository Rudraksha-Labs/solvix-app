import { AI_PROVIDER_WORDS, type AiProviderSetting } from "@/lib/forms/ai-provider";

import type { ChangeLine } from "./describe";

/**
 * The AI Provider's change in words for the history (ticket 30): the provider, the model, calls a
 * minute, and the key only as "A key ending in WXYZ". Its value is never recorded.
 */

const NOT_SET = "Not set";

type Pair = readonly [what: string, from: string, to: string];

type Shown = { readonly provider: string; readonly model: string; readonly calls: string };

function shownOf(setting: AiProviderSetting): Shown {
  if (setting === null) return { provider: NOT_SET, model: NOT_SET, calls: NOT_SET };
  return {
    provider: AI_PROVIDER_WORDS[setting.provider],
    model: setting.model,
    calls: String(setting.callsPerMinute),
  };
}

/** The key's line: by its ending, and said to be new when replaced by one that ends the same. */
function keyPair(from: AiProviderSetting, to: AiProviderSetting): Pair | null {
  if (from?.key.sealed === to?.key.sealed) return null;
  const words = (setting: AiProviderSetting, prefix: string): string =>
    setting === null ? NOT_SET : `${prefix} ending in ${setting.key.ending}`;
  const same = from?.key.ending === to?.key.ending;
  return ["AI Provider: API key", words(from, "A key"), words(to, same ? "A new key" : "A key")];
}

export function describeAiProvider(from: AiProviderSetting, to: AiProviderSetting): ChangeLine[] {
  const [before, after] = [shownOf(from), shownOf(to)];
  const pairs: Pair[] = [
    ["AI Provider", before.provider, after.provider],
    ["AI Provider: model", before.model, after.model],
    ["AI Provider: calls a minute", before.calls, after.calls],
  ];
  const key = keyPair(from, to);
  return [...pairs.filter(([, old, now]) => old !== now), ...(key === null ? [] : [key])].map(
    ([what, old, now]) => ({ what, from: old, to: now }),
  );
}
