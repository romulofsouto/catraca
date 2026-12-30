# Spec: Partner API

**Complexity:** simple (three endpoints over existing operations, no table, no page)

## 1. Technical Overview

**What.** F05 adds three JSON routes for partners: the events on sale, the purchase of one ticket and the query of one ticket. A shared layer checks the key and translates each refusal into the fixed error codes.

**Why.** The purchase, the seat count and the settlement already exist and already accept the partner channel. What is missing is the HTTP boundary, whose fields, statuses and codes are fixed by `desafio.md` and exercised from the command line.

**Scope**

**Included:**
- `GET /api/partner/events`
- `POST /api/partner/events/{eventId}/purchases`
- `GET /api/partner/tickets/{ticketId}`, for tickets of both sales channels
- Verification of the partner key, before anything else
- Fixed order of the purchase errors: 401, 422, 404, 409
- `checkedIn` field, always `false` until F07

**Input contracts (Consumes):**
- **Partner key** (F01): the hash in `partner_keys`, written by the seed
- **Event record** (F02) and **available seats** (F03): `ListEventsOnSaleUseCase`, which already returns `availableSeats`
- **Purchase operation** (F03): `PurchaseTicketUseCase`, with the partner buyer
- **Ticket record** (F03): `TicketRepository.findById`

**Output contracts (Provides):**
- **Tickets sold through the partner channel** (F06, F07, F08): rows of `tickets` with `channel` equal to `partner`
- **Partner view of events and tickets** (F06, F07): the two GET routes

**Excluded, and where it belongs:**
- "Meus ingressos" page: F04
- The transition to `cancelled` and `refunded`: F06. F05 already refuses a purchase of a cancelled event and shows both statuses
- Recording of a check-in: F07
- Management of partner keys through the interface, and everything else in PRD section 7

**Business rules**
- Every route requires `X-Api-Key`. A missing, empty or invalid key gives the same answer, before the body or the ID is looked at.
- Purchase errors are checked in this order: body, event, seats.
- The body is a JSON object with two texts, `buyerEmail` and `cardNumber`. Unknown fields are ignored.
- A card has exactly 16 digits. Unlike the showcase form, the API removes no spaces.
- A malformed ID counts as nonexistent.
- A sold-out event stays in the list with `availableSeats` 0.
- A partner purchase is never linked to an account, even when the e-mail belongs to one.

## 2. Architecture Impact

```mermaid
graph TD
    P[Partner] --> R["app/api/partner/ routes"]
    R --> K["app/_lib/partner-access.ts"]
    K --> A[AuthenticatePartnerUseCase]
    A --> Q[("partner_keys")]
    R --> L[ListEventsOnSaleUseCase]
    R --> B[PurchaseTicketUseCase]
    R --> G[GetTicketUseCase]
    L --> E[("events and tickets")]
    B --> E
    G --> E
    R --> T["app/_lib/partner-responses.ts"]
```

**Order of a request**
1. The shared access function reads the header, hashes the key and looks for the hash. Without a match, it answers 401 and the body is never read.
2. The purchase route reads the body and checks its shape. Unreadable JSON, a value that is not an object, and a missing or non-text field answer 422.
3. `PurchaseTicketUseCase` checks the card, the e-mail, the event and the seats, in this order. The first two answer 422, the others 404 and 409.
4. The answer leaves as soon as the pending ticket is stored. The gateway routine of F03 settles it later.

The shape check is not redundant: the card rule tests the value as text, so a JSON number with 16 digits would pass it.

**R07 needs nothing new.** Both channels use the same operation, which locks the event before counting the seats. The key is checked before that transaction begins, so no request holds one connection while waiting for another.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Key verification | SHA-256 of the header, looked up in `partner_keys` | Comparison with `PARTNER_API_KEY` in memory | One short query per request; the table filled by F01 stays the only source |
| Ticket query | Existing `TicketRepository.findById` and an output DTO | New read contract for tickets | Loads the entity just to read it; does not touch files that F04 is likely to create |
| `checkedIn` | Fixed as `false` in the output of `GetTicketUseCase` | Column created now | F07 changes one line and creates its own storage; no migration here |
| Unexpected failure | 500 with `{"error":"internal_error"}` and a log without received values | Let Next.js answer and log | One code outside the fixed contract, only for a case that the contract does not describe |

### Assumptions

Confirmed by the user before generation:
- Full feature scope, with these documents generated from the recommendations, without an interview.
- No GitHub issue for this feature.

