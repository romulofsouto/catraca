# Implementation Plan: Partner API

**Prerequisites:**
- F01, F02 and F03 complete, with the partner key in the seed, the events on sale with available seats, and the purchase operation open to partners
- Docker with Compose, Git and Node.js 24 LTS; no new library, environment variable or migration
- `spec.md` and `contract.md` of this feature, and the statement of the partner API in `desafio.md`, whose fields, statuses and codes are exact
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec of F01
- In a worktree, the port and the Compose project come from its own `.env`, as described in `AGENTS.md`

### Stage 1: Access and reading

**1. Partner key** - Recognize the received key by its hash, and give the same refusal to a missing, empty or unknown one. The key never appears in text or logs.

**2. Shared answers** - Create the layer that checks the key before anything else and translates each known refusal into its fixed status and code. An unexpected failure answers in JSON and leaves a log without received values.

**3. Events on sale** - Expose the existing list with exactly the fields of the contract, with the start in the São Paulo offset and no caching.

**4. Ticket query** - Expose one ticket of any sales channel, with the check-in information fixed as not done until F07.

### Stage 2: Purchase

**5. Purchase route** - Read the body, refuse anything unreadable or incomplete, and hand the purchase to the operation of F03 through the partner channel, keeping the fixed order of errors.

**6. Shared inventory** - Prove on the running product that both channels compete for the same seats, that a burst never exceeds the capacity, and that a refused payment returns the seat.

**7. Handover** - Check the changes to files shared with F04 against the list in the spec, and report to the main session what must change in `README.md` and `AGENTS.md`: the address of the API and the folder of this feature.
