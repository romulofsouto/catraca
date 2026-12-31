import { sql } from "drizzle-orm";
import {
  char,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { accounts } from "./accounts";
import { events } from "./events";

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id").notNull(),
    code: char("code", { length: 8 }).notNull(),
    channel: varchar("channel", { length: 20, enum: ["showcase", "partner"] }).notNull(),
    accountId: uuid("account_id"),
    buyerEmail: varchar("buyer_email", { length: 254 }),
    status: varchar("status", {
      length: 20,
      enum: ["pending", "confirmed", "declined", "cancelled", "refunded"],
    }).notNull(),
    pricePaidCents: integer("price_paid_cents").notNull(),
    purchasedAt: timestamp("purchased_at", { withTimezone: true }).notNull(),
    /** Hora da entrada. Fica vazia até o check-in e continua gravada depois do cancelamento. */
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
  },
  (table) => [
    unique("tickets_code_key").on(table.code),
    foreignKey({
      name: "tickets_event_id_fkey",
      columns: [table.eventId],
      foreignColumns: [events.id],
    }),
    foreignKey({
      name: "tickets_account_id_fkey",
      columns: [table.accountId],
      foreignColumns: [accounts.id],
    }),
    check("tickets_code_check", sql`${table.code} ~ '^[A-Z0-9]{8}$'`),
    check(
      "tickets_status_check",
      sql`${table.status} IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')`,
    ),
    check("tickets_price_paid_cents_check", sql`${table.pricePaidCents} BETWEEN 1 AND 10000000`),
    check(
      "tickets_buyer_check",
      sql`(${table.channel} = 'showcase' AND ${table.accountId} IS NOT NULL AND ${table.buyerEmail} IS NULL) OR (${table.channel} = 'partner' AND ${table.accountId} IS NULL AND ${table.buyerEmail} IS NOT NULL)`,
    ),
    check(
      "tickets_checked_in_at_check",
      sql`${table.checkedInAt} IS NULL OR ${table.status} IN ('confirmed', 'refunded')`,
    ),
    index("tickets_event_id_status_idx").on(table.eventId, table.status),
    index("tickets_account_id_purchased_at_idx").on(table.accountId, table.purchasedAt),
  ],
);
