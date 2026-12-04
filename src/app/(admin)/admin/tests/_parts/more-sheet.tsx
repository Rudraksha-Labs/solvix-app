"use client";

import { Copy, Download, Eye, EyeOff, FileText, PencilLine, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";

import { publishOrBlocked, type Open } from "./action-dialogs";
import styles from "./actions.module.css";
import type { ActionTest } from "./action-test";
import type { TestActionRunner } from "./use-test-action";
import { deleteLine } from "./words";

/**
 * A row's More menu on the Question Bank list (prototype: `bankMore`): Open, Publish or Hide,
 * Copy, Edit, Preview (ticket 29), Download and Delete, each with one line saying what it does; a
 * sheet on a phone.
 */

type RowProps = {
  readonly icon: ReactNode;
  readonly label: string;
  readonly line: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  readonly danger?: boolean;
};

function SheetRow(props: Readonly<RowProps>): ReactNode {
  return (
    <button
      type="button"
      className={styles["sheetRow"]}
      data-danger={props.danger === true ? "true" : undefined}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.icon}
      <span>
        <b>{props.label}</b>
        <span className={styles["line"]}>{props.line}</span>
      </span>
    </button>
  );
}

function Words({ label, line }: Readonly<{ label: string; line: string }>): ReactNode {
  return (
    <span>
      <b>{label}</b>
      <span className={styles["line"]}>{line}</span>
    </span>
  );
}

type SheetProps = {
  readonly test: ActionTest;
  readonly setOpen: (open: Open) => void;
  readonly act: TestActionRunner;
};

function PublishOrHide({ test, setOpen }: Readonly<SheetProps>): ReactNode {
  if (test.state === "published")
    return (
      <SheetRow
        icon={<EyeOff aria-hidden="true" />}
        label="Hide"
        line="Take it off the Students' list. Results are kept."
        onClick={() => {
          setOpen("hide");
        }}
      />
    );
  return (
    <SheetRow
      icon={<Upload aria-hidden="true" />}
      label="Publish"
      line="Let Students take it. Refused while anything is missing."
      onClick={() => {
        setOpen(publishOrBlocked(test));
      }}
    />
  );
}

function Links({ test }: Readonly<{ test: ActionTest }>): ReactNode {
  return (
    <>
      <Link className={styles["sheetRow"]} href={`/admin/tests/${test.id}`}>
        <FileText aria-hidden="true" />
        <Words label="Open" line="See its content, files and state." />
      </Link>
      <Link className={styles["sheetRow"]} href={`/admin/tests/${test.id}/edit`}>
        <PencilLine aria-hidden="true" />
        <Words label="Edit" line="Change its content on its form." />
      </Link>
      <Link className={styles["sheetRow"]} href={`/admin/tests/${test.id}/preview`}>
        <Eye aria-hidden="true" />
        <Words label="Preview" line="Take it as a Student would, then see its Result." />
      </Link>
      <a className={styles["sheetRow"]} href={`/api/admin/tests/${test.id}/download`} download>
        <Download aria-hidden="true" />
        <Words label="Download" line="Save it as a folder in the Standard Test Format." />
      </a>
    </>
  );
}

export function MoreSheet(props: Readonly<SheetProps>): ReactNode {
  const { test, setOpen, act } = props;
  return (
    <Dialog
      open
      sheet
      onOpenChange={(open) => {
        if (!open) setOpen(null);
      }}
      title={test.title}
    >
      <div className={styles["sheet"]}>
        <PublishOrHide {...props} />
        <SheetRow
          icon={<Copy aria-hidden="true" />}
          label="Copy"
          line="Make a Draft with the same content."
          disabled={act.pending}
          onClick={() => {
            act.run("copy");
          }}
        />
        <Links test={test} />
        <SheetRow
          icon={<Trash2 aria-hidden="true" />}
          label="Delete"
          line={deleteLine(test.timesTaken)}
          disabled={test.timesTaken > 0}
          danger
          onClick={() => {
            setOpen("delete");
          }}
        />
      </div>
    </Dialog>
  );
}
