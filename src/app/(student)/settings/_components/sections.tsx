import { ArrowRight, Check, Lock, LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import { TierBadge, TIERS_PAGE } from "@/components/ui/tier-badge";
import { getDatabase } from "@/lib/db";
import {
  ALWAYS_SENT_EMAILS,
  firstExamDate,
  GOAL_BANDS,
  goalShown,
} from "@/lib/forms/student-settings";
import { dateWords } from "@/lib/time";
import {
  studentAppearance,
  studentEmailChoices,
  studentGoal,
  studentProfile,
  type AccountUser,
} from "@/modules/accounts";
import { studentLink } from "@/modules/consultancies";
import { studentTier } from "@/modules/entitlements";

import { accounts, browserContext } from "../../../_server/accounts";
import { linkedTrial, trialOffer } from "../../../_server/consultancies";
import { chooseTheme } from "../../../theme-actions";
import {
  changeMyPassword,
  logOutMyOtherDevices,
  saveMyAnimations,
  saveMyEmails,
  saveMyGoal,
  saveMyName,
} from "../actions";
import { ConsultancyLinkShown } from "./consultancy-link";
import { GoalForm, LogOutOthers, NameForm, PasswordForm } from "./forms";
import { LogOutButton, ThemeWords } from "./little";
import { SettingsCard } from "./settings-card";
import styles from "./settings.module.css";
import { AnimationsSwitch, NewTestsSwitch } from "./switches";
import { tierEndWords } from "./words";

/**
 * The sections of the Student's Settings page (ticket 12; prototype: Settings). Each reads, on
 * the server, only what it shows, for the logged-in Student only.
 */

type Student = Pick<AccountUser, "id">;

export async function ProfileSection({
  student,
}: Readonly<{ student: Student }>): Promise<ReactNode> {
  const profile = await studentProfile(getDatabase(), student.id);
  if (profile === null) return null;
  return (
    <SettingsCard id="profile" title="Profile">
      <NameForm name={profile.name} save={saveMyName} />
      <div className={styles["field"]}>
        <span className={styles["label"]}>Email</span>
        <div className={styles["fixed"]}>
          <span>{profile.email}</span>
          {profile.confirmed ? (
            <span className={styles["tag"]} data-tone="ok">
              <Check aria-hidden="true" strokeWidth={3} />
              Confirmed
            </span>
          ) : (
            <span className={styles["tag"]} data-tone="warn">
              Not confirmed yet
            </span>
          )}
        </div>
        <span className={styles["hint"]}>
          Your email cannot be changed here. Write to an Admin at Solvix if it must change.
        </span>
      </div>
      <p className={styles["muted"]}>Joined {dateWords(profile.joinedAt)}</p>
    </SettingsCard>
  );
}

export async function PasswordSection(): Promise<ReactNode> {
  const devices = await accounts().devices(await browserContext());
  const others = devices.some((device) => !device.current);
  return (
    <SettingsCard id="password" title="Password">
      <PasswordForm change={changeMyPassword} />
      <div className={styles["sub"]}>
        <h3>Where you are logged in</h3>
        <ul className={styles["devices"]}>
          {devices.map((device) => (
            <li key={device.id}>
              <span>
                <b>{device.device}</b>
                <span className={styles["muted"]}>Since {dateWords(device.since)}</span>
              </span>
              {device.current ? (
                <span className={styles["tag"]} data-tone="ok">
                  This device
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {others ? (
          <LogOutOthers logOut={logOutMyOtherDevices} />
        ) : (
          <p className={styles["muted"]}>Only this device is logged in.</p>
        )}
      </div>
    </SettingsCard>
  );
}

export async function GoalSection({ student }: Readonly<{ student: Student }>): Promise<ReactNode> {
  const goal = await studentGoal(getDatabase(), student.id);
  if (goal === null) return null;
  const lead = (
    <>
      The same goal your <Link href="/progress">Progress</Link> page shows.
    </>
  );
  return (
    <SettingsCard id="goal" title="Goal" lead={lead}>
      <GoalForm
        goal={goalShown(goal)}
        bands={GOAL_BANDS}
        firstDay={firstExamDate()}
        save={saveMyGoal}
      />
    </SettingsCard>
  );
}

export async function ConsultancySection({
  student,
}: Readonly<{ student: Student }>): Promise<ReactNode> {
  const db = getDatabase();
  const [link, offer, tier, trial] = await Promise.all([
    studentLink(db, student.id),
    trialOffer(student.id),
    studentTier(db, student.id),
    linkedTrial(student.id),
  ]);
  return (
    <SettingsCard id="consultancy" title="Consultancy">
      <ConsultancyLinkShown
        link={link}
        offer={offer}
        tierName={tier.name}
        freeTier={trial.freeTier}
        trial={trial.shown}
      />
    </SettingsCard>
  );
}

export async function TierSection({ student }: Readonly<{ student: Student }>): Promise<ReactNode> {
  const tier = await studentTier(getDatabase(), student.id);
  const end = tierEndWords(tier);
  return (
    <SettingsCard id="tier" title="Tier">
      <div className={styles["row"]}>
        <TierBadge tier={tier} />
        <span>
          {end === null ? null : (
            <>
              {end.what} <b>{end.date}</b>.{" "}
            </>
          )}
          {end !== null && !tier.trial ? null : "No Premium Period is running."}
        </span>
      </div>
      {tier.description === "" ? null : <p className={styles["muted"]}>{tier.description}</p>}
      <ButtonLink href={TIERS_PAGE} variant="ghost" className={styles["start"]}>
        See the Tiers
        <ArrowRight aria-hidden="true" strokeWidth={2.6} />
      </ButtonLink>
    </SettingsCard>
  );
}

export async function AppearanceSection({
  student,
}: Readonly<{ student: Student }>): Promise<ReactNode> {
  const appearance = await studentAppearance(getDatabase(), student.id);
  if (appearance === null) return null;
  return (
    <SettingsCard id="appearance" title="Appearance">
      <div className={styles["setRow"]}>
        <span>
          <b>Theme</b>
          <ThemeWords />
        </span>
        <ThemeSwitch onChoose={chooseTheme} />
      </div>
      <div className={styles["setRow"]}>
        <span>
          <b>Animations</b>
          <span className={styles["muted"]}>
            Movement around the tests. A running test is always still.
          </span>
        </span>
        <AnimationsSwitch on={appearance.animations} save={saveMyAnimations} />
      </div>
    </SettingsCard>
  );
}

export async function EmailsSection({
  student,
}: Readonly<{ student: Student }>): Promise<ReactNode> {
  const db = getDatabase();
  const [choices, profile] = await Promise.all([
    studentEmailChoices(db, student.id),
    studentProfile(db, student.id),
  ]);
  if (choices === null || profile === null) return null;
  return (
    <SettingsCard id="emails" title="Emails" lead={`Sent to ${profile.email}.`}>
      <div className={styles["setRow"]}>
        <span>
          <b>New Tests</b>
          <span className={styles["muted"]}>
            When new Tests are ready to take. Off until you turn it on.
          </span>
        </span>
        <NewTestsSwitch on={choices.newTests} save={saveMyEmails} />
      </div>
      <h3 className={styles["subHead"]}>Always sent</h3>
      {ALWAYS_SENT_EMAILS.map((email) => (
        <FixedEmail key={email.label} label={email.label} reason={email.reason} />
      ))}
    </SettingsCard>
  );
}

function FixedEmail({ label, reason }: Readonly<{ label: string; reason: string }>): ReactNode {
  return (
    <div className={styles["setRow"]}>
      <span>
        <b>{label}</b>
        <span className={styles["muted"]}>
          <Lock aria-hidden="true" strokeWidth={2.6} />
          Always sent: {reason}
        </span>
      </span>
      <span className={styles["always"]}>
        <Check aria-hidden="true" strokeWidth={3} />
        On
      </span>
    </div>
  );
}

export async function AccountSection({
  student,
}: Readonly<{ student: Student }>): Promise<ReactNode> {
  const profile = await studentProfile(getDatabase(), student.id);
  if (profile === null) return null;
  return (
    <SettingsCard id="account" title="Account">
      <LogOutButton>
        <LogOut aria-hidden="true" strokeWidth={2.4} />
      </LogOutButton>
      <details className={styles["delete"]}>
        <summary>Delete my account</summary>
        <p>
          An Admin deletes an account on request, so that nothing is lost by mistake. Write to
          Solvix from {profile.email} and ask for your account to be deleted. Your Results, your
          writing and your proofs of payment are removed with it.
        </p>
      </details>
    </SettingsCard>
  );
}

/** Where each section is drawn from, by its address. */
export const SECTION_PAGES = {
  profile: ProfileSection,
  password: PasswordSection,
  goal: GoalSection,
  consultancy: ConsultancySection,
  tier: TierSection,
  appearance: AppearanceSection,
  emails: EmailsSection,
  account: AccountSection,
} as const;
