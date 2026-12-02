// Bundles the worker and the migrate step into dist/ (one file each, every package inside), so
// the image runs them with plain `node`, beside Next.js's standalone server (Dockerfile).
import { build } from "esbuild";

await build({
  entryPoints: {
    worker: "src/bin/worker.ts",
    migrate: "src/bin/migrate.ts",
    "send-test-mail": "src/bin/send-test-mail.ts",
  },
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  // `server-only` is empty on the server; pg's optional native driver is never used.
  conditions: ["react-server"],
  external: ["pg-native"],
  sourcemap: true,
  logLevel: "warning",
});
