/**
 * Runs once when the Next.js server starts, before it answers any request. In the Node.js
 * runtime it checks the environment (instrumentation-node.ts), so the application refuses to
 * start with a missing or wrong value (ADR 0010). Next.js inlines NEXT_RUNTIME, which keeps the
 * Node.js-only logger out of the edge bundle.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkEnvironmentAtStart } = await import("./instrumentation-node");
    checkEnvironmentAtStart();
  }
}
