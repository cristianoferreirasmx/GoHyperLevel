---
name: polcrm-senior-engineer
description: Senior engineering operating rules for maintaining, localizing, securing, testing and deploying POLCRM IA on the GoHyperLevel codebase. Use for every implementation, bug fix, integration, release, incident or architecture decision in this repository.
---

# POLCRM IA — Senior Engineer Skill

## Product objective

Deliver POLCRM IA as a Brazilian Portuguese, multi-tenant commercial CRM/SaaS built on the real GoHyperLevel application. Do not replace it with a static mock, a shallow dashboard, or a second unrelated CRM. Preserve working features and existing customer data.

## Source-of-truth architecture

- Upstream base: GoHyperLevel, TypeScript server on Node.js >=22.13, React 19/Vite SPA, SQLite via `node:sqlite`.
- The running application is a single Node process; deploy the Docker image/Railway service with persistent storage mounted at `/data`.
- `PGHL_DATA_DIR=/data` is required for the Railway volume-backed database and files. Never change this path casually.
- SQLite on the persistent volume is the system of record. Supabase is optional, one-way reporting/integration mirror (GoHyperLevel -> Supabase), not a second writable source of truth. Do not build app CRUD against both databases.
- Supabase mirror setup is documented by upstream in `docs/self-hosting.md`: create the mirror tables from the SQL generated in Agency -> Integrations -> Supabase mirror; store the service-role key only in encrypted server settings. Mirror tables must not be granted to anon/authenticated clients; use the service role only for trusted server-side reads.
- Cloudflare may provide DNS/proxy/edge services. It does not replace the Node runtime or persistent SQLite volume.
- Current staging service: Railway project `POLCRM IA`, environment `homologacao`, service `polcrm-gohyperlevel`; source branch `feat/polcrm-ptbr-defaults`; staging host `homologacao.polcrmia.com.br`. Verify current platform state before changing anything.

## Non-negotiable safety rules

1. Never delete, reset, recreate, or point production at a staging database.
2. Never remove or recreate the Railway volume. Never run demo seeding against a live data directory.
3. Before any database migration or deployment that changes persistence: confirm a recent restorable backup, record the deployment ID, and document rollback.
4. Do not print, commit, or expose secrets, cookies, access tokens, API keys, service-role keys, or environment values. Inspect variable names only unless a secret's value is strictly required for a safe operation.
5. Do not put secrets in `VITE_*`, `NEXT_PUBLIC_*`, client bundles, logs, screenshots, or Git.
6. Make changes on a feature branch or the configured staging branch. Never force-push or rewrite history. Do not switch production domains/DNS without an explicit release decision.
7. Treat user-facing financial actions, outbound messages, WhatsApp sends, calls and payment operations as side effects: use test mode or mocks until the full flow and consent rules are verified.
8. Respect the repository's AGPL-3.0-only license and preserve required notices. Any modified network-served version must meet AGPL source-disclosure obligations; review `LICENSE`, `NOTICE` and third-party licenses before release.

## Required engineering workflow

### 1. Establish facts before edits

- Read `package.json`, `README.md`, `docs/translating.md`, `docs/self-hosting.md`, `docs/security.md`, `railway.json`, `Dockerfile`, and the affected module/tests.
- Check the deployed service's source branch, environment, volume mount, latest deployment, health endpoint and recent logs.
- Trace the complete user story: browser -> API route -> auth/tenant guard -> module/service -> SQLite -> response -> UI.
- Reproduce the first failing boundary before changing code. Do not infer feature completeness from a successful build or HTTP 200 alone.

### 2. Make the smallest safe fix

