# Spec: Event Management and Showcase

**Complexity:** medium (one table, five pages, three server actions, no external integration)

## 1. Technical Overview

**What.** F02 adds the event record, the organizer's list and management page, the forms that create, edit and publish an event, and the public showcase with one page per event.

**Why.** Every remaining feature reads or changes an event. The record, its lock and the ownership check defined here are the base for purchase (F03), partner API (F05), cancellation (F06), check-in (F07) and dashboard (F08).

**Scope**

**Included:**
- `events` table, with owner, publication state and database limits
- Creation as a draft, editing and publishing, with all field errors shown at once
- Organizer list and one management address per event
- Ownership check in every read and every action, with the same 404 for an event that does not exist and one that belongs to someone else
- Public showcase (`/`) and public event page (`/eventos/{id}`)
- Lock on the event row for every change, reused by later features
- Conversion and display of dates in America/Sao_Paulo and of prices in reais

**Input contracts (Consumes):**
- **Account identity** (F01): `requireOrganizer` and `CurrentAccount.id`, from `app/_lib/session.ts`

**Output contracts (Provides):**
- **Event record** (F03, F05, F06, F07, F08): `events` table, `Event` entity and `EventRepository`
- **Management page** (F06, F07, F08): `/organizador/eventos/{id}`, where later features add sections
- **Showcase** (F03, F06): `/`, `/eventos/{id}` and the `EventQueries` that feed them

**Excluded, and where it belongs:**
- Purchase form, sold-out badge, available seats and refusal of a capacity below occupied seats: F03
- The transition to `cancelled`, the "Cancelar evento" button and the refusal to edit or publish a cancelled event: F06
- Check-in section: F07. Dashboard section: F08
- Everything in PRD section 7

F02 accepts the `cancelled` value in the table, shows its label in the list and keeps it out of the showcase. No F02 operation produces it.

**Business rules**
- Name: 1 to 120 characters after trimming. Location: 1 to 160 characters after trimming. Control characters are refused. Characters are Unicode code points.
- Start: strictly after the current moment, when creating and when editing. Publishing does not check it.
- Capacity: integer from 1 to 100,000.
- Price: from 1 to 10,000,000 cents.
- Every event starts as a draft. Publishing is immediate, and nothing returns an event to draft or deletes it.
- Drafts and published events can be edited, with the same rules.
- An event stays on the showcase after its start. The PRD removes only drafts and cancelled events.

**UX flows**
- `/organizador` lists the organizer's events by start date, with "Novo evento". Each entry leads to its management page.
- Creating an event leads to its management page.
- Saving keeps the person on the page, with `Alterações salvas` and the stored values. Name and state at the top of the page also show the stored values.
- Publishing replaces the "Publicar" button with the message `Evento publicado`, and the state becomes `Publicado`.
- A refused form keeps every typed value, shows each message beside its field and moves the focus to the first invalid field.
- On the showcase, the whole card is the link to the event page.

## 2. Architecture Impact

F02 follows the layers and conventions of F01. The new infrastructure piece is the unit of work, already foreseen by the `clean-arch` skill.

```mermaid
graph TD
    O[Organizer] --> OP["app/organizador/ pages"]
    V[Visitor] --> PP["app/page.tsx and app/eventos/[eventoId]"]
    OP --> A["app/_actions/event-actions.ts"]
    OP --> S["app/_lib/session.ts"]
    A --> S
    A --> W["Write use cases: create, edit, publish"]
    OP --> R["Read use cases"]
    PP --> R
    W --> U["UnitOfWork and EventRepository"]
    R --> Q[EventQueries]
    U --> DB[("PostgreSQL: events")]
    Q --> DB
```

**Order of checks in the organizer area**
1. `requireOrganizer`: a visitor is redirected to login and a participant receives 403, before any event is read.
2. The use case looks for the event by ID **and** owner. Without a match, it raises `EventNotFoundError`, and the page or action calls `notFound()`.
3. Only then are the received fields validated, so that a person who does not own the event learns nothing from the messages.

