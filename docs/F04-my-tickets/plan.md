# Implementation Plan: My Tickets

**Prerequisites:**
- F01, F02 and F03 complete, with their sessions, access checks, ticket record and test stack
- Docker with Compose, Git and Node.js 24 LTS; no new library, environment variable or migration
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md` and `Textos.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01
- F05 runs in parallel: keep the changes to shared files small, as the spec describes

### Stage 1: Ticket list

**1. Reading of purchased tickets** - Create the read contract and the query that bring the tickets of one account with their events, from the most recent to the oldest, and prove that nothing of another buyer comes with them.

**2. List use case** - Create the use case that returns the tickets of the logged-in participant and register it in the composition root.

**3. Page** - Create the "Meus ingressos" page with the access check, the entries, the empty state and the reload hint, reusing the ticket component of F03.

### Stage 2: Ways to the list

**4. Header and confirmation** - Show "Meus ingressos" in the header only to participants, and link the purchase confirmation to the list.

**5. Return after login** - Bring the participant back to the list after login, and take an organizer to the organizer area instead of a refused page.

**6. Interface texts** - Record the texts approved for F04 in the design system and check the screens against the checklist of `AGENTS.md`.
