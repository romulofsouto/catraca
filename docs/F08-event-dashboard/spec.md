# Spec: Event Dashboard

**Complexity:** medium (one reading that joins the event and its tickets, one section on an existing page, one change in the check-in action, no migration)

## 1. Technical Overview

**What.** F08 adds the dashboard to the management page: Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita and Estornados. The figures are calculated from the tickets on each page load, with the price recorded in each purchase.

**Why.** In the first attempt, the dashboard counted refunds as revenue. Here, no total is stored: each figure is a question about the current state of the tickets, so it cannot disagree with them.

**Scope**

**Included:**
- The 6 figures of R12, covering showcase and partner sales
- Dashboard section in the three states of the event
- Refresh of the figures after an admission, besides the actions that already refresh the page

**Input contracts (Consumes):**
- **Event record** (F02): `events.capacity`, `events.status` and `events.owner_id`
- **Management page** (F02): `/organizador/eventos/{id}`, `GetManagedEventUseCase` and `EventQueries.findByOwner`
- **Ticket record** (F03): `tickets.status` and `tickets.price_paid_cents`
- **Occupied and available seats** (F03): `OCCUPYING_STATUSES` and `Event.availableSeats`
- **Partner tickets** (F05): rows of `tickets` with `channel` equal to `partner`, counted like the others
- **Cancelled state and final statuses** (F06): `events.status` equal to `cancelled`; tickets `refunded` and `cancelled`
- **Check-in record** (F07): `tickets.checked_in_at`

**Output contracts (Provides):** none. No feature depends on the dashboard.

**Excluded, and where it belongs:**
- Real-time update and acceptance criteria of appearance: PRD section 7
- Figures by channel, by period or for several events, charts and export: the PRD does not have them
- Figures in the list of events and in the partner API: the PRD does not have them

**Business rules**

| Label | Definition |
| --- | --- |
| Confirmados | Tickets `confirmed`, checked in or not |
| Pendentes | Tickets `pending` |
| Check-ins | Tickets `confirmed` with `checked_in_at` filled |
| Vagas disponíveis | Capacity minus pending and confirmed tickets; zero in a cancelled event |
| Receita | Sum of `price_paid_cents` of the `confirmed` tickets |
| Estornados | Tickets `refunded` |

- Declined and cancelled tickets count in no figure. A refunded ticket counts only in Estornados, even if it was checked in before the cancellation.
- The current price of the event never enters the revenue.
- The sales channel makes no difference.
- The figures and the state of the event come from the same reading. The page never shows a published event with the figures of a cancelled one.
- Only the owner receives the figures. The check happens in the reading itself, not only on the page.

**UX flows**

| Moment | Dashboard |
| --- | --- |
| Draft or event without sales | Zeros, `R$ 0,00` and available seats equal to the capacity |
| After saving, publishing or cancelling | New figures, because these actions already refresh the page |
| After `Entrada liberada` | New figures at once; the answer stays visible and the edit form keeps what was typed |
| After another answer of the check-in | No refresh, except for `Evento cancelado`, as in F07 |
| After a purchase or a gateway answer | New figures on reload |

- The section comes after the check-in and before the edit form. On wide screens, check-in and dashboard share the left column.
- Below the figures, the text `Recarregue a página para atualizar.`
- Counts use the Brazilian thousands separator (`99.990`), like the revenue.

## 2. Architecture Impact

```mermaid
graph TD
    O[Organizer] --> M["app/organizador/eventos/[eventoId]"]
    M --> G[GetManagedEventUseCase]
    G --> Q["EventQueries.findByOwner"]
    Q --> E[("events")]
    Q --> T[("tickets")]
    M --> P["painel.tsx: section"]
    C["Check-in action"] -->|"refresh after an admission"| M
```

**Reading, in one statement**
1. Select the event by ID and owner. None found: `EventNotFoundError`, and no figure is calculated for the answer.
2. In the same statement, count and sum its tickets by status.
3. The use case derives the available seats from the state, the capacity and the occupied seats, with the rule that the event already uses.

**Why one statement.** In PostgreSQL, each statement reads a single snapshot. Purchases, gateway answers, check-ins and cancellations each commit in one transaction, so a reading sees each of them entirely or not at all. In every reading of a published event, Confirmados, Pendentes and Vagas disponíveis add up to the capacity. The reading takes no lock and never delays a sale.

