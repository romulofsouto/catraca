# Spec: Event Cancellation

**Complexity:** medium (one irreversible operation over an event and all its tickets, two operations that start to refuse, one dialog, no migration)

## 1. Technical Overview

**What.** F06 adds the cancellation of a published event. In one transaction, the event becomes cancelled, its confirmed tickets become refunded and its pending tickets become cancelled. From then on, editing and publishing are refused.

**Why.** In the first attempt, a cancelled event kept selling and admitting people, and late payment answers brought tickets back. Check-in (F07) and dashboard (F08) depend on this state being final and complete.

**Scope**

**Included:**
- Cancellation of a published event by its owner, with confirmation in a dialog
- Final status of all tickets of the event, from any sales channel
- Refusal to edit, publish or cancel a cancelled event, and to cancel a draft
- Management page of a cancelled event
- Messages for an outdated page and for a failed cancellation

**Input contracts (Consumes):**
- **Event record** (F02): `Event`, `EventRepository.findByIdForUpdate`, `lockOwnedEvent` and `UnitOfWork`
- **Management page** (F02): `/organizador/eventos/{id}`
- **Showcase** (F02): `/` and `/eventos/{id}`, which already show only published events
- **Ticket record** (F03): `tickets` table, `TicketStatus` and `TicketRepository`
- **Participant ticket list** (F04): `/meus-ingressos`, which already shows all 5 statuses
- **Partner tickets and partner view** (F05): the three routes, which already handle a cancelled event

**Output contracts (Provides):**
- **Cancelled state of the event** (F07, F08): `events.status` equal to `cancelled`, which nothing changes afterwards
- **Tickets in final status** (F07, F08): `refunded` for those that were confirmed, `cancelled` for those that were pending

**Excluded, and where it belongs:**
- Check-in in a cancelled event and its message: F07
- Dashboard of a cancelled event: F08
- Notifications, real transfer of refunds, reactivation of an event and cancellation by the participant: PRD section 7

**Business rules**
- Only a published event can be cancelled, and only by its owner. An event that has already started can still be cancelled.
- Cancellation is irreversible. No operation takes an event out of the cancelled state.
- Confirmed tickets become refunded, pending tickets become cancelled, and declined tickets do not change. Price paid, code and buyer never change.
- No ticket stays pending or confirmed in a cancelled event, even with simultaneous purchases or gateway answers.
- The event and its tickets change together or not at all.
- The request carries only the event ID. It does not depend on what the page showed when it was opened.
- Checks follow this order: account, owner, state of the event, fields. An edit with invalid fields of a cancelled event is refused only for being cancelled.

**UX flows**

| Event | Buttons beside the title | Edit form |
| --- | --- | --- |
| `Rascunho` | "Publicar" | Yes |
| `Publicado` | "Cancelar evento" | Yes |
| `Cancelado` | None | No |

- "Cancelar evento" opens a dialog that explains the consequences. "Manter evento" or Esc closes it, changes nothing and returns the focus to the button.
- After confirmation, the page shows the state `Cancelado` and the message `Evento cancelado`, which disappears on reload.
- If the page is outdated, the refused action updates it to the state `Cancelado`. The refusal message takes the place of the form or button that was used, and the typed values are discarded.
- If the operation fails, the dialog stays open with the message, and the same button tries again.
- A participant with the event page open receives `Evento indisponível` when trying to buy, as defined in F03.

## 2. Architecture Impact

```mermaid
graph TD
    O[Organizer] --> M["app/organizador/eventos/[eventoId]"]
    M --> D["cancelar-evento.tsx: dialog"]
    D --> A["app/_actions/event-actions.ts"]
    A --> C[CancelEventUseCase]
    C --> U["UnitOfWork: lock on the event"]
    U --> E[("events")]
    U --> T[("tickets")]
    P["Purchase"] --> U
    G["Gateway answers"] --> U
    E -.-> F7["F07: check-in, F08: dashboard"]
    T -.-> F7
```

**Cancellation, in one transaction**
1. Lock the event of the actor with `lockOwnedEvent`. An event that does not exist or belongs to someone else raises `EventNotFoundError`.
2. Change the state of the event. A draft or an already cancelled event raises its own error, and nothing is written.
3. Save the event.
4. Change its tickets **in a separate statement after the lock**, so that purchases and answers that finished during the wait are included.
5. Commit.

