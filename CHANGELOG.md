# Changelog

All notable changes to **SEBA StoreServer** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - 2026-12-16

- feat(storage): enforce 90% D1 and R2 free-tier storage limit


## [0.5.0] - 2026-12-16

- feat(media): support AVIF, old image cleanup on PATCH, and local R2 dev config


## [0.4.0] - 2026-12-16

- feat: integrate D1 product CRUD and R2 media endpoints


## [0.3.0] - 2026-12-11

- feat: allow wildcard Pages preview origins in CORS


## [0.2.0] - 2026-12-10

- feat: add Cloudflare Workers auto-deploy workflow


## [0.1.0] - 2026-12-10

### Added
- Initial **Cloudflare Workers + Hono + TypeScript** API server aligned with `docs/SEBA-Architecture.md`.
- Configured `wrangler.jsonc` with `nodejs_compat`, `observability` logs & traces, and `scheduled` Cron Trigger entrypoint.
- Added Zod-validated `/api/v1/catalog`, `/api/v1/checkout/quote`, `/api/v1/auth/status`, and HMAC-SHA256 `/api/v1/webhooks/razorpay` endpoints.
- Added Vitest route/crypto tests, GitHub Actions CI, and automatic SemVer tagging & GitHub Release workflow on pushes to `main`.
