# Catraca

## 1. Executive Summary

Catraca is a web product that sells tickets for small events: bar gigs, workshops and meetups. Organizers create and publish events, participants buy tickets on a public showcase, and external partners sell the same tickets through an API with a fixed contract. Each event has a single management page where its organizer edits, publishes, cancels, checks people in and follows sales.

The core value is trust in the numbers. A 100-seat show never sells seat 101, a cancelled event never lets anyone in, and revenue never counts refunded money. These guarantees hold when features meet, not only when each one runs alone: showcase and partner purchases share one inventory, one ticket lifecycle and one set of rules.

A purchase takes a seat immediately, is answered as pending without waiting for payment, and is settled later by a payment gateway, which is simulated in this version. The whole product runs locally with a single command, on PostgreSQL and a Next.js web application, with ready-to-use accounts and no real payment key. Business rules carry the identifiers R01 to R13 from the founder's brief so that acceptance criteria and contracts can trace them. User-facing text is in Brazilian Portuguese and is quoted verbatim in this document.

## 2. Problem and Opportunity

### The Problem

**Overselling under load**
- In the first attempt, a 100-seat show sold 112 tickets during a sales peak.
- Checking availability and creating the ticket as separate steps lets simultaneous buyers take the same seat.
- Every extra ticket is a person turned away at the door.

**Cancellation that does not reach the door**
- Cancelled events kept admitting people, because check-in did not know about the cancellation.
- Late payment answers can bring back tickets that were already cancelled.
- The organizer has no safe way to stop sales, entry and payment settlement at the same moment.

**Numbers that cannot be trusted**
- The dashboard counted refunds as revenue.
- Changing the price of an event can distort the value of sales already made.
- Sales made through different channels can end up in different totals.

**Exposure between organizers**
- Hiding an event from a list does not protect its address.
- Anyone who receives a management link could see the sales of another organizer.

### The Opportunity

- **Overselling → one guarded inventory.** Every purchase, from any channel, reserves its seat in one indivisible operation per event. Of 30 simultaneous purchases for 5 seats, exactly 5 succeed.
- **Cancellation that does not propagate → one irreversible transition.** Cancelling changes the event and all of its tickets together, and late gateway answers are ignored.
- **Unreliable numbers → totals derived from ticket state.** The dashboard is calculated from the tickets, using the price recorded in each purchase.
- **Exposure → ownership checked on every access.** Lists, addresses and actions all verify the owner of the event.

The differentiator is that the rules are verified where features meet: every dependency between features has its own acceptance criterion.

## 3. Target Audience

### Primary Users

**Visitor**
- Browses without an account.
- Needs to see only events that are really on sale, with date, location and price, and to know which ones are sold out.
- Creates an account only when deciding to buy.

**Participant**
- Has an account created on the product with name, e-mail and password.
- Buys one ticket at a time and may buy again for the same event.
- Needs to find the status and entry code of each ticket.

**Organizer**
- Uses an account that comes with the installation; there is no organizer sign-up.
- Runs small events alone, often operating the door and the sales at the same time.
- Needs a single page per event and certainty that nobody else can see it.

**Partner**
- External system that sells through the partner API, identified by a key.
- Depends on exact fields, status codes and error codes.
- Needs immediate answers and a way to query the outcome of each purchase later.

### Behavioral Profile

- Human users access the product through a desktop or phone browser and reload the page to see updated information.
- Events are small and local, and sales come in short peaks.
- All of them expect the same event to show the same availability in every channel.

## 4. Objectives

### Product Objectives

1. **Guarantee** that occupied seats never exceed capacity, in any channel.
2. **Settle** every purchase asynchronously without making the buyer wait.
3. **Propagate** event cancellation to sales, tickets, check-in and dashboard.
4. **Report** event figures that match the state of the tickets.
5. **Run** the complete product from a clean clone with one command.

### Success Metrics

| Objective | Metric | Measurement condition |
| --- | --- | --- |
| Guarantee capacity | Exactly 5 purchases accepted and 25 refused | 30 simultaneous API purchases on a new event with capacity 5, in at least 10 consecutive rounds |
| Settle purchases | 100% of purchases with a fast card settled within 5 seconds, and with a slow card within 40 seconds | Measured from the purchase answer to the visible status |
| Propagate cancellation | 100% of confirmed tickets refunded and pending tickets cancelled within 10 seconds, with 0 changes afterwards | Checked again 45 seconds after a purchase with a slow card |
| Report figures | 0 differences between the 6 dashboard figures and ticket states | Compared after purchases, refusals, price changes, check-ins and cancellation |
| Run locally | 1 command and 0 manual steps | Clean clone on Linux or macOS with Docker, Git and Node.js LTS |

## 5. User Stories

