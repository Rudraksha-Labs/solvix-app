"use client";

import { KeyRound } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { FieldError } from "@/components/form/text-field";
import {
  AI_PROVIDER_WORDS,
  AI_PROVIDERS,
  API_KEY_MAX,
  aiProviderDraft,
  MODEL_MAX,
  modelExample,
} from "@/lib/forms/ai-provider";

import { saveAiProvider } from "./actions";
import { ConnectionTest } from "./connection-test";
import { fieldProblem, Group, NotSaved, Row, SaveBar } from "./parts";
import styles from "./settings.module.css";
import { Steady } from "./steady";
import { useSettingSave, type SettingSave } from "./use-setting-save";
import {
  aiProviderFieldsOf,
  withProvider,
  type AiProviderFields,
  type AiProviderShown,
  type ServerAiShown,
} from "./words";
import { ServerSetProvider } from "./server-set";

type Draft = {
  readonly draft: AiProviderFields;
  readonly setDraft: (draft: AiProviderFields) => void;
  readonly problem: SettingSave["problem"];
};

type KeyState = {
  readonly replacing: boolean;
  readonly setReplacing: (replacing: boolean) => void;
  /** Back to the saved key: the field is closed and what was pasted is dropped. */
  readonly keepOldKey: () => void;
};

type Form = {
  readonly draft: AiProviderFields;
  readonly replacing: boolean;
  readonly seen: AiProviderShown;
};

const started = (shown: AiProviderShown): Form => ({
  draft: aiProviderFieldsOf(shown),
  replacing: false,
  seen: shown,
});

/** The form, started again from what is saved each time the saved value changes. */
function useAiDraft(shown: AiProviderShown): KeyState & Pick<Draft, "draft" | "setDraft"> {
  const [form, setForm] = useState(() => started(shown));
  const current = JSON.stringify(form.seen) === JSON.stringify(shown) ? form : started(shown);
  if (current !== form) setForm(current);
  return {
    draft: current.draft,
    setDraft: (draft) => {
      setForm({ ...current, draft });
    },
    replacing: current.replacing,
    setReplacing: (replacing) => {
      setForm({ ...current, replacing });
    },
    keepOldKey: () => {
      setForm({ ...current, replacing: false, draft: { ...current.draft, newKey: "" } });
    },
  };
}

/**
 * Settings › AI Provider (ticket 30; stories 244 to 246; prototype: Admin, Settings, AI
 * Provider): who does the Marking, its pinned model, calls a minute and its key; how Marking is
 * kept steady, fixed by Solvix; and "Test the connection". A saved key is shown only by its last
 * four characters, and a pasted one is sent only to be sealed or tested.
 */
export function AiProviderSection({
  shown,
  checklistVersion,
  server = null,
}: Readonly<{
  shown: AiProviderShown;
  checklistVersion: number;
  server?: ServerAiShown;
}>): ReactNode {
  if (server !== null)
    return <ServerSetProvider server={server} checklistVersion={checklistVersion} />;
  return <AiProviderForm shown={shown} checklistVersion={checklistVersion} />;
}

function AiProviderForm({
  shown,
  checklistVersion,
}: Readonly<{ shown: AiProviderShown; checklistVersion: number }>): ReactNode {
  const form = useAiDraft(shown);
  const saving = useSettingSave(saveAiProvider, aiProviderDraft);
  const props = { draft: form.draft, setDraft: form.setDraft, problem: saving.problem };
  return (
    <>
      <NotSaved saving={saving} />
      <Group first>
        <div className={styles["grid"]} data-wide="true">
          <Provider {...props} />
          <Model {...props} />
          <Calls {...props} />
        </div>
        <p className={styles["hint"]} id="st-rate-h">
          Markings wait in a queue when the limit a minute is reached.
        </p>
      </Group>
      <Steady model={shown?.model ?? null} checklistVersion={checklistVersion} />
      <ApiKey {...props} {...form} shown={shown} />
      <ConnectionTest draft={form.draft} />
      <SaveBar saving={saving} label="Save the AI Provider" draft={form.draft} />
    </>
  );
}

