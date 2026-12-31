# Spec: Check-in

**Complexity:** medium (one operation under the event lock, five answers in a fixed order, one migration, one section on an existing page)

## 1. Technical Overview

**What.** F07 adds the check-in section to the management page. The organizer types a ticket code and receives one of the five answers of R10. Only `Entrada liberada` records the admission, with its time. The partner API starts to report it in `checkedIn`.

**Why.** In the first attempt, cancelled events kept admitting people, because check-in did not know about the cancellation. Here, both take the same lock and read the same state.

**Scope**

**Included:**
- Check-in by code, with the answers of R10 in their fixed order
- Record of the admission in the ticket, with its time
- Check-in section in the three states of the event
- `checkedIn` with its real value in the partner ticket query
- Messages for an empty code and for a failure

**Input contracts (Consumes):**
- **Event record** (F02): `Event`, `EventRepository.findByIdForUpdate`, `lockOwnedEvent` and `UnitOfWork`
- **Management page** (F02): `/organizador/eventos/{id}`
- **Ticket record** (F03): `tickets` table, `Ticket`, `TicketCode` and `TicketRepository`
- **Partner tickets and partner view** (F05): `GetTicketUseCase` and `GET /api/partner/tickets/{ticketId}`
- **Cancelled state and final statuses** (F06): `EventCancelledError`, `events.status` and `TicketRepository.cancelByEvent`

**Output contracts (Provides):**
- **Check-in record** (F08): `tickets.checked_in_at`, empty until the admission. The figure Check-ins counts the confirmed tickets in which it is filled.

**Excluded, and where it belongs:**
- Dashboard and its Check-ins figure: F08
- Undoing a check-in: PRD section 7
- QR code reading and check-in by partners: the PRD does not have them
- Check-in information in "Meus ingressos": the PRD does not have it

**Business rules**
- The first true situation defines the answer:

| # | Situation | Answer |
| --- | --- | --- |
| 1 | The code does not exist or belongs to another event | `Ingresso inválido para este evento` |
| 2 | The event is cancelled | `Evento cancelado` |
| 3 | The ticket is not confirmed | `Ingresso não confirmado` |
| 4 | The ticket has already been checked in | `Ingresso já utilizado` |
| 5 | None of the above | `Entrada liberada` |

- Checks before the list: account, owner of the event, empty code. An empty code in a cancelled event is still an empty code.
- The code is compared without leading or trailing spaces and regardless of upper or lower case. A code outside the format of 8 letters or digits counts as nonexistent.
- Situation 1 is the same for a code of another event of the same organizer, of another organizer or never issued. Nothing reveals which one happened.
- A draft has no tickets, so every code in it falls into situation 1.
- Check-in does not change the ticket status and is never undone. A ticket admitted before the cancellation becomes refunded and keeps its record.
- The date of the event does not limit check-in: the list of R10 is complete.
- Each ticket admits one person, once, even with simultaneous attempts.

**UX flows**

| Attempt | Section | Field |
| --- | --- | --- |
| Any of the 5 answers | The message and the code that was checked | Cleared and focused |
| Empty code | `Informe o código do ingresso`, as a field error | Empty and focused |
| Failure | Failure message, without any answer | Keeps the code, focused; the same button tries again |

- The section comes first on the page, before the edit form, because it is used at the door with a phone in hand.
- Enter and "Validar" do the same. While the code is being checked, the previous answer disappears, the button shows "Validando…" and the field does not accept typing.
- The answer stays on the screen until the next attempt. It disappears on reload.
- If the page was opened before the cancellation, the answer `Evento cancelado` also takes the page to the state `Cancelado`. The answer stays visible.
- The other answers do not refresh the page, so values typed in the edit form are not lost.

## 2. Architecture Impact

```mermaid
graph TD
    O[Organizer] --> M["app/organizador/eventos/[eventoId]"]
    M --> S["check-in.tsx: section"]
    S --> A["app/_actions/event-actions.ts"]
    A --> C[CheckInTicketUseCase]
    C --> U["UnitOfWork: lock on the event"]
    U --> E[("events")]
    U --> T[("tickets.checked_in_at")]
    X["Cancellation"] --> U
    G["Gateway answers"] --> U
    P["Partner ticket query"] --> T
    T -.-> F8["F08: dashboard"]
```