### F01. Platform, Accounts and Access
- As an evaluator, I want to start the product with one command so that I can use it without manual setup
- As an evaluator, I want to stop everything with one command so that no port or container is left behind
- As a developer, I want one command that runs all quality gates so that I know whether the main branch is healthy
- As a visitor, I want to create an account with name, e-mail and password so that I can buy tickets
- As a participant, I want to log in and log out so that my tickets stay private
- As an organizer, I want to log in with my provided account so that I reach the organizer area
- As an organizer, I want participants and visitors kept out of the organizer area so that my operation stays private

### F02. Event Management and Showcase
- As an organizer, I want to create an event as a draft so that I can review it before selling
- As an organizer, I want to edit an event on its own page so that I can fix its details
- As an organizer, I want to publish an event so that it goes on sale
- As an organizer, I want to see a list with only my events so that I can find each management page
- As a visitor, I want to see published events without logging in so that I can choose one
- As an organizer, I want other organizers blocked from my event address so that my data is not exposed

### F03. Ticket Purchase and Payment Gateway
- As a participant, I want to buy one ticket with a card number so that I secure my seat immediately
- As a participant, I want an answer without waiting for the payment so that I can keep browsing
- As a participant, I want to see "Ingressos esgotados" when there are no seats so that I do not try in vain
- As the system, I want to settle each pending ticket when the gateway answers so that seats are confirmed or released
- As the system, I want to serialize simultaneous purchases for the same event so that capacity is never exceeded
- As an organizer, I want capacity reductions below occupied seats refused so that no buyer loses a seat

### F04. My Tickets
- As a participant, I want to see the event, status and code of each ticket I bought so that I can enter the event
- As a participant, I want to reload the page and see the new status so that I know whether the payment was approved

### F05. Partner API
- As a partner, I want to list events on sale with available seats so that I can offer them in my system
- As a partner, I want to buy a ticket and receive its code immediately so that I can hand it to my customer
- As a partner, I want to query a ticket so that I know the outcome of the payment and whether it was used
- As a partner, I want stable error codes so that my system can react to each failure

### F06. Event Cancellation
- As an organizer, I want to cancel a published event so that it stops selling immediately
- As an organizer, I want confirmed tickets refunded and pending tickets cancelled so that nobody pays for an event that will not happen
- As the system, I want to ignore gateway answers that arrive after the cancellation so that no ticket comes back to life

### F07. Check-in
- As an organizer, I want to type a ticket code and see a clear message so that I know whether to admit the person
- As an organizer, I want a used code refused so that the same ticket does not admit two people
- As an organizer, I want tickets from other events refused so that only my audience enters

### F08. Event Dashboard
- As an organizer, I want to see confirmed, pending, checked-in and refunded tickets so that I can follow the event
- As an organizer, I want revenue calculated with the price of each purchase so that price changes do not distort it
- As an organizer, I want showcase and partner sales in the same figures so that I see the whole event

## 6. Functionalities

### F01. Platform, Accounts and Access

**Provides:**
- Account identity: account ID, name and role (used by F02, F03, F04)
- Partner key configured for the installation (used by F05)

**Capabilities:**
- One command starts the web application and the PostgreSQL database, prepares the schema and loads the seed. One command stops everything it started. One command runs lint, type checking, build and automated tests.
- The host needs only Docker, Git and Node.js LTS. Any other runtime runs in a container.
- Running containers have explicit memory limits adding up to at most 1 GB.
- The seed creates exactly 2 organizers, 1 participant and the partner key, and can run any number of times without errors or duplicates.
- Sign-up fields: name (1 to 100 characters), e-mail (valid format, unique regardless of upper or lower case) and password (8 to 72 characters). Passwords are stored only as salted hashes.
- Two account roles: participant and organizer. Sign-up always creates a participant.
- The same login page serves both roles. The organizer area accepts only organizers, both for pages and for actions.
- Dates are entered and displayed in the America/Sao_Paulo time zone.
- The interface follows `design-system/` for appearance and works in desktop and phone browsers, from 320px wide, without horizontal scrolling. This document prevails on business rules.
- `AGENTS.md` at the root is the entry point for agents, with the start, stop and gates commands, the project rules and the artifact map.

**Experience:**
- The visitor opens "Criar conta", fills in name, e-mail and password, submits, and enters the product already logged in, on the showcase.
- On login, a participant goes to the showcase and an organizer goes to the organizer area. A visitor sent to login while trying to buy returns to the event afterwards.
- The header shows "Entrar" and "Criar conta" to visitors, and the account name and "Sair" to logged-in users.
- Logging out ends the session and returns to the showcase.
- Invalid fields show a message beside the field and keep the typed values, except the password.

**Error Handling:**
- E-mail already registered: `Este e-mail já está cadastrado`, and no account is created.
- Wrong e-mail or password: `E-mail ou senha inválidos`, without revealing which one is wrong.
- Visitor in the organizer area: redirected to login, with no organizer data in the response.
- Participant in the organizer area: access refused, with no organizer data in the response.
- Database not ready during startup: the application waits for it; if startup fails, the command ends with an error and a readable cause.