**What does not change.** Purchase, settlement, cancellation, edit, the showcase, "Meus ingressos", the partner API and the answers of the check-in.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Source of the figures | Aggregation on each page load | Counters stored in the event | The database reads all tickets of the event, up to 100,000; there is no total to go out of date |
| Reading | Extend `findByOwner` | Separate query for the dashboard | The query of the management page grows; event and figures always come from the same moment, with one owner check |
| Available seats | One function in the domain, used by the entity and by the use case | `CASE` in the SQL | The rule of R05 stays in one place and is tested without a database |
| Refresh after an admission | `refreshPages()`, as in the other actions | Only on reload | Each admission reads the page again; the figure never contradicts the answer beside it |
| Section | Server Component | Client component | The figures reach the browser already formatted, without extra JavaScript |

### Assumptions

Confirmed by the user before generation:
- An admission refreshes the figures at once. This replaces the decision of F07 of not refreshing the page after `Entrada liberada`. What F07 protects, the values typed in the edit form, stays protected.
- The title "Painel" and the text `Recarregue a página para atualizar.`

Defaults applied, open to review:
- No GitHub issue, as in the previous features.
- The section also appears in a draft, as in `TelaGerenciar.html`.
- Counts use the thousands separator. Below 1,000 nothing changes.
- The class `longo` follows `Painel.md`: values with more than 9 characters take the whole line. The largest possible revenue, `R$ 10.000.000.000,00`, measured 254px, and the box has 232px at a width of 320px. In that case only, the value may break after `R$`.
- If the reading fails, the whole page fails, as before F08. There is no separate message, because the PRD does not define one.
- Contrast is checked with the WCAG 2.2 AA limits, as in F06 and F07.
- Quality gates: the same four of the previous features, covered by `npm run gates`.
- Contract surfaces: HTTP API, UI and E2E. There is no Service section, because no feature consumes the dashboard, and no Worker section, because F08 has no background process.
- X21 to X26 are covered by this contract.
- Conventions kept: accounts and key come from the seed, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

## 4. Component Overview

**Domain**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/event/available-seats.ts` | New | Rule of R05 | Available seats from state, capacity and occupied seats |
| `src/domain/event/event.entity.ts` | Modified | Event | `availableSeats()` uses the shared rule, with the same results |
| `src/domain/event/event.queries.ts` | Modified | Read contract | `ManagedEvent` gains the ticket totals: confirmed, pending, checked in, refunded and revenue in cents |

**Use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/usecase/event/get-managed-event.usecase.ts` + `.dto.ts` | Modified | Management page | Output with the 6 figures of section 5 |

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/queries/event/event.drizzle-queries.ts` | Modified | Query | One statement with the event and its totals; totals of an event without tickets are zero |
| `src/infra/queries/event/event.in-memory-queries.ts` | Modified | Query for tests | Same definitions over the items in memory |

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/_lib/dashboard.ts` | New | Translation | Labels in the fixed order, formatted values and the choice of `longo` |
| `app/_components/painel.tsx` | New | Section | Title, 6 figures and the text about reloading |
| `app/organizador/eventos/[eventoId]/page.tsx` | Modified | Management page | Check-in and dashboard in one column, in every state |
| `app/_actions/event-actions.ts` | Modified | Server actions | `checkInTicket` refreshes the page after an admission |
| `app/bundle.css` and `design-system/components/bundle.css` | Modified | Style | A long value may break after `R$` when it does not fit |

- The sum of the revenue exceeds a 32-bit integer (up to 10¹² cents). PostgreSQL returns it as text, so it is converted to a number, which represents it exactly.
- The markup follows `TelaGerenciar.html`: `cartao`, `painel` and `num`. The section is named by its title, with `aria-labelledby`, and each label comes right before its value in the reading order.
- The column that holds check-in and dashboard exists in the three states of the event. Changing it between states would mount the check-in again and erase its answer.
- `formatPrice` already produces the format of the revenue.
- The comment of `checkInTicket` about not refreshing the page is replaced.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `design-system/Textos.md` | Modified | Texts | Moves "Painel" to an approved section; the list of proposed texts ends |
| `design-system/components/Painel.md` | Modified | Component | Thousands separator and the break of the largest revenue |

`README.md`, `AGENTS.md`, `desafio.md` and `prd_progress.json` follow the rules of `AGENTS.md`: only the main session edits the first three.

## 5. API Contracts