**Changes to an event.** Editing and publishing run inside `UnitOfWork.run`: they read the row with a lock (`SELECT ... FOR UPDATE`), change the entity and save. Without the lock, an edit that started before a publication could save the old state and return the event to draft. F03, F06 and F07 use the same lock to serialize purchases, capacity changes, cancellation and check-in.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Concurrent changes | Row lock on the event, in a transaction | Version column; update of separate columns | Changes to one event wait for each other |
| Transaction access | `UnitOfWork` with the active transaction in `AsyncLocalStorage`, as in `clean-arch` | Transaction passed as a parameter | Implicit context, but unchanged signatures when F03 adds tickets |
| Publication state | One `status` column | Dates or booleans for publication and cancellation | No publication time; no feature needs it |
| Ownership | Owner in the query and in the use case, always with 404 | 403 for an event of another organizer | The log is the only place that could tell the cases apart |
| Event ID in the forms | Hidden field, checked on the server | Argument bound to the action | The browser can change it, so the server never trusts it |
| Price | Integer cents | Decimal | Conversion at the edges |

**Status codes.** The checks happen in the page itself, without `loading.tsx` and outside `Suspense`, as defined in F01. In a server action, `notFound()` and `forbidden()` set the 404 and 403 statuses.

### Assumptions

Confirmed by the user before generation:
- Full feature scope, with these documents generated from the recommendations, without an interview.
- The texts listed in section 5 as "Approved for F02" are approved.
- No GitHub issue for this feature.
- X01 (F01 → F02) is covered by this contract. The other criteria that start in F02 belong to the contracts of F03, F05, F06, F07 and F08.

Defaults applied, open to review:
- **Text still to approve:** the PRD has no message for an organizer without events. This spec proposes `Você ainda não criou eventos`.
- A blank or malformed start date shows `A data de início precisa estar no futuro`, the only message the PRD has for this field.
- A price is typed as `100`, `100,00`, `100.00` or `1.234,50`. Because a price has at most 2 decimal places, `1.234` means R$ 1.234,00. Anything else shows `O preço deve ser maior que zero`.
- Capacity accepts digits only. `100.000` and `1,5` show the integer message.
- The public address of a draft or nonexistent event answers 404 with `Evento indisponível`, the text the PRD gives to events that cannot be bought.
- A published event that has already started can only be edited together with a new future start, as R01 literally requires.
- Publishing an event that is already published succeeds and changes nothing.
- "Publicar" uses the stored data. Changes typed and not saved stay in the form.
- Two simultaneous edits of the same event: the last one to save prevails.
- Lists have no pagination, and events with the same start are ordered by ID.
- The seed creates no event, because the PRD defines its exact content.
- Quality gates in the contract: lint, type checking, build and tests, detected in `package.json` and `AGENTS.md`.
- Contract surfaces: HTTP API, for status codes and direct requests; UI; and E2E.
- Conventions kept from F01: accounts come from the seed, test data builders live in `tests/fixtures/`, and test configuration lives in `compose.gates.yml`.

## 4. Component Overview

**Domain**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/_shared/unit-of-work.ts` | New | Transaction contract | Runs a block atomically |
| `src/domain/event/event.entity.ts` | New | Event | Creation as draft, edit, publication, ownership, restoration |
| `src/domain/event/event-id.vo.ts`, `event-name.vo.ts`, `event-location.vo.ts`, `event-start.vo.ts`, `event-capacity.vo.ts`, `event-price.vo.ts`, `event-status.vo.ts` | New | Value objects | Rules of section 1 |
| `src/domain/event/event.repository.ts` | New | Write contract | Find by ID with lock; save |
| `src/domain/event/event.queries.ts` | New | Read contract | Lists and details described below |
| `src/domain/event/errors.ts` | New | Event errors | Section 5 error table |

`EventStart` receives the current moment as an argument and checks it only when created from user input. Restoring a stored event never checks the date.

`EventQueries` returns plain data:

| Query | Result | Order |
| --- | --- | --- |
| Events on sale | Published events: ID, name, start, location, price in cents | Start, then ID |
| Event on sale by ID | The same fields, or nothing | - |
| Events of an owner | ID, name, start, status | Start, then ID |
| Managed event by ID and owner | All fields, or nothing | - |

**Use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/usecase/_shared/collect-errors.ts` | New | Error gathering | Collects every invalid field; extracted from the sign-up use case |
| `src/usecase/account/register-account.usecase.ts` | Modified | Sign-up | Uses the extracted function, with the same behavior |
| `src/usecase/event/create-event.usecase.ts` + `.dto.ts` | New | Creation | Validates and saves a draft of the actor |
| `src/usecase/event/edit-event.usecase.ts` + `.dto.ts` | New | Edit | Locks, checks the owner, validates, saves |
| `src/usecase/event/publish-event.usecase.ts` + `.dto.ts` | New | Publication | Locks, checks the owner, publishes, saves |
| `src/usecase/event/list-owned-events.usecase.ts` + `.dto.ts` | New | Organizer list | Events of the actor |
| `src/usecase/event/get-managed-event.usecase.ts` + `.dto.ts` | New | Management page | Event of the actor or `EventNotFoundError` |
| `src/usecase/event/list-events-on-sale.usecase.ts` + `.dto.ts` | New | Showcase | Events on sale |
| `src/usecase/event/get-event-on-sale.usecase.ts` + `.dto.ts` | New | Public page | Event on sale or `EventNotAvailableError` |

