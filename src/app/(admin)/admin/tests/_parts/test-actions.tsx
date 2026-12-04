"use client";

import {
  Copy,
  Download,
  Eye,
  EyeOff,
  MoreHorizontal,
  PencilLine,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";

import { Asking, publishOrBlocked, type Open } from "./action-dialogs";
import styles from "./actions.module.css";
import { MoreSheet } from "./more-sheet";
import type { ActionTest } from "./action-test";
import { useTestAction, type TestActionRunner, type Where } from "./use-test-action";
import { deleteLine } from "./words";

/**
 * A Test's actions (stories 226, 227, 229 to 231; prototype: Admin, Question Bank, the row's
 * More menu, and a Test's page): Edit and Preview (ticket 29), Publish or Hide, Copy, Download and
 * Delete. Publishing, hiding and deleting ask first, the safe choice first; Delete is off once the
 * Test has been taken, saying why. The server checks everything again.
 */

type Shared = {
  readonly test: ActionTest;
  readonly setOpen: (open: Open) => void;
  readonly act: TestActionRunner;
};

function PublishOrHide({ test, setOpen, act }: Readonly<Shared>): ReactNode {
  const published = test.state === "published";
  return (
    <Button
      variant={published ? "ghost" : "ink"}
      small
      disabled={act.pending}
      onClick={() => {
        setOpen(published ? "hide" : publishOrBlocked(test));
      }}
    >
      {published ? <EyeOff aria-hidden="true" /> : <Upload aria-hidden="true" />}
      {published ? "Hide" : "Publish"}
    </Button>
  );
}

function DeleteButton({ test, setOpen, act }: Readonly<Shared>): ReactNode {
  const why = `why-delete-${test.id}`;
  return (
    <>
      <Button
        variant="danger"
        small
        disabled={act.pending || test.timesTaken > 0}
        aria-describedby={test.timesTaken > 0 ? why : undefined}
        onClick={() => {
          setOpen("delete");
        }}
      >
        <Trash2 aria-hidden="true" />
        Delete
      </Button>
      {test.timesTaken > 0 ? (
        <span id={why} className={styles["why"]}>
          {deleteLine(test.timesTaken)}
        </span>
      ) : null}
    </>
  );
}

/** The buttons on a Test's page. */
function PageButtons(props: Readonly<Shared>): ReactNode {
  const { test, act } = props;
  return (
    <div className={styles["buttons"]}>
      <Link className={styles["link"]} href={`/admin/tests/${test.id}/edit`}>
        <PencilLine aria-hidden="true" />
        Edit
      </Link>
      <Link className={styles["link"]} href={`/admin/tests/${test.id}/preview`}>
        <Eye aria-hidden="true" />
        Preview
      </Link>
      <PublishOrHide {...props} />
      <Button
        variant="ghost"
        small
        disabled={act.pending}
        onClick={() => {
          act.run("copy");
        }}
      >
        <Copy aria-hidden="true" />
        Copy
      </Button>
      <a className={styles["link"]} href={`/api/admin/tests/${test.id}/download`} download>
        <Download aria-hidden="true" />
        Download
      </a>
      <DeleteButton {...props} />
    </div>
  );
}

/** A Test's actions: the buttons on its page, or the More button on its row in the list. */
export function TestActions({
  test,
  where,
}: Readonly<{ test: ActionTest; where: Where }>): ReactNode {
  const [open, setOpen] = useState<Open>(null);
  const act = useTestAction(test, where, () => {
    setOpen(null);
  });
  const shared = { test, setOpen, act };
  return (
    <>
      {where === "page" ? (
        <PageButtons {...shared} />
      ) : (
        <Button
          variant="ghost"
          small
          aria-haspopup="dialog"
          aria-label={`More actions for ${test.title}`}
          onClick={() => {
            setOpen("menu");
          }}
        >
          <MoreHorizontal aria-hidden="true" />
          More
        </Button>
      )}
      {open === "menu" ? <MoreSheet {...shared} /> : null}
      <Asking {...shared} open={open} />
    </>
  );
}
