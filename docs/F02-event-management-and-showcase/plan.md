# Implementation Plan: Event Management and Showcase

**Prerequisites:**
- F01 complete, with its commands, sessions, layout and test stack
- Docker with Compose, Git and Node.js 24 LTS; no new library or environment variable
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md` and `Textos.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01

### Stage 1: Event record

**1. Event domain** - Create the event with its rules, states, ownership and errors. Every invalid field can be reported at the same time.

**2. Storage** - Create the events table and its migration, the repository and the queries for the showcase, the organizer list and the event details.

**3. Atomic changes** - Create the transaction support that later features reuse, so that simultaneous changes to the same event wait for each other.

**4. Event use cases** - Implement creation, edit, publication and the reads, with the ownership check in every operation of the organizer. Share the gathering of invalid fields with the sign-up.

### Stage 2: Organizer area

**5. Dates, prices and form translation** - Create the conversion and display of dates and prices and the translation of errors into the messages of the spec.

**6. Event creation** - Create the shared event form and the new event page, which leads to the management page of the created event.

**7. Management page** - Create the page of each event with its state, edit form and publication, and the answer for an event that does not exist or belongs to someone else. Leave the page ready to receive the sections of later features.

**8. Organizer list** - Replace the minimal organizer home with the list of the organizer's own events and the access to the new event page.

### Stage 3: Showcase and documentation

**9. Showcase** - Replace the minimal home with the events on sale, or with the empty message.

**10. Public event page** - Create the page of an event on sale and the answer for an event that is not available.

**11. Interface texts** - Record the texts approved for F02 in the design system and check every screen against the checklist of `AGENTS.md`.
