import { z } from "zod";

import {
  AI_PROVIDERS,
  API_KEY_MAX,
  API_KEY_MIN,
  CALLS_PER_MINUTE_MAX,
  MODEL_MAX,
  modelProblem,
} from "@/lib/forms/ai-models";

/**
 * The environment, checked with Zod at start-up (ADR 0010): the application and the worker
 * refuse to start with a missing or wrong value. Only this file reads process.env.
 */

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const MAX_PORT = 65_535;
const MIN_SECRET_LENGTH = 8;
const MIN_SESSION_SECRET_LENGTH = 32;

const httpUrl = z.url({ protocol: /^https?$/ });

const SMTP_LOGIN = ["SMTP_USER", "SMTP_PASSWORD"] as const;
/** The AI Provider set by the server (owner, 10 December 2026); the first two are needed. */
const AI_FROM_ENV = ["PROVIDER", "API_KEY", "MODEL", "TEMPERATURE", "CALLS_PER_MINUTE"] as const;
const TEMPERATURE_MAX = 2;

/** Where the site runs when it runs on this machine. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

type AiFromEnv = Readonly<
  Partial<Record<(typeof AI_FROM_ENV)[number], string | number | undefined>>
>;

/** The server's AI Provider: none of it, or at least the provider and key, with a pinned model. */
function aiFromEnvRule(env: AiFromEnv, context: z.RefinementCtx): void {
  const given = AI_FROM_ENV.filter((name) => env[name] !== undefined);
  if (given.length === 0) return;
  for (const name of ["PROVIDER", "API_KEY"] as const)
    if (env[name] === undefined)
      context.addIssue({
        code: "custom",
        path: [name],
        message: "Needed with the other AI Provider values.",
      });
  const provider = AI_PROVIDERS.find((one) => one === env.PROVIDER);
  const model = env.MODEL;
  if (provider !== undefined && typeof model === "string" && modelProblem(provider, model) !== null)
    context.addIssue({ code: "custom", path: ["MODEL"], message: "Not a pinned model." });
}

