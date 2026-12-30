# Spec: My Tickets

**Complexity:** simple (one page, one query, no new table, small changes to four existing files of the interface)

## 1. Technical Overview

**What.** F04 adds the "Meus ingressos" page, where participants see the event, date, status and code of every ticket they bought, and the links that lead to it.

**Why.** Until now, the code of a ticket is on the screen only until the purchase page is reloaded, and no page shows the answer of the gateway. This list is where participants find both, and where the result of a cancellation (F06) will appear.

**Scope**

**Included:**
- Page `/meus-ingressos`, only for participants
- Query of the tickets of one account, in any of the 5 statuses
- Empty state, with a link to the showcase
- "Meus ingressos" in the header, for participants
- Link from the purchase confirmation to the list, left to F04 by the spec of F03
- Return to the page after login

**Input contracts (Consumes):**
- **Account identity** (F01): `requireParticipant` and `CurrentAccount.id`, from `app/_lib/session.ts`
- **Ticket record** (F03): `tickets` table and the `Ingresso` and `SeloIngresso` components

The event name and date come from the `events` table (F02), through the event ID of the ticket.

**Output contracts (Provides):**
- **Participant ticket list** (F06): `/meus-ingressos`, which shows the stored status at each load, including `cancelado` and `estornado`

**Excluded, and where it belongs:**
- Query of a ticket by partners: F05
- The transition to `cancelled` and `refunded`: F06
- Check-in information: F07
- Everything in PRD section 7, such as cancelling or transferring a ticket

**Business rules**
- The list has every ticket linked to the account of the session, in any status, from the most recent purchase to the oldest.
- A ticket sold by a partner has no account, so it never appears, even when the buyer e-mail is the same as that of the account.
- The state of the event does not filter the list: tickets of a cancelled event stay in it.
- The status is read from the database at each page load. The page does not update itself.

**UX flows**

| Person who opens `/meus-ingressos` | Result |
| --- | --- |
| Participant with tickets | One entry per ticket: event name, date, code and status |
| Participant without tickets | `Você ainda não comprou ingressos` and "Ver eventos à venda", which leads to the showcase |
| Visitor | Login, which returns to the list afterwards |
| Organizer | 403, `Acesso restrito a participantes` |

## 2. Architecture Impact

The feature follows the read path that already exists for the lists of events: page, use case, queries.

```mermaid
graph TD
    P[Participant] --> M["app/meus-ingressos/page.tsx"]
    M --> S["requireParticipant"]
    M --> U[ListPurchasedTicketsUseCase]
    U --> Q[PurchasedTicketQueries]
    Q --> DB[("tickets and events")]
```

- **Isolation.** The account ID comes only from the session. The page reads no parameter from the address, so there is no value to change in order to reach the tickets of another person.
- **Status codes.** The check runs in the page itself, without `loading.tsx` and outside `Suspense`, as defined in F01. The visitor receives 307 and the organizer 403.
- **Fresh data.** The page reads the session cookie, so it is rendered at each request. The browser router does not keep dynamic pages between visits, and login, logout and purchase already clear what it keeps for the back button. No cache option is needed.

### Files shared with F05

F05 is built at the same time, in another branch. F04 only adds lines to the files that both may touch:

| File | Change in F04 |
| --- | --- |
| `src/main.ts` | Two imports and one entry in the returned object |
| `design-system/Textos.md` | One new section, and two texts removed from the list of proposals |

F04 does not touch `TicketRepository`, its implementations, the schema, the migrations, `tests/fixtures/` or `compose.gates.yml`. `README.md`, `AGENTS.md`, `desafio.md` and `prd_progress.json` belong to the main session. In a conflict in `src/main.ts`, both sides stay.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Reading | Read contract that joins ticket and event in one query | New method in `TicketRepository`, then one read per event | One more contract; no change in a file that F05 may edit |
| Name of the contract | `PurchasedTicketQueries`, in files of its own | `TicketQueries`, following the pattern of `EventQueries` | Name less regular; F05 can create its ticket query without a conflict in the same new file |
| Event data | Current name and date of the event | Copy stored in the ticket at purchase | An edit by the organizer appears in the list, which is what the person needs in order to attend |
| Migration | None: `tickets_account_id_purchased_at_idx` (F03) already serves the filter and the order | New descending index | PostgreSQL reads the same index backwards |

### Assumptions

Confirmed by the user before generation:
- Documents generated from the recommendations, without an interview.
- No GitHub issue for this feature.

Approved by the user after generation:
- The texts "Ver meus ingressos", on the purchase confirmation, and "Recarregue a página para atualizar.", on the list. No other new text is needed.

Defaults applied, open to review:
- The address is `/meus-ingressos`. The PRD does not define it.
- The reload hint appears whenever the list has tickets. `Usabilidade.md` asks for it where a status can change, although the drawing of this screen does not have it.
- The confirmation offers "Ver meus ingressos", as in `TelaEvento.html`, together with "Comprar outro ingresso", approved in F03.
- An organizer who logs in after being sent from `/meus-ingressos` goes to the organizer area. Without this change, the login would end in a 403 page, against the F01 rule that an organizer goes to the organizer area.
- Tickets bought at the same instant are ordered by ID, so that the order never changes between loads.
- The list has no pagination, filter or price. The PRD asks for none of them.
- The entries are not links, because the page of a cancelled event no longer opens.
- Quality gates: the same four of F01, F02 and F03.
- Contract surfaces: HTTP API, for status codes and response content; UI; and E2E.
- X05 and X06 are covered by this contract. X10 belongs to F05 and X15 to F06.
- F06 does not exist yet, so the contract places the statuses `cancelled` and `refunded` directly in the database, as the contract of F03 already does. The same applies to the partner ticket, whose route belongs to F05.
- Conventions kept from earlier features: accounts come from the seed or from the sign-up, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

