# Spec: Ticket Purchase and Payment Gateway

**Complexity:** complex (two tables, concurrent writes, background settlement, changes to four existing pages)

## 1. Technical Overview

**What.** F03 adds the ticket record, the purchase operation, the simulated payment gateway with its delayed answers, and the seat count that the showcase, the event page and the event edit now obey.

**Why.** The purchase is where the product can oversell. The ticket, its lifecycle and the lock discipline defined here are shared by My Tickets (F04), the partner API (F05), cancellation (F06), check-in (F07) and the dashboard (F08).

**Scope**

**Included:**
- `tickets` table, with buyer, sales channel, status, price paid and unique code
- One purchase operation for any sales channel, answered before the gateway
- Simulated gateway, with answers stored in the database and delivered by a routine inside the server
- Settlement of pending tickets, which ignores repeated and late answers
- Occupied and available seats per event
- Refusal of a capacity below the occupied seats
- Purchase form, purchase confirmation and sold-out state on the event page
- Badge `Ingressos esgotados` on the showcase
- Access rule for actions that only participants can take

**Input contracts (Consumes):**
- **Account identity** (F01): `CurrentAccount.id` and `role`, from `app/_lib/session.ts`
- **Event record** (F02): `Event`, `EventRepository.findByIdForUpdate` and `UnitOfWork`
- **Showcase** (F02): `/`, `/eventos/{id}` and `EventQueries`

**Output contracts (Provides):**
- **Ticket record** (F04, F05, F06, F07, F08): `tickets` table, `Ticket` entity and `TicketRepository`
- **Occupied and available seats** (F05, F08): `TicketRepository.countOccupied`, `Event.availableSeats` and the `availableSeats` field of the events on sale
- **Purchase operation** (F05): `PurchaseTicketUseCase`, which already accepts the partner channel

**Excluded, and where it belongs:**
- "Meus ingressos" page, its header link and the "Ver meus ingressos" link of the confirmation: F04
- HTTP routes and the partner key: F05
- The transition to `cancelled` and `refunded`: F06
- Check-in information: F07. Dashboard figures: F08
- Everything in PRD section 7

The table accepts all 5 statuses, but no F03 operation produces `cancelled` or `refunded`.

**Business rules**
- Occupied seats are pending plus confirmed tickets. Available seats are capacity minus occupied seats, and zero in a cancelled event.
- A purchase creates one pending ticket, which occupies a seat at once. The same participant can buy again for the same event.
- The price paid is the event price at the moment of the purchase and never changes.
- Purchase errors are checked in this order: card, event, seats.
- A card number has exactly 16 digits, from `0` to `9`.
- A code has 8 characters among `A` to `Z` and `0` to `9`, drawn from a cryptographic source.
- Only a pending ticket can be settled. Any other answer is ignored without an error.
- An event that has already started can still be bought, because the PRD removes only drafts and cancelled events from sale.

**UX flows**

| Person on the event page | Seats available | Sold out |
| --- | --- | --- |
| Participant | Card form and "Comprar" | `Ingressos esgotados` |
| Visitor | "Entrar para comprar", which returns to the event after login | `Ingressos esgotados` |
| Organizer | Event data only | `Ingressos esgotados` |

- After a purchase, the form gives place to the message `Compra registrada. O pagamento está em análise.`, the ticket with its code and status `pendente`, and the "Comprar outro ingresso" button, which brings back an empty form.
- The confirmation stays on the screen even when that purchase took the last seat. "Comprar outro ingresso" then shows `Ingressos esgotados`.
- Reloading the page discards the confirmation and never repeats the purchase.
- A refused card keeps the typed number, shows its message beside the field and moves the focus to it.
- If the last seat was taken after the page was opened, the attempt replaces the form with `Ingressos esgotados`.

## 2. Architecture Impact

```mermaid
graph TD
    P[Participant] --> E["app/eventos/[eventoId]"]
    E --> A["app/_actions/ticket-actions.ts"]
    A --> B[PurchaseTicketUseCase]
    B --> U["UnitOfWork: lock on the event"]
    U --> T[("tickets")]
    B --> G["Simulated gateway"]
    G --> C[("simulated_charges")]
    I["instrumentation.ts"] --> L["Answer routine, every 500 ms"]
    L --> C
    L --> S[SettleTicketUseCase]
    S --> U
    F5["F05: partner API"] -.-> B
```

