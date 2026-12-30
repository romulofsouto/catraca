import { char, pgTable, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";

export const partnerKeys = pgTable(
  "partner_keys",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    keyHash: char("key_hash", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("partner_keys_name_key").on(table.name),
    unique("partner_keys_key_hash_key").on(table.keyHash),
  ],
);
