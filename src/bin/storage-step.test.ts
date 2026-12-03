import { memoryLogger } from "@tests/support/memory-logger";
import { testBucket } from "@tests/support/storage-bucket";

import { storageStep } from "./storage-step";

/** Ticket 16: the migrate step makes the file store's bucket when it is missing (MinIO locally). */

const config = testBucket("solvix-step", { create: false });

describe("the migrate step's file store", () => {
  it("creates the bucket once, then finds it ready", async () => {
    const memory = memoryLogger();
    expect(await storageStep({ config, logger: memory.logger })).toBe("created");
    expect(await storageStep({ config, logger: memory.logger })).toBe("ready");
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({ message: "file store ready", bucket: "created" }),
    );
  });

  it("never throws, and never logs the keys, when the store cannot be reached", async () => {
    const memory = memoryLogger();
    const outcome = await storageStep({
      config: { ...config, endpoint: "http://127.0.0.1:1" },
      logger: memory.logger,
    });
    expect(outcome).toBe("failed");
    expect(memory.text()).toContain("file store not ready");
    expect(memory.text()).not.toContain(config.secretAccessKey);
  });
});
