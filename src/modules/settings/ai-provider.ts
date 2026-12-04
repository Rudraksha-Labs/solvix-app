import {
  aiProviderDraft,
  keyEnding,
  type AiProviderDraft,
  type AiProviderSetting,
} from "@/lib/forms/ai-provider";
import { problemsOf } from "@/lib/forms/settings";
import type { Database } from "@/lib/db";

import {
  changeSetting,
  readSetting,
  type SettingChangeResult,
  type SettingsAdmin,
} from "./settings";

/**
 * Saving the AI Provider (ticket 30; stories 244 and 246; ADR 0006). The Admin's draft is checked;
 * a pasted key is sealed with `seal` (from the deploy values) and only its last four characters
 * are kept in plain; an empty key keeps the saved one, unless the provider changes. The value is
 * then changed like any Setting: checked again, stored, live at once and recorded.
 */

export type AiProviderChange = {
  /** As sent by the page; checked here. */
  readonly draft: unknown;
  readonly admin: SettingsAdmin;
  readonly at?: Date;
  /** Seals a key for storage; null when the server has no sealing key. */
  readonly seal: ((plain: string) => string) | null;
};

const refused = (newKey: string): SettingChangeResult => ({ ok: false, problems: { newKey } });

const NO_SEALING_KEY =
  "This server cannot store a key yet: its sealing key (SETTINGS_ENCRYPTION_KEY) is not set. Add it to the deploy values.";

/** The key to store: the new one sealed, the saved one, or the reason there is none. */
function keyFor(
  draft: AiProviderDraft,
  current: AiProviderSetting,
  seal: AiProviderChange["seal"],
): NonNullable<AiProviderSetting>["key"] | string {
  if (draft.newKey !== "") {
    if (seal === null) return NO_SEALING_KEY;
    return { sealed: seal(draft.newKey), ending: keyEnding(draft.newKey) };
  }
  if (current === null) return "Paste the API key for this provider.";
  if (current.provider !== draft.provider) return "A new provider needs its own key. Paste it.";
  return current.key;
}

export async function changeAiProvider(
  db: Database,
  change: AiProviderChange,
): Promise<SettingChangeResult> {
  const parsed = aiProviderDraft.safeParse(change.draft);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const key = keyFor(parsed.data, await readSetting(db, "aiProvider"), change.seal);
  if (typeof key === "string") return refused(key);
  const { provider, model, callsPerMinute } = parsed.data;
  return changeSetting(db, {
    key: "aiProvider",
    value: { provider, model, callsPerMinute, key },
    admin: change.admin,
    ...(change.at === undefined ? {} : { at: change.at }),
  });
}