**Purchase, in one transaction**
1. Validate the card, before opening the transaction.
2. Lock the event row (`SELECT ... FOR UPDATE`). An event that does not exist or is not published raises `EventNotAvailableError`.
3. Count the occupied seats, **in a separate statement after the lock**. Without an available seat, raise `SoldOutError`.
4. Save the pending ticket and ask the gateway for the charge.
5. Commit and answer. The answer never waits for the settlement.

**Why capacity holds (R07).** Every operation that can change the occupied seats or the capacity of an event first locks the row of that event: purchase, settlement, capacity edit and, later, cancellation. They run one at a time per event, and events do not wait for each other. At the `READ COMMITTED` level, the PostgreSQL default, each statement sees what was committed before it began. The count made after the lock therefore includes the previous purchase. Joining the lock and the count in one statement, or using an older snapshot, would break the guarantee.

**Rule for later features.** No ticket changes without the lock on its event, always taken before reading the ticket. F06 and F07 follow the same order, which also prevents deadlocks.

**Settlement**
1. When it receives a purchase, the simulated gateway stores the result and the time of its answer. It keeps no part of the card number.
2. A routine started with the server looks for due answers every 500 ms and gives each one to `SettleTicketUseCase`.
3. The use case finds the event of the ticket, locks it, reads the ticket again and changes it only if it is still pending.
4. The routine marks the charge as answered. If the process stops between steps 3 and 4, the answer is delivered again and ignored.

Because the ticket and the charge are stored in the same transaction, no ticket is left without an answer. After a restart, the first pass delivers everything already due.

**Response times**

| Card ending | Answer stored for | Limit in the PRD |
| --- | --- | --- |
| 0001, 0002 and any other | 3 seconds after the purchase | 2 to 5 seconds |
| 0003, 0004 | 33 seconds after the purchase | 30 to 40 seconds |

The routine adds at most its interval and the processing time, which leaves a margin on both sides of each range.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Capacity guarantee | Lock on the event row, then count the tickets | Counter column with a conditional update | Purchases of one event wait for each other; no second total to keep right |
| Gateway answers | Stored in the database, delivered by a routine in the server | Separate container; timer in memory | Up to 500 ms of extra delay; no new container, survives a restart |
| Gateway data | `simulated_charges`, apart from the ticket | Result columns in `tickets` | One more table; the ticket does not know the simulation |
| Charge inside the transaction | The simulated gateway writes to the same database | Call after the commit | A real gateway would need another step; here no purchase loses its answer |
| Delays | Fixed inside each range | Random | Less realistic; predictable tests |
| Repeated code | Unique index, without a new attempt | Draw another code | With 1 million tickets, 1 purchase in about 2.8 million fails and must be repeated |
| Confirmation | State of the purchase form on the event page | Address of its own for the purchase | Lost on reload until F04 delivers "Meus ingressos" |

`after()` from Next.js was ruled out: its documentation describes it as best-effort, without a new attempt after a stop, and recommends another mechanism for payments.

### Assumptions

Confirmed by the user before generation:
- Answers in the database, delivered by a routine inside the application.
- Confirmation with the ticket and the "Comprar outro ingresso" button. This follows both the event screen and `Usabilidade.md`.
- The texts listed in section 5 as "Approved for F03".
- No GitHub issue for this feature.

Defaults applied, open to review:
- Spaces in the typed card number are removed by the server action, because `Usabilidade.md` allows blocks of 4. The domain accepts only the 16 digits, so the partner API stays strict.
- An organizer who sends a purchase directly receives 403. The page for this case also serves F04, which refuses organizers too.
- A purchase of an event that is not on sale answers with the `Evento indisponível` page and status 404, as in F02.
- The capacity refusal appears together with the messages of the other invalid fields.
- The table already accepts the partner buyer and has the index of the participant list, so that F04 and F05, built in parallel, need no migration for tickets.
- Next.js logs the arguments of server actions during development. This log is turned off, so that no card number reaches it.
- Quality gates: the same four of F01 and F02.
- Contract surfaces: HTTP API, UI, Worker and E2E. The purchase operation gets no Service section: its only outside consumer, F05, exposes it over HTTP and verifies it there. In F03, the partner channel is covered by integration tests.
- F03 has no page with the final status of a ticket. The contract reads it from the `tickets` table, whose names are part of the deliverable.
- X02, X03 and X04 are covered by this contract. The criteria that start in F03 belong to the contracts of F04 to F08.
- Conventions kept from F01 and F02: accounts come from the seed, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

