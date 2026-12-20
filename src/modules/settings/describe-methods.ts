import { PROVIDERS, type PaymentMethod } from "@/lib/forms/payment-methods";

/**
 * Payment Methods in words for the history (Payment Methods work, story 17): a line for each
 * method added or removed, and for each method kept whose name, payment app, picture, steps or
 * place changed. A method is known by its id, so a rename is a rename, not a removal. A place is
 * counted among the methods kept, so removing one does not say the others moved. A picture and
 * long steps are said to have changed, not repeated.
 */

const NONE = "none";

type Pair = readonly [what: string, from: string, to: string];

function stepsWords(steps: string, earlier: boolean): string {
  if (steps === "") return "empty";
  return earlier ? "The earlier steps" : "New steps";
}

/** What changed in one method kept by the save, labelled with its new name. */
function keptPairs(from: PaymentMethod, to: PaymentMethod): Pair[] {
  const named = (what: string) => `${to.name}: ${what}`;
  const picture = from.pictureFileId === to.pictureFileId;
  return [
    [`${from.name}: name`, from.name, to.name],
    [named("payment app"), PROVIDERS[from.provider].label, PROVIDERS[to.provider].label],
    [named("payment picture"), picture ? "" : "The earlier picture", picture ? "" : "New picture"],
    [
      named("steps"),
      from.steps === to.steps ? "" : stepsWords(from.steps, true),
      from.steps === to.steps ? "" : stepsWords(to.steps, false),
    ],
  ];
}

/** Each kept method's place among the kept ones, before and after, by id. */
function placePairs(from: readonly PaymentMethod[], to: readonly PaymentMethod[]): Pair[] {
  const kept = (list: readonly PaymentMethod[], other: readonly PaymentMethod[]) =>
    list.filter((method) => other.some((each) => each.id === method.id)).map((each) => each.id);
  const before = kept(from, to);
  return to
    .filter((method) => before.includes(method.id))
    .map((method, index): Pair => {
      const was = before.indexOf(method.id);
      return [`${method.name}: place`, String(was + 1), String(index + 1)];
    });
}

export function methodPairs(from: readonly PaymentMethod[], to: readonly PaymentMethod[]): Pair[] {
  const byId = (list: readonly PaymentMethod[], id: string) =>
    list.find((method) => method.id === id);
  const removed = from
    .filter((method) => byId(to, method.id) === undefined)
    .map((method): Pair => ["Payment method removed", method.name, NONE]);
  const changed = to.flatMap((method): Pair[] => {
    const was = byId(from, method.id);
    return was === undefined
      ? [["Payment method added", NONE, method.name]]
      : keptPairs(was, method);
  });
  return [...removed, ...changed, ...placePairs(from, to)];
}