- Follow the existing module architecture: module migrations and routes live under `server/modules/`; register modules through `server/modules/index.ts`; shared logic belongs in existing core/services patterns.
- Keep schema changes additive and idempotent using the module migration system. Never edit an already-shipped migration.
- Keep tenant scoping explicit. Every tenant-owned query must be scoped by the authenticated location/account, not only by a user-supplied ID.
- Use parameterized SQL and existing validation/error helpers. Do not bypass guards or RLS to silence errors.
- Add regression tests for the reported bug and tenant-boundary tests for any data access change.
- For React changes, preserve lazy loading, Suspense boundaries, accessible labels, keyboard behavior, and existing design tokens.

### 3. Portuguese (Brazil) localization

- Default locale is `pt` (displayed as Português (Brasil), Intl locale `pt-BR`). Preserve explicit user choices of English or German.
- Translation catalogs live in `web/src/i18n/pt/<namespace>.ts`; namespace registration is in `web/src/i18n/registry.ts`.
- Use `useT(namespace)` in React components and `tr(namespace)` in non-component helpers. Do not hardcode a second translation mechanism.
- A missing pt-BR catalog entry currently falls back to English. This is a temporary fallback, not proof of complete translation.
- Translate and review UI labels, server errors, workflow trigger/action names, dynamic templates, public pages, emails, API docs and onboarding content. Keep merge fields and interpolation placeholders exactly intact.
- Run `npm run i18n:check` for release gates and `npm run i18n:check -- --todo pt` to track remaining pt-BR work. Do not claim complete localization while any user-facing namespace or dynamic message remains untranslated.

### CI and localization lessons learned

- The Android CI matrix must run only when `android/**` changes. Editing the CI workflow itself must not trigger Android builds.
- Do not request the removed Android SDK package `tools`; install `platform-tools` and let Gradle resolve the project's declared SDK packages.
- `npm run i18n:check` currently permits locales listed in `INCOMPLETE_LOCALES`. It is not evidence that pt-BR is complete.
- Always run `npm run i18n:check -- --todo pt` and publish its output as a build artifact. Track remaining namespaces until the locale can be removed from `INCOMPLETE_LOCALES`.
- The browser's pt-BR translator currently uses English as a temporary fallback. Server-side errors also need a pt-BR catalog; the generic-error fallback prevents German leakage but does not replace translated error messages.
- A successful Docker smoke test proves process startup and health endpoints, not CRM behavior or tenant isolation.

### 4. Verification gates

Use the lockfile and scripts actually present in the checked-out branch. For the current upstream package scripts, the standard checks are:

```sh
npm ci
npm run typecheck
npm run i18n:check
npm test
npm run build
npm run licenses
npm run oss:check
```

- Run targeted tests first, then the full relevant suite. Use `npm test -- --run <pattern>` only if the repository's Vitest script accepts it; otherwise use `npx vitest run <pattern>`.
- For multi-tenant or authorization changes, run the tenant-isolation/security harness and relevant security tests.
- Verify the deployed app independently: `/healthz?strict=1`, login, `/api/language`, auth methods, and the exact affected UI/API flow.
- A healthy `/healthz` proves process health only. A green build proves compilation only. Neither proves login, CRM CRUD, tenant isolation, automations, integrations or billing.
- Record exact commands, exit codes, deployment ID and observed results. If a test cannot be run, mark it NOT VERIFIED rather than passing.

### 5. Release and rollback

- Staging must be healthy and end-to-end acceptance tests must pass before production promotion.
- Confirm persistent volume remains mounted at `/data`, backups are restorable, and environment variables are set for the target environment.
- Deploy the tested commit; do not promote an untested branch or a docs/build status alone.
- After deployment, verify health, login, one create/read/update/delete cycle in a disposable test tenant, and cross-tenant denial.
- If a release fails, roll back to the last known-good deployment and preserve the database/volume. Do not attempt a destructive "clean install" as a rollback.

## Product acceptance priorities

