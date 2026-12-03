import type { TestState } from "@/modules/question-bank";

/**
 * A Test as its actions need it (ticket 18): never its content. Shared by the server pages, which
 * pick these fields, and the client actions, which receive only them.
 */
export type ActionTest = {
  readonly id: string;
  readonly title: string;
  readonly state: TestState;
  readonly timesTaken: number;
  readonly problems: readonly string[];
};

/** Only what the actions need, so a Test's content never travels with them. */
export function actionTest(test: ActionTest): ActionTest {
  const { id, title, state, timesTaken, problems } = test;
  return { id, title, state, timesTaken, problems };
}