**Why no ticket escapes (R11).** Purchase, settlement, edit and cancellation take the same lock on the event row before anything else, so they run one at a time per event:

| Operation that meets the cancellation | Runs before it | Runs after it |
| --- | --- | --- |
| Purchase | Its pending ticket becomes cancelled | Finds the event cancelled and creates no ticket |
| Approved answer | The confirmed ticket becomes refunded | The ticket is no longer pending; answer ignored |
| Declined answer | The ticket stays declined | The ticket is no longer pending; answer ignored |
| Edit or publishing | Its change stays recorded | Refused |

The order of the locks is the one that F03 fixed: event first, tickets after. This prevents deadlocks.

**What does not change.** `PurchaseTicketUseCase`, `SettleTicketUseCase`, the gateway routine, the queries of the showcase and the partner routes already behave as required. The charges of cancelled tickets are still delivered, marked as answered and ignored.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Change of the tickets | One UPDATE for the whole event, in the repository | Load each `Ticket` and save it | The change does not pass through the entity; an event can have 100,000 tickets, and the lock lasts one statement |
| Rule of the final status | Constant beside `OCCUPYING_STATUSES`, in the domain, used by both repositories | Values written in the SQL | The rule stays in one place and is tested without a database |
| Moment of the change | In the same request | Background routine, within the 10 seconds of the PRD | The request takes a little longer in large events; there is never a partial state |
| Refused operations | Domain errors of the event, gathered as `ConflictError` | Ignore silently, as `publish()` did for a cancelled event | A test of F02 changes; the organizer learns why nothing happened |
| Outdated page | Refresh the page and keep the message | Only show the message | Typed values are lost, but they could not be saved |
| Dialog | Native `<dialog>` with `showModal()` | Confirmation page or library | Needs JavaScript; focus and Esc come from the browser |

### Assumptions

Confirmed by the user before generation:
- An outdated page goes to the state `Cancelado` and shows the message in place of the form or button.
- The management page of a cancelled event shows only its name and badge until F07 and F08 add their sections, as in `TelaGerenciar.html`.
- The texts listed in section 5 as "Approved for F06".

Defaults applied, open to review:
- No GitHub issue, as in the previous features.
- No cancellation time is stored, because no feature uses it.
- Publishing an event that is already published still changes nothing and raises no error, as in F02.
- The failure message covers any unexpected error of the operation. Errors of access keep their usual answers.
- While the request is in progress, both buttons of the dialog are disabled and Esc does not close it.
- The dark theme is checked by contrast, with the WCAG 2.2 AA limits that `Usabilidade.md` sets as the goal. Unlike F03 and F04, no contract item depends on manual review.
- The contract provokes the failure with a temporary database rule that refuses to update tickets. The product gets no switch for this.
- Quality gates: the same four of the previous features, covered by `npm run gates`.
- Contract surfaces: HTTP API, UI, Worker and E2E. There is no Service section, because later features read the stored state and do not call the operation.
- X12 to X16 are covered by this contract. X20 and X25 belong to the contracts of F07 and F08.
- Conventions kept: accounts and key come from the seed, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

## 4. Component Overview

**Domain**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/event/event.entity.ts` | Modified | Event | `cancel()`; check that the event can still change, used by `edit()` and `publish()` and available to the edit use case |
| `src/domain/event/errors.ts` | Modified | Event errors | The three errors of section 5 |
| `src/domain/ticket/ticket-status.vo.ts` | Modified | Ticket status | Final status of each status when the event is cancelled |
| `src/domain/ticket/ticket.repository.ts` | Modified | Write contract | `cancelByEvent(eventId)`, to be called with the event locked |

**Use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/usecase/event/cancel-event.usecase.ts` + `.dto.ts` | New | Cancellation | Steps of section 2 |
| `src/usecase/event/edit-event.usecase.ts` | Modified | Edit | Checks the state right after the owner, before counting seats and reading the fields |

