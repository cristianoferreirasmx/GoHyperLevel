# POLCRM IA — zero-cost deployment strategy

**Status:** approved zero-cost path; no paid provider or paid browser automation.
**Branch:** feat/zero-cost-cloudflare-path
**Upstream:** GoHyperLevel 1.0.77
**Date:** 2026-12-09

## 1. Binding cost constraints

- No Render, VPS, paid hosting, paid browser automation, paid add-ons, or new Supabase project.
- Keep the existing Supabase project and legacy POLCRM app/data intact. Do not upgrade its plan.
- Keep GitHub as source of truth and Cloudflare as the preferred edge/DNS provider.
- Use only existing free allowances. Never enable a paid resource, payment method, usage-based feature, or automatic upgrade.
- The user must not be asked to top up the automation wallet. All further work should use GitHub APIs/CI and code changes where possible.
- A free tier is not a promise of permanent zero cost or production SLA; monitor quotas and stop before overages.

## 2. What the upstream code actually requires

Verified in the fork:
- `package.json`: Node >=22.13; `npm run build`, `typecheck`, `test`, `licenses`, `oss:check`, `i18n:check`.
- Server entry is `server/index.ts`; it starts one Node process and calls `instance.listen()`.
- `Dockerfile` and `docker-compose.yml` use a persistent writable `/data` directory.
- README says the application is run as one Node.js process with one SQLite file.
- Existing CI already tests Node 22, build, typecheck, tests, licenses, OSS checks, Docker build, /healthz and /api/version.

Therefore the upstream app is NOT deployable unchanged to Cloudflare Workers/Pages. Workers do not provide a normal persistent Node process or a local writable SQLite file. Do not deploy it as a static Pages site and do not claim that R2 or Supabase automatically replace its local database.

## 3. No-cost path now

### Stage A — local isolated homologation on existing hardware
Use the user's existing computer as the temporary Node host:
- Node.js 22.13+ and npm; Docker is optional (native Node is sufficient for a first smoke test).
- Use the included Windows bootstrap `scripts/polcrm-local-staging.ps1` (or follow the manual steps below). It downloads the public fork archive, checks Node.js, installs from the lockfile, runs the quality gates, prompts for a local admin account, and starts the service bound only to `127.0.0.1:4700`. It never imports production data or exposes the service publicly.\n- The script is a helper, not proof of execution. The user must run it on the existing PC because this assistant cannot install software on that local machine.
- Use a separate local data directory, separate admin credentials, and fake records only.
- Bind the app to localhost; do not expose the admin/API directly to the public internet.
- Run `npm run typecheck`, `npm test`, `npm run build`, `npm run licenses`, `npm run oss:check`, `npm run i18n:check`.
- Start the server locally and verify `/healthz`, `/api/version`, login, tenant isolation, SQLite persistence after restart, backup and restore.
- This stage has no hosting bill but is available only while the computer is powered on and connected. It is suitable for development/homologation, not a production uptime guarantee.

### Stage B — optional private remote review without paid hosting
If remote access is needed, Cloudflare Tunnel can expose the local homologation host without opening inbound router ports. Use an ephemeral/temporary tunnel for review; do not bind production domains. Keep it private with Cloudflare Access where available. A tunnel does not make the PC an always-on server and does not provide durable backups by itself.

### Stage C — zero-cost cloud runtime (engineering work, not yet approved as compatible)
For an always-on cloud deployment under a strict zero-cost ceiling, a separate compatibility project is required:
1. Map every Node-specific API and filesystem dependency.
2. Replace the process server with a Cloudflare Worker entrypoint and adapt routing/request lifecycle.
3. Replace the local SQLite adapter with Cloudflare D1 (SQLite dialect is not identical; validate migrations, transactions, concurrency, backups and query support).
4. Move uploaded files to R2 with tenant-aware access controls.
5. Move scheduled/background work to supported Workers mechanisms and define retry/idempotency semantics.
6. Integrate or retain Supabase Auth only through an explicit trust/session adapter; do not silently duplicate identities or copy production users.
7. Run all upstream tests plus Workers/D1 integration tests, tenant-isolation tests, backup/export and restore drills.
8. Verify actual free-plan limits and disable all paid/overage features before deployment.

This is a substantial port. It is not a one-click deployment and cannot be represented as already done.

## 4. Existing production and Supabase

- The existing POLCRM deployment and Supabase project remain the legacy fallback.
- No production data is copied to local homologation.
- No Supabase schema or auth setting is changed.
- Do not connect GoHyperLevel to the legacy Supabase database until a reviewed adapter and migration plan exist.
- Keep the original deployment available for rollback.

## 5. Render removal

The paid Render Blueprint has been removed from this branch because it specified a paid Starter service and a 10 GB persistent disk. Do not recreate that service under the current cost constraint.

## 6. Acceptance gates

- Reproducible install from `package-lock.json`.
- All upstream CI checks pass.
- Local runtime starts, health and version endpoints respond.
- SQLite records survive restart; backup restores to a clean data directory.
- Two fake tenants cannot access each other's contacts, deals, files, search results, jobs, or API data.
- Portuguese-BR coverage is measured and incomplete strings are listed; no false claim of full translation.
- AGPL-3.0 notices and source links are preserved.
- No secrets, production data, or paid credentials are committed.
- Any Cloudflare Worker/D1 port must pass its own integration suite before it can replace the Node host.

## 7. Production truth

A free temporary environment can validate the software. It cannot promise 24/7 service on a sleeping personal computer. A genuinely always-on, reliable production service may eventually require paid infrastructure or a proven free allowance; no costs are to be incurred without explicit user approval.
