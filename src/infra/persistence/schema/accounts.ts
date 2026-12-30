import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    email: varchar("email", { length: 254 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: varchar("role", { length: 20, enum: ["participant", "organizer"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("accounts_email_key").on(table.email),
    check("accounts_email_lower_check", sql`${table.email} = lower(${table.email})`),
    check("accounts_role_check", sql`${table.role} IN ('participant', 'organizer')`),
  ],
);
