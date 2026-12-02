/**
 * ADR 0001 and ADR 0010: module boundaries.
 *
 * - A domain module (`src/modules/<name>`) is used only through its public interface, its
 *   `index.ts`: `import { ... } from "@/modules/<name>"`. Other files reach none of its files.
 * - A `tables.ts` file (a module's or a `src/lib` part's database tables) is imported only from
 *   inside its own folder, so no module reads another's tables.
 */
import path from "node:path";

const MODULES_FOLDER = "src/modules/";
const INDEX_NAMES = new Set(["index", "index.ts", "index.tsx"]);
const TABLES_NAMES = new Set(["tables", "tables.ts"]);

/**
 * The imported path relative to the project, or null for a package.
 * @param {string} source @param {string} fromFile @param {string} root
 */
function resolveTarget(source, fromFile, root) {
  if (source.startsWith("@/")) return path.posix.join("src", source.slice(2));
  if (!source.startsWith(".")) return null;
  const absolute = path.resolve(path.dirname(fromFile), source);
  return path.relative(root, absolute).split(path.sep).join("/");
}

/** @param {string} relative */
function moduleOf(relative) {
  if (!relative.startsWith(MODULES_FOLDER)) return null;
  const [name = "", ...rest] = relative.slice(MODULES_FOLDER.length).split("/");
  return { name, rest: rest.join("/") };
}

/** @param {string} target @param {string} from */
function problemFor(target, from) {
  const targetModule = moduleOf(target);
  const fromModule = moduleOf(from);
  const sameModule = targetModule !== null && fromModule?.name === targetModule.name;
  if (
    targetModule !== null &&
    !sameModule &&
    targetModule.rest !== "" &&
    !INDEX_NAMES.has(targetModule.rest)
  ) {
    return { messageId: "deepImport", data: { name: targetModule.name } };
  }
  const tablesFolder = path.posix.dirname(target);
  if (TABLES_NAMES.has(path.posix.basename(target)) && !from.startsWith(`${tablesFolder}/`)) {
    return { messageId: "foreignTables", data: { folder: tablesFolder } };
  }
  return null;
}

/** @type {import("eslint").Rule.RuleModule} */
export const moduleBoundaries = {
  meta: {
    type: "problem",
    docs: { description: "Use a module only through its index, and tables only in their folder." },
    schema: [],
    messages: {
      deepImport:
        'Use the {{name}} module through its public interface: import from "@/modules/{{name}}".',
      foreignTables:
        "Only files in {{folder}} may use its tables. Ask that module through its interface instead.",
    },
  },
  create(context) {
    const root = context.cwd;
    const from = path.relative(root, context.filename).split(path.sep).join("/");
    /** @param {import("estree").Node} node @param {unknown} value */
    const check = (node, value) => {
      if (typeof value !== "string") return;
      const target = resolveTarget(value, context.filename, root);
      const problem = target === null ? null : problemFor(target, from);
      if (problem !== null) context.report({ node, ...problem });
    };
    return {
      ImportDeclaration: (node) => check(node.source, node.source.value),
      ExportNamedDeclaration: (node) => check(node, node.source?.value),
      ExportAllDeclaration: (node) => check(node.source, node.source.value),
      ImportExpression: (node) =>
        check(node.source, node.source.type === "Literal" ? node.source.value : null),
    };
  },
};
