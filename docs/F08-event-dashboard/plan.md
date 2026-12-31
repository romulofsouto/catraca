# Implementation Plan: Event Dashboard

**Prerequisites:**
- F01 to F07 complete, with the management page, the ticket record, the cancellation, the check-in record and the test stack
- Docker with Compose, Git and Node.js 24 LTS; no new library, environment variable or migration
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md`, `Textos.md` and `components/Painel.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01

### Stage 1: Figures

**1. Rule of the available seats** - Give the existing rule a single home in the domain, so that the event and the dashboard cannot disagree.

**2. Reading of the management page** - Make the reading of the owner's event bring the totals of its tickets from the same moment, without storing any total.

**3. Coherent figures** - Prove that every ticket status counts only where it should, and that readings made during sales, payment answers and a cancellation are never half done.

### Stage 2: Section on the management page

**4. Dashboard section** - Show the 6 figures with their exact labels and formats, between the check-in and the edit form, in the three states of the event.

**5. Long values** - Fit the figures from the narrowest screen on, including the largest possible revenue.

**6. Update after an admission** - Refresh the figures when an entry is admitted, keeping the answer, the focus and what was typed in the edit form.

### Stage 3: Effects on the product

**7. Integration with the other features** - Prove the figures after price and capacity changes, purchases in both channels, payment answers, check-ins and cancellation.

**8. Access** - Prove that visitors, participants and other organizers receive no figure.

**9. Interface texts and components** - Record the approved text and the behavior of long values in the design system, and check the screen against the checklist of `AGENTS.md`.
