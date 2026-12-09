---
name: build-app-from-spec
description: Build a full-stack, production-ready application from docs/Product_Specification.md on top of this project template. Use when starting a new project, when asked to build/implement the product spec, or when this file is referenced.
---

# Build App From Spec

When this skill is loaded or this file is referenced, your job is to read **`docs/Product_Specification.md`** and turn it into a complete, full-stack, production-ready application on this template.

- **`docs/Product_Specification.md`** defines **what** to build: product features, domain, data sources and acceptance criteria.
- **This file** defines **how** to build it: the general engineering rules that apply to every project.
- **`.cursor/rules/*.mdc`** define code-level conventions (structure, naming, DTOs, guards, error handling, env setup, UI components). Follow them; they are not repeated here.

If the spec conflicts with this file, the spec wins for product behavior and this file wins for engineering quality and security.

---

## Workflow

1. **Read the spec.** Read `docs/Product_Specification.md` in full. List its features, entities, integrations, roles and acceptance criteria.
2. **Inspect the template.** Review the existing frontend, API, database schema, Redis, auth, env config and reusable modules/components. Find what can be reused.
3. **Plan.** Write an implementation plan: data model, modules, integrations, background jobs, pages and phases. Point out any gaps or unclear parts of the spec, and make reasonable assumptions instead of stopping.
4. **Build in phases.**
   1. Foundation: auth, organizations/roles, database schema, app shell.
   2. Core domain: entities, CRUD, business logic, permissions.
   3. Integrations and background jobs.
   4. Feature work from the spec, phase by phase.
   5. Hardening: security, performance, observability, error handling.
5. **Verify after each phase** (see [Testing & Verification](#9-testing--verification)) before moving to the next one.
6. **Check acceptance criteria.** Go through every acceptance criterion in the spec and confirm each one works end to end in the running app.

**Definition of done:** every feature in the spec works end to end, including backend, data model, jobs, permissions and UI. Don't stop at a UI or mock data.

---

## 1. Approach

- Extend the existing template. Don't create parallel apps or rewrite working infrastructure.
- Implement real functionality; never ship placeholders, hardcoded fake data or TODO stubs as finished features.

## 2. Architecture

- Keep business logic in services and out of controllers. Keep controllers thin.
- Put every external system (third-party APIs, AI providers, email, storage) behind its own adapter/service with a clear interface, so it can be swapped, mocked or extended.
- Normalize external data into internal models; don't let third-party shapes leak through the app.
- Avoid hardcoding region-, vendor- or tenant-specific assumptions into core logic.
- Add new infrastructure (search engines, vector DBs, extra services) only when there is a real need.

## 3. Multi-Tenancy & Authorization

- Treat every app as multi-user and multi-organization unless the spec says otherwise.
- Enforce data isolation and role checks on the **backend**. Never rely on the frontend for access control.
- Scope every query that touches tenant data to the current organization.
- Design roles so new ones can be added without refactoring.

## 4. Security

- All secrets and third-party calls stay server-side. Never send API keys to the client.
- Validate all input at the API boundary.
- Rate-limit public and expensive endpoints.
- Keep an audit log for security-relevant and business-critical actions (auth, permission changes, destructive operations).
- Never bypass authentication, CAPTCHAs, rate limits or terms of use of external services. Only consume data you are allowed to access.
- Expose only data that is meant to be shared; avoid leaking personal data.
- Never hardcode credentials or endpoints. Everything goes through environment config, with an up-to-date example env file.

## 5. Scalability & Performance

- Never run long-running work inside an HTTP request. Use queues/background jobs (Redis).
- Use Redis for caching, queues, rate limiting and temporary job state where it fits.
- Paginate every list endpoint, add indexes for real query patterns, and avoid N+1 queries.
- Never load large datasets into the browser.
- Make jobs idempotent and safe to retry.
- Prefer incremental processing (cursors/checkpoints) over full re-imports.

## 6. Resilience

- Expect external services to fail. Use timeouts, retries with exponential backoff, and circuit breakers where useful.
- Isolate failures: one broken integration or job must not take down the app.
- Fail gracefully. Don't corrupt or overwrite good data when an upstream source changes or errors.
- Log failures with enough context to debug, and make job/integration health visible to admins.

## 7. Data Integrity

- Use a normalized schema and avoid duplicate sources of truth.
- For imported data, keep provenance: source, source ID, source URL and retrieval/update timestamps.
- Deduplicate entities that arrive from multiple sources.
- Never fabricate data. If something is unavailable, show it as unavailable.
- Use transactions for multi-step writes.

## 8. Observability & Operations

- Use structured logging, and mark important actions (e.g. syncs, jobs, imports) with a status and the time they last ran.
- Give admins a view of job failures, integration health and system status.
- Allow manual re-runs of failed jobs or syncs.

## 9. Testing & Verification

Always test the whole app after changes, not just the code you touched:

- **Burner tests:** write throwaway scripts/requests that exercise the API and flows end to end, check the results, then delete them. Don't commit them.
- **Browser tests:** use the Chrome MCP to run through the real UI flows in the browser. Check the console and network requests for errors.
- **Responsiveness:** check every changed screen at desktop, tablet (~768px) and mobile (~375px) widths, and fix layout breaks before finishing.

## 10. Product & UX Principles

- Build a coherent product, not a thin UI over raw data.
- Users should be able to tell current data from historical or stale data.
- Show disclaimers where the app could be mistaken for an official or authoritative system.
