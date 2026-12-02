/** Solvix's own lint rules (ADR 0010), used as the `solvix` plugin in eslint.config.mjs. */
import { entryPoints } from "./entry-points.mjs";
import { maxLoopsPerFunction } from "./max-loops-per-function.mjs";
import { maxVariablesPerFunction } from "./max-variables-per-function.mjs";
import { moduleBoundaries } from "./module-boundaries.mjs";

const plugin = {
  meta: { name: "solvix" },
  rules: {
    "entry-points": entryPoints,
    "max-loops-per-function": maxLoopsPerFunction,
    "max-variables-per-function": maxVariablesPerFunction,
    "module-boundaries": moduleBoundaries,
  },
};

export { entryPoints, maxLoopsPerFunction, maxVariablesPerFunction, moduleBoundaries };
export default plugin;