## 4. Component Overview

**Domain and use case**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/ticket/purchased-ticket.queries.ts` | New | Read contract | Tickets of an account, with the event name and date |
| `src/usecase/ticket/list-purchased-tickets.usecase.ts` + `.dto.ts` | New | Participant list | Receives `actorId` and returns the tickets of that account |

Each item of the list has only `eventName`, `startsAt`, `code` and `status`. Account, e-mail, price and seats never leave the query.

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/queries/ticket/purchased-ticket.drizzle-queries.ts` | New | Query | Filter by account; order by purchase time and ID, both descending |
| `src/infra/queries/ticket/purchased-ticket.in-memory-queries.ts` | New | Test version | Same filter and order |
| `src/main.ts` | Modified | Composition root | `listPurchasedTickets` |

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/meus-ingressos/page.tsx` | New | Participant list | Access check, entries, empty state, reload hint |
| `app/_components/cabecalho.tsx` | Modified | Header | "Meus ingressos" for participants, before the account name |
| `app/_components/comprar-ingresso.tsx` | Modified | Purchase confirmation | Link to the list |
| `app/_lib/return-path.ts` | Modified | Destination after login | An organizer does not return to a page of participants |

- The page follows `design-system/telas/TelaMeusIngressos.html`: `grade c3` for the entries and `cartao vazio` for the empty state.
- `Ingresso` is reused without changes. It already shows the full code in a selectable font, and the badge has an icon and a word for the 5 statuses.
- Dates use `formatDateTime`, always in America/Sao_Paulo.
- The page title is fixed: "Meus ingressos".
- `app/forbidden.tsx` (F03) already answers the organizer.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `design-system/Textos.md` | Modified | Texts | Moves the two approved F04 texts from "Propostos" to a section of their own |

## 5. API Contracts

F04 has no JSON endpoint and no server action.

| Request | Person | Answer |
| --- | --- | --- |
| `GET /meus-ingressos` | Participant | 200, with the own tickets or the empty state |
| `GET /meus-ingressos` | Visitor, or a session that has ended | 307 to `/entrar?voltar=/meus-ingressos` |
| `GET /meus-ingressos` | Organizer | 403, `Acesso restrito a participantes` |

**Error handling.** The PRD defines no error for this feature. An unexpected failure while reading propagates; the page never shows the empty message in its place.

## 6. Data Model

No table, column, index or migration changes. The query reads:

| Table | Columns | Use |
| --- | --- | --- |
| `tickets` | `account_id` | Filter |
| `tickets` | `purchased_at`, `id` | Order |
| `tickets` | `code`, `status` | Entry |
| `events` | `name`, `starts_at` | Entry, joined by `event_id` |

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/usecase/ticket/list-purchased-tickets.spec.ts` | Unit | Use case with in-memory versions | Filter, order and empty list |
| `app/_lib/return-path.spec.ts` | Unit | Destination after login | Both roles for `/meus-ingressos` |
| `tests/integration/purchased-tickets.spec.ts` | Integration | Query in PostgreSQL | All rules of section 1 |
| `tests/e2e/meus-ingressos.spec.ts` | Browser | Page, links and access | Main flows |

New test files avoid conflicts with F05 in the existing ticket tests.

**Unit and integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `lista os ingressos da conta nos 5 estados` | One ticket in each status | 5 items with event, date, code and status |
| `lista do mais recente ao mais antigo` | Purchases at different times and two at the same time | Fixed order, also after a status change |
| `nao traz ingresso de outra conta` | Two accounts with tickets of the same event | Only the codes of the requested account |
| `nao traz compra de parceiro com o mesmo e-mail` | `PurchaseTicketUseCase` with a partner buyer and the e-mail of the account | Empty list |
| `mostra o nome e a data atuais do evento` | Event edited after the purchase | New name and date |
| `mantem ingressos de evento cancelado` | Event status changed directly | Ticket still listed |
| `devolve so os campos da tela` | Keys of an item | Exactly the 4 fields |
| `voltar ignora a pagina de participantes para organizador` | `/meus-ingressos` after login | `/organizador` for the organizer; the page itself for the participant |

**Browser**

| Scenario | Flow |
| --- | --- |
| Purchase | From the confirmation to the list: `pendente` with event, date and code; `confirmado` or `recusado` after reloading |
| Order | Two purchases; the last one comes first |
| Empty | New account; message and link to the showcase |
| Accounts | Logout and login with another account in the same browser; each one sees only its own codes |
| Access | Visitor returns to the list after login; organizer receives 403 and has no link in the header |
| Keyboard | Header link and links of the page, with visible focus |
| Widths | 320px and 1280px, with a 120-character event name, with tickets and empty |

The browser tests cannot produce `cancelado` and `estornado` before F06. The integration test covers their data, and the contract covers their labels.
