"use client";

import { LogOut } from "lucide-react";
import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/form/button";

import { logOut } from "../(auth)/actions";

/** Log out (story 11): the session ends on the server and the visitor goes to log in. */
export function LogOutButton(): ReactNode {
  const [, send, pending] = useActionState(logOut, null);
  return (
    <form action={send}>
      <Button type="submit" variant="ghost" disabled={pending}>
        <LogOut aria-hidden="true" strokeWidth={2.4} />
        {pending ? "Logging out…" : "Log out"}
      </Button>
    </form>
  );
}
