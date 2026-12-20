/**
 * The Settings module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Every Setting, its validation and its history (ADR 0003).
 *
 * Interface, in words: Read a typed Setting; change it (who), refused with a reason when it makes
 * no sense; the history of changes; seed the starting values once. Built so far (ticket 10): the
 * Tiers (names, prices, descriptions, Monthly Allowances, what a Module Mock Result includes),
 * Premium (payment instructions, the default Premium Period) and the Trial. Ticket 23: the band
 * tables for Reading and Listening. Ticket 30: the AI Provider, its key sealed before it is stored
 * (`changeAiProvider`); its stored value is read only on the server. Payment Methods work: the
 * price line and the Payment Methods in Premium, their payment pictures kept as Files
 * (`keepPaymentPicture`), attached when saved, deleted when no method uses them, and read only
 * through the current Setting (`paymentPictureAddresses`).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { changeAiProvider } from "./ai-provider";
export type { AiProviderChange } from "./ai-provider";
export {
  changeSetting,
  readSetting,
  seedSettings,
  SETTING_KEYS,
  settingsHistory,
} from "./settings";
export type {
  SettingChange,
  SettingChangeResult,
  SettingHistoryLine,
  SettingKey,
  SettingsAdmin,
  SettingValues,
} from "./settings";
export type { ChangeLine } from "./describe";
export { keepPaymentPicture, paymentPictureAddresses } from "./payment-pictures";
export type { KeepPictureResult } from "./payment-pictures";
export { STARTING_SETTINGS } from "./starting-values";
