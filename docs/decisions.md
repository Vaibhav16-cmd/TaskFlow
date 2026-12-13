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


## Decision 7 — Immutable project keys after creation & ownership-transfer prerequisite before owner removal

- **Chose:** Locking `project.key` as immutable once a project is created (`updateProject` rejects key modifications and the Edit Project form renders `key` read-only), and prohibiting removal of the current `project.owner` from `project.members` unless project ownership is first transferred to another user via Edit Project (which automatically ensures the new owner is in `project.members`).
- **Rejected:** Allowing managers to rename `project.key` freely after tasks exist, or allowing removal of the project owner and leaving `project.owner` pointing to a non-member / `null`.
- **Why:** Task identifiers (`FINX-1`, `FINX-2`) are derived from `project.key` and cited in comments, timeline entries, and CSV exports; mutating a project key either breaks historical references or creates mixed-prefix tasks inside one project. Likewise, requiring an explicit ownership transfer before removing an owner guarantees every project always has an accountable owner who is also a valid member of the project.

## Decision 8 — Versioned transactional `mockStore` + portable `node:test` repository regression suite

- **Chose:** Centralizing Day 1 state in `frontend/src/mocks/mockStore.js` (`localStorage["taskflow_mock_db_v1"]` with an automatic in-memory fallback under Node.js) exposing `transact(mutator)` for atomic multi-collection updates, paired with zero-dependency `node:test` suites in `frontend/tests/` using portable relative imports.
- **Rejected:** Mutating module-level mock arrays in place without persistence, scattering `localStorage` writes across components, or keeping ad-hoc scratch test scripts with machine-specific absolute paths.
- **Why:** Removing a member from a project must update `projects.members`, pull the user from every matching `tasks.assignees` array, and append immutable `unassigned` records to `taskEvents` as a single consistent unit that immediately updates Dashboard analytics, My Tasks, and Overdue Alerts and survives page reloads. Using Node 24's built-in `node:test` runner keeps regression tests fast, portable across machines, and free of extra npm dependencies.


## Decision 9 — Soft task deletion with active-dependent protection & audit preservation

- **Chose:** Implementing manager-only task deletion as soft deletion (`isDeleted: true`, `deletedAt`, `deletedBy`) that appends an immutable `task_deleted` audit event, rejects deletion (`409 Conflict`) while any non-deleted task depends on the target (`blockedBy`), never reuses issued `project.key-N` task keys, and excludes soft-deleted tasks from active lists, project progress, alerts, and current-state KPIs while preserving historical `taskEvents` completion throughput.
- **Rejected:** Hard-deleting task documents and purging their `taskEvents`, silently stripping deleted task IDs out of other tasks' `blockedBy` arrays, or reusing sequence numbers after deletion.
- **Why:** Goal #9 requires history that cannot be rewritten and Goal #4 ties completion rules to blocking dependencies. Hard deletion either orphans audit records or destroys completion history, while silently removing a blocker from another task could unexpectedly allow a blocked task to move to `Done`. Rejecting deletion until dependents unlink the task prevents dangling dependencies explicitly.

## Decision 10 — Reopened-blocker behavior without hidden cascading status mutations

- **Chose:** Never auto-transitioning dependent tasks when blockers finish, and when a previously completed blocker is reopened (`Done → In Progress`), immediately blocking any unfinished dependent task from moving to `Done` while keeping already-completed (`Done`) dependent tasks in `Done` with a visible upstream-reopened warning on `TaskDetailsPage`.
- **Rejected:** Silently reverting already-completed (`Done`) downstream tasks back to `In Progress` whenever an upstream task is reopened.
- **Why:** Automatically mutating downstream task statuses without an explicit user action creates surprise workload shifts and noisy side-effect transitions in audit logs. Surfacing a clear warning lets engineers decide deliberately whether downstream rework requires reopening the dependent task.

## Decision 11 — Pre-batch snapshot blocker evaluation & selection pruning for bulk operations, `NULLS LAST` due-date sorting, and CSV formula neutralization