F08 creates no endpoint and no server action. The figures reach only the HTML of the management page.

**Output of the use case**

```json
{
  "id": "7d9c0c0e-2f9b-4b1b-8a52-6f0f6a1f2e90",
  "name": "Noite de Choro",
  "startsAt": "2030-06-16T00:00:00.000Z",
  "location": "Bar do Zeca",
  "capacity": 100,
  "priceCents": 15000,
  "status": "published",
  "dashboard": {
    "confirmed": 3,
    "pending": 1,
    "checkedIn": 1,
    "availableSeats": 96,
    "revenueCents": 35000,
    "refunded": 0
  }
}
```

**Answers of the management address** (as in F02, now also without any figure)

| Person or situation | Answer |
| --- | --- |
| Owner | 200, with the 6 figures |
| Visitor | Redirect to `/entrar`, with `voltar` equal to the management address |
| Participant | 403, `Acesso restrito a organizadores` |
| Nonexistent event or event of another organizer | 404, `Evento não encontrado` |

**Errors:** none is created. `EventNotFoundError` keeps its meaning.

**Approved for F08:** Painel · Recarregue a página para atualizar.

## 6. Data Model

No table, column, index or migration is created.

| Figure | Columns read |
| --- | --- |
| Confirmados, Pendentes, Estornados | `tickets.status` |
| Check-ins | `tickets.status`, `tickets.checked_in_at` |
| Receita | `tickets.status`, `tickets.price_paid_cents` |
| Vagas disponíveis | `events.status`, `events.capacity`, `tickets.status` |

The reading finds the tickets by `event_id`, which `tickets_event_id_status_idx` already covers. The aggregation must be limited to the event of the page: grouping the tickets of all events first would make each page load depend on the sales of the whole product.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/event/event.spec.ts` | Unit | Available seats | The 3 states |
| `src/usecase/event/event-usecases.spec.ts` | Unit | Figures, with in-memory versions | Every row of the table of business rules |
| `app/_lib/dashboard.spec.ts` | Unit | Labels and format | Order, zeros, thousands and `longo` |
| `tests/integration/event-dashboard.spec.ts` | Integration | Query against PostgreSQL | Definitions, isolation, single snapshot and volume |
| `tests/e2e/painel.spec.ts` | Browser | Section, updates and access | Main flows |

**Unit**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `cada estado de ingresso conta so onde deve` | The 5 statuses, with and without check-in, both channels | The 6 figures |
| `receita usa o preco de cada compra` | 2 tickets at R$ 100,00 and 1 at R$ 150,00, after a price change | 35000 |
| `evento cancelado zera tudo menos estornados` | Ticket checked in before the cancellation | Check-ins 0, seats 0, Estornados 1 |
| `ingressos de outro evento nao entram` | Two events of the same owner | Figures of one only |
| `rotulos exatos, na ordem, com os valores formatados` | Zeros, 99990 seats, revenue of R$ 1.000,00 | `R$ 0,00`, `99.990`, `longo` only above 9 characters |

**Integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `numeros batem com os ingressos` | Tickets in the 5 statuses, both channels, admitted and refunded | The 6 figures |
| `evento sem ingressos` | Draft and published | Zeros as numbers, seats equal to the capacity |
| `outro organizador nao le os numeros` | Organizer B | `EventNotFoundError` |
| `leituras durante compras e respostas sao coerentes` | Repeated readings during 30 purchases and their answers | Confirmed, pending and available add up to the capacity; revenue equal to confirmed times the price |
| `leituras durante o cancelamento sao coerentes` | Repeated readings during a cancellation, 10 rounds | Either all figures from before or all from after |
| `soma a maior receita possivel sem perder centavos` | 100,000 tickets at R$ 100.000,00, filled directly in the database | Exactly 1000000000000 cents |

**Browser**

| Scenario | Flow |
| --- | --- |
| Figures | Labels in order, zeros in a draft and sales of both channels |
| Edit | Capacity and price, with the figures updated on saving |
| Check-in | Admission updates the figure at once, keeps the answer, the focus and the typed edit; refusal changes nothing |
| Payment | Slow card pending and then declined, with reload |
| Cancellation | Final figures, before and after reload |
| Access | Visitor, participant and another organizer |
| Widths and themes | 320px and 1280px, with a long revenue and with the largest one, and contrast in both themes |

The existing tests of the management page must keep passing. The ones that look for a text in the whole page may need to look inside a section.
