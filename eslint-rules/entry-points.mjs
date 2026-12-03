/**
 * ADR 0010: every entry point is written through the shared helpers in `src/lib/entry`, so none
 * can be added without a Zod schema.
 *
 * - In a route handler file (`route.ts`), every exported HTTP method must be
 *   `export const GET = defineRoute(...)`, or `defineUploadRoute(...)` for a route whose body is
 *   a file.
 * - In a "use server" file, every export must be `export const name = defineAction(...)`,
 *   `defineFormAction(...)` or, in the admin area, `defineAdminAction(...)` (which wraps
 *   defineFormAction with the admin guard), or on the Student side `defineStudentAction(...)`
 *   (which wraps defineAction with the Student check).
 * - A "use server" directive inside a function (an inline server action) is refused: actions
 *   live in "use server" files, written with the helpers.
 */

const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
const ROUTE_HELPERS = new Set(["defineRoute", "defineUploadRoute"]);
const ACTION_HELPERS = new Set([
  "defineAction",
  "defineFormAction",
  "defineAdminAction",
  "defineStudentAction",
]);
const ROUTE_FILE = /(^|[\\/])route\.tsx?$/;

/** @param {import("estree").Node | null | undefined} node */
function calleeName(node) {
  if (node?.type !== "CallExpression") return null;
  return node.callee.type === "Identifier" ? node.callee.name : null;
}

/** @param {import("estree").Node[]} body */
function hasUseServer(body) {
  return body.some(
    (statement) => statement.type === "ExpressionStatement" && statement.directive === "use server",
  );
}

/**
 * Each name an export statement makes, with the value it is set to when it is a `const`.
 * @param {import("estree").ExportNamedDeclaration} node
 * @returns {{ name: string, init: import("estree").Node | null, node: import("estree").Node }[]}
 */
function exportsOf(node) {
  const declaration = node.declaration;
  if (declaration?.type === "VariableDeclaration") {
    return declaration.declarations.map((item) => ({
      name: item.id.type === "Identifier" ? item.id.name : "",
      init: declaration.kind === "const" ? (item.init ?? null) : null,
      node: item,
    }));
  }
  if (declaration?.type === "FunctionDeclaration" || declaration?.type === "ClassDeclaration") {
    return [{ name: declaration.id?.name ?? "", init: null, node: declaration }];
  }
  return node.specifiers.map((specifier) => ({
    name: specifier.exported.type === "Identifier" ? specifier.exported.name : "",
    init: null,
    node: specifier,
  }));
}

/** @type {import("eslint").Rule.RuleModule} */
export const entryPoints = {
  meta: {
    type: "problem",
    docs: { description: "Entry points must be written with the shared helpers (ADR 0010)." },
    schema: [],
    messages: {
      route:
        "Write the {{name}} route handler as `export const {{name}} = defineRoute(schemas, handler)`.",
      action:
        "Write the server action {{name}} as `export const {{name}} = defineAction(schema, handler)`.",
      inline:
        'Inline server actions are not allowed. Put the action in a "use server" file and write it with defineAction.',
      defaultExport:
        'A "use server" file may not have a default export; export each action by name with defineAction.',
    },
  },
  create(context) {
    const isRouteFile = ROUTE_FILE.test(context.filename);
    let isActionFile = false;
    /** @param {{ name: string, init: import("estree").Node | null, node: import("estree").Node }} item */
    const checkExport = (item) => {
      const helper = calleeName(item.init);
      if (isRouteFile && HTTP_METHODS.has(item.name) && !ROUTE_HELPERS.has(helper ?? "")) {
        context.report({ node: item.node, messageId: "route", data: { name: item.name } });
      }
      if (isActionFile && !ACTION_HELPERS.has(helper ?? "")) {
        context.report({ node: item.node, messageId: "action", data: { name: item.name } });
      }
    };
    /** @param {import("estree").Function} node */
    const checkInline = (node) => {
      if (node.body.type === "BlockStatement" && hasUseServer(node.body.body)) {
        context.report({ node, messageId: "inline" });
      }
    };
    return {
      Program(node) {
        isActionFile = hasUseServer(node.body);
      },
      ExportNamedDeclaration(node) {
        exportsOf(node).forEach(checkExport);
      },
      ExportDefaultDeclaration(node) {
        if (isActionFile) context.report({ node, messageId: "defaultExport" });
      },
      FunctionDeclaration: checkInline,
      FunctionExpression: checkInline,
      ArrowFunctionExpression: checkInline,
    };
  },
};