### F02. Event Management and Showcase

**Consumes:**
- F01: account identity (account ID, role) to record the owner of each event

**Provides:**
- Event record: event ID, owner, name, start date and time, location, capacity, current price and publication state (used by F03, F05, F06, F07, F08)
- Management page of the event at its own address, with owner check (used by F06, F07, F08)
- Showcase of events on sale (used by F03, F06)

**Capabilities:**
- Event fields, all mandatory: name (1 to 120 characters), start date and time, location (1 to 160 characters), capacity (integer from 1 to 100,000) and price in reais (from R$ 0,01 to R$ 100.000,00, with up to 2 decimal places) (R01).
- The start must be in the future when creating and when editing (R01). Publishing does not check the date again.
- Every event starts as a draft. Publishing takes effect immediately. There is no return to draft and no deletion (R02).
- The showcase displays only published, non-cancelled events, ordered by start date (R02).
- Each event has one management address that does not change when the event is edited (R04).
- Drafts and published events can be edited. The new price applies only to later purchases (R03).
- Each organizer lists, opens and changes only their own events (R13).

**Experience:**
- The organizer area opens with the list of the organizer's events, showing name, date and state (`Rascunho`, `Publicado` or `Cancelado`), and a "Novo evento" button.
- After creation, the organizer lands on the management page of the event, which holds the edit form and the "Publicar" button. Later features add cancellation, check-in and dashboard to this same page.
- Saving shows a success message and the stored values. A rejected change keeps the typed values and leaves the stored event unchanged.
- The showcase shows name, date and time, location and price. F03 adds the sold-out badge to this same list. Selecting an event opens its public page. Without events, it shows `Nenhum evento à venda no momento`.

**Error Handling:**
- Start in the past: `A data de início precisa estar no futuro`, and nothing is saved.
- Capacity that is not an integer of at least 1: `A lotação deve ser um número inteiro maior ou igual a 1`.
- Price of zero, negative or invalid: `O preço deve ser maior que zero`.
- Address of a nonexistent event or an event of another organizer: the same `Evento não encontrado` page, with status 404 and no event data.
- Action sent directly against an event of another organizer: refused in the same way, with no change to the event.

### F03. Ticket Purchase and Payment Gateway

**Consumes:**
- F01: account identity (account ID) to link the ticket to the participant
- F02: event record (event ID, capacity, current price, publication state)
- F02: showcase of events on sale, where the purchase starts and sold-out events are marked

**Provides:**
- Ticket record: ticket ID, code, event ID, buyer, sales channel, status, price paid and purchase time (used by F04, F05, F06, F07, F08)
- Occupied and available seats per event (used by F05, F08)
- Purchase operation that validates the card, reserves the seat and creates the pending ticket, for any sales channel (used by F05)

**Capabilities:**
- Each purchase creates 1 ticket. A participant can buy again for the same event (R06).
- Occupied seats are pending plus confirmed tickets. Available seats are capacity minus occupied seats, and zero in a cancelled event (R05).
- The availability check and the ticket creation form one indivisible operation per event, valid for simultaneous purchases in any channel (R07). Capacity changes follow the same serialization, so capacity never ends below occupied seats (R03).
- The ticket is created as pending, already occupies a seat, and the purchase is answered without waiting for the gateway (R06).
- The price paid is recorded in the ticket at purchase time and never changes (R03).
- The ticket code is unique across the product, with 8 characters among uppercase letters and digits (R09).
- The card number has exactly 16 digits; anything else is rejected before a ticket is created. The full number is never stored or logged.
- The simulated gateway is the default mode, needs no key and answers according to the last 4 digits:

| Card ending | Result | Answer time |
| --- | --- | --- |
| 0001 | approved | 2 to 5 seconds |
| 0002 | declined | 2 to 5 seconds |
| 0003 | approved | 30 to 40 seconds |
| 0004 | declined | 30 to 40 seconds |
| any other | declined | 2 to 5 seconds |

- The new status is visible within the upper limit of each range, including any internal processing time. Delays can be shortened only in the automated test environment.
- Only a pending ticket can be settled: approval makes it confirmed; refusal makes it declined and releases the seat (R08).
- Pending settlements survive an application restart. Those already due are settled within 5 seconds after the application is back.
- Only participants buy on the showcase.
- Status labels in the interface and values in the API: `pendente` (`pending`), `confirmado` (`confirmed`), `recusado` (`declined`), `cancelado` (`cancelled`), `estornado` (`refunded`).

