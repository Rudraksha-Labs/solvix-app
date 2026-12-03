import { RuleTester } from "eslint";

import { entryPoints } from "../../eslint-rules/index.mjs";

const tester = new RuleTester();
const ROUTE = "src/app/api/students/route.ts";
const ACTIONS = "src/app/(student)/settings/actions.ts";

tester.run("entry-points", entryPoints, {
  valid: [
    { filename: ROUTE, code: "export const GET = defineRoute(schemas, handler);" },
    { filename: ROUTE, code: "export const POST = defineUploadRoute(schemas, handler);" },
    {
      filename: ROUTE,
      code: "export const POST = defineRoute(schemas, handler); export const dynamic = 'force-dynamic';",
    },
    { filename: ACTIONS, code: '"use server"; export const save = defineAction(schema, handler);' },
    {
      filename: ACTIONS,
      code: '"use server"; export const save = defineFormAction(form, handler);',
    },
    {
      filename: "src/app/(admin)/admin/admins/actions.ts",
      code: '"use server"; export const invite = defineAdminAction(form, handler);',
    },
    {
      filename: "src/app/(student)/notifications/actions.ts",
      code: '"use server"; export const open = defineStudentAction(schema, refused, handler);',
    },
    // Outside route files and "use server" files the rule says nothing.
    {
      filename: "src/lib/format.ts",
      code: "export function GET() {} export const save = async () => 1;",
    },
    { filename: "src/app/page.ts", code: '"use client"; export function Page() {}' },
  ],
  invalid: [
    {
      filename: ROUTE,
      code: "export async function GET(request) { return Response.json({}); }",
      errors: [{ messageId: "route", data: { name: "GET" } }],
    },
    {
      filename: ROUTE,
      code: "export const POST = async (request) => Response.json({});",
      errors: [{ messageId: "route", data: { name: "POST" } }],
    },
    {
      filename: ROUTE,
      code: "const handler = defineRoute(s, h); export { handler as DELETE };",
      errors: [{ messageId: "route", data: { name: "DELETE" } }],
    },
    {
      filename: ACTIONS,
      code: '"use server"; export async function save(input) { return input; }',
      errors: [{ messageId: "action", data: { name: "save" } }],
    },
    {
      filename: ACTIONS,
      code: '"use server"; export let save = defineAction(schema, handler);',
      errors: [{ messageId: "action", data: { name: "save" } }],
    },
    {
      filename: ACTIONS,
      code: '"use server"; export default defineAction(schema, handler);',
      errors: [{ messageId: "defaultExport" }],
    },
    {
      filename: "src/app/page.ts",
      code: 'export function Page() { async function save() { "use server"; } return save; }',
      errors: [{ messageId: "inline" }],
    },
  ],
});
