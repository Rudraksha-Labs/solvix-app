import { appOrigin, EnvError, getEnv, parseEnv } from "./env";

const GOOD = {
  APP_URL: "https://solvix.example",
  DATABASE_URL: "postgres://solvix:pw@db:5432/solvix",
  SMTP_HOST: "smtp.example",
  SMTP_PORT: "587",
  MAIL_FROM: "no-reply@solvix.example",
  MAIL_REPLY_TO: "support@solvix.example",
  STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
  STORAGE_BUCKET: "solvix-files",
  STORAGE_REGION: "auto",
  STORAGE_ACCESS_KEY_ID: "key-id",
  STORAGE_SECRET_ACCESS_KEY: "a-long-secret-value",
  SESSION_SECRET: "a-session-secret-of-at-least-32-chars",
};

function namesRefused(source: Record<string, string>): readonly string[] {
  try {
    parseEnv(source);
    return [];
  } catch (error) {
    return error instanceof EnvError ? error.names : ["not an EnvError"];
  }
}

describe("parseEnv", () => {
  it("reads every setting, with defaults for the optional ones", () => {
    expect(parseEnv(GOOD)).toMatchObject({
      NODE_ENV: "development",
      LOG_LEVEL: "info",
      SMTP_PORT: 587,
    });
  });

  it("ignores variables it does not know", () => {
    expect(parseEnv({ ...GOOD, PATH: "/usr/bin", HOME: "/root" })).not.toHaveProperty("PATH");
  });

  it("refuses to start without a required setting, naming it", () => {
    const missing = Object.fromEntries(
      Object.entries(GOOD).filter(([name]) => name !== "DATABASE_URL"),
    );
    expect(namesRefused(missing)).toEqual(["DATABASE_URL"]);
  });

  it("treats an empty value as missing", () => {
    expect(namesRefused({ ...GOOD, MAIL_FROM: "" })).toEqual(["MAIL_FROM"]);
    expect(namesRefused({ ...GOOD, MAIL_REPLY_TO: "support" })).toEqual(["MAIL_REPLY_TO"]);
  });

  it.each([
    ["APP_URL", "ftp://solvix.example"],
    ["DATABASE_URL", "mysql://db"],
    ["SMTP_PORT", "70000"],
    ["LOG_LEVEL", "verbose"],
    ["NODE_ENV", "staging"],
    ["STORAGE_BUCKET", "Not A Bucket"],
    ["STORAGE_INTERNAL_ENDPOINT", "minio:9000"],
    ["STORAGE_SECRET_ACCESS_KEY", "short"],
    ["SESSION_SECRET", "shorter-than-thirty-two-chars"],
    ["YOUTUBE_API_KEY", "short"],
    ["SETTINGS_ENCRYPTION_KEY", "too-short"],
    ["SETTINGS_ENCRYPTION_KEY", "c2l4dGVlbiBieXRlcyBvbmx5IQ=="],
    ["YOUTUBE_API_KEY", "AIzaSy key with spaces and &=signs"],
  ])("refuses a wrong %s", (name, value) => {
    expect(namesRefused({ ...GOOD, [name]: value })).toEqual([name]);
  });

  it("reaches the file store at its own address only when one is given", () => {
    expect(parseEnv(GOOD).STORAGE_INTERNAL_ENDPOINT).toBeUndefined();
    expect(parseEnv({ ...GOOD, STORAGE_INTERNAL_ENDPOINT: "http://minio:9000" })).toMatchObject({
      STORAGE_INTERNAL_ENDPOINT: "http://minio:9000",
    });
  });

  it("asks YouTube's Data API only when a key is given (ticket 26)", () => {
    expect(parseEnv(GOOD).YOUTUBE_API_KEY).toBeUndefined();
    const key = "AIzaSyA-local_example_key_0123456789";
    expect(parseEnv({ ...GOOD, YOUTUBE_API_KEY: key }).YOUTUBE_API_KEY).toBe(key);
  });

  it("reads the key that seals the AI Provider's API key, only when given (ticket 30)", () => {
    expect(parseEnv(GOOD).SETTINGS_ENCRYPTION_KEY).toBeUndefined();
    const key = Buffer.alloc(32, 7).toString("base64");
    expect(parseEnv({ ...GOOD, SETTINGS_ENCRYPTION_KEY: key }).SETTINGS_ENCRYPTION_KEY).toBe(key);
  });

  it("marks Writing with the local stand-in only when asked, and only on this machine (ticket 31)", () => {
    expect(parseEnv(GOOD).AI_STAND_IN).toBe("off");
    const local = { ...GOOD, APP_URL: "http://localhost:3000", AI_STAND_IN: "on" };
    expect(parseEnv(local).AI_STAND_IN).toBe("on");
    expect(parseEnv({ ...local, APP_URL: "http://127.0.0.1:3000" }).AI_STAND_IN).toBe("on");
    expect(namesRefused({ ...GOOD, AI_STAND_IN: "on" })).toEqual(["AI_STAND_IN"]);
    expect(namesRefused({ ...local, AI_STAND_IN: "yes" })).toEqual(["AI_STAND_IN"]);
  });

  it("logs in to the mail server only when both its user and password are given", () => {
    expect(parseEnv(GOOD).SMTP_USER).toBeUndefined();
    expect(
      parseEnv({ ...GOOD, SMTP_USER: "mailer", SMTP_PASSWORD: "a-mail-password" }),
    ).toMatchObject({ SMTP_USER: "mailer", SMTP_PASSWORD: "a-mail-password" });
    expect(namesRefused({ ...GOOD, SMTP_USER: "mailer" })).toEqual(["SMTP_PASSWORD"]);
    expect(namesRefused({ ...GOOD, SMTP_PASSWORD: "a-mail-password" })).toEqual(["SMTP_USER"]);
  });

  it("reads the first Admin's three deploy values, and never refuses to start because of them", () => {
    const values = {
      FIRST_ADMIN_NAME: "Asha Admin",
      FIRST_ADMIN_EMAIL: "not an email",
      FIRST_ADMIN_PASSWORD: "short",
    };
    expect(parseEnv({ ...GOOD, ...values })).toMatchObject(values);
    expect(parseEnv(GOOD).FIRST_ADMIN_EMAIL).toBeUndefined();
  });

  it("names the wrong settings in its message, never their values", () => {
    expect(() => parseEnv({ ...GOOD, STORAGE_SECRET_ACCESS_KEY: "leak" })).toThrow(
      "Missing or wrong environment variables: STORAGE_SECRET_ACCESS_KEY",
    );
    expect(() => parseEnv({ ...GOOD, STORAGE_SECRET_ACCESS_KEY: "leak" })).not.toThrow(/leak/);
  });
});

describe("getEnv and appOrigin", () => {
  it("parses this process's environment once", () => {
    expect(getEnv()).toBe(getEnv());
    expect(getEnv().APP_URL).toBe("http://localhost:3000");
  });

  it("gives the origin every change must come from", () => {
    expect(appOrigin(parseEnv({ ...GOOD, APP_URL: "https://solvix.example/some/path" }))).toBe(
      "https://solvix.example",
    );
    expect(appOrigin()).toBe("http://localhost:3000");
  });
});