`PublishEventUseCase` does not change: the refusal comes from the entity.

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/repository/ticket/ticket.drizzle-repository.ts` | Modified | Repository | One UPDATE over the pending and confirmed tickets of the event |
| `src/infra/repository/ticket/ticket.in-memory-repository.ts` | Modified | Repository for tests | Same rule over the items in memory |
| `src/main.ts` | Modified | Composition root | `cancelEvent` |

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/_actions/event-actions.ts` | Modified | Server actions | `cancelEvent`; `editEvent` and `publishEvent` return the refusal message |
| `app/_lib/event-state.ts` | New | Translation | State errors to the messages of section 5 |
| `app/_lib/event-form.ts` | Modified | Edit state | Carries the refusal message of a cancelled event |
| `app/_components/cancelar-evento.tsx` | New | Cancellation | Button, dialog, progress, failure and result messages |
| `app/_components/publicar-evento.tsx` | Modified | Publishing | Refusal message; hides `Evento publicado` once the event is cancelled |
| `app/_components/formulario-evento.tsx` | Modified | Event form | In a cancelled event, shows only the refusal message, if there is one |
| `app/organizador/eventos/[eventoId]/page.tsx` | Modified | Management page | Content by state, as in section 1 |

- The three components stay mounted in every state of the event. Otherwise, the refresh of the page would erase the message that the organizer needs to read.
- After a successful or refused cancellation, the focus goes to the message, because the button that had it is gone.
- `cancelEvent` calls `requireOrganizer` before the block that catches failures. The redirect, the 403 and the 404 of Next.js are exceptions and must not become the failure message.
- A failed cancellation does not refresh the page. Its log entry has the event ID and the cause, without received values.
- Dialog: initial focus on "Manter evento", title and text linked by `aria-labelledby` and `aria-describedby`. The page button uses the class `risco`, the confirmation uses `perigo` and "Manter evento" uses `sec`. All classes already exist in `bundle.css`.
- The message `Evento cancelado` is a page message (`aviso`), apart from the result of the check-in that F07 adds with the same words.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `design-system/Textos.md` | Modified | Texts | Moves the F06 texts to an approved section; those of F07 and F08 stay as proposed |

`README.md`, `AGENTS.md`, `desafio.md` and `prd_progress.json` follow the rules of `AGENTS.md`: only the main session edits the first three.

## 5. API Contracts

F06 has no new JSON endpoint. Its contract is a server action, and the partner routes of F05 show the result.

**Server action: cancel event**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `eventId` | string | Yes | Hidden field, checked on the server; a malformed ID counts as nonexistent |

| Person or situation | Answer |
| --- | --- |
| Visitor | Redirect to `/entrar`, with `voltar` equal to the management address |
| Participant | 403, `Acesso restrito a organizadores` |
| Nonexistent event or event of another organizer | 404, `Evento não encontrado` |
| Success, refusal by state and failure | 200, with the state below |

State after success:

```json
{ "cancelled": true, "error": null, "failed": false }
```

State after a refusal by state:

```json
{ "cancelled": false, "error": "Este evento já foi cancelado", "failed": false }
```

State after a failure, which keeps the dialog open:

```json
{ "cancelled": false, "error": "Não foi possível cancelar o evento. Tente novamente", "failed": true }
```

**Partner ticket query after the cancellation** (route of F05, unchanged):

```json
{
  "ticketId": "0b0f7f0e-5d0f-4c56-9a55-1f3f0a2f7c11",
  "code": "K7Q2M9XA",
  "eventId": "7d9c0c0e-2f9b-4b1b-8a52-6f0f6a1f2e90",
  "status": "refunded",
  "checkedIn": false
}
```

**Errors**

| Error | When | Message | Where |
| --- | --- | --- | --- |
| `EventAlreadyCancelledError` | Cancelling a cancelled event | `Este evento já foi cancelado` | In place of the button |
| `EventNotPublishedError` | Cancelling a draft | `Só eventos publicados podem ser cancelados` | In place of the button |
| `EventCancelledError` | Editing or publishing a cancelled event | `Evento cancelado não pode ser alterado` | In place of the form or button |
| Any unexpected error | Cancelling | `Não foi possível cancelar o evento. Tente novamente` | In the dialog |

The three named errors have status 409 in the domain. The draft message appears only for a request sent directly, because the page of a draft has no such button.