**Experience:**
- On the public event page, the participant types the card number and presses "Comprar". The confirmation shows the ticket code with status `pendente`.
- A visitor sees a button that leads to login. An organizer sees the event without the purchase form.
- On the showcase, an event with no available seats stays listed with the badge `Ingressos esgotados`. The number of available seats is not shown to visitors or participants.
- With no available seats, the event page shows `Ingressos esgotados` in place of the form. If the last seat is taken after the page was opened, the attempt answers with the same message.
- On the management page, a capacity below the occupied seats is refused with a message that shows the current number of occupied seats.

**Error Handling:**
- Card without 16 digits: `O número do cartão deve ter 16 dígitos`; no ticket is created and no seat is taken.
- No seat available: `Ingressos esgotados`; no ticket is created.
- Event that is a draft, cancelled or nonexistent: `Evento indisponível`; no ticket is created.
- Capacity below occupied seats: `A lotação não pode ser menor que as vagas ocupadas`; the event stays unchanged.
- Repeated gateway answer, or answer for a ticket that is no longer pending: ignored, with no status change.

### F04. My Tickets

**Consumes:**
- F01: account identity (account ID) to select the tickets of the logged-in participant
- F03: ticket record (code, event ID, buyer, status, purchase time)

**Provides:**
- Participant ticket list that displays the current status of each ticket (used by F06)

**Capabilities:**
- Lists every ticket bought by the logged-in participant, in any of the 5 statuses, from the most recent to the oldest (R09).
- Shows event name, event date, status label and full code of each ticket (R09).
- Shows only the participant's own tickets. Partner API purchases are not linked to accounts and do not appear, even when the buyer e-mail matches.
- Status is read again on every page load. There is no real-time update.

**Experience:**
- "Meus ingressos" is in the header for participants. Each entry shows event, date, status and code.
- After a purchase, the ticket appears as `pendente`. Reloading after the gateway answers shows `confirmado` or `recusado`.
- Without tickets, the page shows `Você ainda não comprou ingressos` and a link to the showcase.
- A visitor who opens the address goes to login. An organizer does not have access to this page.

### F05. Partner API

**Consumes:**
- F01: partner key configured for the installation
- F02: event record (event ID, name, start date and time, current price, publication state)
- F03: occupied and available seats per event
- F03: purchase operation, with card validation, seat reservation and pending ticket
- F03: ticket record (ticket ID, code, event ID, status)

**Provides:**
- Tickets sold through the partner channel, with ticket ID and code (used by F06, F07, F08)
- Partner view of events on sale and of ticket status and check-in information (used by F06, F07)

**Capabilities:**
- Every route requires the `X-Api-Key` header. Without it, or with an invalid key, the answer is `401` with `{"error":"unauthorized"}`, before any other verification.
- `GET /api/partner/events` answers `200` with the published, non-cancelled events (R02), including sold-out ones. Fields: `id`, `name`, `startsAt` (ISO 8601 with offset), `priceCents` (integer) and `availableSeats` (R05).
- `POST /api/partner/events/{eventId}/purchases` receives `buyerEmail` and `cardNumber` and answers `202` with `ticketId`, `code` and `status` equal to `pending`, without waiting for the gateway (R06).
- `GET /api/partner/tickets/{ticketId}` answers `200` with `ticketId`, `code`, `eventId`, `status` and `checkedIn`, for tickets of any sales channel. `checkedIn` is `false` until a check-in is recorded.
- IDs are strings. All answers are JSON.
- Partner tickets are not linked to participant accounts, and follow the same rules of capacity, settlement, cancellation, check-in and dashboard as showcase tickets.

**Experience:**
- The partner lists events, buys with the event ID, stores `ticketId` and `code`, and queries the ticket until the status leaves `pending`.
- When the last seat is taken, the event remains in the list with `availableSeats` 0.
- After the key, purchase errors are verified in this order: invalid body, unavailable event, no seats.

**Error Handling:**
- Missing or invalid key: `401` with `{"error":"unauthorized"}`.
- Missing field, malformed e-mail, card without 16 digits or unreadable JSON: `422` with `{"error":"invalid_request"}`.
- Nonexistent, draft or cancelled event: `404` with `{"error":"event_not_available"}`.
- No seat available: `409` with `{"error":"sold_out"}`.
- Nonexistent ticket: `404` with `{"error":"ticket_not_found"}`.

### F06. Event Cancellation

**Consumes:**
- F02: event record (event ID, owner, publication state)
- F02: management page of the event, where the cancellation happens
- F02: showcase of events on sale, from which the event leaves
- F03: ticket record (status) of all tickets of the event
- F04: participant ticket list, where the new status appears
- F05: tickets sold through the partner channel
- F05: partner view of events on sale and ticket status, where the cancellation appears

**Provides:**
- Cancelled state of the event (used by F07, F08)
- Tickets in final status cancelled or refunded (used by F07, F08)

