# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.

## Decision 1 — Frontend stack: Vite + React (JavaScript JSX) + Tailwind CSS v4 (`@tailwindcss/vite`)

- **Chose:** React 19 with Vite 8 in plain JavaScript (JSX) and Tailwind CSS v4 configured CSS-first via `@tailwindcss/vite` and `@theme` tokens in `src/index.css`.
- **Rejected:** Next.js / TypeScript, and legacy Tailwind CSS v3 (`tailwind.config.js` + `postcss.config.js` + `autoprefixer`).
- **Why:** TaskFlow is an authenticated internal SaaS tool that does not benefit from SEO/SSR, so a standalone Vite SPA paired with an Express REST API keeps client/server boundaries explicit and easy to deploy (Vercel + Render). Using Tailwind CSS v4 natively via `@tailwindcss/vite` eliminates configuration file sprawl and keeps all design tokens (`#111827` sidebar, `#4F46E5` primary, semantic status colors, `Inter` font) in a single CSS source of truth.

## Decision 2 — Overdue alert dismissal invalidation when a due date changes

- **Chose:** Initially proposed storing a `forDueDate` snapshot on each `alertDismissal` entry so the UI/server could check whether `dismissal.forDueDate === task.dueDate`.
- **Rejected:** Relying solely on comparing `forDueDate` against the current `dueDate`.
- **Why:** Snapshot comparison initially looked appealing because it preserved historical dismissal metadata without mutating the array during task edits.
- **Later reversed:** During pre-Phase 1 design review, we reversed relying on `forDueDate` matching and chose **explicitly clearing all associated alert dismissals whenever a task's `dueDate` actually changes**. If a manager moves a task's due date from Friday to Monday and then moves it back to Friday, matching against `forDueDate` would accidentally reinstate the old dismissal instead of re-alerting the assignee as required by Goal #10.

## Decision 3 — Historical 8-week completion chart data source

- **Chose:** Deriving the Dashboard's 8-week completions chart from **immutable task completion events** recorded when a task transitions to `Done`.
- **Rejected:** Aggregating the chart strictly from a mutable `task.completedAt` field on the `tasks` document.
- **Why:** Goal #4 requires allowing finished (`Done`) tasks to be reopened (`Done → In Progress`), and Goal #9 requires history that cannot be rewritten. If reopening a task clears `task.completedAt` and the chart queries `task.completedAt`, reopening a task would retroactively erase a completion from a previous week's count. Counting immutable completion events keeps historical throughput analytics accurate while `task.status` reflects current state.

## Decision 4 — Strict forward task lifecycle transitions

- **Chose:** Enforcing a strict transition graph: `Backlog → In Progress`, `In Progress → In Review | Blocked`, `In Review → Done | Blocked`, `Blocked → exact previous status`, and `Done → In Progress` (reopen), rejecting all other jumps and rejecting `Done` when any blocking task is unfinished.
- **Rejected:** Allowing arbitrary backward transitions such as `In Review → In Progress` or `In Progress → Backlog`, or free-form status dropdowns.
- **Why:** Goal #4 explicitly defines the allowed flow and states that any other jump must be rejected by the server with an explanatory message while the single-task UI offers only legal moves. Defining an explicit, minimal transition map avoids ambiguous edge cases during both single-task updates and partial-success bulk status updates (Goal #7).

## Decision 5 — Service-layer mock/API isolation without fake JWTs or silent fallback

- **Chose:** Isolating all data and auth access behind async modules in `frontend/src/services/` gated by `APP_CONFIG.useMockApi`, storing Day 1 demo sessions as `{ mode: "mock-demo", userId }` under `taskflow_mock_session` (separate from `taskflow_token`), and propagating real HTTP errors without falling back to mock data when `VITE_USE_MOCK_API=false`.
- **Rejected:** Importing mock fixtures directly inside React page components, generating fake JWT-formatted strings in browser storage, introducing Redux for client-side state, or silently falling back to mock authentication when the Express API is unreachable.
- **Why:** Keeping React components agnostic of mock vs. HTTP data lets Day 2 swap in Express + MongoDB endpoints without rewriting UI components. Avoiding fake JWTs and silent fallbacks ensures demo mode is unmistakable in the UI while guaranteeing that real backend connectivity/auth failures surface immediately during Day 2 integration.


## Decision 6 — UTC Monday-to-Sunday calendar weeks & dismissal-independent overdue KPI

- **Chose:** Defining all weekly dashboard boundaries (`Due This Week`, `Completed This Week`, and the 8-week completion chart) as ISO Monday `00:00:00.000Z` through Sunday `23:59:59.999Z` in UTC, counting every immutable `status -> Done` event (including repeated completions if a task is reopened and completed again), and keeping `kpis.overdueTasks` independent of `task.alertDismissals`.
- **Rejected:** Browser-local timezone week boundaries, rolling 7-day windows, deriving weekly completions from `task.updatedAt`, or subtracting personal alert dismissals from the Dashboard `Overdue Tasks` KPI.
- **Why:** On Day 2, `GET /api/dashboard` runs on a UTC Node/Express server while users view the SPA across varied local timezones; standardizing on UTC Monday-to-Sunday prevents off-by-one week mismatches between client and server. Similarly, dismissing a personal alert notification silences an individual's sidebar badge (`alertService`), whereas the portfolio/project Dashboard must always report true operational overdue counts.
