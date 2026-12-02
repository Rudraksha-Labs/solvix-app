/**
 * Injection-shaped strings (Definition of Done, Secure): HTML, CSS, SQL, script and template
 * text. Every entry point must either refuse them or keep them as plain data, and must never
 * repeat them in an error.
 */
export const HOSTILE_STRINGS: readonly string[] = [
  "<script>alert('x')</script>",
  '"><img src=x onerror=alert(1)>',
  "</style><style>body{display:none}</style>",
  "'; DROP TABLE users; --",
  "' OR '1'='1",
  "javascript:alert(1)",
  "${process.env}{{constructor.constructor('x')()}}",
  "__proto__",
];
