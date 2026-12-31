# Implementation Plan: Check-in

**Prerequisites:**
- F01 to F06 complete, with the event lock, the ticket record, the partner ticket query, the cancellation and the test stack
- Docker with Compose, Git and Node.js 24 LTS; no new library or environment variable
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md` and `Textos.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01

### Stage 1: Check-in rules

**1. Check-in record** - Give the ticket a place to keep the time of its admission, with a migration that leaves existing tickets as not admitted and a rule that keeps the record coherent with the status.

**2. Typed code** - Teach the domain to read a code as a person types it, telling apart an empty code from one that cannot exist.

**3. Rules of the ticket and of the event** - Admit only a confirmed ticket, once, and let the event refuse check-in after its cancellation.

**4. Check-in operation** - Implement the check-in under the lock and in the order of the spec, so that the first true situation defines the answer. Register it in the composition root.

**5. Simultaneous operations** - Prove that attempts with the same code admit exactly one person, and that a cancellation at the same moment leaves no doubt about who was admitted.

### Stage 2: Section on the management page

**6. Check-in action** - Create the server action with the organizer check, the exact message of each answer and the treatment of an empty code and of a failure.

**7. Check-in section** - Add the field, the button and the answer with the code that was checked, before the edit form, ready for the next person after each attempt.

**8. States of the event** - Keep the section available in a draft and in a cancelled event, and take a page opened before the cancellation to the current state.

### Stage 3: Effects on the product

**9. Partner API** - Report the real check-in information in the ticket query, without changing any field, status or error code.

**10. Integration with the other features** - Prove the check-in with tickets of both channels, before and after the payment answer and the cancellation, and with codes of other events.

**11. Interface texts and drawing** - Record the texts approved for F07 and the code in the result in the design system, and check the screens against the checklist of `AGENTS.md`.
