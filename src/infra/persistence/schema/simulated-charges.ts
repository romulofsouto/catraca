import { sql } from "drizzle-orm";
import { boolean, foreignKey, index, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { tickets } from "./tickets";

/** Respostas do gateway simulado. Nenhuma parte do número do cartão fica aqui. */
export const simulatedCharges = pgTable(
  "simulated_charges",
  {
    ticketId: uuid("ticket_id").primaryKey(),
    approved: boolean("approved").notNull(),
    answersAt: timestamp("answers_at", { withTimezone: true }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "simulated_charges_ticket_id_fkey",
      columns: [table.ticketId],
      foreignColumns: [tickets.id],
    }),
    index("simulated_charges_waiting_idx")
      .on(table.answersAt)
      .where(sql`${table.answeredAt} IS NULL`),
  ],
);
