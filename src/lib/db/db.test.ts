import { freshTestDatabase } from "@tests/support/database";

import { connectDatabase, databaseAnswers, getDatabase, runMigrations } from "./index";

const database = freshTestDatabase();

describe("the database connection", () => {
  it("answers when PostgreSQL is up", async () => {
    expect(await databaseAnswers(database().db)).toBe(true);
  });

  it("says so, without throwing, when PostgreSQL cannot be reached", async () => {
    const unreachable = connectDatabase("postgres://nobody:nothing@127.0.0.1:1/none", 1);
    expect(await databaseAnswers(unreachable.db)).toBe(false);
    await unreachable.close();
  });

  it("runs migrations again without changing anything", async () => {
    await expect(runMigrations(database().db)).resolves.toBeUndefined();
  });

  it("opens one shared connection for the process, from the environment", () => {
    expect(getDatabase()).toBe(getDatabase());
  });
});