**Capabilities:**
- Only published events can be cancelled, only by their owner. Drafts cannot be cancelled (R11, R13).
- Cancellation is irreversible: the event cannot be edited, published again or sold (R11).
- Event and tickets change in a single operation: confirmed tickets become refunded and pending tickets become cancelled, visible within 10 seconds (R11). Declined tickets do not change.
- Purchases and cancellation of the same event are serialized: no ticket remains pending or confirmed in a cancelled event.
- Gateway answers that arrive later do not change any ticket (R11).
- Available seats become zero (R05).

**Experience:**
- The management page of a published event has a "Cancelar evento" button, which asks for confirmation and warns that the action cannot be undone.
- The button works even when the page was opened before the most recent sales.
- After cancellation, the page shows the state `Cancelado`, without the edit form and without the publish and cancel buttons.
- The event leaves the showcase and the partner list immediately. Its public address shows `Evento indisponível`.
- In "Meus ingressos", the tickets appear as `estornado` or `cancelado`.

**Error Handling:**
- Event already cancelled: `Este evento já foi cancelado`; nothing changes.
- Draft event: `Só eventos publicados podem ser cancelados`; nothing changes.
- Edit or publish request sent from an outdated page or directly: `Evento cancelado não pode ser alterado`; nothing changes.
- Failure during the operation: neither the event nor any ticket changes, and the page shows `Não foi possível cancelar o evento. Tente novamente`.

### F07. Check-in

**Consumes:**
- F02: event record (event ID, owner)
- F02: management page of the event, where the check-in happens
- F03: ticket record (code, event ID, status)
- F05: tickets sold through the partner channel, with code
- F05: partner view of check-in information, where the admission appears
- F06: cancelled state of the event
- F06: tickets in final status cancelled or refunded

**Provides:**
- Check-in record: ticket ID and time of admission (used by F08)

**Capabilities:**
- The code is compared without leading or trailing spaces and regardless of upper or lower case.
- The first true situation, in this order, defines the message (R10):
  1. The code does not exist or belongs to another event: `Ingresso inválido para este evento`
  2. The event is cancelled: `Evento cancelado`
  3. The ticket is not confirmed: `Ingresso não confirmado`
  4. The ticket has already been checked in: `Ingresso já utilizado`
  5. None of the above: `Entrada liberada`
- Only `Entrada liberada` records the check-in. Check-in is separate information and does not change the ticket status.
- Of simultaneous attempts with the same code, exactly 1 is admitted. Check-in and cancellation of the same event are serialized.
- Only the owner of the event can check people in (R13).

**Experience:**
- The check-in section of the management page has a code field and a "Validar" button. The message appears beside the field, which is cleared for the next person.
- The field remains available in a cancelled event and follows the same list.

**Error Handling:**
- Empty code: `Informe o código do ingresso`; nothing is recorded.
- Code of another event: the generic message of situation 1, without revealing the other event.
- Attempt on an event of another organizer: `Evento não encontrado`; nothing is recorded.
- Failure while recording: `Não foi possível validar o ingresso. Tente novamente`; entry is not admitted.

### F08. Event Dashboard

**Consumes:**
- F02: event record (event ID, capacity, owner)
- F02: management page of the event, where the dashboard appears
- F03: ticket record (status, price paid)
- F03: occupied and available seats per event
- F05: tickets sold through the partner channel
- F06: cancelled state of the event
- F06: tickets in final status cancelled or refunded
- F07: check-in record (ticket ID)

**Capabilities:**
- Shows 6 figures, covering showcase and partner sales (R12):

| Label | Definition |
| --- | --- |
| Confirmados | Confirmed tickets, including those already checked in |
| Pendentes | Pending tickets |
| Check-ins | Confirmed tickets already checked in |
| Vagas disponíveis | Capacity minus occupied seats; zero in a cancelled event (R05) |
| Receita | Sum of the price paid of confirmed tickets, in the format `R$ 350,00` |
| Estornados | Refunded tickets |

- All figures come from the same reading of the ticket state on each page load, with no separately stored totals.
- Declined and cancelled tickets do not count in any figure. Refunded tickets count only in Estornados.
- Only the owner of the event sees the dashboard (R13).

**Experience:**
- The dashboard is on the management page, with the 6 figures and their exact labels.
- An event without sales shows zeros, `R$ 0,00` and available seats equal to capacity.
- Reloading the page updates the figures. A cancelled event keeps its dashboard visible.

## 7. Out of Scope

**Environment**
- Deployment and any environment other than the local one

**Payments and communication**
- Real payment gateway
- E-mail and any other notification
- Real transfer of refunds; the refund is only a ticket status

**Accounts**
- Organizer sign-up through the product
- Password recovery, account editing and account deletion
- Management of partner keys through the interface

**Tickets**
- More than one ticket per purchase
- Seat map
- Cancellation or transfer of tickets by the participant
- Undoing a check-in