function Provider({ draft, setDraft, problem }: Readonly<Draft>): ReactNode {
  return (
    <Row id="st-prov" label="AI Provider" problem={problem("provider")}>
      <select
        id="st-prov"
        className={styles["inp"]}
        value={draft.provider}
        onChange={(event) => {
          const provider = AI_PROVIDERS.find((one) => one === event.currentTarget.value);
          if (provider !== undefined) setDraft(withProvider(draft, provider));
        }}
      >
        {AI_PROVIDERS.map((provider) => (
          <option key={provider} value={provider}>
            {AI_PROVIDER_WORDS[provider]}
          </option>
        ))}
      </select>
    </Row>
  );
}

function Model({ draft, setDraft, problem }: Readonly<Draft>): ReactNode {
  const wrong = problem("model");
  return (
    <Row id="st-model" label="Model" problem={wrong}>
      <input
        id="st-model"
        className={styles["inp"]}
        autoComplete="off"
        spellCheck={false}
        maxLength={MODEL_MAX}
        placeholder={`Such as ${modelExample(draft.provider)}`}
        value={draft.model}
        {...fieldProblem("st-model", wrong, "st-model-h")}
        onChange={(event) => {
          setDraft({ ...draft, model: event.currentTarget.value });
        }}
      />
      <span className={styles["hidden"]} id="st-model-h">
        The exact, pinned model id, never a name that can point to a newer model.
      </span>
    </Row>
  );
}

function Calls({ draft, setDraft, problem }: Readonly<Draft>): ReactNode {
  const wrong = problem("callsPerMinute");
  return (
    <Row id="st-rate" label="Calls a minute, at most" problem={wrong}>
      <input
        id="st-rate"
        className={`${styles["inp"] ?? ""} ${styles["narrow"] ?? ""}`}
        inputMode="numeric"
        autoComplete="off"
        value={draft.callsPerMinute}
        {...fieldProblem("st-rate", wrong, "st-rate-h")}
        onChange={(event) => {
          setDraft({ ...draft, callsPerMinute: event.currentTarget.value });
        }}
      />
      <span className={styles["unit"]}>calls</span>
    </Row>
  );
}

type KeyProps = Draft & KeyState & { readonly shown: AiProviderShown };

/** The saved key's ending and "Replace"; or the field for a new key when one is needed. */
function ApiKey(props: Readonly<KeyProps>): ReactNode {
  const { shown, setReplacing } = props;
  const canKeep = shown !== null && shown.provider === props.draft.provider;
  const asking = props.replacing || !canKeep || props.problem("newKey") !== undefined;
  return (
    <div className={styles["keyField"]}>
      <span className={styles["label"]}>API key</span>
      {asking ? (
        <NewKey {...props} canKeep={canKeep} />
      ) : (
        <div className={styles["keyLine"]}>
          <span className={styles["code"]}>
            <KeyRound aria-hidden="true" strokeWidth={2.2} />
            ends in {shown.keyEnding}
          </span>
          <Button
            variant="ghost"
            small
            aria-label="Replace the API key"
            onClick={() => {
              setReplacing(true);
            }}
          >
            Replace
          </Button>
        </div>
      )}
      <span className={styles["hint"]} id="st-key-h">
        The key is never shown again after it is saved, only its last four characters.
      </span>
    </div>
  );
}

function NewKey(props: Readonly<KeyProps & { canKeep: boolean }>): ReactNode {
  const { draft, setDraft } = props;
  const wrong = props.problem("newKey");
  return (
    <>
      <div className={styles["keyLine"]}>
        <input
          id="st-key"
          className={`${styles["inp"] ?? ""} ${styles["grow"] ?? ""}`}
          type="password"
          aria-label="New API key"
          placeholder="Paste the new key"
          autoComplete="off"
          spellCheck={false}
          maxLength={API_KEY_MAX}
          value={draft.newKey}
          {...fieldProblem("st-key", wrong, "st-key-h")}
          onChange={(event) => {
            setDraft({ ...draft, newKey: event.currentTarget.value });
          }}
        />
        {props.canKeep ? (
          <Button variant="ghost" small onClick={props.keepOldKey}>
            Keep the old key
          </Button>
        ) : null}
      </div>
      <FieldError id="st-key" error={wrong} />
    </>
  );
}
