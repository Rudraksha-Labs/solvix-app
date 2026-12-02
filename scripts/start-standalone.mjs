// `pnpm start`: runs the production server that `pnpm build` made, as the image does. The
// standalone server does not copy the static files, so they are copied beside it first.
// Settings come from the shell, or from .env.local when it exists.
import { spawn } from "node:child_process";
import { cpSync, existsSync } from "node:fs";

const STANDALONE = ".next/standalone";

if (!existsSync(`${STANDALONE}/server.js`)) {
  process.stderr.write("Run `pnpm build` first.\n");
  process.exit(1);
}
cpSync(".next/static", `${STANDALONE}/.next/static`, { recursive: true });
if (existsSync("public")) cpSync("public", `${STANDALONE}/public`, { recursive: true });
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const server = spawn(process.execPath, ["server.js"], { cwd: STANDALONE, stdio: "inherit" });
server.on("exit", (code) => process.exit(code ?? 1));
