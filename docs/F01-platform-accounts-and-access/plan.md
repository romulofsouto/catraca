# Implementation Plan: Platform, Accounts and Access

**Prerequisites:**
- Docker with Compose, Git and Node.js 24 LTS
- Next.js 16.5.3 scaffold already in the repository
- Environment variables, all with local defaults: `CATRACA_PORT`, `PARTNER_API_KEY`
- `spec.md` and `contract.md` of this feature; `design-system/README.md`, `Usabilidade.md` and `Textos.md` read before any screen
- `next-best-practices` and `clean-arch` skills, with the adaptations listed in the spec

### Stage 1: Project base

**1. Dependencies and framework configuration** - Add the libraries chosen in the spec, remove Tailwind and the scaffold leftovers, and adjust the Next.js options. Restrict lint to the project code.

**2. Shared domain and environment** - Create the base identifier, the error categories and the single point that reads environment variables.

**3. Database schema and connection** - Create the tables for accounts, sessions and partner keys, the first migration and the connection used by the application.

**4. Seed** - Create the seed with the accounts and the partner key defined in the spec, safe to run any number of times.

### Stage 2: Commands and containers

**5. Application image** - Build the production image with the server and the programs that prepare the database. The server starts only after the preparation succeeds.

**6. Product stack** - Define the application and database containers, with health checks, memory limits and persistent data. Add the health endpoint.

**7. Start, stop and seed commands** - Create the commands that work in a clean clone without installed packages and that explain failures in readable messages.

### Stage 3: Accounts and sessions

**8. Account domain and use cases** - Implement the account rules, sign-up and login, following the validation and error table of the spec.

**9. Session domain and use cases** - Implement session creation, reading and termination, keeping only the token hash in storage.

**10. Persistence and password hashing** - Implement the repositories, the current account query and the password hasher, and connect everything in the composition root.

### Stage 4: Interface and access

**11. Base layout and header** - Apply the design system to the root layout, with fonts served by the application, both themes and the header by session state.

**12. Sign-up, login and logout** - Create the screens and server actions, with messages beside the fields and typed values preserved. Include the return to the page that required login.

**13. Organizer area** - Create the access check used by pages and actions, the minimal organizer home and the refused access screen.

### Stage 5: Gates and documentation

**14. Test stack** - Define the temporary database, the application under test and the browser container, always removed at the end. Independent suites run at the same time.

**15. Gates command** - Join lint, type checking, build and tests in one command that works in a clean clone and fails when any of them fails.

**16. Agent instructions** - Make `AGENTS.md` the real file, with commands, conventions and artifact map, and make `CLAUDE.md` point to it.

**17. Delivery documentation** - Fill in the README sections on running, addresses, credentials and decisions with what was verified, and mark the F01 interface texts as approved.
