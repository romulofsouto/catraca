# Implementation Plan: Event Cancellation

**Prerequisites:**
- F01 to F05 complete, with the event lock, the ticket record, the participant list, the partner routes and the test stack
- Docker with Compose, Git and Node.js 24 LTS; no new library, environment variable or migration
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md` and `Textos.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01

### Stage 1: Cancellation rules

**1. States of the event** - Teach the event to be cancelled only when published, and to refuse any change afterwards. Replace the earlier behavior that ignored the publishing of a cancelled event.

**2. Final status of the tickets** - Define in the domain what each ticket becomes when its event is cancelled, and give the repository an operation that applies it to the whole event at once.

**3. Cancellation operation** - Implement the cancellation under the lock and in the order of the spec, so that the event and its tickets change together or not at all. Register it in the composition root.

**4. Edit of a cancelled event** - Refuse the edit right after checking the owner, before any field is read.

**5. Simultaneous operations** - Prove that purchases, gateway answers, edits and other cancellations at the same moment leave no live ticket in a cancelled event, including in an event of the largest capacity.

### Stage 2: Management page

**6. Cancellation action** - Create the server action with the organizer check, the messages of each refusal and the treatment of a failure.

**7. Confirmation dialog** - Add the "Cancelar evento" button and its dialog, with the warning, the way back, the progress and the new attempt after a failure.

**8. Cancelled page** - Show a cancelled event without the form and without the buttons, with the result of the cancellation.

**9. Outdated page** - Take a page opened before the cancellation to the current state when one of its actions is refused, keeping the message in place of what was used.

### Stage 3: Effects on the product

**10. Other pages and API** - Prove that the cancellation reaches the showcase, the event page, "Meus eventos", "Meus ingressos" and the partner API, and replace the database shortcut of the earlier tests by the real cancellation.

**11. Interface texts** - Record the texts approved for F06 in the design system and check the screens against the checklist of `AGENTS.md`.