Use cases of the organizer area receive `actorId`. A malformed event ID has the same result as a nonexistent one.

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/persistence/schema/events.ts` | New | Table | Section 6 |
| `src/infra/persistence/transaction-context.ts` | New | Active transaction | Gives repositories the current transaction or the common connection |
| `src/infra/persistence/drizzle-unit-of-work.ts` | New | Transactions | Implements `UnitOfWork` |
| `src/infra/persistence/in-memory-unit-of-work.ts` | New | Test version | Runs the block directly |
| `src/infra/repository/event/*` | New | Repository | Drizzle version, in-memory version and mapper |
| `src/infra/queries/event/*` | New | Queries | Drizzle and in-memory versions |
| `src/main.ts` | Modified | Composition root | Adds the event use cases |

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/page.tsx` | Modified | Showcase | Cards of the events on sale, or the empty message |
| `app/eventos/[eventoId]/page.tsx` | New | Public event page | Name, date, location and price |
| `app/eventos/[eventoId]/not-found.tsx` | New | Unavailable event | `Evento indisponível` and link to the showcase |
| `app/organizador/page.tsx` | Modified | Organizer list | Name, date, state and "Novo evento" |
| `app/organizador/eventos/novo/page.tsx` | New | New event | Creation form |
| `app/organizador/eventos/[eventoId]/page.tsx` | New | Management page | Heading, state, publication and edit form |
| `app/organizador/eventos/[eventoId]/not-found.tsx` | New | Event not found | `Evento não encontrado` and link to the list |
| `app/_components/cartao-evento.tsx` | New | Showcase card | Layout of `design-system/telas/TelaVitrine.html` |
| `app/_components/selo-evento.tsx` | New | State badge | Icon, word and class for each state |
| `app/_components/formulario-evento.tsx` | New | Event form | Shared by creation and edit; typed values, messages, focus, success |
| `app/_components/publicar-evento.tsx` | New | Publication | "Publicar" button and result message |
| `app/_actions/event-actions.ts` | New | Server actions | Create, edit and publish |
| `app/_actions/account-actions.ts` | Modified | Account actions | Uses the shared form reader |
| `app/_lib/form-data.ts` | New | Form reader | Text of a field, extracted from the account actions |
| `app/_lib/event-form.ts` | New | Form translation | Typed text to values, stored event to text, errors to messages |
| `app/_lib/date-time.ts` | New | Dates | America/Sao_Paulo conversion and display |
| `app/_lib/money.ts` | New | Prices | Reais to cents and cents to reais |

- Pages follow `TelaVitrine`, `TelaEvento`, `TelaOrganizador`, `TelaGerenciar` and `TelaBloqueios`, showing only the parts that exist in F02.
- Badge classes: `Rascunho` uses `neutro`, `Publicado` uses `ok` and `Cancelado` uses `nao`.
- `publicar-evento.tsx` stays mounted after the publication, so that its message is not lost when the button leaves the page.
- Titles in the page metadata are fixed ("Gerenciar evento", "Novo evento", "Evento"), so that a refused page never carries the name of an event.
- After a successful action, the current page and the pages kept by the browser router must show the new data. `revalidatePath` covers both; confirm in the installed documentation.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `design-system/Textos.md` | Modified | Texts | Moves the F02 texts to an approved section |

**Database**

| Migration File | Tables Affected | Operation | Notes |
| --- | --- | --- | --- |
| `drizzle/0001_events.sql` | `events` | CREATE | Generated with `npm run db:generate -- --name events` |

## 5. API Contracts

F02 has no JSON endpoint. Its contracts are pages and server actions.

**Pages**

| Path | Visitor | Participant | Owner | Another organizer |
| --- | --- | --- | --- | --- |
| `/` | 200 | 200 | 200 | 200 |
| `/eventos/{id}`, published | 200 | 200 | 200 | 200 |
| `/eventos/{id}`, draft or nonexistent | 404 | 404 | 404 | 404 |
| `/organizador` | Login | 403 | 200, own events | 200, own events |
| `/organizador/eventos/novo` | Login | 403 | 200 | 200 |
| `/organizador/eventos/{id}` | Login | 403 | 200 | 404 |

"Login" is a redirect to `/entrar`, with `voltar` equal to the requested path.

**Server action: create event**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `name` | string | Yes | 1 to 120 characters after trimming |
| `startsAt` | string | Yes | `YYYY-MM-DDTHH:mm`, seconds optional, read as America/Sao_Paulo, real calendar date, future |
| `location` | string | Yes | 1 to 160 characters after trimming |
| `capacity` | string | Yes | Digits only, from 1 to 100,000 |
| `price` | string | Yes | Formats of section 3, from R$ 0,01 to R$ 100.000,00 |

**Server action: edit event** receives the same fields and `eventId`. **Publish event** receives only `eventId`.

The owner is always the account of the session. No field can choose it, nor the state of the event.

Form state returned by a refusal:

```json
{
  "values": {
    "name": "Noite de Choro",
    "startsAt": "2026-01-10T21:00",
    "location": "Bar do Zeca",
    "capacity": "0",
    "price": "100,00"
  },
  "fieldErrors": {
    "startsAt": "A data de início precisa estar no futuro",
    "capacity": "A lotação deve ser um número inteiro maior ou igual a 1"
  },
  "saved": false
}
```

A successful edit returns the stored values formatted for the form, no error and `saved` as `true`. A successful creation redirects to the management page.

**Errors**

| Error | Where | Message |
| --- | --- | --- |
| Blank or invalid name | Field | `Informe o nome` |
| Name above the limit | Field | `O nome deve ter no máximo 120 caracteres` |
| Start not in the future, blank or malformed | Field | `A data de início precisa estar no futuro` |
| Blank or invalid location | Field | `Informe o local` |
| Location above the limit | Field | `O local deve ter no máximo 160 caracteres` |
| Capacity below 1 or not an integer | Field | `A lotação deve ser um número inteiro maior ou igual a 1` |
| Capacity above the limit | Field | `A lotação deve ser de no máximo 100.000` |
| Price of zero, negative or unreadable | Field | `O preço deve ser maior que zero` |
| Price above the limit | Field | `O preço deve ser de no máximo R$ 100.000,00` |
| Management of a nonexistent event or one of another organizer | Page or action, 404 | `Evento não encontrado` |
| Public address of an event that is not on sale | Page, 404 | `Evento indisponível` |

**Approved for F02:** Criar evento · Dados do evento · Salvar alterações · Alterações salvas · Evento publicado · Voltar para meus eventos · Horário de Brasília · Início · Local · Lotação · Preço (R$) · `Informe o local` · the four maximum limit messages of the table.

**Error handling**
- Unreadable numbers and dates reach the domain as invalid values, so that all fields are checked together.
- A refused creation or edit writes nothing.
- An unexpected failure rolls the transaction back and propagates.
- Error messages in the code do not repeat received values, because they may go to the log.

**Display**
- Full date: `sáb., 16 jan. 2027, 21:00`. Showcase card: day and month highlighted, then `sáb., 21:00 · Bar do Zeca`.
- Price: `R$ 1.000,00`, with a common space, so that the text is identical to the PRD. In the form field: `1.000,00`.
- Dates are formatted on the server, always in America/Sao_Paulo, so the time zone of the device has no effect.
- The conversion of the typed date uses the time zone database of the runtime, not a fixed offset.

## 6. Data Model

**Table: `events`**

| Column | Type | Nullable | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | - | Generated in the domain |
| `owner_id` | `uuid` | No | - | Organizer that created the event |
| `name` | `varchar(120)` | No | - | Event name |
| `starts_at` | `timestamptz` | No | - | Start |
| `location` | `varchar(160)` | No | - | Location |
| `capacity` | `integer` | No | - | Total seats |
| `price_cents` | `integer` | No | - | Current price |
| `status` | `varchar(20)` | No | - | `draft`, `published` or `cancelled` |
| `created_at` | `timestamptz` | No | `now()` | Creation time |

**Indexes and constraints**

| Name | Type | Definition | Purpose |
| --- | --- | --- | --- |
| `events_owner_id_fkey` | FOREIGN KEY | `accounts(id)` | An event always has an owner |
| `events_capacity_check` | CHECK | `capacity BETWEEN 1 AND 100000` | R01 |
| `events_price_cents_check` | CHECK | `price_cents BETWEEN 1 AND 10000000` | R01 |
| `events_status_check` | CHECK | `status IN ('draft', 'published', 'cancelled')` | Valid states |
| `events_owner_id_starts_at_idx` | btree | `owner_id, starts_at` | Organizer list |
| `events_on_sale_idx` | btree, partial | `starts_at WHERE status = 'published'` | Showcase and partner list |

The database does not check the start date, because an event becomes past without being changed.

**Migration**

```sql
CREATE TABLE events (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    name varchar(120) NOT NULL,
    starts_at timestamptz NOT NULL,
    location varchar(160) NOT NULL,
    capacity integer NOT NULL,
    price_cents integer NOT NULL,
    status varchar(20) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT events_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES accounts (id),
    CONSTRAINT events_capacity_check CHECK (capacity BETWEEN 1 AND 100000),
    CONSTRAINT events_price_cents_check CHECK (price_cents BETWEEN 1 AND 10000000),
    CONSTRAINT events_status_check CHECK (status IN ('draft', 'published', 'cancelled'))
);
CREATE INDEX events_owner_id_starts_at_idx ON events (owner_id, starts_at);
CREATE INDEX events_on_sale_idx ON events (starts_at) WHERE status = 'published';
```

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/event/event.spec.ts` | Unit | Value objects and entity | All rules of section 1 |
| `src/usecase/event/event-usecases.spec.ts` | Unit | Use cases with in-memory versions | Every success and error path |
| `app/_lib/event-form.spec.ts` | Unit | Form translation | Every row of the error table |
| `app/_lib/date-time.spec.ts`, `app/_lib/money.spec.ts` | Unit | Conversion and display | Accepted and refused formats |
| `tests/integration/events.spec.ts` | Integration | Repository, queries, constraints and lock | All queries |
| `tests/e2e/eventos.spec.ts` | Browser | Create, edit, publish and showcase | Main flows |
| `tests/e2e/isolamento-eventos.spec.ts` | Browser | Pages and direct requests | Four kinds of person |
| `tests/fixtures/events.ts` | Support | Test data | Valid event fields with a unique name and a future start |

**Unit**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `nome aceita 1 e 120 e recusa vazio e 121` | Limits; the same for location with 160 | Accepted or the specific error |
| `inicio recusa o instante atual e aceita o seguinte` | Fixed clock | Accepted or refused |
| `lotacao aceita 1 e 100000 e recusa 0, 1,5 e 100001` | Limits | Accepted or the specific error |
| `preco aceita 1 e 10000000 centavos e recusa 0 e acima` | Limits | Accepted or the specific error |
| `evento nasce rascunho e publicar nao confere a data` | Past start after creation | Status `published` |
| `criar reune todos os campos invalidos` | Five invalid fields | Five errors, nothing saved |
| `editar evento de outro organizador responde como inexistente` | Two owners; the same for publishing and reading | `EventNotFoundError`, event unchanged |
| `data digitada e lida como horario de Sao Paulo` | `2030-06-15T21:00` | Instant `2030-06-16T00:00:00Z` |
| `data inexistente no calendario e recusada` | `2030-02-30T10:00` | Invalid date |
| `preco le os quatro formatos e recusa os demais` | `100`, `100,00`, `100.00`, `1.234,50`; `1,234`, `-1`, `abc` | Cents or invalid |

**Integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `salva e restaura todos os campos` | Round trip | Equal values, instant preserved |
| `vitrine traz so publicados em ordem de inicio` | Three states and equal starts | Only published events, stable order |
| `lista e detalhe trazem so eventos do dono` | Two owners | No event of the other owner |
| `editar durante a publicacao nao volta a rascunho` | Edit waiting for the publication lock | Status `published` and new data |
| `falha na transacao nao altera o evento` | Error after saving | Original row |
| `o banco recusa lotacao, preco e estado invalidos` | Direct insertions | The constraint of each rule |

**Browser**

| Scenario | Flow |
| --- | --- |
| Create and publish | Draft absent from the showcase; after publishing, a visitor sees it and opens its page |
| Refused creation | Invalid fields with messages, focus on the first one, typed values kept |
| Edit | Address unchanged, stored values after reload, refused change leaves the event unchanged |
| Isolation by address | Visitor, participant and organizer B on the management page of A |
| Isolation by request | Edit and publish requests of A resent with the session of B |
| Another time zone | Browser in `Asia/Tokyo` shows the São Paulo time |
| Widths | 320px and 1280px without horizontal scrolling, with name and location at their limits |

Browser tests share one database and run in parallel. Each test creates events with unique names and never assumes an empty showcase. The empty message is covered by the use case test and by the contract.
