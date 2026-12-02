/**
 * ADR 0010: at most `max` loops in one function (default 2). `for`, `for...of`, `for...in`,
 * `while` and `do...while` all count, nested ones included. A loop inside a nested function
 * counts for that function, not for the outer one.
 */

const FUNCTION_TYPES = ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"];
const LOOP_TYPES = [
  "ForStatement",
  "ForOfStatement",
  "ForInStatement",
  "WhileStatement",
  "DoWhileStatement",
];
const DEFAULT_MAX = 2;

/** @type {import("eslint").Rule.RuleModule} */
export const maxLoopsPerFunction = {
  meta: {
    type: "suggestion",
    docs: { description: "Limit the number of loops in one function (ADR 0010)." },
    schema: [
      {
        type: "object",
        properties: { max: { type: "integer", minimum: 0 } },
        additionalProperties: false,
      },
    ],
    messages: {
      tooMany:
        "This function has {{count}} loops; at most {{max}} are allowed. Split it into smaller functions.",
    },
  },
  create(context) {
    const max = context.options[0]?.max ?? DEFAULT_MAX;
    /** Loops counted so far, one entry per function being walked. @type {number[]} */
    const counts = [];
    /** @param {import("estree").Node} node */
    const onExit = (node) => {
      const count = counts.pop() ?? 0;
      if (count <= max) return;
      const data = { count: String(count), max: String(max) };
      context.report({ node, messageId: "tooMany", data });
    };
    return Object.fromEntries([
      ...FUNCTION_TYPES.map((type) => [type, () => counts.push(0)]),
      ...FUNCTION_TYPES.map((type) => [`${type}:exit`, onExit]),
      ...LOOP_TYPES.map((type) => [
        type,
        () => counts.length > 0 && (counts[counts.length - 1] += 1),
      ]),
    ]);
  },
};