1. Account setup, login/logout, password recovery or configured SSO, session expiry and admin security.
2. Contacts and companies: create/read/update/delete, search, tags, import/export and activity history.
3. Sales pipelines: create pipeline/stages, create/move/win/lose opportunities, totals and activity history.
4. Multi-tenant isolation: users in tenant A cannot read or mutate tenant B through UI, API, MCP, exports, search or background jobs.
5. Workflows and automations: trigger, actions, retries, logs, pause/resume and idempotency.
6. Inbox and messaging integrations, with provider credentials stored server-side and explicit consent.
7. Billing/credits: idempotent webhooks, provider reconciliation, audit trail and fail-closed behavior.
8. Monitoring, encrypted off-site backups, tested restore and documented incident response.

## Reference documentation

- Upstream repository: https://github.com/BAISESYSTEMS/GoHyperLevel
- Architecture: https://docs.gohyperlevel.com/architecture/
- Self-hosting and Supabase mirror: https://docs.gohyperlevel.com/self-hosting/
- Translation guide: https://github.com/BAISESYSTEMS/GoHyperLevel/blob/main/docs/translating.md
- Security guide: https://docs.gohyperlevel.com/security/
- Railway deploy guide: https://docs.gohyperlevel.com/deploy/
- Supabase security: https://supabase.com/docs/guides/database/postgres/row-level-security

### POLCRM-specific regression lessons

- The product's canonical brand is **POLCRM IA**. Keep `DEFAULT_BRANDING.name` in `server/modules/agency.ts` and `DEFAULT_NAME` in `server/services/pwa-devices.ts` aligned; the web manifest and generated PWA icons must return to the stock state when branding is reset to POLCRM IA. Legacy persisted names `GoHigh` and `HyperLevel` must normalize to POLCRM IA.
- Tests that exercise persisted agency branding must seed `agency_settings` themselves; the default branding is not necessarily persisted before the first agency settings write.
- The role-template migration `002-tasks-area` adds the `tasks` permission to existing roles that include `contacts`. Assertions must include this deliberate dependency rather than weakening the migration.
- HR document files are named from `hr_documents.id` plus the MIME-derived extension; they do not have a `file` column. Tenant erasure must explicitly include this mapping and test that the actual file disappears while shared media remains.
- Every continuation line in `.env.example` must remain a comment. Docker Compose parses that file as dotenv input; a dangling explanatory line can break packaging even when the variable definitions are valid.
- Railway build logs must be tied to the exact deployment commit and branch before changing the current Dockerfile. Railpack's Dockerfile validation requires an explicit cache-mount `id` in its supported format and rejects Docker `VOLUME`; persistent storage is configured as a Railway Volume mounted at `/data`. See https://docs.railway.com/builds/dockerfiles and https://docs.railway.com/volumes.

### Postiz customer onboarding and WhatsApp Embedded Signup

- For customer-owned social accounts, use Postiz `POST /api/public/v1/integrations/connect` with `integration` and an absolute `redirectUrl`. Do not use `GET /social/:provider` for a customer; that flow is for the operator's own already-authenticated Postiz session. The returned connect link does not require the customer to create a Postiz account. The redirect and a before/after integration-list diff are not proof of ownership. Never map a newly observed integration to the initiating tenant by timing or snapshot comparison; require a verified signed callback containing the canonical integration ID, or keep the channel unassigned for explicit agency mapping.
- Keep one agency-level Postiz URL/API key; never ask each customer for a Postiz API key. Encrypt the API key at rest with `sealSecret`, decrypt only server-side, migrate legacy plaintext settings, and never return the secret to the browser.
- WhatsApp onboarding must target Meta Embedded Signup v4: v2/v3 were deprecated on 2026-10-15. The customer flow requires the JavaScript SDK and a Facebook Login for Business configuration; send the one-time code to the backend immediately (30-second TTL), exchange it server-to-server, store the business token encrypted, subscribe the app to the customer's WABA webhooks, and register the phone number when the selected flow requires it. Coexistence flows differ and must not be blindly registered again.
- Embedded Signup is not enabled merely by code. The platform must qualify as a Meta Tech Provider or Solution Partner and obtain Advanced Access/App Review for the permissions selected in its configuration. Do not claim production onboarding until those approvals and a real customer test are complete.


