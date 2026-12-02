/**
 * ADR 0010: at most `max` local variables declared in one function (default 5). Every name bound
 * by `const`, `let` or `var` in the function's own body counts, in any block and in loop heads,
 * each name of a destructuring pattern included. Parameters do not count (max-params covers
 * them), and neither do the variables of a nested function, which count for that function.
 */

const FUNCTION_TYPES = ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"];
const DEFAULT_MAX = 5;

/**
 * The variables declared in this scope and its blocks, stopping at nested functions.
 * @param {import("eslint").Scope.Scope} scope
 * @returns {number}
 */
function countDeclared(scope) {
  const own = scope.variables.filter((variable) =>
    variable.defs.some((definition) => definition.type === "Variable"),
  ).length;
  return scope.childScopes
    .filter((child) => child.type !== "function")
    .reduce((total, child) => total + countDeclared(child), own);
}

/** @type {import("eslint").Rule.RuleModule} */
export const maxVariablesPerFunction = {
  meta: {
    type: "suggestion",
    docs: { description: "Limit the number of local variables in one function (ADR 0010)." },
    schema: [
      {
        type: "object",
        properties: { max: { type: "integer", minimum: 0 } },
        additionalProperties: false,
      },
    ],
    messages: {
      tooMany:
        "This function declares {{count}} local variables; at most {{max}} are allowed. Split it or group values in one typed object.",
    },
  },
  create(context) {
    const max = context.options[0]?.max ?? DEFAULT_MAX;
    /** @param {import("estree").Node} node */
    const check = (node) => {
      const count = countDeclared(context.sourceCode.getScope(node));
      if (count > max) {
        context.report({
          node,
          messageId: "tooMany",
          data: { count: String(count), max: String(max) },
        });
      }
    };
    return Object.fromEntries(FUNCTION_TYPES.map((type) => [type, check]));
  },
};
