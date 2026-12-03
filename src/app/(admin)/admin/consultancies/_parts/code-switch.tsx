"use client";

import { useState, type ReactNode } from "react";

import { Switch } from "@/components/form/switch";

import { switchCodeAction } from "../actions";
import { useAdminAction } from "./use-admin-action";
import { resultWords } from "./words";

/**
 * Switch a Partner Code off and on (story 195), with its state in words beside it. It moves at
 * once and goes back if the change is refused.
 */
export function CodeSwitch({
  id,
  code,
  active,
  onText = "On",
  offText = "Off",
}: Readonly<{
  id: string;
  code: string;
  active: boolean;
  onText?: string;
  offText?: string;
}>): ReactNode {
  const [on, setOn] = useState(active);
  const action = useAdminAction(
    switchCodeAction,
    (result) => resultWords("switch", result),
    (_result, ok) => {
      if (!ok) setOn(active);
    },
  );
  return (
    <Switch
      label={`Partner Code ${code}`}
      checked={on}
      onText={onText}
      offText={offText}
      disabled={action.pending}
      onChange={(next) => {
        setOn(next);
        const data = new FormData();
        data.set("consultancyId", id);
        data.set("active", next ? "on" : "off");
        action.send(data);
      }}
    />
  );
}
