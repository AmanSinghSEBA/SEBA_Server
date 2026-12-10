# SEBA StoreServer

Cloudflare Workers backend for **SEBA (Smell Expensive by Aman)** built with **Hono**, **TypeScript**, and **Zod**, following the architecture in `../docs/SEBA-Architecture.md`.

---

## Implemented Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/` & `/health` | Service health check and environment status |
| `GET` | `/api/v1/catalog/products` | List/filter fragrances (`?category=`, `?format=`, `?q=`) |
| `GET` | `/api/v1/catalog/products/:id` | Get a single fragrance by ID |
| `GET` | `/api/v1/catalog/notes` | List signature olfactory note collections |
| `GET` | `/api/v1/auth/status` | Better Auth + Google OAuth mount readiness status |
| `POST` | `/api/v1/checkout/quote` | Server-side authoritative INR subtotal & shipping calculation |
| `POST` | `/api/v1/webhooks/razorpay` | Razorpay HMAC-SHA256 webhook verification scaffold |

---

## Local Development

```bash
npm install
cp .dev.vars.example .dev.vars
npm run types
npm run dev
```

### Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run deploy:dry-run
```

---

## Cloudflare Workers Deployment

- **Worker Name:** `seba-server` (configured in `wrangler.jsonc`)
- **Production URL:** `https://seba-server.deepakdurgam26.workers.dev`
- **Auto-Deploy Workflow:** `.github/workflows/deploy.yml` runs `lint`, `typecheck`, `test`, and `wrangler deploy` on every push to `main`.
- **Required GitHub Secrets:** `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in **Settings → Secrets and variables → Actions**.

---

## Versioning & Auto-Tagging on Push

Every push to `main` automatically runs `.github/workflows/auto-release.yml`:
1. Verifies `npm run lint`, `npm run typecheck`, `npm test`, and `npm run deploy:dry-run`.
2. Determines the next **SemVer** bump from Conventional Commits since the last tag (`feat:` → minor, `BREAKING CHANGE` / `!:` → major, otherwise → patch).
3. Updates `package.json`, `package-lock.json`, and `CHANGELOG.md`.
4. Commits `chore(release): vX.Y.Z [skip ci]`, creates annotated tag `vX.Y.Z`, pushes to `main`, and publishes a GitHub Release.
