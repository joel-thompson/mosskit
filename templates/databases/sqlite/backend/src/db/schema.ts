import { sql } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";

export const starterMessages = sqliteTable("starter_messages", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  body: text("body").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
