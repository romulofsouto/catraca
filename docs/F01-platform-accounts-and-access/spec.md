# Spec: Platform, Accounts and Access

**Complexity:** complex (foundation: runtime, database, authentication, layout and test harness)

## 1. Technical Overview

**What.** F01 turns the Next.js scaffold into a runnable product base: containers, commands, database schema, seed, accounts, sessions, role checks, base layout and test harness.

**Why.** Every later feature depends on this base. The layers, error format, session access and test setup defined here are the conventions that F02 to F08 follow, including the two features built in parallel in wave 4.

**Scope**

**Included:**
- Commands `up`, `down`, `seed`, `gates`, `lint`, `typecheck`, `build` and `test`
- Product containers: application and PostgreSQL, with memory limits
- Schema migrations and idempotent seed: 2 organizers, 1 participant and the partner key
- Sign-up, login and logout, with sessions stored in the database
- Role check for the organizer area, for pages and for server actions
- Base layout with the design system, header by session state, light and dark themes
- Public home (`/`) and organizer home (`/organizador`) as minimal pages, which F02 replaces with real content
- `AGENTS.md` as the real instruction file, with `CLAUDE.md` pointing to it
- Automated tests: unit, integration with a real PostgreSQL, and browser

**Output contracts (Provides):**
- **Account identity** (F02, F03, F04): `CurrentAccount` with `id`, `name` and `role`, read through the session functions in `app/_lib/session.ts`
- **Partner key** (F05): one row in `partner_keys`, stored as a SHA-256 hash. F05 implements the header verification

**Excluded:** events, tickets, the partner API routes and every item in PRD section 7.

**Business rules**
- Name: 1 to 100 characters after trimming.
- E-mail: valid format, at most 254 characters, trimmed and stored in lower case. Unique.
- Password: 8 to 72 characters, counted as Unicode code points and never trimmed.
- Sign-up always creates a participant. No input can choose the role.
- A session lasts 7 days from its creation and is not extended by use.
- Dates are displayed in America/Sao_Paulo.

**UX flows**
- Sign-up logs the person in and goes to the showcase.
- Login goes to the showcase (participant) or to `/organizador` (organizer).
- A visitor who opens `/organizador` goes to `/entrar?voltar=/organizador`.
- `voltar` returns the person to the page that required login. It accepts only paths of this product. For a participant, paths inside `/organizador` are ignored.
- A logged-in person who opens `/entrar` or `/criar-conta` goes to the home of their role.
- "Sair" ends the session and goes to the showcase.

## 2. Architecture Impact

One Next.js application serves pages and, from F05 on, the partner API. Code follows the layers of the `clean-arch` skill. The `app/` folder is the delivery layer.

```mermaid
graph TD
    U[Browser] --> P["app/ pages and server actions"]
    P --> S["app/_lib/session.ts"]
    P --> M["src/main.ts (composition root)"]
    S --> M
    M --> UC["src/usecase/"]
    UC --> D["src/domain/"]
    M --> I["src/infra/ (Drizzle, scrypt)"]
    I --> D
    I --> DB[("PostgreSQL")]
    UP["npm run up"] --> C["Docker Compose"]
    C --> E["entrypoint: prepare, then server"]
    E --> DB
```

**Adaptation of `clean-arch` to Next.js**

| Skill rule | In this project |
| --- | --- |
| `infra/http` handlers | Server actions and route handlers in `app/` parse input, call one use case and map the result |
| Middleware populates the user | `app/_lib/session.ts` reads the cookie and resolves the account |
| `main.ts` starts the server | `src/main.ts` only builds the dependencies, on first use, so that `next build` needs no database |
| No `try/catch` in handlers | Server actions map known domain errors to form messages in one shared function; other errors propagate |
| Six architecture gates | Only the four gates of the PRD are used |

**Startup sequence**
1. `npm run up` checks Docker, builds the image and starts the database.
2. When the database is healthy, the application container runs `prepare`: waits for the connection, applies migrations and runs the seed.
3. If `prepare` succeeds, the server starts. If it fails, the container exits with a non-zero code.
4. The command ends when `/api/health` answers, and prints the address. On failure, it prints the cause and the last application log lines, and exits with a non-zero code.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
| --- | --- | --- | --- |
| Code structure | `clean-arch` layers inside one Next.js app | Modules per feature | More files per feature |
| Data access | Drizzle ORM with `pg` and `.sql` migrations | Prisma; plain SQL | Queries stay close to SQL |
| Sessions | Random token in a cookie, with its hash in the database | Better Auth; JWT | One database read per request |
| Password hash | `scrypt` from `node:crypto` (N=16384, r=8, p=5, 16-byte salt) | Argon2 or bcrypt packages | No native dependency; about 16 MB per hash |
| Runtime | Application and database in Docker Compose, called by npm scripts | Next.js on the host | First start is slower |
| Browser tests | Playwright in its official container | Browser installed on the host | Larger download, but nothing installed on the machine |
| Cache Components | Turn off `cacheComponents` and `partialPrefetching` | Keep them on | No static shell, but correct status codes |
| Styling | `tokens.css` and `bundle.css`; remove Tailwind | Keep Tailwind | No utility classes |