Defaults applied, open to review:
- The code `internal_error` appears in neither `desafio.md` nor the PRD. It keeps the PRD rule that all answers are JSON, and no contract item depends on it.
- `startsAt` uses the America/Sao_Paulo offset, as in `2030-06-15T21:00:00-03:00`. This is the format of the example in `desafio.md` and the time the organizer typed.
- `Content-Type` is not verified. Readable JSON is accepted with any value, because the fixed contract has no error for this case.
- `buyerEmail` follows the sign-up rule of F01: up to 254 characters, stored in lowercase, without spaces at the ends.
- Events on sale come by start and then by ID, as on the showcase, without pagination. Events that have already started stay in the list, as defined in F02.
- All answers, errors included, carry `Cache-Control: no-store`.
- The partner key must have only visible ASCII characters, because it travels in a header.
- Methods other than those of the contract receive the 405 of Next.js. An address with invalid percent-encoding is refused by Next.js before it reaches the route.
- F03 shows the participant only the first status, `pendente`, and no ticket ID. The contract therefore reads the ID, and later the stored status, from the `tickets` table.
- Until F06 exists, the contract obtains cancelled events and tickets in final statuses by changing the status in the database, as F03 did.
- Quality gates: the same four of the previous features, covered by `npm run gates`.
- Contract surfaces: HTTP API, Worker and E2E. F05 has no page and no Service section, because later features use its tickets and routes, not its functions.
- X07 to X11 are covered by this contract. X16, X19 and X24 belong to the contracts of F06, F07 and F08.
- Conventions kept: accounts and key come from the seed, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

### Files shared with F04

F04 is built at the same time in another worktree. F05 keeps its changes to common files small and additive:

| File | Change in F05 |
| --- | --- |
| `src/main.ts` | Imports and two new entries, `authenticatePartner` and `getTicket`, placed right after `endSession`, away from the ticket entries |
| `src/domain/ticket/errors.ts` | One class at the end |
| `app/_lib/date-time.ts` | One function at the end |

F05 does not change the ticket entity, the ticket repository, the schema, the migrations, `tests/e2e/support.ts`, `tests/fixtures/tickets.ts` or `design-system/Textos.md`. `README.md`, `AGENTS.md`, `desafio.md` and `prd_progress.json` belong to the main session. If the imports of `src/main.ts` conflict, both sides stay.

## 4. Component Overview

**Domain**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/partner/partner-key.vo.ts` | New | Received key | Gives only its hash; never appears in text, JSON or log |
| `src/domain/partner/partner.queries.ts` | New | Read contract | Tells whether a key hash exists |
| `src/domain/partner/errors.ts` | New | Partner error | `InvalidPartnerKeyError`, a kind of `UnauthenticatedError` |
| `src/domain/ticket/errors.ts` | Modified | Ticket errors | `TicketNotFoundError` |

**Use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/usecase/partner/authenticate-partner.usecase.ts` + `.dto.ts` | New | Key check | Refuses a missing, empty or unknown key with the same error |
| `src/usecase/ticket/get-ticket.usecase.ts` + `.dto.ts` | New | Ticket query | Ticket of any channel, or `TicketNotFoundError`; the DTO sets `checkedIn` |

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/queries/partner/partner.drizzle-queries.ts`, `partner.in-memory-queries.ts` | New | Queries | Lookup by `key_hash`, which has a unique index |
| `src/main.ts` | Modified | Composition root | Key check and ticket query |

**Delivery**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/api/partner/events/route.ts` | New | Events on sale | Only the five fields of the contract; location stays out |
| `app/api/partner/events/[eventId]/purchases/route.ts` | New | Purchase | Reads the body, buys through the partner channel, answers 202 |
| `app/api/partner/tickets/[ticketId]/route.ts` | New | Ticket query | Answers 200 with the five fields |
| `app/_lib/partner-access.ts` | New | Shared access | Checks the key, runs the route, turns errors into answers |
| `app/_lib/partner-responses.ts` | New | Translation | Body reader, error table, JSON answers and safe log, without access to dependencies |
| `app/_lib/date-time.ts` | Modified | Dates | ISO 8601 with the America/Sao_Paulo offset, from the existing conversion |

- Every route goes through `partner-access.ts`. None of them checks the key on its own.
- The routes run on every request, like `/api/health`.
- The message of a JSON reading error can carry part of the body, including the card. It is discarded, never logged.
- The log of an unexpected failure has the route, the error class and the database error code. Drizzle and PostgreSQL messages can carry parameters, such as the buyer e-mail, and stay out.

## 5. API Contracts

All routes: header `X-Api-Key`, JSON answers, IDs as strings.

**Endpoint: events on sale**
- **Method and path:** `GET /api/partner/events`

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Event ID |
| `name` | string | Event name |
| `startsAt` | string | ISO 8601 with offset |
| `priceCents` | integer | Current price |
| `availableSeats` | integer | Capacity minus pending and confirmed tickets |

`200`

```json
[
  {
    "id": "3f0c2f9e-6a53-4c0e-9d0f-0b1d5b0c7a11",
    "name": "Jazz no Porão",
    "startsAt": "2030-06-15T21:00:00-03:00",
    "priceCents": 10000,
    "availableSeats": 2
  }
]
```

Without events on sale, the answer is `[]`.