- **Chose:**
  1. Evaluating every task in `taskService.bulkUpdateTasks` independently against a pre-batch task snapshot for blocker checks (so selecting `[A, B]` vs `[B, A]` produces identical, deterministic partial-success outcomes), committing valid items with immutable `taskEvents` while rejecting invalid items without rolling back valid ones or creating misleading timeline entries, and clearing `selectedTaskIds` whenever filters, sort order, or pagination pages change.
  2. Sorting `dueDate` with `NULLS LAST` in both ascending and descending directions (with deterministic `updatedAt` / `taskKey` / `_id` tie-breakers).
  3. Exporting all filtered/sorted tasks across every page in `exportTasksCsv` with OWASP single-quote (`'`) prefixing for leading `=`, `+`, `-`, `@`, `\t`, or `\r` triggers alongside RFC-4180 quoting.
- **Rejected:** All-or-nothing batch rollback, mutating blocker lookups mid-loop (which makes validation depend on checkbox click order), preserving invisible off-page selections across filter/page transitions, letting `null` due dates float to row 1 on ascending deadline sorts, or exporting only the current pagination slice to CSV.
- **Why:** Goal #7 explicitly mandates partial-success bulk processing with per-task failure reasons, and Goal #6 requires server-compatible pagination plus CSV export of the current filtered view. Preventing hidden off-page selections avoids accidental bulk mutations, `NULLS LAST` keeps actionable deadlines visible at the top of `Due Date` sorts, and formula neutralization prevents spreadsheet DDE injection when user-entered titles or descriptions open in Excel or Google Sheets.

## Decision 12 — Role/project overdue alert visibility paired with assignee-only dismissal and unassignment dismissal cleanup

- **Chose:** Scoping overdue alerts to all non-`Done`, past-due tasks across accessible active projects (Managers see portfolio-wide active-project overdue tasks; Members see overdue tasks in active projects they belong to) with segmented tabs on `/alerts` (`Active Alerts`, `Assigned to Me`, `Dismissed by You`, `All Visible Overdue`), restricting `alertService.dismissAlert` strictly to current assignees (`403` for non-assignees, even Managers), keeping personal dismissals out of immutable `taskEvents`, and pruning a user's dismissal record if they are unassigned from the task.
- **Rejected:** Hiding unassigned or teammate-assigned overdue tasks from Managers and project teammates on `/alerts`, allowing non-assignees/managers to dismiss alerts on someone else's behalf, recording UI notification dismissals inside the task's audit timeline, or leaving stale dismissal entries behind after a user is unassigned.
- **Why:** `README.md` Goal #10 specifically pairs portfolio/project overdue visibility (*"Tasks that are past their due date and not finished appear in an alerts area, with a count badge visible in the navigation"*) with assignee-gated dismissal (*"A person can dismiss an alert for a task they are assigned to"*). Keeping dismissals per-assignee and pruning them on unassignment ensures one user's dismissal never silences a teammate's or manager's view and re-assigning a user to an overdue task produces a clean active alert.

## Decision 13 — Decoupled Express `createApp()` factory, model-level `TaskEvent` immutability hooks, non-destructive seeding, and isolated `TEST_MONGODB_URI` safety guard

- **Chose:**
  1. Separating pure Express configuration (`createApp()` in `backend/src/app.js`) from fail-fast env validation, MongoDB connection, and signal handling (`backend/src/server.js`).
  2. Enforcing `TaskEvent` append-only immutability at the Mongoose schema layer via `immutable: true` fields, `timestamps: false`, and pre-save/pre-query hooks blocking all `update*`, `replaceOne`, and `delete*` operations (`403 IMMUTABLE_EVENT`), while leaving cross-document authorization and blocker rules to backend services.
  3. Implementing `seedDatabase.js` as a non-destructive `insert-if-missing` seeder (`_id` / natural unique key checks with `bcryptjs`-hashed passwords) rather than `deleteMany()` / `dropDatabase()`, gating live DB integration tests strictly behind `TEST_MONGODB_URI` targeting `taskflow_test` (verifying both URI target and live `mongoose.connection.db.databaseName === "taskflow_test"` before any write/delete), and replacing `Db.dropDatabase()` in test hooks with targeted fixture `deleteMany` cleanup wrapped in `try/finally` socket teardown.