**Events**
- Deleting events or returning a published event to draft
- Reactivating a cancelled event

**Interface**
- Native mobile application; phone browsers are supported
- Acceptance criteria for visual quality; the interface follows `design-system/`, but no criterion evaluates appearance
- Real-time updates; reloading the page is enough
- Choice of time zone; the product uses America/Sao_Paulo

## 8. Dependency Graph

| # | Feature | Priority | Dependencies |
|---|---------|----------|--------------|
| F01 | Platform, Accounts and Access | 1 | None |
| F02 | Event Management and Showcase | 1 | F01 |
| F03 | Ticket Purchase and Payment Gateway | 1 | F01, F02 |
| F04 | My Tickets | 1 | F01, F03 |
| F05 | Partner API | 1 | F01, F02, F03 |
| F06 | Event Cancellation | 1 | F02, F03, F04, F05 |
| F07 | Check-in | 1 | F02, F03, F05, F06 |
| F08 | Event Dashboard | 2 | F02, F03, F05, F06, F07 |

### Foundation Features
These features set up shared project infrastructure. In a greenfield project they must be implemented sequentially before or alongside any feature that depends on them:
- **F01 Platform, Accounts and Access** — start, stop and gates commands, containers, database and schema setup, seed, base layout, session and role checks, automated test setup and `AGENTS.md`

### Execution Waves
Features within the same wave can be built in parallel. A wave starts only after every feature in earlier waves is complete.

**Note:** Foundation features (see "Foundation Features" above) cannot run in parallel in a greenfield project even if they appear together in a wave — they share scaffolding files and must be implemented sequentially until the base is in place.

- **Wave 1**: F01
- **Wave 2**: F02
- **Wave 3**: F03
- **Wave 4**: F04, F05
- **Wave 5**: F06
- **Wave 6**: F07
- **Wave 7**: F08

### Priority levels
- **1** = Essential — product does not work without it
- **2** = Important — significant value addition
- **3** = Desirable — incremental improvement

```mermaid
graph TD
  F01[Platform] --> F02[Events]
  F01 --> F03[Purchase]
  F02 --> F03
  F01 --> F04[My Tickets]
  F03 --> F04
  F01 --> F05[Partner API]
  F02 --> F05
  F03 --> F05
  F02 --> F06[Cancellation]
  F03 --> F06
  F04 --> F06
  F05 --> F06
  F02 --> F07[Check-in]
  F03 --> F07
  F05 --> F07
  F06 --> F07
  F02 --> F08[Dashboard]
  F03 --> F08
  F05 --> F08
  F06 --> F08
  F07 --> F08
```

## 9. Acceptance Criteria

### F01. Platform, Accounts and Access
- [ ] **F01-AC01** In a clean clone, the start command alone leaves the product accessible with the seed loaded and no payment key configured
- [ ] **F01-AC02** After the stop command, no product port answers and no project container is running
- [ ] **F01-AC03** Starting again after stopping works without errors, and the seed accounts still log in
- [ ] **F01-AC04** Running the seed twice in a row ends without errors and keeps exactly 2 seed organizers and 1 seed participant
- [ ] **F01-AC05** The gates command runs lint, type checking, build and automated tests, succeeds on a healthy main branch and fails when any of them fails
- [ ] **F01-AC06** A visitor creates an account with name, e-mail and password, is logged in as a participant, logs out and logs in again
- [ ] **F01-AC07** Sign-up with a registered e-mail, including one that differs only in letter case, is refused with `Este e-mail já está cadastrado`
- [ ] **F01-AC08** Login with a wrong password and login with an unknown e-mail show the same message, `E-mail ou senha inválidos`
- [ ] **F01-AC09** Visitors and participants do not access the organizer area, by link or by direct address, and receive no organizer data (R13)
- [ ] **F01-AC10** `AGENTS.md` contains the start, stop and gates commands and the artifact map, and the tool-specific instruction file points to it

### F02. Event Management and Showcase
- [ ] **F02-AC01** An event with valid name, start, location, capacity and price is created as a draft (R01, R02)
- [ ] **F02-AC02** Creating or editing an event with a start in the past is refused, and nothing is saved (R01)
- [ ] **F02-AC03** Missing name or location, capacity of 0 or non-integer, and price of 0 or negative are refused, and nothing is saved (R01)
- [ ] **F02-AC04** A draft does not appear on the showcase; after being published, it appears to a logged-out visitor (R02)
- [ ] **F02-AC05** Each event has its own management address, which does not change after editing and allows editing and publishing (R04)
- [ ] **F02-AC06** Organizer B does not see an event of organizer A in the list, and the direct address answers `Evento não encontrado` with no data of the event (R13)
- [ ] **F02-AC07** Edit and publish requests sent by organizer B against an event of organizer A are refused and change nothing (R13)