**Why Cache Components is off.** According to the Next.js 16.5.3 documentation, with this option a check made at request time runs after the response has started, so `notFound()` and `forbidden()` answer `200`. The PRD requires `404` for events of another organizer (F02). For the same reason, no route that checks access uses `loading.tsx`, or runs the check inside `Suspense`.

### Assumptions

Confirmed by the user before generation:
- Address `http://localhost:3000` for product and API, with `CATRACA_PORT` to change the host port.
- Seed credentials and partner key listed in section 6. They are public and only for local use.
- Interface texts that `design-system/Textos.md` marks as proposed are approved for F01.
- Participant in `/organizador` receives `403`; visitor is redirected.

Technical defaults, open to review:
- Fixtures live in `tests/fixtures/`. Persistent state comes from the seed. Test configuration lives in `compose.gates.yml` and in the test scripts. No external service is mocked in F01.
- The 1 GB memory limit applies to the product containers: 512 MB for the application and 256 MB for the database. Test containers have their own limits and are removed at the end.
- The session cookie has no `Secure` attribute, because the product runs on `http://localhost`.
- After sign-up with `voltar` present, the person returns to that page. Without it, they go to the showcase.
- `forbidden()` depends on the experimental option `authInterrupts`. The Next.js version stays pinned.

## 4. Component Overview

**Runtime and commands**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `package.json` | Modified | Commands and dependencies | Scripts of section 5; adds `drizzle-orm`, `pg`, `zod`; dev: `drizzle-kit`, `esbuild`, `vitest`, `@playwright/test`; removes Tailwind; `@types/node` 24 |
| `Dockerfile` | New | Application image | Multi-stage build on `node:24-slim`, standalone output, non-root user, bundled `prepare` and `seed` |
| `.dockerignore` | New | Build context | Excludes `node_modules`, `.next`, `.git`, `.claude`, reports |
| `docker/entrypoint.sh` | New | Container start | Runs `prepare`, then replaces itself with the server |
| `compose.yml` | New | Product stack | Project `catraca`; `app` and `db` with health checks and memory limits; named volume; only the app publishes a port, on `127.0.0.1` |
| `compose.gates.yml` | New | Test stack | Project `catraca-gates`; database in memory with a random host port, app under test and Playwright container |
| `scripts/up.mjs` | New | Start command | Docker checks, start, wait, readable errors |
| `scripts/down.mjs` | New | Stop command | Removes containers and network, keeps the data volume |
| `scripts/seed.mjs` | New | Seed command | Runs the bundled seed in the application container |
| `scripts/gates.mjs` | New | Gates command | Installs packages if missing, runs the four gates, stops at the first failure, prints a summary |
| `scripts/test.mjs` | New | Test command | Starts the test stack, runs unit, integration and browser tests, always removes the stack, also on interruption |

The scripts in `scripts/` use only Node.js built-in modules, so `up`, `down` and `seed` work before `npm install`.

**Configuration**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `next.config.ts` | Modified | Framework options | `output: "standalone"`, `experimental.authInterrupts`; removes Cache Components and the Tailwind loader |
| `eslint.config.mjs` | Modified | Lint scope | Ignores `.claude/`, `.agents/`, `design-system/` and test reports |
| `drizzle.config.ts` | New | Migration generation | Schema path and `drizzle/` output |
| `vitest.config.ts` | New | Test projects | Separate `unit` and `integration` projects, with the `@/` alias |
| `playwright.config.ts` | New | Browser tests | Base URL from the environment, trace on failure |
| `src/config/env.ts` | New | Environment | Only place in `src/` and `app/` that reads `process.env`; validated on first use |

