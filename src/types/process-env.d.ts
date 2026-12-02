// The one variable read straight from process.env (src/instrumentation.ts): Next.js sets it and
// inlines it in each runtime's bundle. Every other variable is read through getEnv().
declare namespace NodeJS {
  interface ProcessEnv {
    readonly NEXT_RUNTIME?: "nodejs" | "edge";
  }
}
