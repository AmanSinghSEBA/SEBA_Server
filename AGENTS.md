# Project Guidelines (AGENTS.md)

## Tech Stack
- **Runtime:** Cloudflare Workers (`wrangler.jsonc`, `nodejs_compat`)
- **Framework:** Hono (`hono`) + Zod (`@hono/zod-validator`, `zod`)
- **Language:** TypeScript (strict mode, generated bindings via `npx wrangler types`)
- **Testing & Linting:** Vitest (`npm test`), Oxlint (`npm run lint`)

## Directory Structure
- `src/index.ts` — Worker `fetch` + `scheduled` entrypoint (`ExportedHandler<Env>`)
- `src/app.ts` — Hono application factory, structured logging, CORS, and error handling
- `src/routes/` — Modular API route handlers (`catalog.ts`, `media.ts`, `auth.ts`, `checkout.ts`, `webhooks.ts`)
- `src/db/` — Direct Cloudflare D1 prepared-statement repositories (`products.ts`)
- `migrations/` — Ordered SQLite/D1 migrations (`0001_create_products.sql`, `0002_seed_products.sql`)
- `src/data/` — Shared catalog types and seed olfactory note metadata
- `src/lib/` — Shared utilities (`logger.ts` structured JSON logs, `crypto.ts` Web Crypto HMAC verification)
- `test/` — Vitest route & unit tests
- `worker-configuration.d.ts` — Generated Wrangler `Env` types (regenerate with `npm run types`)

## Workers Conventions
- Keep `compatibility_date` current and `observability.enabled` + `observability.traces.enabled` set to `true` in `wrangler.jsonc`.
- Never hand-write `interface Env` for bindings—always run `npm run types` (`wrangler types`) after updating bindings in `wrangler.jsonc`.
- Never commit secrets (`BETTER_AUTH_SECRET`, `RAZORPAY_*`, `TURNSTILE_SECRET_KEY`). Use `.dev.vars` locally and `wrangler secret put` in Cloudflare.
- Use structured JSON logging (`logInfo`, `logError`) and constant-time Web Crypto signature verification (`verifyHmacSha256`).
- Automated deployment to `https://seba-server.deepakdurgam26.workers.dev` is handled by `.github/workflows/deploy.yml` using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Git, Auto-Tagging & Releases
- **Branching (GitHub Flow):** `main` is always deployable; work on `feat/*`, `fix/*`, `chore/*` branches and merge into `main`.
- **Commits (Conventional Commits):**
  - `feat:` / `feat(...):` → automatic **minor** bump (`0.1.0` → `0.2.0`)
  - `BREAKING CHANGE` or `feat!:` / `fix!:` → automatic **major** bump (`0.1.0` → `1.0.0`)
  - `fix:`, `docs:`, `chore:`, `refactor:` → automatic **patch** bump (`0.1.0` → `0.1.1`)
- **Auto-Tagging on Push:** Pushing to `main` automatically triggers `.github/workflows/auto-release.yml`, which runs `lint`, `typecheck`, `test`, `deploy:dry-run`, bumps `package.json`, updates `CHANGELOG.md`, creates an annotated `vX.Y.Z` tag, and publishes a GitHub Release.
