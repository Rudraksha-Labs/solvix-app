import { RuleTester } from "eslint";

import { maxLoopsPerFunction } from "../../eslint-rules/index.mjs";

const tester = new RuleTester();
const twoLoops = "for (;;) {} while (x) {}";

tester.run("max-loops-per-function", maxLoopsPerFunction, {
  valid: [
    { code: `function f() { ${twoLoops} }` },
    { code: "function f() { for (const a of b) { for (const c of a) {} } }" },
    // A nested function's loops count for that function, not the outer one.
    { code: `function f() { ${twoLoops} const g = () => { for (;;) {} }; }` },
    { code: `const f = () => { do {} while (x); for (const k in o) {} };` },
    // Array methods are not loops in this rule's sense.
    { code: "function f() { a.forEach(() => {}); a.map(() => 1); for (;;) {} for (;;) {} }" },
    { code: "for (;;) {} for (;;) {} for (;;) {}" },
    { code: "function f() { for (;;) {} }", options: [{ max: 1 }] },
  ],
  invalid: [
    {
      code: `function f() { ${twoLoops} do {} while (x); }`,
      errors: [{ messageId: "tooMany", data: { count: "3", max: "2" } }],
    },
    {
      code: "const f = function () { for (const a of b) { for (const c of a) { while (c) {} } } };",
      errors: [{ messageId: "tooMany" }],
    },
    {
      code: "const f = () => { for (const k in o) {} for (;;) {} for (const v of o) {} };",
      errors: [{ messageId: "tooMany" }],
    },
    {
      code: "function f() { for (;;) {} for (;;) {} }",
      options: [{ max: 1 }],
      errors: [{ messageId: "tooMany", data: { count: "2", max: "1" } }],
    },
    {
      // Only the inner function breaks the rule.
      code: `function outer() { function inner() { ${twoLoops} for (;;) {} } }`,
      errors: [{ messageId: "tooMany", line: 1, column: 20 }],
    },
  ],
});