export const envSchema = z
  .strictObject({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    /** The site's own address; every change must come from this origin. */
    APP_URL: httpUrl,
    DATABASE_URL: z.string().regex(/^postgres(?:ql)?:\/\/\S+$/),
    LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
    SMTP_HOST: z.string().min(1).max(255),
    SMTP_PORT: z.coerce.number().int().min(1).max(MAX_PORT),
    /** The mail account's login; both or neither (the local mail catcher needs none). */
    SMTP_USER: z.string().min(1).max(255).optional(),
    SMTP_PASSWORD: z.string().min(MIN_SECRET_LENGTH).max(255).optional(),
    MAIL_FROM: z.email(),
    /** Where a reply to any Solvix email goes: Support's mailbox (decision 226). */
    MAIL_REPLY_TO: z.email(),
    /** The S3-compatible store (Cloudflare R2 in production, MinIO locally). */
    STORAGE_ENDPOINT: httpUrl,
    /**
     * Where the server itself reaches the store, when not at STORAGE_ENDPOINT (in Docker the
     * browser's address is not the containers'). Signed addresses always name STORAGE_ENDPOINT.
     */
    STORAGE_INTERNAL_ENDPOINT: httpUrl.optional(),
    STORAGE_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/),
    STORAGE_REGION: z.string().min(1).max(64),
    STORAGE_ACCESS_KEY_ID: z.string().min(1).max(256),
    STORAGE_SECRET_ACCESS_KEY: z.string().min(MIN_SECRET_LENGTH).max(256),
    /**
     * A YouTube Data API key (ticket 26): with it a Listening video's check also says how long it
     * is and whether it is unlisted; without it YouTube's oEmbed says only whether it plays.
     */
    YOUTUBE_API_KEY: z
      .string()
      .regex(/^[A-Za-z0-9_-]{20,100}$/)
      .optional(),
    /**
     * Seals the AI Provider's API key before it is stored (ticket 30; ADR 0006): 32 random bytes
     * in base64 (`openssl rand -base64 32`). Without it an API key cannot be saved.
     */
    SETTINGS_ENCRYPTION_KEY: z
      .string()
      .regex(/^[A-Za-z0-9+/]{43}=$/)
      .optional(),
    /**
     * The local stand-in for the AI Provider (ticket 31): "on" makes the worker mark Writing with
     * a fixed stand-in that calls nobody, so the local stack shows a Marking without a key. Only
     * when the site runs on this machine; never in production.
     */
    AI_STAND_IN: z.enum(["on", "off"]).default("off"),
    /**
     * The AI Provider set by the server (owner, 10 December 2026; ADR 0003 revised): when
     * PROVIDER and API_KEY are given, Marking uses them and not the Setting, and the
     * Settings page shows them without the key. MODEL and CALLS_PER_MINUTE default to the
     * provider's suggestion; TEMPERATURE to 0 (randomness off).
     */
    PROVIDER: z.enum(AI_PROVIDERS).optional(),
    API_KEY: z
      .string()
      .min(API_KEY_MIN)
      .max(API_KEY_MAX)
      .regex(/^[\x21-\x7e]+$/)
      .optional(),
    MODEL: z.string().max(MODEL_MAX).optional(),
    TEMPERATURE: z.coerce.number().min(0).max(TEMPERATURE_MAX).optional(),
    CALLS_PER_MINUTE: z.coerce.number().int().min(1).max(CALLS_PER_MINUTE_MAX).optional(),
    /** Signs the session cookies (Better Auth's secret); a deploy value, never in the repository. */
    SESSION_SECRET: z.string().min(MIN_SESSION_SECRET_LENGTH).max(256),
    /**
     * The first Admin's name, email and password (story 173), read only by the migrate step.
     * Unchecked here on purpose: a wrong value is reported by that step and never stops a deploy.
     */
    FIRST_ADMIN_NAME: z.string().optional(),
    FIRST_ADMIN_EMAIL: z.string().optional(),
    FIRST_ADMIN_PASSWORD: z.string().optional(),
    /**
     * The password every demo Student shares (ticket 45), read only by `pnpm seed` on this
     * machine. Unchecked here on purpose: the seed reports a missing or short one.
     */
    SEED_STUDENT_PASSWORD: z.string().optional(),
  })
  .superRefine(aiFromEnvRule)
  .superRefine((env, context) => {
    if (env.AI_STAND_IN === "on" && !LOCAL_HOSTS.has(new URL(env.APP_URL).hostname))
      context.addIssue({ code: "custom", path: ["AI_STAND_IN"], message: "Only on this machine." });
    const given = SMTP_LOGIN.filter((name) => env[name] !== undefined);
    if (given.length !== 1) return;
    const missing = SMTP_LOGIN.filter((name) => env[name] === undefined);
    context.addIssue({ code: "custom", path: [...missing], message: "Give both or neither." });
  });

export type Env = z.infer<typeof envSchema>;
type EnvSource = Readonly<Partial<Record<string, string>>>;

/** Thrown at start-up; names the variables that are wrong, never their values. */
export class EnvError extends Error {
  readonly names: readonly string[];

  constructor(names: readonly string[]) {
    super(`Missing or wrong environment variables: ${names.join(", ")}`);
    this.name = "EnvError";
    this.names = names;
  }
}

/** Only the variables the schema knows; an empty value counts as missing. */
function pick(source: EnvSource): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.keys(envSchema.shape).map((name) => {
      const value = source[name];
      return [name, value === "" ? undefined : value];
    }),
  );
}

export function parseEnv(source: EnvSource): Env {
  const result = envSchema.safeParse(pick(source));
  if (result.success) return result.data;
  const names = new Set(result.error.issues.map((issue) => String(issue.path[0] ?? "environment")));
  throw new EnvError([...names].sort());
}

let current: Env | undefined;

/** The checked environment of this process, parsed once. */
export function getEnv(): Env {
  current ??= parseEnv(process.env);
  return current;
}

/** The origin every change must come from, e.g. `https://solvix.example`. */
export function appOrigin(env: Env = getEnv()): string {
  return new URL(env.APP_URL).origin;
}