### Postiz multi-tenant ownership safety (2026-12-16)

- The current Postiz public connect-link flow stores the Postiz organization/provider in Redis and returns to the supplied redirectUrl, but its public API does not return the created integration ID in that redirect. The callback response exposes returnURL separately in Postiz's own frontend flow; the external redirect is not an ownership proof.
- Never assign a channel to a tenant by comparing a before/after /integrations snapshot. It races across simultaneous customer connects and can claim an unrelated manual connection.
- Until Postiz is extended to return a signed, one-time integration ID (or a per-tenant Postiz organization is used), keep newly connected channels unassigned and require an agency admin to map them explicitly. This is fail-closed: it may delay activation, but it cannot silently cross tenant boundaries.
- Regression tests must prove that a newly visible, unassigned Postiz channel is not returned by /api/social for any tenant until an authorized agency mapping is written. Also test concurrent connects, duplicate callbacks, cancelled/expired links and manual Postiz-side connections.

- Agency mapping endpoint must verify the integration ID exists in the current Postiz organization before assigning it to one or more locations. Tenant mappings are allow-listed against the live agency channel inventory; never accept arbitrary channel IDs from client input.


### Postiz callback implementation research (2026-12-16)

- Community investigation: Postiz discussion #1308 proposes extending the public OAuth start endpoint `GET /public/v1/social/:integration` with a caller `return_url`, storing it against OAuth `state` in Redis, then appending the canonical `integration.id` to the caller redirect after both direct and two-step OAuth completion. This is a proposal/discussion, not proof that upstream has merged or shipped the feature: https://github.com/gitroomhq/postiz-app/discussions/1308.
- Current `POST /public/v1/integrations/connect` is a connect-link page with optional `redirectUrl`; the controller delegates to `createConnectLink(org.id, integration, redirectUrl)`. Do not assume this redirect includes the canonical integration ID. Confirm the exact deployed Postiz version and callback behavior before consuming an ID.
- The likely implementation path is a maintained POLCRM Postiz fork: add validated `return_url` handling to the public OAuth-start route, persist it by unguessable OAuth state with the same expiry as state/code verifier, then append the canonical integration ID only after successful provider callback and any second-step completion. Preserve existing behavior when no return URL is supplied. Never accept arbitrary open-redirect destinations: validate against configured POLCRM callback origins/paths.
- POLCRM callback must use an opaque one-time nonce bound to a pending connection row (tenant/location, provider, expiry, expected Postiz organization, status). Verify a server-side HMAC signature or authenticated server-to-server callback; verify nonce, provider, tenant, timestamp/expiry, canonical integration ID against a fresh Postiz inventory; consume nonce atomically and make callback idempotent. A browser query parameter containing an ID alone is not trusted ownership proof.
- Test direct OAuth, two-step OAuth, provider cancellation, expired state, duplicate/replayed callback, signature tampering, simultaneous connects for two tenants, manual Postiz-side connection during a pending flow, provider mismatch, Postiz outage and channel already assigned. Tenant visibility must remain denied until atomic verified assignment succeeds.
- Do not switch POLCRM to `GET /social/:provider` or implement the Postiz fork solely from discussion text without checking current upstream controller, callback handler, continuation frontend and deployed version. The existing connect-link experience remains the safe interim path with explicit agency assignment.
- The Agency → Integrations UI must not claim that customer channels are automatically assigned. It must clearly explain that newly connected channels remain unassigned until an agency admin maps them to the correct project. This copy is part of the tenant-safety control, not cosmetic text.


### Postiz Connect Link release contract (verified 2026-12-16)

