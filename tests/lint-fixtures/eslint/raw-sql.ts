import { sql, type SQL } from "drizzle-orm";

export function byName(name: string): SQL {
  return sql.raw(`select * from users where name = '${name}'`);
}