## 4. Component Overview

**Domain**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/ticket/ticket.entity.ts` | New | Ticket | Purchase as pending, settlement, restoration |
| `src/domain/ticket/ticket-id.vo.ts`, `ticket-code.vo.ts`, `ticket-status.vo.ts`, `ticket-buyer.vo.ts`, `card-number.vo.ts` | New | Value objects | Rules of section 1; the buyer is an account (showcase) or an e-mail (partner) |
| `src/domain/ticket/ticket.repository.ts` | New | Write contract | Find by ID, save, count occupied seats of an event |
| `src/domain/ticket/payment.gateway.ts` | New | Gateway contract | Request a charge for a ticket |
| `src/domain/ticket/errors.ts` | New | Ticket errors | Section 5 error table |
| `src/domain/event/event.entity.ts` | Modified | Event | On-sale check; available seats; edit refuses a capacity below the occupied seats |
| `src/domain/event/event.queries.ts` | Modified | Read contract | `availableSeats` in the events on sale |
| `src/domain/event/errors.ts` | Modified | Event errors | `EventCapacityBelowOccupiedError`, with the number of occupied seats |

`CardNumber` never exposes its value in `toString`, `toJSON` or error messages. It offers only what the gateway needs.

**Use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/usecase/ticket/purchase-ticket.usecase.ts` + `.dto.ts` | New | Purchase | Steps of section 2, for any channel |
| `src/usecase/ticket/settle-ticket.usecase.ts` + `.dto.ts` | New | Settlement | Locks, checks that the ticket is pending, settles |
| `src/usecase/event/edit-event.usecase.ts`, `event-details.ts` | Modified | Edit | Counts the occupied seats after the lock and gathers the capacity error with the others |
| `src/usecase/event/list-events-on-sale.dto.ts`, `get-event-on-sale.dto.ts` | Modified | Showcase | Carry `availableSeats` |

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/persistence/schema/tickets.ts`, `simulated-charges.ts` | New | Tables | Section 6 |
| `src/infra/repository/ticket/*` | New | Repository | Drizzle version, in-memory version and mapper |
| `src/infra/gateway/simulated-payment.gateway.ts` | New | Simulated gateway | Decides result and time from the card ending; stores the charge |
| `src/infra/gateway/simulated-payment-answers.ts` | New | Answer routine | Delivers due answers in order, marks them, repeats at the interval |
| `src/infra/queries/event/*` | Modified | Queries | Available seats in the events on sale |
| `src/config/env.ts` | Modified | Environment | `GATEWAY_FAST_DELAY_MS` (3000) and `GATEWAY_SLOW_DELAY_MS` (33000) |
| `src/main.ts` | Modified | Composition root | Purchase, settlement and start of the routine |
| `instrumentation.ts` | New | Server start | Starts the routine, only in the Node.js runtime |
| `compose.gates.yml` | Modified | Tests | Shorter delays: 500 ms and 10 seconds |
| `next.config.ts` | Modified | Framework options | Turns off the development log of server actions |

- `instrumentation.ts` stays in the root, beside `app/`. The routine must not start during `next build`.
- Next.js can load a module more than once in the same process. The routine keeps its mark in `globalThis`, as the connection pool already does, so that only one runs.
- A failure in one answer is logged with the ticket ID and does not stop the others. If the database is out of reach, the routine tries again in the next pass.
- `compose.yml` does not forward the delay variables, so the product always follows the PRD table.
- Inside a transaction, every query uses the active transaction. Asking the pool for a second connection could block all purchases during a peak.

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/eventos/[eventoId]/page.tsx` | Modified | Event page | Chooses the content by role and availability |
| `app/_components/comprar-ingresso.tsx` | New | Purchase | Form, confirmation, sold-out state and "Comprar outro ingresso" |
| `app/_components/ingresso.tsx` | New | Ticket | Event, date, code and status, as in `TelaEvento.html`; reused by F04 |
| `app/_components/selo-ingresso.tsx` | New | Status badge | Icon, word and class of the 5 statuses, as in `SeloStatus.md` |
| `app/_components/cartao-evento.tsx` | Modified | Showcase card | Badge `Ingressos esgotados`, with the `neutro` class |
| `app/_actions/ticket-actions.ts` | New | Server action | Purchase |
| `app/_actions/event-actions.ts` | Modified | Event actions | Uses the shared page refresh |
| `app/_lib/refresh-pages.ts` | New | Page refresh | Extracted from the event actions |
| `app/_lib/purchase-form.ts` | New | Form translation | Removes spaces from the card; errors to messages |
| `app/_lib/event-form.ts` | Modified | Form translation | Message for a capacity below the occupied seats |
| `app/_lib/session.ts` | Modified | Session access | `requireParticipant`: visitor to login, organizer 403 |
| `app/forbidden.tsx` | New | Refused access | `Acesso restrito a participantes`; the organizer area keeps its own page |

- The purchase component stays mounted when the page is refreshed as sold out. Otherwise, the buyer of the last seat would lose the code.
- The page gives the browser only whether the event is sold out, never the number of seats.
- The typed card number lives only in the browser. The server never returns it.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `design-system/Textos.md` | Modified | Texts | Moves the F03 texts to an approved section |

The README sections "Decisões" on R07 and on the gateway are written by the main session after the evaluation.

**Database**

| Migration File | Tables Affected | Operation | Notes |
| --- | --- | --- | --- |
| `drizzle/0002_tickets.sql` | `tickets`, `simulated_charges` | CREATE | Generated with `npm run db:generate -- --name tickets` |

## 5. API Contracts

F03 has no JSON endpoint. Its contracts are a server action and the purchase operation that F05 exposes.

**Server action: purchase ticket**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `eventId` | string | Yes | Hidden field, checked on the server |
| `cardNumber` | string | Yes | 16 digits after removing spaces |

The buyer is always the account of the session. Access is checked before any field.

| Person or situation | Answer |
| --- | --- |
| Visitor | Redirect to `/entrar`, with `voltar` equal to the event address |
| Organizer | 403, `Acesso restrito a participantes` |
| Event that is a draft, cancelled or nonexistent | 404, `Evento indisponível` |
| Other refusals and success | 200, with the state below |

State after a purchase:

```json
{
  "ticket": { "code": "K7Q2M9XA", "status": "pending" },
  "fieldError": null,
  "soldOut": false
}
```

State after a refused card:

```json
{
  "ticket": null,
  "fieldError": "O número do cartão deve ter 16 dígitos",
  "soldOut": false
}
```

**Purchase operation**

| Field | Direction | Type | Description |
| --- | --- | --- | --- |
| `eventId` | Input | string | A malformed ID counts as nonexistent |
| `cardNumber` | Input | string | Without any cleaning |
| `buyer` | Input | object | `{ "channel": "showcase", "accountId": "..." }` or `{ "channel": "partner", "email": "..." }` |
| `ticketId` | Output | string | UUID |
| `code` | Output | string | 8 characters |
| `status` | Output | string | Always `pending` |

**Errors**

| Error | Where | Message |
| --- | --- | --- |
| `InvalidCardNumberError` | Card field | `O número do cartão deve ter 16 dígitos` |
| `EventNotAvailableError` (F02) | Page, 404 | `Evento indisponível` |
| `SoldOutError` | In place of the form | `Ingressos esgotados` |
| `EventCapacityBelowOccupiedError` | Capacity field | `A lotação não pode ser menor que as vagas ocupadas (37)`, with the current number |
| Organizer in an action of participants | Page, 403 | `Acesso restrito a participantes` |

An invalid partner e-mail raises the `InvalidEmailError` of F01, before the event is read.

**Approved for F03:** Entrar para comprar · Número do cartão · 16 dígitos. Pagamento simulado. · Comprando… · Compra registrada. O pagamento está em análise. · Comprar outro ingresso · Acesso restrito a participantes · the capacity message with the number in parentheses.

**Error handling**
- A refused purchase writes neither a ticket nor a charge.
- An unexpected failure rolls back the ticket and the charge together and propagates.
- An answer for a ticket that does not exist or is not pending changes nothing and raises no error.
- Error messages and logs never contain the card number, not even in part.

## 6. Data Model

**Table: `tickets`**

| Column | Type | Nullable | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | - | Generated in the domain |
| `event_id` | `uuid` | No | - | Event |
| `code` | `char(8)` | No | - | Entry code |
| `channel` | `varchar(20)` | No | - | `showcase` or `partner` |
| `account_id` | `uuid` | Yes | - | Participant, only on the showcase |
| `buyer_email` | `varchar(254)` | Yes | - | Buyer, only through a partner |
| `status` | `varchar(20)` | No | - | `pending`, `confirmed`, `declined`, `cancelled` or `refunded` |
| `price_paid_cents` | `integer` | No | - | Event price at the purchase |
| `purchased_at` | `timestamptz` | No | - | Purchase time |

**Table: `simulated_charges`**

| Column | Type | Nullable | Default | Description |
| --- | --- | --- | --- | --- |
| `ticket_id` | `uuid` | No | - | Primary key; one charge per ticket |
| `approved` | `boolean` | No | - | Result decided by the card ending |
| `answers_at` | `timestamptz` | No | - | Time of the answer |
| `answered_at` | `timestamptz` | Yes | - | Delivery time; empty while waiting |

**Indexes and constraints**

| Name | Type | Definition | Purpose |
| --- | --- | --- | --- |
| `tickets_code_key` | UNIQUE | `code` | Unique code across the product |
| `tickets_event_id_fkey` | FOREIGN KEY | `events(id)` | Integrity |
| `tickets_account_id_fkey` | FOREIGN KEY | `accounts(id)` | Integrity |
| `tickets_code_check` | CHECK | `code ~ '^[A-Z0-9]{8}$'` | R09 |
| `tickets_status_check` | CHECK | One of the 5 statuses | Valid statuses |
| `tickets_price_paid_cents_check` | CHECK | `price_paid_cents BETWEEN 1 AND 10000000` | Same limits as the event |
| `tickets_buyer_check` | CHECK | Account only on the showcase, e-mail only through a partner | Buyer matches the channel |
| `tickets_event_id_status_idx` | btree | `event_id, status` | Occupied seats, cancellation and dashboard |
| `tickets_account_id_purchased_at_idx` | btree | `account_id, purchased_at` | Participant list (F04) |
| `simulated_charges_ticket_id_fkey` | FOREIGN KEY | `tickets(id)` | Integrity |
| `simulated_charges_waiting_idx` | btree, partial | `answers_at WHERE answered_at IS NULL` | Due answers |

No table stores the occupied seats. They are always counted from the tickets.

**Migration**

```sql
CREATE TABLE tickets (
    id uuid PRIMARY KEY,
    event_id uuid NOT NULL,
    code char(8) NOT NULL,
    channel varchar(20) NOT NULL,
    account_id uuid,
    buyer_email varchar(254),
    status varchar(20) NOT NULL,
    price_paid_cents integer NOT NULL,
    purchased_at timestamptz NOT NULL,
    CONSTRAINT tickets_code_key UNIQUE (code),
    CONSTRAINT tickets_event_id_fkey FOREIGN KEY (event_id) REFERENCES events (id),
    CONSTRAINT tickets_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts (id),
    CONSTRAINT tickets_code_check CHECK (code ~ '^[A-Z0-9]{8}$'),
    CONSTRAINT tickets_status_check CHECK (
        status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')
    ),
    CONSTRAINT tickets_price_paid_cents_check CHECK (price_paid_cents BETWEEN 1 AND 10000000),
    CONSTRAINT tickets_buyer_check CHECK (
        (channel = 'showcase' AND account_id IS NOT NULL AND buyer_email IS NULL)
        OR (channel = 'partner' AND account_id IS NULL AND buyer_email IS NOT NULL)
    )
);
CREATE INDEX tickets_event_id_status_idx ON tickets (event_id, status);
CREATE INDEX tickets_account_id_purchased_at_idx ON tickets (account_id, purchased_at);

CREATE TABLE simulated_charges (
    ticket_id uuid PRIMARY KEY,
    approved boolean NOT NULL,
    answers_at timestamptz NOT NULL,
    answered_at timestamptz,
    CONSTRAINT simulated_charges_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES tickets (id)
);
CREATE INDEX simulated_charges_waiting_idx ON simulated_charges (answers_at)
    WHERE answered_at IS NULL;
```

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/ticket/ticket.spec.ts` | Unit | Value objects and entity | All rules of section 1 |
| `src/domain/event/event.spec.ts` | Unit | Seats and capacity | Limits and cancelled event |
| `src/usecase/ticket/ticket-usecases.spec.ts` | Unit | Purchase and settlement with in-memory versions | Every success and error path |
| `src/usecase/event/event-usecases.spec.ts` | Unit | Edit with occupied seats | Refused, equal and larger capacity |
| `src/infra/gateway/simulated-payment.gateway.spec.ts` | Unit | Card table | Every row, with the default delays |
| `app/_lib/purchase-form.spec.ts`, `app/_lib/event-form.spec.ts` | Unit | Form translation | Every row of the error table |
| `tests/integration/tickets.spec.ts` | Integration | Repository, constraints, queries and settlement | All queries |
| `tests/integration/ticket-concurrency.spec.ts` | Integration | Simultaneous operations | 10 rounds each |
| `tests/e2e/compra.spec.ts` | Browser | Purchase, sold out, access and capacity | Main flows |
| `tests/fixtures/tickets.ts` | Support | Test data | Card numbers of the PRD table and buyers of both channels |

**Unit**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `cartao aceita 16 digitos e recusa o resto` | 15, 17, letter, space, empty, non-ASCII digits | Accepted or `InvalidCardNumberError` |
| `cartao nao aparece em texto nem em JSON` | Conversion of the object | Digits absent |
| `codigo tem 8 letras maiusculas ou digitos` | 1,000 codes | Format matches, no repetition |
| `so ingresso pendente e liquidado` | The other 4 statuses | Status unchanged, no error |
| `vagas disponiveis sao zero em evento cancelado` | Cancelled event with capacity left | 0 |
| `compra confere cartao, evento e vaga nesta ordem` | Combined errors | First error of the order, nothing saved |
| `compra guarda o preco do momento` | Price changed between two purchases | Each ticket keeps its own price |
| `lotacao abaixo das vagas ocupadas e recusada com o numero` | 3 occupied; capacity 2, 3 and 4 | Error with 3, accepted, accepted |
| `gateway segue a tabela de finais` | 0001, 0002, 0003, 0004 and 9999 | Result and time of each row |

**Integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `30 compras simultaneas em 5 vagas criam 5 ingressos` | Both channels mixed, new event in each of 10 rounds | 5 successes, 25 `SoldOutError`, 5 rows |
| `reduzir a lotacao durante compras nunca deixa excesso` | Edits and purchases together, 10 rounds | Occupied seats at or below the capacity |
| `resposta simultanea repetida muda o ingresso uma vez` | Same answer 10 times | One change, no error |
| `recusa libera a vaga` | Declined answer on a full event | A new purchase is accepted |
| `resposta atrasada nao muda ingresso cancelado` | Status changed directly before the answer | Still `cancelled` |
| `rotina entrega o que venceu antes de iniciar` | Charge due before the start | Ticket settled in the first pass |
| `falha em uma resposta nao impede as outras` | Settlement that fails for one ticket | The others are settled; the failed one is retried |
| `falha ao cobrar desfaz o ingresso` | Gateway that raises an error | No ticket and no charge |
| `vitrine traz as vagas disponiveis` | Tickets in the 5 statuses | Only pending and confirmed occupy seats |
| `numero do cartao nao fica no banco` | Reads every column of both tables | Digits absent |
| `o banco recusa codigo repetido e comprador trocado` | Direct insertions | The constraint of each rule |

**Browser**

| Scenario | Flow |
| --- | --- |
| Purchase | Confirmation with code and `pendente`, then "Comprar outro ingresso" with an empty form |
| Last seat | The confirmation stays; the showcase and the page show `Ingressos esgotados` |
| Old page | Attempt after the last seat was taken in another session |
| Refused card | Message, focus and typed number kept; a number with spaces is accepted |
| Release | A slow declined card holds the only seat and then releases it |
| Access | Visitor returns to the event after login; organizer without form; direct requests of both |
| Capacity | Refused with the number, accepted when equal and when larger |
| Widths | 320px and 1280px, with the form, the confirmation and the sold-out state |

The default delays are checked only by the unit test and by the contract, because the test environment shortens them.
