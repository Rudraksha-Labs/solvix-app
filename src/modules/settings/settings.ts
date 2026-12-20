import { desc, eq, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Database, Executor, Transaction } from "@/lib/db";
import { aiProviderSetting, type AiProviderSetting } from "@/lib/forms/ai-provider";
import { bandTablesSetting, type BandTablesSetting } from "@/lib/forms/band-tables";
import {
  premiumSetting,
  problemsOf,
  storedPremiumSetting,
  tiersSetting,
  trialSetting,
  type PremiumSetting,
  type TiersSetting,
  type TrialSetting,
} from "@/lib/forms/settings";
import { fileStorage, type FileStorage } from "@/modules/files";

import {
  describeBandTables,
  describePremium,
  describeTiers,
  describeTrial,
  type ChangeLine,
} from "./describe";
import { describeAiProvider } from "./describe-ai";
import { keepNewFiles, releaseOldFiles, type NamedFile } from "./kept-files";
import { STARTING_SETTINGS } from "./starting-values";
import { settingChanges, settings } from "./tables";

/**
 * Every Setting, read by key and changed with validation, each change recorded (stories 234 to
 * 242; ADR 0003). Nothing is cached: a change is seen by the very next read, in every process.
 */

export const SETTING_KEYS = ["tiers", "premium", "trial", "bandTables", "aiProvider"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export type SettingValues = {
  readonly tiers: TiersSetting;
  readonly premium: PremiumSetting;
  readonly trial: TrialSetting;
  readonly bandTables: BandTablesSetting;
  /** Holds the sealed API key: read only on the server, never sent to the browser. */
  readonly aiProvider: AiProviderSetting;
};

const SCHEMAS: { readonly [K in SettingKey]: z.ZodType<SettingValues[K]> } = {
  tiers: tiersSetting,
  premium: premiumSetting,
  trial: trialSetting,
  bandTables: bandTablesSetting,
  aiProvider: aiProviderSetting,
};

type Describe<K extends SettingKey> = (
  from: SettingValues[K],
  to: SettingValues[K],
  tiers: TiersSetting,
) => ChangeLine[];

const DESCRIBE: { readonly [K in SettingKey]: Describe<K> } = {
  tiers: describeTiers,
  premium: describePremium,
  trial: describeTrial,
  bandTables: describeBandTables,
  aiProvider: describeAiProvider,
};

/** How a stored value is read: as it is saved, but a Premium value from before the price line
 * reads with the starting line. */
const STORED: { readonly [K in SettingKey]: z.ZodType<SettingValues[K]> } = {
  ...SCHEMAS,
  premium: storedPremiumSetting,
};

const NO_FILES = (): NamedFile[] => [];

/** The files each Setting names: Premium's payment pictures (Payment Methods work, ticket 02). */
const FILES: { readonly [K in SettingKey]: (value: SettingValues[K]) => NamedFile[] } = {
  tiers: NO_FILES,
  premium: (value) =>
    value.paymentMethods.map((method, index) => ({
      fileId: method.pictureFileId,
      path: `paymentMethods.${String(index)}.pictureFileId`,
    })),
  trial: NO_FILES,
  bandTables: NO_FILES,
  aiProvider: NO_FILES,
};

/** A value as JSON for its column; a bare null stays JSON null, not a missing value. */
const asJson = (value: unknown): SQL => sql`${JSON.stringify(value)}::jsonb`;

/** A Setting's value now: the stored one, or its starting value before it is seeded. */
export async function readSetting<K extends SettingKey>(
  db: Executor,
  key: K,
): Promise<SettingValues[K]> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key));
  return STORED[key].parse(row === undefined ? STARTING_SETTINGS[key] : row.value);
}

/**
 * The migrate step's seeding (TRD 5.3): writes each Setting's starting value only when it has
 * none, so a later deploy never overwrites what an Admin set. Answers the keys it wrote.
 */
export async function seedSettings(
  db: Database,
  at: Date = new Date(),
): Promise<readonly SettingKey[]> {
  const rows = SETTING_KEYS.map((key) => ({
    key,
    value: asJson(STARTING_SETTINGS[key]),
    changedAt: at,
  }));
  const written = await db
    .insert(settings)
    .values(rows)
    .onConflictDoNothing()
    .returning({ key: settings.key });
  return SETTING_KEYS.filter((key) => written.some((row) => row.key === key));
}

