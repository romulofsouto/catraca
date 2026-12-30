# Implementation Plan: Ticket Purchase and Payment Gateway

**Prerequisites:**
- F01 and F02 complete, with their commands, sessions, event lock and test stack
- Docker with Compose, Git and Node.js 24 LTS; no new library
- Two optional environment variables for the gateway delays, used only by the test environment
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md` and `Textos.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01

### Stage 1: Ticket and purchase

**1. Ticket domain** - Create the ticket with its buyer, code, statuses and settlement rule, and the card number that never reveals itself. Teach the event its seats and when it is on sale.

**2. Storage** - Create the tables of tickets and simulated charges with their migration, the ticket repository and the count of occupied seats.

**3. Purchase operation** - Implement the purchase for any sales channel, in the order of checks and with the lock described in the spec. The ticket and its charge are stored together or not at all.

**4. Capacity limit** - Make the event edit refuse a capacity below the occupied seats, under the same lock and together with the other field errors.

### Stage 2: Payment gateway

**5. Simulated gateway** - Decide the result and the time of each answer from the card ending, following the table of the PRD. Allow shorter delays only in the test environment.

**6. Settlement** - Confirm or decline a pending ticket when its answer arrives, and ignore any repeated or late answer.

**7. Answer routine** - Deliver the due answers while the server runs, starting with those left from before a restart. Only one routine runs, and a failure never stops it.

### Stage 3: Purchase screens

**8. Access of participants** - Create the access check for participants, with the way to login for visitors and the refusal page for organizers.

**9. Purchase on the event page** - Add the card form, the confirmation with the ticket and the way to buy another one, with the content for each kind of person.

**10. Sold-out state** - Show the sold-out badge on the showcase and the message on the event page, without revealing the number of seats and without losing the confirmation of the last buyer.

**11. Capacity message** - Show the refusal with the current number of occupied seats on the management page.

**12. Interface texts** - Record the texts approved for F03 in the design system and check every screen against the checklist of `AGENTS.md`.
