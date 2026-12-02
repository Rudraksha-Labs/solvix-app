import { RuleTester } from "eslint";

import { maxVariablesPerFunction } from "../../eslint-rules/index.mjs";

const tester = new RuleTester();
const five = "const a = 1; const b = 2; let c = 3; var d = 4; const e = 5;";

tester.run("max-variables-per-function", maxVariablesPerFunction, {
  valid: [
    { code: `function f() { ${five} }` },
    // Parameters are not locals (max-params limits them).
    { code: `function f(p, q, r) { ${five} }` },
    // A nested function's own variables count for it, not for the outer one.
    {
      code: "function f() { const a = 1; const b = 2; const g = () => { const x = 1; const y = 2; const z = 3; const w = 4; }; }",
    },
    { code: "const f = (x) => x * 2;" },
    // Top-level declarations are not inside a function.
    { code: `${five} const six = 6;` },
    { code: "function f() { const a = 1; }", options: [{ max: 1 }] },
  ],
  invalid: [
    {
      code: `function f() { ${five} const six = 6; }`,
      errors: [{ messageId: "tooMany", data: { count: "6", max: "5" } }],
    },
    {
      // Every name of a destructuring pattern counts.
      code: "function f() { const { a, b, c } = o; const [d, e, f2] = l; }",
      errors: [{ messageId: "tooMany", data: { count: "6", max: "5" } }],
    },
    {
      // Variables in blocks and loop heads count too.
      code: "function f() { const a = 1; if (a) { const b = 2; const c = 3; } for (let i = 0; i < 2; i++) { const d = 4; const e = 5; } }",
      errors: [{ messageId: "tooMany", data: { count: "6", max: "5" } }],
    },
    {
      code: `const f = () => { ${five} let six; };`,
      errors: [{ messageId: "tooMany" }],
    },
    {
      code: "function f() { const a = 1; const b = 2; }",
      options: [{ max: 1 }],
      errors: [{ messageId: "tooMany", data: { count: "2", max: "1" } }],
    },
  ],
});
