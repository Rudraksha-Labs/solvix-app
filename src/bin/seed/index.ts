import { changeAiProvider, readSetting } from "@/modules/settings";
import { sealSecret } from "@/lib/security";

import type { DemoLogins, DemoPeople, SeedDeps } from "./deps";
import { demoHistory } from "./history";
import { demoPeople } from "./people";
import { demoSeeded, demoStanding } from "./standing";
import { demoSupport } from "./support-step";
import { demoTests } from "./tests-step";

export type { DemoLogins, DemoPeople, SeedDeps } from "./deps";
export { studentOf } from "./deps";

/**
 * The demo seed (ticket 45): a believable Solvix on this machine. An Admin; Students on Basic,
 * Plus and Max and one on a Trial; a Consultancy and a link waiting for approval; Express and
 * Module Tests of Reading, Listening and Writing written for Solvix; a Test taken twice; a
 * Writing Marking that the worker flags; support tickets Open, In progress and Resolved. Run it
 * after the migrate step, on a database it may fill: a second run keeps the demo as it is.
 */

export type SeedReport = {
  readonly outcome: "seeded" | "already-seeded";
  readonly people: DemoPeople;
};

/** The stand-in AI Provider (local only), when none is set, so the worker can mark. */
async function standInProvider(deps: SeedDeps, adminId: string): Promise<void> {
  const { sealingKey } = deps;
  if (sealingKey === null || (await readSetting(deps.db, "aiProvider")) !== null) return;
  const changed = await changeAiProvider(deps.db, {
    draft: {
      provider: "google",
      model: "gemini-2.0-flash-001",
      callsPerMinute: 10,
      newKey: "local-stand-in-key-not-a-real-key",
    },
    admin: { id: adminId, name: "Demo seed" },
    seal: (plain) => sealSecret(plain, sealingKey),
  });
  if (!changed.ok) throw new Error("The stand-in AI Provider was not set.");
}

export async function runSeed(deps: SeedDeps, logins: DemoLogins): Promise<SeedReport> {
  const people = await demoPeople(deps, logins);
  if (await demoSeeded(deps)) {
    deps.logger.info("seed: the demo is already there");
    return { outcome: "already-seeded", people };
  }
  await standInProvider(deps, people.adminId);
  const tests = await demoTests(deps, people.adminId);
  await demoStanding(deps, people);
  await demoHistory(deps, people, tests);
  await demoSupport(deps, people);
  deps.logger.info("seed: done");
  return { outcome: "seeded", people };
}