export type SettingsAdmin = { readonly id: string; readonly name: string };

export type SettingChange<K extends SettingKey> = {
  readonly key: K;
  /** The new value as sent; checked here before anything is stored. */
  readonly value: unknown;
  readonly admin: SettingsAdmin;
  readonly at?: Date;
};

export type SettingChangeResult =
  | { readonly ok: true; readonly changes: number }
  | { readonly ok: false; readonly problems: Readonly<Record<string, string>> };

/** The value now, locked until the transaction ends so two changes never cross. */
async function lockedValue<K extends SettingKey>(
  tx: Transaction,
  key: K,
  at: Date,
): Promise<SettingValues[K]> {
  await tx
    .insert(settings)
    .values({ key, value: asJson(STARTING_SETTINGS[key]), changedAt: at })
    .onConflictDoNothing();
  const [row] = await tx.select().from(settings).where(eq(settings.key, key)).for("update");
  return STORED[key].parse(row?.value);
}

const KEY_WORDS: Readonly<Record<SettingKey, string>> = {
  tiers: "Tiers",
  premium: "Premium",
  trial: "Trial",
  bandTables: "Band tables",
  aiProvider: "AI Provider",
};

async function writeChange<K extends SettingKey>(
  tx: Transaction,
  change: SettingChange<K> & { readonly at: Date },
  value: SettingValues[K],
  lines: readonly ChangeLine[],
): Promise<void> {
  const { key, admin, at } = change;
  await tx
    .update(settings)
    .set({ value, changedAt: at, changedBy: admin.id })
    .where(eq(settings.key, key));
  await tx.insert(settingChanges).values(
    lines.map((line) => ({
      ...{ key, what: line.what, fromValue: line.from, toValue: line.to },
      ...{ adminId: admin.id, adminName: admin.name, at },
    })),
  );
  const what = `changed Settings: ${KEY_WORDS[key]}`;
  await recordAdminAction(tx, { adminId: admin.id, subject: "setting", subjectId: null, what, at });
}

type Saved = { readonly result: SettingChangeResult; readonly from: NamedFile[] };

/** Inside the change's transaction: the files checked and attached, the value and its history. */
async function saveIn<K extends SettingKey>(
  tx: Transaction,
  change: SettingChange<K> & { readonly at: Date },
  to: SettingValues[K],
): Promise<Saved> {
  const from = await lockedValue(tx, change.key, change.at);
  const files = { from: FILES[change.key](from), to: FILES[change.key](to) };
  const problems = await keepNewFiles(tx, files, change.at);
  if (problems !== null) return { result: { ok: false, problems }, from: [] };
  const lines = DESCRIBE[change.key](from, to, await readSetting(tx, "tiers"));
  if (lines.length > 0) await writeChange(tx, change, to, lines);
  return { result: { ok: true, changes: lines.length }, from: files.from };
}

/**
 * Change one Setting (story 240): refused with a reason for each wrong value (story 242);
 * otherwise stored and live at once, with a history line for each value that changed (story
 * 241). A change that changes nothing records nothing. A file the value names for the first time
 * (a payment picture) is attached with it; after the save, a file it no longer names is deleted
 * from `storage`, which is this process's file store unless a test gives its own.
 */
export async function changeSetting<K extends SettingKey>(
  db: Database,
  change: SettingChange<K>,
  storage: FileStorage | null = null,
): Promise<SettingChangeResult> {
  const parsed = SCHEMAS[change.key].safeParse(change.value);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const at = change.at ?? new Date();
  const saved = await db.transaction((tx) => saveIn(tx, { ...change, at }, parsed.data));
  if (saved.result.ok) {
    const files = { from: saved.from, to: FILES[change.key](parsed.data) };
    await releaseOldFiles(db, () => storage ?? fileStorage(), files);
  }
  return saved.result;
}

/** One line of the history (story 241). */
export type SettingHistoryLine = ChangeLine & { readonly who: string; readonly at: Date };

const HISTORY_LENGTH = 200;

/** The latest changes, newest first. */
export async function settingsHistory(
  db: Executor,
  limit: number = HISTORY_LENGTH,
): Promise<readonly SettingHistoryLine[]> {
  const rows = await db.select().from(settingChanges).orderBy(desc(settingChanges.id)).limit(limit);
  return rows.map((row) => ({
    what: row.what,
    from: row.fromValue,
    to: row.toValue,
    who: row.adminName,
    at: row.at,
  }));
}