**Approved for F06:** Cancelar este evento? · Os ingressos confirmados serão estornados e os pendentes, cancelados. Esta ação não pode ser desfeita. · Manter evento · Cancelando… · Evento cancelado, as the success message.

## 6. Data Model

No table, column, index or migration is created. `events_status_check` and `tickets_status_check` already accept the final values.

**Event states**

| From | To | Operation |
| --- | --- | --- |
| `draft` | `published` | Publish (F02) |
| `published` | `cancelled` | Cancel |

**Ticket statuses changed by the cancellation**

| Before | After |
| --- | --- |
| `pending` | `cancelled` |
| `confirmed` | `refunded` |
| `declined`, `cancelled`, `refunded` | No change |

The update reads the tickets by `event_id` and `status`, which `tickets_event_id_status_idx` already covers. Only the `status` column changes.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/event/event.spec.ts` | Unit | States of the event | Every pair of state and operation |
| `src/domain/ticket/ticket.spec.ts` | Unit | Final status | The 5 statuses |
| `src/usecase/event/event-usecases.spec.ts` | Unit | Cancel, edit and publish with in-memory versions | Every success and error path |
| `app/_lib/event-state.spec.ts` | Unit | Messages | Every row of the error table |
| `tests/integration/event-cancellation.spec.ts` | Integration | Atomicity, simultaneous operations and volume | 10 rounds of each concurrency test |
| `tests/e2e/cancelamento.spec.ts` | Browser | Dialog, refusals, outdated page and effects on the other pages | Main flows |

**Unit**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `so evento publicado e cancelado` | The 3 states | Cancelled, `EventNotPublishedError`, `EventAlreadyCancelledError` |
| `evento cancelado nao e editado nem publicado` | Both operations; replaces the F02 test that ignored the publishing | `EventCancelledError`, event unchanged |
| `cancelamento muda so pendente e confirmado` | The 5 statuses | Table of section 6 |
| `cancelar muda os ingressos do evento e de nenhum outro` | Two events, both channels | Tickets of the other event unchanged |
| `editar evento cancelado nao confere os campos` | Invalid fields | `EventCancelledError`, not `InvalidEventError` |
| `so o dono cancela` | Another organizer, nonexistent and malformed ID | `EventNotFoundError`, nothing saved |

**Integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `cancelar muda evento e ingressos juntos` | Tickets in the 5 statuses | Table of section 6; other columns unchanged |
| `falha nos ingressos desfaz o cancelamento do evento` | Update of the tickets that raises an error | Event published, tickets unchanged |
| `compras simultaneas nao deixam ingresso vivo` | 20 purchases of both channels and 1 cancellation, 10 rounds | No pending or confirmed ticket; refused purchases raise `EventNotAvailableError` |
| `respostas simultaneas nao deixam ingresso vivo` | 20 answers and 1 cancellation, 10 rounds | Only declined, cancelled and refunded tickets |
| `edicao simultanea nao reabre o evento` | Edit and cancellation together, 10 rounds | Event cancelled |
| `cancelamentos simultaneos: so um acontece` | 10 cancellations of the same event | 1 success, 9 `EventAlreadyCancelledError` |
| `resposta atrasada nao muda ingresso cancelado nem estornado` | Answers delivered after the cancellation, repeated ones included | Statuses unchanged |
| `cancela um evento com 100.000 ingressos em ate 10 segundos` | Largest capacity of the PRD, filled directly in the database | Every ticket in final status within the limit |

**Browser**

| Scenario | Flow |
| --- | --- |
| Dialog | Initial focus, "Manter evento", Esc and return of the focus |
| Cancellation | Message, badge, no form and no buttons, before and after reload |
| After publishing | Publish and cancel without reload; only `Evento cancelado` is displayed |
| Outdated page | Edit, publish and cancel from pages opened before the cancellation |
| Failure | Message in the dialog, then success on the second attempt |
| Direct requests | Visitor, participant, another organizer and draft |
| Other pages | Showcase, event page, "Meus eventos", "Meus ingressos" and partner API |
| Widths | 320px and 1280px, with the dialog, the failure and the cancelled page |

`tests/e2e/api-parceiros.spec.ts` changes the event directly in the database because F06 did not exist. It starts to cancel through the page. `tests/e2e/support.ts` receives the cancellation helper.
