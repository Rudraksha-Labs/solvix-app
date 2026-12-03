"use client";

import { useState, type ReactNode } from "react";

import { Switch } from "@/components/form/switch";
import { FieldError } from "@/components/form/text-field";
import { TierBadge } from "@/components/ui/tier-badge";
import {
  MOCK_KIND_WORDS,
  MOCK_KINDS,
  tiersSetting,
  WRITING_MARKING,
  WRITING_MARKING_WORDS,
  type MockKind,
  type TierRank,
  type TiersSetting,
  type WritingMarking,
} from "@/lib/forms/settings";

import { saveTiers } from "./actions";
import { fieldProblem, Group, NotSaved, Row, SaveBar } from "./parts";
import styles from "./settings.module.css";
import { useSettingSave } from "./use-setting-save";
import { tierFieldsOf, type TierFields } from "./words";

type Problem = (path: string) => string | undefined;
type TierProps = {
  readonly rank: TierRank;
  readonly tier: TierFields;
  readonly change: (tier: TierFields) => void;
  readonly problem: Problem;
};

/**
 * Settings › Tiers (stories 234 to 236): for each Tier its shown name, price and description,
 * its Monthly Allowance of each kind of mock (a whole number, 0 or more; nothing is unlimited),
 * and what a Module Mock Result includes. The three are saved together.
 */
export function TiersSection({ tiers }: Readonly<{ tiers: TiersSetting }>): ReactNode {
  const [draft, setDraft] = useState(() => tiers.map(tierFieldsOf));
  const saving = useSettingSave(saveTiers, tiersSetting);
  const change = (rank: number) => (tier: TierFields) => {
    setDraft((now) => now.map((was, at) => (at === rank ? tier : was)));
  };
  return (
    <>
      <NotSaved saving={saving} />
      <div className={styles["tiers"]}>
        {draft.map((tier, rank) => (
          <TierCard
            key={String(rank)}
            rank={rank === 2 ? 2 : rank === 1 ? 1 : 0}
            tier={tier}
            change={change(rank)}
            problem={(path) => saving.problem(`${String(rank)}.${path}`)}
          />
        ))}
      </div>
      <SaveBar saving={saving} label="Save the Tiers" draft={draft} />
    </>
  );
}

function TierCard(props: TierProps): ReactNode {
  const { rank, tier } = props;
  return (
    <section className={styles["tier"]} aria-labelledby={`st-h-${String(rank)}`}>
      <h3 className={styles["tierHead"]} id={`st-h-${String(rank)}`}>
        <TierBadge tier={{ rank, name: tier.name.trim() === "" ? "No name yet" : tier.name }} />
        <span className={styles["hidden"]}> Tier</span>
      </h3>
      <NameAndPrice {...props} />
      <Allowance {...props} />
      <ResultIncludes {...props} />
    </section>
  );
}

function NameAndPrice({ rank, tier, change, problem }: TierProps): ReactNode {
  const id = (what: string) => `st-${what}-${String(rank)}`;
  const text = (what: "name" | "price" | "description") => ({
    id: id(what),
    className: styles["inp"],
    value: tier[what],
    autoComplete: "off",
    ...fieldProblem(id(what), problem(what)),
    onChange: (event: { currentTarget: { value: string } }) => {
      change({ ...tier, [what]: event.currentTarget.value });
    },
  });
  return (
    <Group title="Name and price">
      <div className={styles["grid"]}>
        <Row id={id("name")} label="Shown name" problem={problem("name")}>
          <input {...text("name")} />
        </Row>
        <Row id={id("price")} label="Price for one month, in rupees" problem={problem("price")}>
          <input {...text("price")} inputMode="numeric" placeholder="No price" />
        </Row>
        <Row id={id("description")} label="Description" problem={problem("description")}>
          <input {...text("description")} placeholder="Shown on the Tiers page" />
        </Row>
      </div>
      <p className={styles["hint"]}>Leave the price empty for a free Tier.</p>
    </Group>
  );
}