- **Rejected:** Connecting to MongoDB as an import side effect of `app.js`, relying solely on controller discipline to protect `TaskEvent` immutability, wiping collections during `npm run seed`, calling `Db.dropDatabase()` on MongoDB Atlas (which throws `MongoServerError` code `8000` under standard `readWrite` privileges and drops schema indexes), or running automated tests against `MONGODB_URI`.
- **Why:** Separating `app.js` from `server.js` allows fast Supertest verification without live sockets while `server.js` still fails fast if production credentials are missing. On MongoDB Atlas shared/M0 clusters, `Db.dropDatabase()` is denied for least-privilege `readWrite` users (`code 8000`); targeted fixture deletion inside `taskflow_test` works under standard `readWrite` permissions, preserves B-tree indexes across runs, and wrapping setup/teardown in `try/finally` with forced socket close guarantees the Node test runner exits cleanly even on failure.

## Decision 14 — Claim-minimal `HS256` JWTs with live DB role resolution, role-scoped user directory, strict field allow-lists, and replica-set transactional membership removal

- **Chose:**
  1. Issuing `HS256`-pinned JWT access tokens carrying only `{ sub: user._id }` and loading the live `User` document from MongoDB in `requireAuth` on every request (ignoring any client-supplied or token-embedded `role`/`actor` claims), paired with constant-time dummy `bcrypt` verification on unknown emails during login.
  2. Scoping `GET /api/users` by role (Managers receive all workspace users for project creation/staffing; Members receive only themselves and co-members of projects they belong to) and enforcing explicit field allow-lists on `POST /api/projects` and `PATCH /api/projects/:projectId` to block mass assignment (`isArchived`, `taskSeq`, `_id`, etc.).
  3. Executing `DELETE /api/projects/:projectId/members/:userId` inside a Mongoose/MongoDB replica-set ACID transaction (`session.withTransaction`) across `projects`, `tasks` (`$pull` on `assignees` and `alertDismissals`), and `taskevents` (`insertMany` of `unassigned` audit events), with an explicit `sequential_fallback` mode reported only if run on a standalone non-replica-set `mongod`.
- **Rejected:** Trusting `role` claims embedded inside JWTs until token expiry, exposing the entire organization user directory to members who belong to zero or single projects, passing `req.body` directly into Mongoose `create`/`findByIdAndUpdate`, or claiming ACID atomicity unconditionally without handling standalone topologies honestly.
- **Why:** Resolving `req.user` from MongoDB guarantees role changes or account removals take effect immediately and defeats forged role claims. Scoping `/api/users` prevents lateral user enumeration while preserving manager staffing workflows, and MongoDB Atlas M0/dedicated replica sets support multi-document transactions natively so project membership removal and task unassignment commit or roll back together.

## Decision 15 — Unified `PATCH /api/tasks/:taskId` diff engine + granular assignee/dependency sub-routes, `Project.taskSeq` atomic key allocation, and replica-set transactional timeline writes