### F03. Ticket Purchase and Payment Gateway
- [ ] **F03-AC01** A showcase purchase is answered in under 2 seconds with a pending ticket, before the gateway answers (R06)
- [ ] **F03-AC02** With a card ending in 0001, the ticket is confirmed within 5 seconds (R08)
- [ ] **F03-AC03** With a card ending in 0002, or in any ending outside the table, the ticket is declined within 5 seconds and the seat is released (R05, R08)
- [ ] **F03-AC04** With cards ending in 0003 and 0004, the ticket is still pending and occupying a seat 29 seconds after the purchase, and is confirmed or declined, respectively, within 40 seconds (R05, R08)
- [ ] **F03-AC05** A card without exactly 16 digits is refused, and no ticket is created
- [ ] **F03-AC06** Without available seats, the event stays on the showcase with the badge `Ingressos esgotados`, the event page shows the same text in place of the form, and an attempt from a page opened earlier receives the same message (R07)
- [ ] **F03-AC07** With capacity 5, 30 simultaneous purchase operations create exactly 5 tickets, in 10 consecutive rounds with new events (R07)
- [ ] **F03-AC08** Reducing capacity below occupied seats is refused; reducing it to the exact number of occupied seats and increasing it are accepted (R03)
- [ ] **F03-AC09** Capacity reductions simultaneous with purchases never leave occupied seats above capacity (R03, R07)
- [ ] **F03-AC10** Every ticket has a unique code with 8 uppercase letters or digits (R09)
- [ ] **F03-AC11** Pending tickets are settled after the application restarts, with none left pending
- [ ] **F03-AC12** The full card number is not found in the database or in the application logs after a purchase

### F04. My Tickets
- [ ] **F04-AC01** The participant sees event name, status label and code of every ticket they bought, including declined ones (R09)
- [ ] **F04-AC02** A participant does not see tickets of another participant
- [ ] **F04-AC03** Without tickets, the page shows `Você ainda não comprou ingressos`
- [ ] **F04-AC04** A visitor who opens the address is sent to login

### F05. Partner API
- [ ] **F05-AC01** The three routes answer `401` with `{"error":"unauthorized"}` without the header and with an invalid key
- [ ] **F05-AC02** The event list answers `200` with exactly the fields `id`, `name`, `startsAt`, `priceCents` and `availableSeats`, with the contract types
- [ ] **F05-AC03** A valid purchase answers `202` with `ticketId`, `code` and `status` equal to `pending`, before the gateway answers (R06)
- [ ] **F05-AC04** Missing field, malformed e-mail, card without 16 digits and unreadable JSON answer `422` with `{"error":"invalid_request"}`, and no ticket is created
- [ ] **F05-AC05** Purchases for nonexistent and draft events answer `404` with `{"error":"event_not_available"}` (R02)
- [ ] **F05-AC06** Without available seats, the purchase answers `409` with `{"error":"sold_out"}` (R07)
- [ ] **F05-AC07** Errors follow the fixed order: an invalid body for a nonexistent event answers `422`, and an invalid key with an invalid body answers `401`
- [ ] **F05-AC08** The ticket query answers `200` with `ticketId`, `code`, `eventId`, `status` and `checkedIn`; a nonexistent ticket answers `404` with `{"error":"ticket_not_found"}`
- [ ] **F05-AC09** In 2 rounds, each with a new event of capacity 5, 30 simultaneous API purchases result in exactly 5 answers `202` and 25 answers `409` (R07)

### F06. Event Cancellation
- [ ] **F06-AC01** The owner cancels a published event from its management page after confirming, including from a page opened before the most recent sales (R04, R11)
- [ ] **F06-AC02** A cancelled event cannot be edited, published again or cancelled again, through the interface or by direct request (R11)
- [ ] **F06-AC03** A draft cannot be cancelled (R11)
- [ ] **F06-AC04** Another organizer cannot cancel the event (R13)
- [ ] **F06-AC05** Purchases simultaneous with the cancellation leave no pending or confirmed ticket in the cancelled event (R11)

### F07. Check-in
- [ ] **F07-AC01** A nonexistent code results in `Ingresso inválido para este evento` (R10)
- [ ] **F07-AC02** The first valid use results in `Entrada liberada`, and the second in `Ingresso já utilizado` (R10)
- [ ] **F07-AC03** Pending and declined tickets result in `Ingresso não confirmado` (R10)
- [ ] **F07-AC04** Of 10 simultaneous attempts with the same confirmed code, exactly 1 results in `Entrada liberada` (R10)
- [ ] **F07-AC05** Another organizer cannot check in tickets of the event, and nothing is recorded (R13)

