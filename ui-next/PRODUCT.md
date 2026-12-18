# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Self-hosters of Wakapi (open-source, WakaTime-compatible coding statistics backend) who opt into the `next` UI via `WAKAPI_UI=next`. Developers and operators running their own instance, tracking coding time and using the dashboard, project breakdowns, leaderboard and settings. They expect the same server-side features and workflows as legacy-UI users.

## Product Purpose

A rebuilt Wakapi web UI delivered as an isolated frontend (Go `html/template` views + Tailwind 3 + DaisyUI 4 + typed TypeScript bundle) that renders Wakapi's existing server-side data and workflows without backend changes. Success means full parity with the legacy UI's workflows, deployable through the existing Docker/deploy tooling, while remaining a selectable alternative (legacy stays default).

## Positioning

An alternate presentation layer over the same server-rendered Wakapi data and routes: a multi-theme interface with a runtime theme switcher, per-page TypeScript modules, Chart.js visualisations, and a local icon bundle, overlaid onto the same binary at deploy time. It lets visual and interaction quality be iterated independently of the Go server.

## Operating Context

- Deployed via `deploy/deploy.sh` with `WAKAPI_UI=next`, which overlays `ui-next/views/*.tpl.html` and `ui-next/static/assets/ui/` at Docker image build time (`Dockerfile.ui`).
- Built assets are committed under `ui-next/static/assets/ui/`; deploys need no Node/Bun. Sources are checked/built with `bun run check` (`tsgo` typecheck, `bun test`, `bun run build`).
- Pages are Go templates rendered by the existing Wakapi server; each identifies itself with `<body data-page="…">` and is enhanced by the matching module in `src/main.ts`.
- Runs alongside the legacy UI, which remains the default; switching UI requires a rebuild.

## Capabilities and Constraints

- Pages: home, login, signup, reset-password, set-password, setup, summary (dashboard + project details), projects, leaderboard, settings, imprint.
- Workflows preserved from legacy: local auth, passkeys/WebAuthn, OIDC SSO, setup instructions, dashboard with interval/time-range picker and charts, projects list/search, leaderboard, settings tabs (account, data, permissions, integrations, subscription, API keys, danger zone), theme switcher.
- Server contract: templates must match existing Go template data/models; new UI work cannot depend on backend changes to be deployable; assets stay self-contained under `static/assets/ui`.
- Explicitly undecided: a specific accessibility standard was not established at init.

## Brand Commitments

- Preserve the Wakapi name, logo, and existing static assets (screenshots, badges, icons).
- Preserve all six DaisyUI themes (light, dark, cupcake, emerald, dracula, sunset) and the runtime theme switcher.
- Preserve the committed-built-assets deploy contract: no Node/Bun needed at deploy time; `bun run check` regenerates the assets.

## Evidence on Hand

- Templates: `views/*.tpl.html`.
- Sources: `src/main.ts`, `src/pages/*.ts`, `src/lib/*.ts`, `src/icons.ts`, `src/styles/app.css`, `src/theme-bootstrap.ts`.
- Tests: `src/lib/format.test.ts`, `src/lib/summaryData.test.ts`, `src/lib/timeRange.test.ts`.
- Built assets: `static/assets/ui/`.
- Deploy wiring: `../deploy/README.md`, `../deploy/deploy.sh`, `../Dockerfile.ui`.
- Upstream product docs: `../README.md`.
- No testimonials, pricing, or benchmark claims exist; future work must not invent them.

## Product Principles

1. Server contract first: match Wakapi's existing templates, routes, and models; never require backend changes as a precondition.
2. Parity with legacy before novelty: every legacy workflow keeps working in the next UI.
3. Selectable, not forced: self-hosters opt in; the legacy UI stays the default and untouched.
4. Self-contained delivery: assets live in the repo; deploy paths stay free of extra toolchains.
5. Preserve the Wakapi identity: brand assets and theme choices are commitments.
