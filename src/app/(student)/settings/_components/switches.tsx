"use client";

import { useState, type ReactNode } from "react";

import { Switch } from "@/components/form/switch";
import type { ActionResult } from "@/lib/entry/server";

import { Notice } from "../../../(auth)/_components/notice";
import { useSave } from "./use-save";

/**
 * The switches of the Settings page (ticket 12; design system 10.4): Animations (story 22) and
 * the new Tests email (story 23). Each saves as soon as it is pressed; a refusal puts it back.
 */

type Refusal = { readonly ok: false; readonly reason: string };
type Action<V> = (values: V) => Promise<ActionResult<{ readonly ok: true } | Refusal>>;

/** Movement on the page follows the switch at once, before it is saved (story 22). */
function applyMotion(animations: boolean): void {
  if (animations) document.documentElement.removeAttribute("data-motion");
  else document.documentElement.setAttribute("data-motion", "off");
}

export function AnimationsSwitch({
  on,
  save,
}: Readonly<{ on: boolean; save: Action<{ animations: boolean }> }>): ReactNode {
  const [checked, setChecked] = useState(on);
  const saving = useSave(save);
  return (
    <>
      <Switch
        label="Animations"
        look="play"
        checked={checked}
        onChange={(next) => {
          setChecked(next);
          applyMotion(next);
          void saving.send({ animations: next }).then((saved) => {
            if (saved) return;
            setChecked(!next);
            applyMotion(!next);
          });
        }}
      />
      {saving.problem === "" ? null : <Notice kind="bad">{saving.problem}</Notice>}
    </>
  );
}

export function NewTestsSwitch({
  on,
  save,
}: Readonly<{ on: boolean; save: Action<{ newTests: boolean }> }>): ReactNode {
  const [checked, setChecked] = useState(on);
  const saving = useSave(save);
  return (
    <>
      <Switch
        label="New Tests"
        look="play"
        checked={checked}
        onChange={(next) => {
          setChecked(next);
          void saving.send({ newTests: next }).then((saved) => {
            if (!saved) setChecked(!next);
          });
        }}
      />
      {saving.problem === "" ? null : <Notice kind="bad">{saving.problem}</Notice>}
    </>
  );
}
