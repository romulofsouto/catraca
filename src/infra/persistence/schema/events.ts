import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { accounts } from "./accounts";

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey(),
    ownerId: uuid("owner_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    location: varchar("location", { length: 160 }).notNull(),
    capacity: integer("capacity").notNull(),
    priceCents: integer("price_cents").notNull(),
    status: varchar("status", {
      length: 20,
      enum: ["draft", "published", "cancelled"],
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "events_owner_id_fkey",
      columns: [table.ownerId],
      foreignColumns: [accounts.id],
    }),
    check("events_capacity_check", sql`${table.capacity} BETWEEN 1 AND 100000`),
    check("events_price_cents_check", sql`${table.priceCents} BETWEEN 1 AND 10000000`),
    check("events_status_check", sql`${table.status} IN ('draft', 'published', 'cancelled')`),
    index("events_owner_id_starts_at_idx").on(table.ownerId, table.startsAt),
    index("events_on_sale_idx").on(table.startsAt).where(sql`${table.status} = 'published'`),
  ],
);
