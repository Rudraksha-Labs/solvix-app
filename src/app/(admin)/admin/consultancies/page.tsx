import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { listConsultancies } from "@/modules/consultancies";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { AddConsultancyButton } from "./_parts/add-dialog";
import { ConsultancyList } from "./_parts/consultancy-list";

export const metadata: Metadata = { title: "Consultancies" };

/**
 * Consultancies (stories 193 to 196; prototype: Admin, Consultancies): each with its contact, its
 * one Partner Code to copy, how many Students joined with it, and the code's switch; "Add a
 * Consultancy" at the top right.
 */
export default async function ConsultanciesPage(): Promise<ReactNode> {
  await requireAdmin();
  const items = await listConsultancies(getDatabase());
  return (
    <>
      <AdminPageHead
        title="Consultancies"
        line="Each has a Partner Code its Students enter once they have an account."
        action={<AddConsultancyButton />}
      />
      <ConsultancyList items={items} />
    </>
  );
}
