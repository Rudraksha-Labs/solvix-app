import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { parseParams } from "@/lib/entry";
import { sectionOf, SETTINGS_SECTIONS } from "@/lib/forms/student-settings";

import { currentUser } from "../../../_server/accounts";
import { SECTION_PAGES } from "../_components/sections";

/** The address: `/settings`, or `/settings/<section>` (decision 139). */
const settingsParams = z.strictObject({
  section: z.array(z.string().max(32)).max(2).optional(),
});

type Props = { readonly params: Promise<Record<string, string | string[] | undefined>> };

async function chosenSection(params: Props["params"]): Promise<keyof typeof SECTION_PAGES> {
  const parsed = parseParams(settingsParams, await params);
  const chosen = parsed.ok ? sectionOf(parsed.data.section) : null;
  if (chosen === null) notFound();
  return chosen.id;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await chosenSection(params);
  const label = SETTINGS_SECTIONS.find((section) => section.id === id)?.label ?? "";
  return { title: `${label} · Settings · Solvix` };
}

/** One section of Settings, read on the server for the logged-in Student only. */
export default async function SettingsSectionPage({ params }: Props): Promise<ReactNode> {
  const [id, student] = await Promise.all([chosenSection(params), currentUser()]);
  if (student === null) notFound();
  const Section = SECTION_PAGES[id];
  return <Section student={student} />;
}