**Domain and use cases**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/domain/_shared/id.vo.ts` | New | Base ID | UUID v4 generation and validation |
| `src/domain/_shared/errors.ts` | New | Error base classes | Categories defined by `clean-arch` |
| `src/domain/account/account.entity.ts` | New | Account | Creation as participant, restoration from storage |
| `src/domain/account/account-id.vo.ts`, `account-name.vo.ts`, `email.vo.ts`, `account-role.vo.ts`, `plain-password.vo.ts` | New | Value objects | Rules of section 1 |
| `src/domain/account/account.repository.ts` | New | Write contract | Find by ID and e-mail, save |
| `src/domain/account/password-hasher.gateway.ts` | New | Hash contract | Hash and verify |
| `src/domain/account/errors.ts` | New | Account errors | Section 5 error table |
| `src/domain/session/session.entity.ts`, `session-token.vo.ts` | New | Session | Token generation and hash, expiration |
| `src/domain/session/session.repository.ts`, `session.queries.ts` | New | Contracts | Save and delete; read the current account by token hash |
| `src/usecase/account/register-account.usecase.ts` + `.dto.ts` | New | Sign-up | Creates the participant and opens the session |
| `src/usecase/account/authenticate-account.usecase.ts` + `.dto.ts` | New | Login | Verifies the password and opens the session |
| `src/usecase/session/get-current-account.usecase.ts` + `.dto.ts` | New | Session reading | Returns `CurrentAccount` or nothing |
| `src/usecase/session/end-session.usecase.ts` + `.dto.ts` | New | Logout | Deletes the session |

**Infrastructure**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `src/infra/persistence/database.ts` | New | Connection | Pool and Drizzle instance |
| `src/infra/persistence/schema/accounts.ts`, `sessions.ts`, `partner-keys.ts` | New | Tables | One file per table, so that parallel features do not edit the same file |
| `src/infra/persistence/seed.ts` | New | Seed | Idempotent insertion of accounts and partner key |
| `src/infra/repository/account/*`, `src/infra/repository/session/*` | New | Repositories | Drizzle implementation, in-memory version for tests, mapper |
| `src/infra/queries/session/*` | New | Queries | Current account by token hash |
| `src/infra/gateway/scrypt-password-hasher.gateway.ts` | New | Hash | Asynchronous `scrypt`, constant-time comparison |
| `src/cli/prepare.ts`, `src/cli/seed.ts` | New | Container programs | Wait, migrate and seed; seed only |
| `src/main.ts` | New | Composition root | Builds dependencies once, on first use |

**Interface**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `app/layout.tsx` | Modified | Root layout | `lang="pt-BR"`, viewport, fonts, theme script, `.ct` wrapper, header |
| `app/tokens.css`, `app/bundle.css` | New | Design system | Copies from `design-system/`; `bundle.css` without the Google Fonts `@import` |
| `app/globals.css`, `public/*.svg` | Deleted | Scaffold leftovers | Not used by the product |
| `app/_components/cabecalho.tsx` | New | Header | Links by session state |
| `app/_components/campo.tsx`, `botao-envio.tsx` | New | Form parts | Label, error association, sending state |
| `app/_lib/session.ts` | New | Session access | `getCurrentAccount`, `requireAccount`, `requireOrganizer`, cookie write and removal |
| `app/_lib/return-path.ts` | New | `voltar` rule | Validates the path and decides the destination by role |
| `app/page.tsx` | Modified | Public home | Title and empty message, replaced by F02 |
| `app/entrar/page.tsx`, `app/criar-conta/page.tsx` | New | Forms | Login and sign-up screens |
| `app/_actions/account-actions.ts` | New | Server actions | Sign-up, login and logout |
| `app/organizador/page.tsx`, `app/organizador/forbidden.tsx` | New | Organizer area | Minimal home and refused access screen |
| `app/api/health/route.ts` | New | Health check | Confirms the database answers |

`getCurrentAccount` is memoized per request. Every page and every server action of the organizer area calls `requireOrganizer` itself, because a layout is not rendered again on each navigation and does not protect actions.

**Documentation**

| File Path | New/Modified | Purpose | Key Responsibilities |
| --- | --- | --- | --- |
| `AGENTS.md` | Modified | Real instruction file | Current `CLAUDE.md` content, plus commands, conventions and artifact map; removes scaffold setup steps |
| `CLAUDE.md` | Modified | Pointer | Only imports `AGENTS.md` |
| `README.md` | Modified | Delivery document | "Como rodar", "Endereços", "Credenciais" and session decision |
| `design-system/Textos.md` | Modified | Texts | Marks the F01 texts as approved |

**Database**

| Migration File | Tables Affected | Operation | Notes |
| --- | --- | --- | --- |
| `drizzle/0000_*.sql` | `accounts`, `sessions`, `partner_keys` | CREATE | Generated by `drizzle-kit`, reviewed and committed |

## 5. API Contracts

**Commands**

| Command | Result |
| --- | --- |
| `npm run up` | Product accessible at the printed address, with migrations and seed applied |
| `npm run down` | No project container running, port released, data kept |
| `npm run seed` | Seed applied again to the running product |
| `npm run gates` | Runs lint, typecheck, build and test, in this order |
| `npm run lint` | ESLint with zero errors and warnings |
| `npm run typecheck` | Route types generated and `tsc --noEmit` without errors |
| `npm run build` | Production build |
| `npm test` | Unit, integration and browser tests |

**Endpoint: Health**
- **Method:** GET
- **Path:** `/api/health`
- **Authentication:** none

| Situation | HTTP Status | Body |
| --- | --- | --- |
| Database answers | 200 | `{"status":"ok"}` |
| Database does not answer | 503 | `{"status":"unavailable"}` |

**Pages**

| Path | Visitor | Participant | Organizer |
| --- | --- | --- | --- |
| `/` | 200 | 200 | 200 |
| `/entrar`, `/criar-conta` | 200 | Redirect to `/` | Redirect to `/organizador` |
| `/organizador` | Redirect to `/entrar?voltar=/organizador` | 403 | 200 |

**Server action: sign-up**

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `name` | string | Yes | 1 to 100 characters after trimming |
| `email` | string | Yes | Valid format, at most 254 characters |
| `password` | string | Yes | 8 to 72 characters |
| `voltar` | string | No | Path of this product |

**Server action: login** receives `email`, `password` and `voltar`. **Logout** receives no field.

Form state returned on failure:

```json
{
  "values": { "name": "Ana Souza", "email": "ana@exemplo.com" },
  "fieldErrors": { "email": "Este e-mail já está cadastrado" },
  "formError": null
}
```

The password is never part of the returned state.

**Errors**

| Error | Where | Message |
| --- | --- | --- |
| Invalid name | Field | `Informe o nome` |
| Invalid e-mail | Field | `Informe um e-mail válido` |
| Invalid password length (sign-up) | Field | `A senha deve ter de 8 a 72 caracteres` |
| E-mail already registered | Field | `Este e-mail já está cadastrado` |
| Wrong e-mail or password | Form | `E-mail ou senha inválidos` |
| Participant in the organizer area | Page, 403 | `Acesso restrito a organizadores` |

**Error handling**
- An empty or malformed login shows the same message as wrong credentials.
- Login with an unknown e-mail also runs a hash verification, so that response time does not reveal registered e-mails.
- Two simultaneous sign-ups with the same e-mail: the unique index decides, and the second receives the "already registered" message.
- If the session cannot be created after sign-up, the account remains valid and the person can log in.
- An unknown, expired or malformed session cookie is treated as a visitor.
- Passwords, tokens and the partner key never appear in logs.

**Session cookie:** `catraca_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=604800`.

## 6. Data Model

**Table: `accounts`**

| Column | Type | Nullable | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | - | Generated in the domain |
| `name` | `varchar(100)` | No | - | Display name |
| `email` | `varchar(254)` | No | - | Lower case |
| `password_hash` | `text` | No | - | Parameters, salt and hash |
| `role` | `varchar(20)` | No | - | `participant` or `organizer` |
| `created_at` | `timestamptz` | No | `now()` | Creation time |

**Table: `sessions`**

| Column | Type | Nullable | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | - | Primary key |
| `account_id` | `uuid` | No | - | Session owner |
| `token_hash` | `char(64)` | No | - | SHA-256 of the cookie token |
| `expires_at` | `timestamptz` | No | - | Creation plus 7 days |
| `created_at` | `timestamptz` | No | `now()` | Creation time |

**Table: `partner_keys`**

| Column | Type | Nullable | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | - | Primary key |
| `name` | `varchar(100)` | No | - | Partner name |
| `key_hash` | `char(64)` | No | - | SHA-256 of the key |
| `created_at` | `timestamptz` | No | `now()` | Creation time |

**Indexes and constraints**

| Name | Type | Definition | Purpose |
| --- | --- | --- | --- |
| `accounts_email_key` | UNIQUE | `email` | One account per e-mail |
| `accounts_email_lower_check` | CHECK | `email = lower(email)` | Letter case never creates duplicates |
| `accounts_role_check` | CHECK | `role IN ('participant', 'organizer')` | Valid roles |
| `sessions_token_hash_key` | UNIQUE | `token_hash` | Session lookup |
| `sessions_account_id_fkey` | FOREIGN KEY | `accounts(id) ON DELETE CASCADE` | Integrity |
| `sessions_account_id_idx` | btree | `account_id` | Cleanup of expired sessions on login |
| `partner_keys_name_key` | UNIQUE | `name` | Idempotent seed |
| `partner_keys_key_hash_key` | UNIQUE | `key_hash` | Key lookup by F05 |

**Migration**

```sql
CREATE TABLE accounts (
    id uuid PRIMARY KEY,
    name varchar(100) NOT NULL,
    email varchar(254) NOT NULL,
    password_hash text NOT NULL,
    role varchar(20) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT accounts_email_key UNIQUE (email),
    CONSTRAINT accounts_email_lower_check CHECK (email = lower(email)),
    CONSTRAINT accounts_role_check CHECK (role IN ('participant', 'organizer'))
);

CREATE TABLE sessions (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL,
    token_hash char(64) NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT sessions_token_hash_key UNIQUE (token_hash),
    CONSTRAINT sessions_account_id_fkey FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
);
CREATE INDEX sessions_account_id_idx ON sessions (account_id);

CREATE TABLE partner_keys (
    id uuid PRIMARY KEY,
    name varchar(100) NOT NULL,
    key_hash char(64) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_keys_name_key UNIQUE (name),
    CONSTRAINT partner_keys_key_hash_key UNIQUE (key_hash)
);
```

**Seed**

| Entry | Name | E-mail | Password |
| --- | --- | --- | --- |
| Organizer A | Carla Lima | `organizador.a@catraca.test` | `catraca123` |
| Organizer B | Diego Rocha | `organizador.b@catraca.test` | `catraca123` |
| Participant | Ana Souza | `participante@catraca.test` | `catraca123` |

Partner key: `catraca-parceiro-local`. `PARTNER_API_KEY` in the environment replaces it.

Accounts that already exist are left unchanged. The partner key is updated by name, so there is always exactly one.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
| --- | --- | --- | --- |
| `src/domain/account/*.spec.ts`, `src/domain/session/*.spec.ts` | Unit | Value objects and entities | All rules of section 1 |
| `src/usecase/account/*.spec.ts`, `src/usecase/session/*.spec.ts` | Unit | Use cases with in-memory repositories | Every success and error path |
| `app/_lib/return-path.spec.ts` | Unit | `voltar` rule | All roles and unsafe values |
| `tests/integration/accounts.spec.ts` | Integration | Repositories and constraints | All queries |
| `tests/integration/sessions.spec.ts` | Integration | Session storage | All queries |
| `tests/integration/seed.spec.ts` | Integration | Migrations and seed | Idempotency |
| `tests/e2e/contas.spec.ts` | Browser | Sign-up, login, logout | Main flows |
| `tests/e2e/acesso.spec.ts` | Browser | Organizer area | Three kinds of person |

**Unit**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `email normaliza caixa e espacos` | Mixed case with spaces | Stored in lower case, trimmed |
| `senha aceita 8 e 72 e recusa 7 e 73` | Limits | Accepted or `InvalidPasswordError` |
| `nome aceita 1 e 100 e recusa vazio e 101` | Limits | Accepted or `InvalidAccountNameError` |
| `cadastro sempre cria participante` | Sign-up | Role is `participant` |
| `cadastro recusa email repetido` | Existing e-mail | Error raised, nothing saved |
| `login falha igual para email desconhecido e senha errada` | Both cases | Same error, hash verified in both |
| `sessao vencida nao identifica conta` | Expired session | No account returned |
| `voltar recusa endereco externo` | `https://x`, `//x`, `/\x` | Destination is the home of the role |
| `voltar ignora area do organizador para participante` | `/organizador` | Destination is `/` |

**Integration**

| Test Function | Description | Assertions |
| --- | --- | --- |
| `cadastros simultaneos com o mesmo email criam uma conta` | 10 parallel sign-ups | 1 success, 9 refusals, 1 row |
| `senha fica somente como hash` | Reads the row | Password text absent, different salts |
| `token da sessao nao fica no banco` | Reads the row | Only the hash is stored |
| `sair remove a sessao` | Ends the session | Row deleted |
| `seed duas vezes mantem as quantidades` | Runs twice | 2 organizers, 1 participant, 1 key |

**Browser**

| Scenario | Flow |
| --- | --- |
| Sign-up cycle | Create account, see the name in the header, leave, log in again |
| Refused sign-up | Registered e-mail with different letter case; values kept, password cleared |
| Refused login | Wrong password and unknown e-mail show the same message |
| Organizer login | Lands on `/organizador` |
| Refused access | Visitor redirected, participant sees the refusal with status 403 |
| Widths | 320px and 1280px without horizontal scrolling |

Unit and integration tests can run at the same time. Integration and browser tests use separate databases in the same test PostgreSQL. The version of the Playwright image must match `@playwright/test`.
