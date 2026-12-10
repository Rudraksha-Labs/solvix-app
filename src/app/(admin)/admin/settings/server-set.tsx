import type { ReactNode } from "react";

import { AI_PROVIDER_WORDS } from "@/lib/forms/ai-provider";

import { ConnectionTest } from "./connection-test";
import { Group } from "./parts";
import styles from "./settings.module.css";
import { Steady } from "./steady";
import type { ServerAiShown } from "./words";

/**
 * Settings › AI Provider when the server's environment sets it (owner, 10 December 2026; ADR 0003
 * revised): what Marking uses, read only, the key shown only by its last four characters. It is
 * changed in the server's environment (PROVIDER, MODEL, API_KEY, TEMPERATURE,
 * CALLS_PER_MINUTE) and a restart; the saved Setting is not used meanwhile.
 */
export function ServerSetProvider({
  server,
  checklistVersion,
}: Readonly<{ server: NonNullable<ServerAiShown>; checklistVersion: number }>): ReactNode {
  return (
    <>
      <Group first title="Set by the server">
        <ServerFacts server={server} />
        <p className={styles["hint"]}>
          These come from the server&apos;s environment (PROVIDER, MODEL, API_KEY, TEMPERATURE,
          CALLS_PER_MINUTE) and are used instead of anything saved here. To change them, change the
          environment and restart the server.
        </p>
      </Group>
      <ConnectionTest
        draft={{
          provider: server.provider,
          model: server.model,
          callsPerMinute: String(server.callsPerMinute),
          newKey: "",
        }}
      />
      <Steady
        model={server.model}
        checklistVersion={checklistVersion}
        temperature={server.temperature}
      />
    </>
  );
}

function ServerFacts({ server }: Readonly<{ server: NonNullable<ServerAiShown> }>): ReactNode {
  return (
    <dl className={styles["facts"]}>
      <div>
        <dt>AI Provider</dt>
        <dd>{AI_PROVIDER_WORDS[server.provider]}</dd>
      </div>
      <div>
        <dt>Model</dt>
        <dd className={styles["num"]}>{server.model}</dd>
      </div>
      <div>
        <dt>Calls a minute</dt>
        <dd className={styles["num"]}>{server.callsPerMinute}</dd>
      </div>
      <div>
        <dt>API key</dt>
        <dd className={styles["num"]}>Ending in {server.keyEnding}</dd>
      </div>
    </dl>
  );
}