**Check-in, in one transaction**
1. Lock the event of the actor with `lockOwnedEvent`. An event that does not exist or belongs to someone else raises `EventNotFoundError`.
2. Read the code. An empty one raises its own error; a malformed one counts as nonexistent, without a query.
3. Find the ticket by event and code, **in a separate statement after the lock**. None found: situation 1.
4. Ask the event whether it is cancelled: situation 2.
5. Ask the ticket to check in: situations 3 and 4, or the record of the time.
6. Save the ticket and commit. Only then is the answer `Entrada liberada`.

**Why exactly one attempt is admitted (R10).** Every operation that changes a ticket takes the lock on the event row first, as F03 fixed. They run one at a time per event:

| Operation that meets the check-in | Runs before it | Runs after it |
| --- | --- | --- |
| Check-in of the same code | `Ingresso já utilizado` | The other attempt receives `Ingresso já utilizado` |
| Cancellation | `Evento cancelado`, nothing recorded | Admitted; the ticket becomes refunded and keeps the record |
| Approved answer | Admitted | `Ingresso não confirmado` |
| Declined answer | `Ingresso não confirmado` | `Ingresso não confirmado` |

**What does not change.** Purchase, settlement, cancellation, edit, showcase, "Meus ingressos" and the fields and codes of the partner API.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Storage | Column `checked_in_at` in `tickets` | Table `check_ins`, with a unique ticket | One admission per ticket by construction, and F08 reads everything in one row; the ticket gains a second kind of information |
| Uniqueness of the admission | Lock on the event, as in the other operations | Conditional UPDATE on the ticket | Attempts for different tickets of one event wait for each other, for a few milliseconds; the order of the list is checked over a state that does not change |
| Refusals | Domain errors, translated in `app/_lib/` | Use case that returns one of five values | Same pattern as purchase and cancellation; an error leaves the transaction without writing |
| Search | By event and code together | By code, comparing the event later | A ticket of another event never leaves the repository |
| Result on the screen | Message and code | Message only, as in `TelaGerenciar.html` | The drawing changes; two equal answers in a row can be told apart |
| Refresh of the page | Only for `Evento cancelado` | After every answer | F08 shows new figures on reload, as the PRD defines; the edit form keeps what was typed |

### Assumptions

Confirmed by the user before generation:
- The result shows the message and the code that was checked, each in its own element.
- The check-in is stored in a column of `tickets`.
- After a failure, the code stays in the field. After any of the 5 answers, the field is cleared.
- The texts listed in section 5 as "Approved for F07".

Defaults applied, open to review:
- No GitHub issue, as in the previous features.
- `checkedIn` stays `true` for a ticket admitted before the cancellation. The API defines it as `false` only until a check-in is recorded, and the brief treats it as information apart from the status.
- The section also appears in a draft, as in `TelaGerenciar.html`.
- The check-in time is stored but not displayed, because the PRD does not ask for it.
- The failure message covers any unexpected error on the server. Errors of access keep their usual answers. A lost connection follows the default behavior of Next.js, as in the other actions.
- Contrast is checked with the WCAG 2.2 AA limits, as in F06.
- The contract provokes the failure with a temporary database rule that refuses to update tickets. The product gets no switch for this.
- Quality gates: the same four of the previous features, covered by `npm run gates`.
- Contract surfaces: HTTP API, UI and E2E. There is no Service section, because F08 reads the stored record and does not call the operation. There is no Worker section, because the check-in ends within the request.
- X17 to X20 are covered by this contract. X26 belongs to the contract of F08.
- Conventions kept: accounts and key come from the seed, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

## 4. Component Overview

**Domain**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/ticket/ticket-code.vo.ts` | Modified | Ticket code | Reads a typed code: spaces, letter case, empty and malformed |
| `src/domain/ticket/ticket.entity.ts` | Modified | Ticket | `checkIn()`, with situations 3 and 4; time of the check-in in `restore` and in a getter |
| `src/domain/ticket/errors.ts` | Modified | Ticket errors | The three new errors of section 5 |
| `src/domain/ticket/ticket.repository.ts` | Modified | Write contract | `findByCode(eventId, code)`, to be called with the event locked |
| `src/domain/event/event.entity.ts` | Modified | Event | Check that the event still admits people, with `EventCancelledError` |

**Use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/usecase/ticket/check-in-ticket.usecase.ts` + `.dto.ts` | New | Check-in | Steps of section 2 |
| `src/usecase/ticket/get-ticket.dto.ts` | Modified | Ticket query | `checkedIn` comes from the ticket |