**Endpoint: purchase of a ticket**
- **Method and path:** `POST /api/partner/events/{eventId}/purchases`

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `buyerEmail` | string | Yes | E-mail rule of F01 |
| `cardNumber` | string | Yes | Exactly 16 digits, without cleaning |

```json
{ "buyerEmail": "ana@example.com", "cardNumber": "4000000000000001" }
```

`202`

```json
{ "ticketId": "b7a1c1de-52d4-4d0b-8f43-6f0f6a1f2c90", "code": "K7Q2M9XA", "status": "pending" }
```

**Endpoint: query of a ticket**
- **Method and path:** `GET /api/partner/tickets/{ticketId}`

`200`

```json
{
  "ticketId": "b7a1c1de-52d4-4d0b-8f43-6f0f6a1f2c90",
  "code": "K7Q2M9XA",
  "eventId": "3f0c2f9e-6a53-4c0e-9d0f-0b1d5b0c7a11",
  "status": "confirmed",
  "checkedIn": false
}
```

`status` is `pending`, `confirmed`, `declined`, `cancelled` or `refunded`. The answer has neither the buyer nor the sales channel.

**Errors**

| Status | Body | Cause |
| --- | --- | --- |
| 401 | `{"error":"unauthorized"}` | `InvalidPartnerKeyError` |
| 422 | `{"error":"invalid_request"}` | Unreadable body or wrong shape, `InvalidCardNumberError`, `InvalidEmailError` |
| 404 | `{"error":"event_not_available"}` | `EventNotAvailableError`: nonexistent, draft or cancelled |
| 409 | `{"error":"sold_out"}` | `SoldOutError` |
| 404 | `{"error":"ticket_not_found"}` | `TicketNotFoundError` |
| 500 | `{"error":"internal_error"}` | Anything else |

**Error handling**
- Each error of the table is translated by its own class. An error outside it is a failure, never a 422.
- If the database is out of reach, the answer is 500, not 401: the key could not be verified.
- A refused purchase writes nothing.
- No answer or log contains the key, the card number or the buyer e-mail.

## 6. Data Model

No change and no migration. F05 reads `partner_keys` (F01), and reads and writes `events`, `tickets` and `simulated_charges` only through the operations of F02 and F03. A partner ticket has `channel` equal to `partner`, `buyer_email` filled and `account_id` empty, which `tickets_buyer_check` already guarantees.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/partner/partner-key.spec.ts` | Unit | Received key | Hash and secrecy |
| `src/usecase/partner/partner-usecases.spec.ts` | Unit | Key check | Every path |
| `src/usecase/ticket/get-ticket.spec.ts` | Unit | Ticket query | Both channels and nonexistent; new file, so that F04 can extend the existing one |
| `app/_lib/partner-responses.spec.ts` | Unit | Body reader, error table and log | Every row of section 5 |
| `app/_lib/date-time.spec.ts` | Unit | Date with offset | Current offset and a past daylight saving date |
| `tests/integration/partner-keys.spec.ts` | Integration | Key lookup after the seed | Valid, invalid and replaced key |
| `tests/e2e/api-parceiros.spec.ts` | Browser project, mostly HTTP | The three routes on the running product | Main flows and every error |
| `tests/fixtures/partner.ts` | Support | Test data | Seed key, header and valid purchase body |

**Unit and integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `chave nao aparece em texto nem em JSON` | Conversion of the object | Value absent |
| `chave ausente, vazia e desconhecida dao o mesmo erro` | Three inputs | `InvalidPartnerKeyError` |
| `consulta encontra ingresso dos dois canais, sem check-in` | Showcase and partner tickets | Five fields, `checkedIn` false |
| `identificador mal formado vale como ingresso inexistente` | `abc` | `TicketNotFoundError` |
| `corpo aceita so um objeto com dois textos` | Broken JSON, empty, list, text, `null`, number as card, missing field | Refused |
| `cada erro conhecido tem status e codigo fixos` | Table of section 5 | Status and exact body |
| `falha inesperada nao leva valores recebidos ao log` | Database error with e-mail and card in the message | 500; values absent from the log |
| `data sai com o deslocamento de Sao Paulo` | 2030 and January 2019 | `-03:00` and `-02:00` |
| `chave trocada pela seed deixa de valer` | Seed run with another key | Old refused, new accepted |

**HTTP and browser**

| Scenario | Flow |
| --- | --- |
| Access | Three routes without key, with an empty key and with a wrong key; no ticket is created |
| List | Draft absent; published event with the exact fields; changes after a purchase, without cache |
| Purchase | 202 with a pending ticket, then `confirmed` in the ticket query |
| Refusals | Every row of the error table and every combination of the fixed order |
| Burst | 30 simultaneous purchases for 5 seats, in 10 rounds: 5 answers 202 and 25 answers 409 |
| Shared seats | The last seat taken by each channel closes the other; a slow refusal returns it |
| Showcase ticket | Bought on the page and found by the API with the same code |

The browser tests create events with the existing functions of `tests/e2e/support.ts`, without changing that file.