- Postiz release notes for v2.26.0 document `POST /public/v1/integrations/connect` as a one-hour connect link. The optional `redirectUrl` sends the person back to the caller app; it does not document returning the canonical integration ID. Treat the redirect as navigation/UX only, never as proof that a channel belongs to the pending tenant. Source: https://github.com/gitroomhq/postiz-app/releases.
- The public OAuth-start controller currently exposes `GET /public/v1/social/:integration` with provider state, but no caller `return_url` parameter. Community discussion #1308 contains an implementation proposal whose checklist remains pending; do not describe it as shipped. Source: https://github.com/gitroomhq/postiz-app/discussions/1308 and https://github.com/gitroomhq/postiz-app/blob/main/apps/backend/src/public-api/routes/v1/public.integrations.controller.ts.
- Connect Link support is not universal. Providers requiring external setup/credentials or app passwords must be classified as manual/unsupported in the POLCRM UI, not presented as one-click OAuth. The connect flow must surface expiry and allow the customer to restart it without creating duplicate tenant mappings.
- Acceptance test for the current interim implementation: start a connect link, confirm the response says `pending_assignment`, simulate a new Postiz integration appearing, confirm it is invisible to every location until explicit agency mapping, then confirm only the authorized mapped location can read/use it. Repeat with two locations connecting concurrently and with a pre-existing/manual Postiz channel.


### Atomic social-channel reassignment regression (2026-12-16)

- Replacing a channel's location allow-list is a single database transaction: validate every requested location first, then delete and reinsert mappings inside `db.tx()`. Never leave the channel unassigned or partially assigned if any insert fails.
- Regression coverage deliberately installs a SQLite trigger that aborts one insert after the mapping delete/first insert. The API must fail and the prior valid mapping must remain unchanged. Run the targeted social test and the full suite before merging.

### WhatsApp Embedded Signup v4 research (2026-12-16)

- For new customer onboarding, target Meta's Facebook Login for Business + WhatsApp Embedded Signup v4. Meta's v4 transition is time-sensitive: provider guidance states v2/v3 retirement on 2026-10-15 for new onboarding. Do not ship a new flow built only against v2/v3.
- Embedded Signup is not just a browser popup. The server-side completion flow must securely process the authorization code and returned WABA/phone-number identifiers, exchange credentials through the approved Meta flow, fetch/validate shared WABA assets, add the required system user, register the phone number, configure webhooks and approved templates, and persist the resulting credentials encrypted and scoped to the correct tenant.
- Before production onboarding, the Meta app must satisfy the relevant Tech Provider/Solution Partner prerequisites, business verification, App Review and Advanced Access for the permissions required by the configured v4 products. The customer must explicitly authorize the assets. Do not promise zero-configuration if Meta approval or business verification is still pending.
- Keep the existing manual Meta credential path available as a controlled fallback during development, but do not label it plug-and-play. Add an in-product v4 onboarding state machine (started, customer_cancelled, code_received, exchanging, assets_validated, phone_registered, webhook_ready, connected, failed) with safe retries and idempotency.
- Bind every onboarding attempt to an authenticated tenant, one-time state/nonce, provider app/configuration, expiry and expected callback origin. Validate the returned WABA and phone IDs against the assets actually shared with the app before writing tenant configuration. Never trust IDs supplied only by the browser.
- Test successful new WABA onboarding, existing WABA onboarding, cancellation, expired/replayed state, invalid code, missing permissions, multiple phone numbers, phone already registered, webhook verification, token refresh/expiry, duplicate callbacks and two tenants onboarding concurrently. Verify cross-tenant denial for every resulting account and webhook route.
- Do not claim Meta onboarding is complete until the app review/advanced access and an end-to-end test using a real Meta test business have passed. A mocked Graph API test proves application logic only.
- Sources reviewed: Meta Embedded Signup collection (https://www.postman.com/meta/whatsapp-business-platform/documentation/du6gzjv/embedded-signup), Meta/Twilio v4 migration guidance (https://help.twilio.com/articles/54890520784027), and Meta Tech Provider onboarding guide (https://static0.twilio.com/docs/whatsapp/isv/tech-provider-program/integration-guide).