function AllowanceInput({ rank, tier, change, problem, kind }: TierProps & { kind: MockKind }) {
  const id = `st-${kind}-${String(rank)}`;
  return (
    <div className={styles["allowOne"]}>
      <label htmlFor={id}>{MOCK_KIND_WORDS[kind]}</label>
      <span className={styles["allowIn"]}>
        <input
          id={id}
          className={`${styles["inp"] ?? ""} ${styles["number"] ?? ""}`}
          inputMode="numeric"
          autoComplete="off"
          value={tier.allowance[kind]}
          {...fieldProblem(id, problem(`allowance.${kind}`), `st-allow-h-${String(rank)}`)}
          onChange={(event) => {
            const allowance = { ...tier.allowance, [kind]: event.currentTarget.value };
            change({ ...tier, allowance });
          }}
        />
        <span>a month</span>
      </span>
    </div>
  );
}

function Allowance(props: TierProps): ReactNode {
  const { rank, problem } = props;
  return (
    <Group title="Monthly Allowance">
      <div className={styles["allow"]}>
        {MOCK_KINDS.map((kind) => (
          <AllowanceInput key={kind} {...props} kind={kind} />
        ))}
      </div>
      {MOCK_KINDS.map((kind) => (
        <FieldError
          key={kind}
          id={`st-${kind}-${String(rank)}`}
          error={problem(`allowance.${kind}`)}
        />
      ))}
      <p className={styles["hint"]} id={`st-allow-h-${String(rank)}`}>
        A whole number, 0 or more. Full Mocks come in a later release.
      </p>
    </Group>
  );
}

const INCLUDED = { onText: "Included", offText: "Not included" } as const;

function Included({
  label,
  name,
  checked,
  choose,
}: Readonly<{ label: string; name: string; checked: boolean; choose: (on: boolean) => void }>) {
  return (
    <>
      <span className={styles["label"]}>{label}</span>
      <div className={styles["control"]}>
        <Switch label={name} checked={checked} onChange={choose} {...INCLUDED} />
      </div>
    </>
  );
}

function ResultIncludes({ rank, tier, change, problem }: TierProps): ReactNode {
  const result = (part: Partial<TierFields["result"]>): void => {
    change({ ...tier, result: { ...tier.result, ...part } });
  };
  return (
    <Group title="What a Module Mock Result includes">
      <div className={styles["grid"]}>
        <Included
          label="Estimated Band Score"
          name={`Estimated Band Score for ${tier.name}`}
          checked={tier.result.bandScore}
          choose={(bandScore) => {
            result({ bandScore });
          }}
        />
        <Included
          label="Explanations"
          name={`Explanations for ${tier.name}`}
          checked={tier.result.explanations}
          choose={(explanations) => {
            result({ explanations });
          }}
        />
      </div>
      <p className={styles["hint"]}>
        Explanations are “Why this is right” and “Why your answer is wrong”.
      </p>
      <Marking
        rank={rank}
        tier={tier}
        wrong={problem("result.writingMarking")}
        choose={(writingMarking) => {
          result({ writingMarking });
        }}
      />
    </Group>
  );
}

type MarkingProps = Readonly<{
  rank: TierRank;
  tier: TierFields;
  wrong: string | undefined;
  choose: (marking: WritingMarking) => void;
}>;

function Marking({ rank, tier, wrong, choose }: MarkingProps): ReactNode {
  const id = `st-mark-${String(rank)}`;
  return (
    <div className={styles["marking"]}>
      <span className={styles["label"]} id={`${id}-l`}>
        Writing Marking
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-l`}
        className={styles["radios"]}
        {...fieldProblem(id, wrong)}
      >
        {WRITING_MARKING.map((marking) => (
          <label className={styles["radio"]} key={marking}>
            <input
              type="radio"
              name={id}
              value={marking}
              checked={tier.result.writingMarking === marking}
              onChange={() => {
                choose(marking);
              }}
            />
            <span>{WRITING_MARKING_WORDS[marking]}</span>
          </label>
        ))}
      </div>
      <FieldError id={id} error={wrong} />
    </div>
  );
}