`lockOwnedEvent` is used from `src/usecase/event/`, without changes.

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/persistence/schema/tickets.ts` | Modified | Table | Column and check of section 6 |
| `drizzle/0003_check_in.sql` | New | Migration | Generated with `npm run db:generate -- --name check_in` |
| `src/infra/repository/ticket/ticket.mapper.ts` | Modified | Mapper | The new column, in both directions |
| `src/infra/repository/ticket/ticket.drizzle-repository.ts` | Modified | Repository | `findByCode`; `save` also updates the check-in time |
| `src/infra/repository/ticket/ticket.in-memory-repository.ts` | Modified | Repository for tests | `findByCode`; `cancelByEvent` keeps the check-in time |
| `src/main.ts` | Modified | Composition root | `checkInTicket` |

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/_actions/event-actions.ts` | Modified | Server actions | `checkInTicket` |
| `app/_lib/check-in-form.ts` | New | Translation | State of the section and messages of section 5 |
| `app/_components/check-in.tsx` | New | Section | Field, button, progress, answer and failure |
| `app/organizador/eventos/[eventoId]/page.tsx` | Modified | Management page | Section in every state, before the edit form |

- The markup follows `TelaGerenciar.html`: `cartao`, `linha`, `cod` and `checkin ok` or `checkin nao`, with the SVG of each result. The code uses `codigo-ingresso`. All classes already exist.
- In a cancelled event, the content uses the full width (`pilha`), as in the drawing. The container changes only its class, so that the components stay mounted and keep their messages.
- The region of the answer uses `role="status"` and is always present. Each attempt creates its content again, so that a screen reader announces two equal answers.
- The failure uses the class `aviso nao` with `role="alert"`, apart from the answer. The field error is linked by `aria-describedby`.
- The field is read-only, not disabled, during the check, so that the focus and the keyboard of the phone stay.
- `checkInTicket` calls `requireOrganizer` before the block that catches failures, as `cancelEvent` does.
- The log entry of a failure has the event ID and `describeError`, never the code.
- The answer of the check-in is the only place where `Evento cancelado` uses the class `checkin`. The message of F06 keeps the class `aviso`.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `design-system/Textos.md` | Modified | Texts | Moves the F07 texts to an approved section; "Painel" stays as proposed |
| `design-system/components/ResultadoCheckin.md` and `design-system/telas/TelaGerenciar.html` | Modified | Drawing | The code below the message |

`README.md`, `AGENTS.md`, `desafio.md` and `prd_progress.json` follow the rules of `AGENTS.md`: only the main session edits the first three.

## 5. API Contracts

F07 creates no JSON endpoint. It has a server action and changes the value of one field of the partner API.

**Server action: check in ticket**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `eventId` | string | Yes | Hidden field, checked on the server; a malformed ID counts as nonexistent |
| `code` | string | Yes | Without surrounding spaces, in any letter case; empty is a field error |

| Person or situation | Answer |
| --- | --- |
| Visitor | Redirect to `/entrar`, with `voltar` equal to the management address |
| Participant | 403, `Acesso restrito a organizadores` |
| Nonexistent event or event of another organizer | 404, `Evento não encontrado` |
| Any answer, empty code and failure | 200, with the state below |

State after an answer:

```json
{
  "answer": { "admitted": true, "message": "Entrada liberada", "code": "K7Q2M9XA" },
  "fieldError": null,
  "failure": null,
  "typedCode": ""
}
```

State after an empty code:

```json
{
  "answer": null,
  "fieldError": "Informe o código do ingresso",
  "failure": null,
  "typedCode": ""
}
```

State after a failure:

```json
{
  "answer": null,
  "fieldError": null,
  "failure": "Não foi possível validar o ingresso. Tente novamente",
  "typedCode": "K7Q2M9XA"
}
```

**Partner ticket query after the check-in** (route of F05; only the value of `checkedIn` changes):

```json
{
  "ticketId": "0b0f7f0e-5d0f-4c56-9a55-1f3f0a2f7c11",
  "code": "K7Q2M9XA",
  "eventId": "7d9c0c0e-2f9b-4b1b-8a52-6f0f6a1f2e90",
  "status": "confirmed",
  "checkedIn": true
}
```

**Errors**

| Error | Status in the domain | When | Message |
| --- | --- | --- | --- |
| `EmptyTicketCodeError` (new) | 422 | Code empty or only with spaces | `Informe o código do ingresso` |
| `TicketNotFoundError` (exists) | 404 | Situation 1 | `Ingresso inválido para este evento` |
| `EventCancelledError` (exists) | 409 | Situation 2 | `Evento cancelado` |
| `TicketNotConfirmedError` (new) | 409 | Situation 3 | `Ingresso não confirmado` |
| `TicketAlreadyCheckedInError` (new) | 409 | Situation 4 | `Ingresso já utilizado` |
| Any unexpected error | None | Recording or reading | `Não foi possível validar o ingresso. Tente novamente` |