### F08. Event Dashboard
- [ ] **F08-AC01** The management page shows Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita and Estornados with these exact labels (R04, R12)
- [ ] **F08-AC02** An event without sales shows zeros, Receita `R$ 0,00` and Vagas disponíveis equal to capacity (R05, R12)
- [ ] **F08-AC03** Declined tickets do not count in any figure (R12)
- [ ] **F08-AC04** Another organizer, a participant and a visitor receive no figure of the event (R13)

### Cross-Feature Integration
- [ ] **X01** (F01 → F02) An event created by seed organizer A is recorded as theirs: it appears in the list of A and not in the list of seed organizer B (R13)
- [ ] **X02** (F01 → F03) A ticket bought on the showcase by a newly created account is linked to that account, while a visitor who tries to buy is sent to login and creates no ticket (R06)
- [ ] **X03** (F02 → F03) Publishing an event on the management page (F02) allows its purchase on the showcase, and a purchase for a draft is refused (R02)
- [ ] **X04** (F02 → F03) After the organizer changes the price from R$ 100,00 to R$ 150,00 (F02), earlier tickets keep R$ 100,00 as price paid and new ones record R$ 150,00 (R03)
- [ ] **X05** (F01 → F04) After logging out and logging in with another account, "Meus ingressos" shows only the tickets of the current account (R09)
- [ ] **X06** (F03 → F04) A purchase with a card ending in 0001 (F03) appears in "Meus ingressos" as `pendente` with event and code, and as `confirmado` on reload within 5 seconds (R06, R08, R09)
- [ ] **X07** (F01 → F05) The partner key documented and provided by the installation (F01) is accepted by the three API routes after a clean start
- [ ] **X08** (F02 → F05) A draft is absent from the API list; once published, it appears with the name, start and price in cents registered by the organizer (R02)
- [ ] **X09** (F03 → F05) An API purchase with a card ending in 0004 occupies a seat while pending, making `availableSeats` go down by 1, and the seat returns after the refusal (R05, R06, R08)
- [ ] **X10** (F03 → F05) A ticket bought on the showcase is found by the API ticket query with the same code and status shown to the participant (R09)
- [ ] **X11** (F03 → F05) A showcase and an API purchase compete for the same inventory: when the API takes the last seat, the showcase shows `Ingressos esgotados`, and when the showcase takes it, the API answers `sold_out` (R07)
- [ ] **X12** (F02 → F06) After cancellation, the event leaves the showcase and its management page (F02) offers no editing or publishing (R02, R11)
- [ ] **X13** (F03 → F06) Within 10 seconds after cancellation, showcase tickets that were confirmed are refunded and those pending are cancelled (R11)
- [ ] **X14** (F03 → F06) A ticket bought with a card ending in 0003 and cancelled before the gateway answers remains cancelled 45 seconds after the purchase (R11)
- [ ] **X15** (F04 → F06) After cancellation, "Meus ingressos" shows `estornado` for the ticket that was confirmed and `cancelado` for the one that was pending (R09, R11)
- [ ] **X16** (F05 → F06) After cancellation, the event leaves the API list, an API purchase answers `404` with `event_not_available`, and the API query shows partner tickets as `refunded` or `cancelled` (R11)
- [ ] **X17** (F02 → F07) On the management page of event E1, the confirmed code of event E2, of another organizer, results in `Ingresso inválido para este evento` (R04, R10)
- [ ] **X18** (F03 → F07) A code bought on the showcase results in `Ingresso não confirmado` while pending and in `Entrada liberada` after the gateway approves it (R08, R10)
- [ ] **X19** (F05 → F07) A confirmed code bought through the API is admitted, and the API ticket query changes `checkedIn` from `false` to `true` while `status` remains `confirmed` (R10)
- [ ] **X20** (F06 → F07) After cancellation, a code that was confirmed results in `Evento cancelado`, including one already checked in, and entry is not admitted (R10, R11)
- [ ] **X21** (F02 → F08) Changing the capacity on the management page (F02) changes Vagas disponíveis by the same difference (R03, R05, R12)
- [ ] **X22** (F03 → F08) With 2 tickets confirmed at R$ 100,00 and 1 at R$ 150,00, after a price change, the dashboard shows Confirmados 3 and Receita `R$ 350,00` (R03, R12)
- [ ] **X23** (F03 → F08) A purchase with a slow card counts in Pendentes and reduces Vagas disponíveis; after the refusal, both figures return to the previous value (R05, R08, R12)
- [ ] **X24** (F05 → F08) After 30 simultaneous API purchases on an event with capacity 5, the dashboard shows, within 10 seconds, Confirmados 5 and Vagas disponíveis 0 (R07, R12)
- [ ] **X25** (F06 → F08) After cancelling an event with 1 confirmed and 1 pending ticket, the dashboard shows Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita `R$ 0,00` and Estornados 1 (R05, R11, R12)
- [ ] **X26** (F07 → F08) An admission adds 1 to Check-ins and keeps Confirmados and Receita; a refused attempt changes no figure (R10, R12)
