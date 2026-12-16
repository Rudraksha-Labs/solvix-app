import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * The Files module's table (ticket 16). Used by no other module (`solvix/module-boundaries`):
 * another module keeps only a file's id and reaches the file through this module's interface.
 */

/**
 * A private file (spec, Security): its kind, who uploaded it, and where its object is. It is
 * `waiting` from when an upload address is given until the upload is checked, then `stored`
 * under a new random key (the upload's own key is never read from again). Nothing here comes
 * from the uploader's file name. A file never attached to anything is removed after a day.
 */
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    state: text("state").notNull(),
    /** The Admin or Student who uploaded it (Accounts' user). */
    uploadedBy: uuid("uploaded_by").notNull(),
    /** While waiting: the declared type and size the upload address was signed for. */
    declaredType: text("declared_type"),
    declaredBytes: integer("declared_bytes"),
    incomingKey: text("incoming_key"),
    /** Once stored: the real format found in the content, its size and its object. */
    format: text("format"),
    bytes: integer("bytes"),
    storedKey: text("stored_key"),
    /** Once stored: the SHA-256 of its content, so one recording kept twice is known (ticket 03). */
    digest: text("digest"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    storedAt: timestamp("stored_at", { withTimezone: true }),
    attachedAt: timestamp("attached_at", { withTimezone: true }),
  },
  (table) => [
    index("files_digest_idx").on(table.digest),
    index("files_unattached_idx")
      .on(table.createdAt)
      .where(sql`${table.attachedAt} is null`),
    check("files_kind", sql`${table.kind} in ('image', 'audio', 'proof', 'screenshot')`),
    check(
      "files_state",
      sql`(${table.state} = 'waiting' and ${table.incomingKey} is not null) or (${table.state} = 'stored' and ${table.storedKey} is not null and ${table.format} is not null and ${table.bytes} is not null)`,
    ),
    check("files_attached_stored", sql`${table.attachedAt} is null or ${table.state} = 'stored'`),
  ],
);
