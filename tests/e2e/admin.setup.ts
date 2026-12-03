import { existsSync } from "node:fs";

import { test as setup } from "@playwright/test";

import { ADMIN_SESSION, logInAsFirstAdmin, withBase } from "./support/admin";

// The first Admin's session, shared by the admin journeys. A session kept from an earlier run is
// used again while it still opens the admin area; otherwise the first Admin logs in once.
setup("have the first Admin's session", async ({ browser, baseURL }) => {
  if (existsSync(ADMIN_SESSION)) {
    const kept = await browser.newContext({ ...withBase(baseURL), storageState: ADMIN_SESSION });
    const status = (await (await kept.newPage()).goto("/admin"))?.status();
    await kept.close();
    if (status === 200) return;
  }
  const context = await browser.newContext({
    ...withBase(baseURL),
    extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.8" },
  });
  await logInAsFirstAdmin(await context.newPage());
  await context.storageState({ path: ADMIN_SESSION });
  await context.close();
});