- **Chose:**
  1. Supporting diff-only multi-field updates (`title`, `description`, `priority`, `dueDate`, `assignees`, `blockedBy`) in `PATCH /api/tasks/:taskId` **and** dedicated granular endpoints (`POST/DELETE /api/tasks/:taskId/assignees[/:userId]`, `POST/DELETE /api/tasks/:taskId/dependencies[/:blockerId]`, `PATCH /api/tasks/:taskId/status`, `GET /api/tasks/:taskId/activity` + `/timeline` alias, `POST /api/tasks/:taskId/comments`) while strictly rejecting `status`, `blockedFromStatus`, `project`, `taskKey`, and audit fields in generic `PATCH` payloads.
  2. Allocating never-reused `PROJECT-N` task keys via `Project.findOneAndUpdate({ _id, isArchived: false }, { $inc: { taskSeq: 1 } }, { returnDocument: "after", session })` inside `session.withTransaction` alongside sequential single-session `Task` and `TaskEvent` writes (so automatic WiredTiger `TransientTransactionError` retries under concurrent creations never leave gaps or orphaned events, and simulated timeline failures roll back both the task write and sequence increment).
  3. Enforcing self-dependency and direct 2-node reciprocal loop checks in `backend/src/utils/taskLifecycle.js` while deferring >2-hop indirect graph cycle traversal as an explicit non-compulsory stretch exclusion.
- **Rejected:** Allowing `status` updates inside generic `PATCH /api/tasks/:taskId`, deriving task numbers from `Task.countDocuments({ project }) + 1` (which collides under concurrency and reuses numbers after deletion), writing `TaskEvent` audit logs fire-and-forget outside the task mutation transaction, or accepting client-supplied `userId` query overrides on `GET /api/tasks/my`.
- **Why:** Supporting both `TaskFormModal`'s single-request `PATCH` contract and granular sub-routes preserves 100% compatibility with the existing frontend service layer without duplicating validation rules (`backend/src/utils/taskLifecycle.js` is shared across single-task endpoints and upcoming Phase 11 bulk updates). Wrapping `taskSeq` allocation, `Task` mutation, and `TaskEvent` insertion in one MongoDB transaction guarantees audit history and task state never diverge.

## Decision 16 — Shared task query with transactional partial success

- Discovery and export share the same authorization, literal search, filters and sorting. Discovery uses a bounded offset page with an exact count. CSV exports the full matching set in one response. This keeps review and export consistent for a given data state, with explicit memory and query-cost trade-offs for larger datasets.
- Bulk actions apply one task transaction at a time. A single transaction for the entire batch would discard valid changes when one item is invalid. A write outside a transaction could persist task state without an audit event, so bulk updates require transaction support.
- Decision 11's order-independent completion rule for blockers in the same batch applies alongside current blocker validation inside each task transaction. Reading only the starting state could let a dependent reach Done after a blocker was reopened or a dependency was added while the batch ran.
- The earlier reversal in Decision 2 is retained. The Phase 11 due-date operation uses the established revision increment and explicit dismissal reset on actual date changes.

## Decision 17 — Compute scoped dashboard counts in MongoDB

Keep the eight-week date window and visible task selection inside the MongoDB queries. Fetching raw tasks and events would increase data transfer and Node memory use. Count immutable completion events for repeated completions, and preserve the Phase 12 instruction to exclude events for deleted tasks from dashboard analytics. UTC boundaries and the frontend response shape remain the same.

## Decision 18 — Write personal dismissals with a date-revision condition

Use the existing embedded dismissal array and a conditional single-task write. A read followed by an unconditional save could add a duplicate or dismiss a newly updated due date. A separate dismissal collection would require extra coordination with assignment and task mutations. Matching the date and revision protects against stale requests and keeps Decision 2's explicit clearing rule. A retry of a successful dismissal returns its original timestamp.

## Decision 19 — Use the live API by default

Keep the existing service boundary and make mock mode explicit. A silent fallback would present seeded browser data during an outage and could mislead users about whether a mutation persisted. The shared Axios client handles token invalidation and error normalization. In live mode the frontend uses the server's task pages, CSV Blob, dashboard totals, and overdue counts to preserve server-side authorization and filtering.

## Decision 20 — Use the guard's saved location after login

The browser reproduced a protected deep link ending on the dashboard because the submit handler and authenticated render issued separate redirects. Use one declarative navigation after auth state resolves, with the guard's saved location as its target. This preserves the query and fragment and leaves role checks in the protected route and Express.