`EventCancelledError` already has another message for editing and publishing. The check-in has its own translation and does not reuse `toStateRefusal`.

**Approved for F07:** Check-in · Código do ingresso · Validando…

## 6. Data Model

**Table `tickets`: new column**

| Column | Type | Null | Default | Description |
| --- | --- | --- | --- | --- |
| `checked_in_at` | `timestamp with time zone` | Yes | None | Time of the admission; empty until it happens |

**Constraint:** `tickets_checked_in_at_check` accepts a filled `checked_in_at` only with status `confirmed` or `refunded`. A refunded ticket may have been admitted before the cancellation; the other statuses never pass through check-in.

**Indexes:** none created. The search uses `tickets_code_key`, and F08 filters by `tickets_event_id_status_idx`.

**Migration**

```sql
ALTER TABLE "tickets" ADD COLUMN "checked_in_at" timestamp with time zone;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_checked_in_at_check"
  CHECK ("checked_in_at" IS NULL OR "status" IN ('confirmed', 'refunded'));
```

Existing tickets stay with an empty column, which means "not admitted". No data is lost, and earlier migrations do not change.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/ticket/ticket.spec.ts` | Unit | Typed code and check-in of the ticket | Every status, with and without an earlier check-in |
| `src/usecase/ticket/check-in-ticket.spec.ts` | Unit | Order of the list, with in-memory versions | Every situation and every pair that competes |
| `src/usecase/ticket/get-ticket.spec.ts` | Unit | `checkedIn` | Before and after, and after the cancellation |
| `app/_lib/check-in-form.spec.ts` | Unit | Messages | Every row of the error table |
| `tests/integration/check-in.spec.ts` | Integration | Record, constraint and simultaneous operations | 10 rounds of each concurrency test |
| `tests/e2e/check-in.spec.ts` | Browser | Section, answers, access and effects on the partner API | Main flows |

**Unit**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `codigo digitado ignora espacos e caixa` | Spaces, lower case, empty, 7 and 9 characters, symbols, accents and null character | Same code, `EmptyTicketCodeError` or nonexistent |
| `so confirmado passa pelo check-in, uma vez` | The 5 statuses | Time recorded once; `TicketNotConfirmedError`, `TicketAlreadyCheckedInError` |
| `a primeira situacao verdadeira define a resposta` | Code of another event in a cancelled event; pending ticket and used ticket in a cancelled event | Situation 1, then 2, before the others |
| `codigo de outro evento nao se distingue de codigo inexistente` | Another event of the same organizer and of another one | Same error; ticket of the other event unchanged |
| `so o dono faz check-in, e isso vem antes do codigo` | Another organizer, nonexistent and malformed ID, with empty and valid codes | `EventNotFoundError`, nothing saved |
| `cancelar mantem o registro do check-in` | Ticket admitted before the cancellation | Refunded, `checkedIn` true |

**Integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `check-in grava a hora e nada mais` | Showcase and partner tickets | Only `checked_in_at` changes |
| `o banco recusa check-in de ingresso nao confirmado` | Direct update of pending, declined and cancelled tickets | Constraint violated |
| `cancelar um evento com check-in` | Admitted ticket | Refunded, same time |
| `tentativas simultaneas: so uma entra` | 10 attempts with the same code, 10 rounds | 1 success, 9 `TicketAlreadyCheckedInError` |
| `check-in e cancelamento simultaneos` | 1 cancellation and check-ins of different tickets, 10 rounds | Admitted ones have a time, refused ones raise `EventCancelledError` and have none; all refunded |
| `falha ao gravar nao libera a entrada` | Update of the ticket that raises an error | Error raised, no time recorded |

**Browser**

| Scenario | Flow |
| --- | --- |
| Answers | The 5 messages, with the code, the cleared field and the focus |
| Typing | Lower case, spaces, Enter, empty code |
| In progress | Previous answer removed, "Validando…" and field without typing |
| Cancelled event | Field available, order of the list and page opened before the cancellation |
| Failure | Message, code kept, then success on the second attempt |
| Direct requests | Visitor, participant, another organizer and nonexistent event |
| Partner API | `checkedIn` before and after, with the same status |
| Edit form | Typed values kept after a check-in |
| Widths and themes | 320px and 1280px, only with the keyboard, and contrast in both themes |

`tests/fixtures/tickets.ts` receives the new column with an empty default, so that earlier tests do not change. `tests/e2e/support.ts` receives the check-in helper.
