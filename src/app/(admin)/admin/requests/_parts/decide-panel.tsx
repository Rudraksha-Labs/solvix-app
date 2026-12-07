"use client";

import { Check, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { TierBadge } from "@/components/ui/tier-badge";
import { monthsWords, PERIOD_MONTHS } from "@/lib/forms/settings";
import { addNepalMonths, dateWords } from "@/lib/time";

import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import { approveRequestAction } from "../actions";
import { RejectDialog } from "./reject-dialog";
import styles from "./requests.module.css";
import type { ApprovalShown, OpenRequest } from "./rows";
import { approveButton, approvedSaid, periodWords } from "./words";

/**
 * Approving or rejecting the open request (stories 205 and 206; prototype: Admin, Premium
 * Requests). For a new request or a renewal the Tier and the length are filled in (the Tier asked
 * and the default length from Settings) and may be changed, with the Premium Period shown as it
 * will be; for an upgrade the higher Tier and the current end date are fixed. The server decides
 * again; what is shown here is only what it will do.
 */

type Choose = Extract<ApprovalShown, { kind: "choose" }>;

function useApprove(request: OpenRequest) {
  const router = useRouter();
  const action = useAdminAction(
    approveRequestAction,
    (answer) => approvedSaid(request.name, answer),
    (_answer, ok) => {
      if (ok) router.push("/admin/requests");
    },
  );
  const send = (values: Readonly<Record<string, string>>): void => {
    const data = new FormData();
    data.set("requestId", request.id);
    Object.entries(values).forEach(([name, value]) => {
      data.set(name, value);
    });
    action.send(data);
  };
  return { send, pending: action.pending, refusal: action.refusal };
}

type Approve = ReturnType<typeof useApprove>;

function Select({
  id,
  label,
  value,
  onChange,
  options,
}: Readonly<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (readonly [string, string])[];
}>): ReactNode {
  return (
    <div className={styles["field"]}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className={styles["select"]}
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      >
        {options.map(([optionValue, words]) => (
          <option key={optionValue} value={optionValue}>
            {words}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The Tier and the length chosen, and the end date they give, worked out as the server will. */
function useChoice(approval: Choose) {
  const [rank, setRank] = useState(String(approval.askedRank));
  const [months, setMonths] = useState(String(approval.defaultMonths));
  return {
    rank,
    months,
    setRank,
    setMonths,
    endsAt: addNepalMonths(approval.startsAt, Number(months)),
    tierName: approval.tiers.find((tier) => String(tier.rank) === rank)?.name ?? "",
  };
}

type Choice = ReturnType<typeof useChoice>;

function ChoiceFields({
  approval,
  choice,
  now,
}: Readonly<{ approval: Choose; choice: Choice; now: Date }>): ReactNode {
  return (
    <div className={styles["fields"]}>
      <Select
        id="rq-tier"
        label="Tier"
        value={choice.rank}
        onChange={choice.setRank}
        options={approval.tiers.map((tier) => [String(tier.rank), tier.name] as const)}
      />
      <Select
        id="rq-len"
        label="Length of the Premium Period"
        value={choice.months}
        onChange={choice.setMonths}
        options={PERIOD_MONTHS.map((length) => [String(length), monthsWords(length)] as const)}
      />
      <div className={styles["field"]}>
        <span className={styles["label"]} id="rq-out-l">
          Premium Period
        </span>
        <output
          className={styles["out"]}
          htmlFor="rq-tier rq-len"
          aria-labelledby="rq-out-l"
          aria-live="polite"
        >
          {periodWords(approval.startsAt, choice.endsAt, now)}
        </output>
      </div>
    </div>
  );
}

type FormProps = { readonly approve: Approve; readonly reject: ReactNode };

function ChooseForm({
  request,
  approval,
  now,
  approve,
  reject,
}: Readonly<{ request: OpenRequest; approval: Choose; now: Date } & FormProps>): ReactNode {
  const choice = useChoice(approval);
  return (
    <>
      <ChoiceFields approval={approval} choice={choice} now={now} />
      {choice.rank === String(approval.askedRank) ? null : (
        <p className={styles["warn"]} role="status">
          <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
          The Student asked for {request.tier.name}. You are approving {choice.tierName}.
        </p>
      )}
      <div className={styles["actions"]}>
        <Button
          variant="ink"
          disabled={approve.pending}
          onClick={() => {
            approve.send({ tierRank: choice.rank, months: choice.months });
          }}
        >
          <Check aria-hidden="true" strokeWidth={2.4} />
          {approve.pending ? "Approving…" : approveButton(choice.tierName, choice.endsAt, false)}
        </Button>
        {reject}
      </div>
    </>
  );
}

function UpgradeForm({
  approval,
  approve,
  reject,
}: Readonly<{ approval: Extract<ApprovalShown, { kind: "upgrade" }> } & FormProps>): ReactNode {
  return (
    <>
      <dl className={styles["dl"]}>
        <div>
          <dt>Tier</dt>
          <dd className={styles["tierNow"]}>
            <TierBadge tier={{ name: approval.from, rank: 1 }} /> to{" "}
            <TierBadge tier={{ name: approval.to, rank: 2 }} />
          </dd>
        </div>
        <div>
          <dt>Premium Period</dt>
          <dd>
            Keeps its end date: <b>{dateWords(approval.endsAt)}</b>. An upgrade does not make the
            period longer.
          </dd>
        </div>
      </dl>
      <div className={styles["actions"]}>
        <Button
          variant="ink"
          disabled={approve.pending}
          onClick={() => {
            approve.send({});
          }}
        >
          <Check aria-hidden="true" strokeWidth={2.4} />
          {approve.pending ? "Approving…" : approveButton(approval.to, approval.endsAt, true)}
        </Button>
        {reject}
      </div>
    </>
  );
}

/** The approval for its kind, with Approve and Reject side by side in one row (owner, 6 Dec). */
function Approval({
  request,
  now,
  approve,
  reject,
}: Readonly<{ request: OpenRequest; now: Date } & FormProps>): ReactNode {
  const { approval } = request;
  if (approval.kind === "choose")
    return (
      <ChooseForm
        request={request}
        approval={approval}
        now={now}
        approve={approve}
        reject={reject}
      />
    );
  if (approval.kind === "upgrade")
    return <UpgradeForm approval={approval} approve={approve} reject={reject} />;
  return (
    <>
      <p className={styles["warn"]} role="status">
        <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
        {request.name} is no longer on the lower paid Tier, so this upgrade cannot be approved.
        Reject it with a reason, so they can send a new request.
      </p>
      <div className={styles["actions"]}>{reject}</div>
    </>
  );
}

export function DecidePanel({
  request,
  now,
}: Readonly<{ request: OpenRequest; now: Date }>): ReactNode {
  const approve = useApprove(request);
  const [rejecting, setRejecting] = useState(false);
  const upgrade = request.approval.kind === "upgrade";
  return (
    <section className={styles["decide"]} aria-labelledby="rq-decide">
      <h3 id="rq-decide">{upgrade ? "Approve the upgrade" : "Approve"}</h3>
      <Approval
        request={request}
        now={now}
        approve={approve}
        reject={
          <Button
            variant="danger"
            onClick={() => {
              setRejecting(true);
            }}
          >
            <X aria-hidden="true" strokeWidth={2.4} />
            Reject
          </Button>
        }
      />
      <Refusal text={approve.refusal} />
      {rejecting ? (
        <RejectDialog
          request={request}
          onClose={() => {
            setRejecting(false);
          }}
        />
      ) : null}
    </section>
  );
}
