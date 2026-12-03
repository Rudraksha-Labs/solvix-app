/** Solvix's own lint rules (ADR 0010), used as the `solvix` plugin in eslint.config.mjs. */
import { entryPoints } from "./entry-points.mjs";
import { maxLoopsPerFunction } from "./max-loops-per-function.mjs";
import { maxVariablesPerFunction } from "./max-variables-per-function.mjs";
import { moduleBoundaries } from "./module-boundaries.mjs";
import { tierRules } from "./tier-rules.mjs";

const plugin = {
  meta: { name: "solvix" },
  rules: {
    "entry-points": entryPoints,
    "max-loops-per-function": maxLoopsPerFunction,
    "max-variables-per-function": maxVariablesPerFunction,
    "module-boundaries": moduleBoundaries,
    "tier-rules": tierRules,
  },
};

export { entryPoints, maxLoopsPerFunction, maxVariablesPerFunction, moduleBoundaries, tierRules };
export default plugin;
