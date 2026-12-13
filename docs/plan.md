# Plan

Answer each of these, in your own words.

- How did you break the work into sessions?
- What order did you build in, and why that order?
- What did you estimate versus what it actually took?
- What did you cut when you ran short?

---

## How the work is broken into sessions

The ~12-hour assessment budget is split across three focused days between Wednesday, 9 December 2026 and Saturday, 12 December 2026:

- **Day 1 — Frontend Application & Isolated Mock Service Layer (~4–5 hours, split into phases):**
  - **Phase 1 (Completed):** Workspace verification, Vite + React (JSX) initialization in `frontend/`, Tailwind CSS v4 (`@tailwindcss/vite`) design-token setup, Axios base client, `.env.example`, `.gitignore` verification, lint/build verification, and welcome screen check.
  - **Phase 2 (Completed):** React Router DOM route table (`/login`, `/dashboard`, `/projects`, `/projects/:projectId`, `/tasks`, `/tasks/:taskId`, `/my-tasks`, `/alerts`, `/archived-projects`, `*`), centralized MongoDB-shaped mock fixtures (`mockData.js`), isolated async read/auth services (`authService`, `projectService`, `taskService`, `alertService`), `AuthProvider` + `useAuth`, `ProtectedRoute` with manager-only gating, responsive `LoginPage` + `#111827` `Sidebar`/`Navbar`/`MainLayout` with live overdue alert badge, and browser QA across all 11 scenarios.
  - **Phase 3 (Completed):** `dashboardService.js`, UTC Monday-to-Sunday calendar week utilities (`dateUtils.js`), pure aggregation engine (`dashboardAnalytics.js`), extended 8-week mock completion history (including reopened-task completions, unassigned open work, and a zero-project member fixture), 4 headline KPI cards, and 3 responsive Recharts visualizations (`StatusBreakdownChart`, `AssigneeWorkloadChart`, `WeeklyCompletionsChart`).
  - **Phase 4 (Completed):** Shared versioned `localStorage` mock datastore (`mockStore.js`, `taskflow_mock_db_v1`) with atomic `transact()`, `userService.js`, complete `ProjectsPage` (search, stats, progress bars, manager-only `Create Project`), `ProjectDetailsPage` (403 non-member URL guard, immutable-key `Edit Project`, `ProjectMembersModal` with owner protection and atomic cascade task unassignment + `unassigned` timeline event logging, archive confirmation + read-only mode), `ArchivedProjectsPage` with restore, portable `node:test` regression suites (`frontend/tests/*.test.js`), and desktop/mobile browser QA.
  - **Phase 5 (Completed):** Centralized lifecycle & dependency engine (`taskLifecycle.js`), complete `taskService` (create with monotonic never-reused `taskKey`s, diff-only field edits clearing alert dismissals on `dueDate` changes, manager-only soft deletion with active-dependent `409` protection, strict status transitions with `blockedFromStatus` restoration and blocker completion checks, granular assignee/dependency methods, and immutable timeline/comments), `TaskFormModal`, `TaskStatusControls`, `TaskTable`, `TaskTimeline`, upgraded `TaskDetailsPage`, `ProjectDetailsPage`, `AllTasksPage`, and `MyTasksPage`, `20/20` portable `node:test` suites, and desktop/mobile browser QA.
  - **Phase 6 (Completed):** Shared discovery query service (`taskService.queryTasks` + `taskQueryEngine.js`) supporting case-insensitive `title`/`description` search, `project`/`status`/`assignee` (including `unassigned`)/`priority`/`overdue` filters, deterministic sorting (`dueDate` with `NULLS LAST`, `priority`, `updatedAt`), and pagination with total matching counts; upgraded `AllTasksPage` with row/page selection, stale-selection pruning, partial-success bulk operations (`taskService.bulkUpdateTasks` + `BulkActionBar` + `BulkResultModal` across status/unblock, assignee add/remove/replace, and due-date set/clear), and full-result filtered CSV export (`taskService.exportTasksCsv` + `csvExport.js` with RFC-4180 escaping and OWASP formula-injection protection), verified across `27/27` `node:test` suites (mock-mode frontend only; real Express/MongoDB query execution still pending).
  - **Phase 7 (Completed):** Overdue Alerts workflow (`alertService.getOverdueAlerts` & `alertService.dismissAlert`, `formatOverdueDuration`, `OverdueAlertsPage.jsx` with `Active Alerts` / `Assigned to Me` / `Dismissed by You` / `All Visible Overdue` tabs, assignee-only dismissal controls, unassignment dismissal cleanup across `taskService` and `projectService`, and live `MainLayout` sidebar badge synchronization across route changes and mutations), verified across `32/32` `node:test` suites, `oxlint`, and `vite build` (completing all 9 frontend pages in mock mode; real Express + MongoDB backend scheduled next).
- **Day 2 — Express + MongoDB Backend & Integration (~4–5 hours, In Progress):**
  - **Phase 8 (Completed & Live Atlas Verified):** Backend initialization (`backend/` ES Module package with Express 5, Mongoose 9, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `dotenv`, `nodemon`, `supertest`), fail-fast env & MongoDB connection layer with credential-redacted logging and graceful shutdown, `User`/`Project`/`Task`/`TaskEvent` Mongoose schemas and compound indexes, `GET /api/health`, centralized error handling, non-destructive repeatable `seedDatabase.js` (verified live on `taskflow`), and automated Supertest + live MongoDB Atlas integration suites (`11/11` passing against isolated `taskflow_test` with Atlas-compatible index-preserving fixture cleanup and guaranteed `try/finally` socket teardown).
  - **Phase 9 (Completed & Live Atlas Verified):** Real email/password login & session endpoints (`POST /api/auth/login`, `GET /api/auth/me`) with `HS256` JWT signing (`sub`-only payload) and database-loaded `requireAuth`/`requireManager` RBAC middleware; role-scoped `GET /api/users` directory; complete Project Management REST APIs (`GET /api/projects`, `POST /api/projects`, `GET /api/projects/:projectId`, `PATCH /api/projects/:projectId`, `POST /api/projects/:projectId/members`, `DELETE /api/projects/:projectId/members/:userId` with MongoDB replica-set transactional task unassignment & immutable `TaskEvent` logging, `PATCH /api/projects/:projectId/archive`, `PATCH /api/projects/:projectId/restore`); and 29-scenario security/integration suite against `taskflow_test` (`15/15` backend tests + `32/32` frontend tests passing).
  - **Phase 10 (Completed & Live Atlas Verified):** Reusable server-side lifecycle & dependency validator (`backend/src/utils/taskLifecycle.js`), transactional `taskService` / `taskController` / `taskRoutes` + project-scoped task routes (`GET/POST /api/projects/:projectId/tasks`, `GET /api/tasks/my` registered before `/:taskId`, `GET/PATCH/DELETE /api/tasks/:taskId`, `PATCH /api/tasks/:taskId/status`, `POST/DELETE /api/tasks/:taskId/assignees[/:userId]`, `POST/DELETE /api/tasks/:taskId/dependencies[/:blockerId]`, `GET /api/tasks/:taskId/activity` & `/timeline`, `POST /api/tasks/:taskId/comments`), concurrency-safe `$inc: { taskSeq: 1 }` task key allocation, `dueDateRevision` increment + `alertDismissals` reset on `dueDate` edits, manager-only soft deletion with `409 ACTIVE_DEPENDENTS_EXIST` guard, and 38-scenario live Atlas integration + unit verification (`23/23` backend tests across 6 suites + `32/32` frontend tests passing).
  - **Phase 11.** Recovered task discovery, bulk update and CSV routes and their 48-scenario baseline. Reviewed query and transaction semantics, added regression assertions, and documented the API. Live test status is recorded below.
  - **Phase 12 (Completed and verified on Atlas).** Added scoped dashboard analytics, overdue alert listings, and persistent assignee-only dismissals, including due-date revision race checks.
  - **Phase 13 (Completed).** Enabled the frontend's live API and verified the client contracts, browser read workflows for both roles, and the isolated backend regression.
  - **Phase 14 (Completed).** Exercised the ten goals in the live browser, verified server-side denials, and fixed protected deep-link return after login.
  - **Phase 15.1 (Prepared).** Added the Vercel rewrite, hardened production origin validation and made the Render listener explicit. Focused checks passed for the build and configuration. Hosted readiness is pending.
  - **Next steps.** Rotate credentials, configure Render and Vercel, verify the deployed demo, and complete the submission.
- **Day 3 — Verification, Deployment & Final Documentation (~2–3 hours, Pending):**
  - End-to-end validation of all 10 compulsory requirements, MongoDB Atlas + Render + Vercel deployment, and completion of `SUBMISSION.md` and remaining `docs/` sections.

## Build order and rationale

1. **Lock exact business rules before writing feature code:** All subtle requirements in `README.md` (strict state transitions, archived project exclusion, partial-success bulk actions, clearing alert dismissals on due-date changes, and immutable completion events for the 8-week chart) were finalized upfront so UI controls and backend validation follow identical rules.
2. **Frontend shell and isolated service layer first (Day 1):** Building the UI against async service modules (`src/services/*`) lets us validate every user workflow early without coupling React components to in-memory mock arrays.
3. **Server-side enforcement second (Day 2):** Rather than duplicating heavy backend complexity in the browser on Day 1, authoritative RBAC, database constraints, and query pagination are implemented in Express + Mongoose on Day 2 behind the same service interface.

## Estimated vs. actual time (updated incrementally)

| Session / Phase | Estimated | Actual | Notes |
|---|---|---|---|
| Planning & business-rule review | 30 min | ~25 min | Finalized lifecycle rules, alert dismissal reset behavior, and Tailwind v4 setup. |
| Day 1 — Phase 1: Frontend initialization | 30 min | ~20 min | Scaffolded Vite 8 + React 19 + Tailwind CSS v4 (`@tailwindcss/vite`), verified `oxlint` and `vite build`. |
| Day 1 — Phase 2: Application foundation | 45 min | ~25 min | Implemented routes, MongoDB-shaped mock data, mock auth/read services, layout shell, 7 reusable primitives, resolved 2 `oxlint` warnings, and verified 11 browser flows. |
| Day 1 — Phase 3: Dashboard analytics | 45 min | ~20 min | Built `dashboardService`, UTC Mon–Sun analytics utilities, 4 KPI cards, 3 Recharts charts, programmatic boundary assertions, and desktop/mobile browser QA. |
| Day 1 — Phase 4: Project management & membership | 60 min | ~45 min | Built shared `mockStore`, `ProjectsPage`, `ProjectDetailsPage`, `ArchivedProjectsPage`, create/edit/staffing modals, atomic cascade unassignment + event logging, 12 portable `node:test` suites, and browser QA. |
| Day 1 — Phase 5: Task lifecycle, dependencies & timeline | 60 min | ~55 min | Built `taskLifecycle.js`, full `taskService`, `TaskDetailsPage`, `TaskFormModal`, `TaskStatusControls`, `TaskTable`, `TaskTimeline`, upgraded `ProjectDetails`/`AllTasks`/`MyTasks`, hardened canonical store-backed RBAC & `_id` event tie-breaking, verified 20 `node:test` suites (mock-mode frontend only; backend scheduled for Day 2) + manual/browser QA. |
| Frontend — Phase 6: Discovery, bulk actions & CSV export | 45 min | ~35 min | Built `taskQueryEngine.js`, `csvExport.js`, `taskService.{queryTasks,bulkUpdateTasks,exportTasksCsv}`, `TaskFilterBar`, `Pagination`, `BulkActionBar`, `BulkResultModal`, upgraded `TaskTable` & `AllTasksPage`, verified `27/27` `node:test` suites, `oxlint`, and `vite build` (mock-mode frontend; Express/MongoDB backend pending). |
| Frontend — Phase 7: Overdue alerts workflow | ~30 min | ~25 min | Clarified and confirmed role/project alert visibility + assignee-only dismissal policy, built `alertService.dismissAlert`, `formatOverdueDuration`, complete `OverdueAlertsPage`, unassignment dismissal cleanup, and `overdueAlerts.test.js` (`32/32` frontend mock-mode tests passing; backend pending). |
| Day 2 — Phase 8: Backend foundation, Mongoose models & seed | 60 min | ~50 min | Initialized `backend/`, env/DB config, `User`/`Project`/`Task`/`TaskEvent` models + indexes, `GET /api/health`, error middleware, non-destructive seeder, replaced `Db.dropDatabase()` (Atlas `MongoServerError 8000`) with index-preserving `taskflow_test` fixture cleanup + `try/finally` socket teardown, and verified `11/11` backend tests passing with clean exit. |
| Day 2 — Phase 9: Auth, RBAC, User & Project Management APIs | 60 min | ~40 min | Built JWT auth (`/api/auth/login`, `/api/auth/me`), `requireAuth`/`requireManager`, role-scoped `/api/users`, `/api/projects` CRUD + archive/restore + transactional member-removal task unassignment, `--test-concurrency=1` suite isolation, and verified `15/15` live Atlas backend tests + `32/32` frontend tests. |
| Day 2 — Phase 10: Real Task Management, Lifecycle, Dependencies & Timeline APIs | 60 min | ~55 min | Built `backend/src/utils/taskLifecycle.js`, transactional `taskService` / `taskController` / `taskRoutes` (13 route handlers matching frontend DTOs), fixed Mongoose 9 session saves, sequential `ClientSession` reads, and `BSON.ObjectId` detection in `enrichSingleTask`, and verified all 38 scenarios live on `taskflow_test` (`23/23` backend + `32/32` frontend tests). |
| Day 2 — Phase 11: Discovery, bulk actions and CSV | Included in the original ~1.5–2 h estimate for remaining APIs and integration | Antigravity active time could not be recovered. Codex active time was not separately metered. | Antigravity's quota interrupted verification. Codex resumed from the six uncommitted files and kept the prior commits intact. |
| Day 2 — Phase 12 dashboard and alert APIs | Included in the original ~1.5–2 h estimate for remaining APIs and integration | Active time was not separately metered | Completed dashboard, alert listing, revision-aware dismissal and live regression checks. |
| Day 2 — Phase 13 frontend integration | Included in the original remaining-APIs estimate | Active time was not separately metered | Connected existing workflows and verified both demo roles with the local live stack. |
| Day 3 — Testing, deployment & docs | ~2–3 hrs | *Pending* | To be recorded on Day 3. |

## Scope cuts / trade-offs (updated incrementally)

- Deliberately excluded all optional stretch goals (drag-and-drop Kanban board, time tracking, @-mentions, email digests, custom fields) during planning so 100% of effort goes toward completing all 10 compulsory requirements cleanly.
- Additional scope adjustments, if any, will be logged here honestly as implementation progresses.

## Phase 11 verification log

The handover reported a previous 29/29 backend run, with the last Antigravity run unconfirmed. In Codex, the full backend command found 29 tests across 8 suites. The first run had 14 passed, 15 cancelled, 0 failed test assertions and 0 skipped (exit 1, runner 27.165 s). Four integration suite setup hooks failed at the Atlas SRV DNS lookup with `ECONNREFUSED`.

Outside the restricted sandbox, SRV resolution succeeded. The second run reached Atlas and received TLS alert 80. The same four setup hooks failed, with 14 tests passed, 15 cancelled, 0 failed test assertions and 0 skipped (exit 1, runner 54.079 s). The user confirmed the Atlas Network Access entry was Active, and the final run connected. The integration database remains `taskflow_test`.

The focused Phase 11 CSV unit test passed after the changes (1 test, exit 0, runner 7.092 s). The frontend passed 32/32 tests across 5 suites with 0 failed, cancelled or skipped (exit 0, runner 10.705 s). Oxlint reported 0 warnings and 0 errors (exit 0, 594 ms). Vite built 2,938 modules (exit 0, 3.75 s) after retrying with access to write its temporary config and generated files. The established 500 kB chunk warning remains.

Final verification on the corrected code passed against Atlas taskflow_test. The backend passed 29/29 tests across 8 suites with 0 failures, cancellations or skips (exit 0, runner 135.372 s). The Phase 11 baseline ran as five live integration tests and one CSV unit test, with added assertions for case-equivalent ObjectIds, a concurrently reopened blocker, CSV headers, combined export filters and restricted project exports. The final frontend run passed 32/32 across 5 suites with 0 failures, cancellations or skips (exit 0, runner 18.729 s). The final lint command exited 0. The final Vite build exited 0 in 17.34 s with 2,938 modules transformed and the known chunk-size warning.

## Phase 12 verification log

The initial focused run passed 9 of 10 tests. Its no-op test seeded midnight UTC and sent a date-only update, which the existing API normalizes to 18:00 UTC. The revision increment correctly reflected a different timestamp. Aligning the fixture with the domain's stored timestamp tested a genuine no-op.

The corrected focused suite passed 10 of 10 tests with exit 0 (runner 23.995 s). It groups the required scenarios into nine guarded Atlas integration tests and one UTC date and duration unit test. The final sequential regression passed 39/39 backend tests across 9 suites (runner 144.977 s) and 32/32 frontend tests across 5 suites (runner 8.646 s). Both commands exited 0 with zero failures, cancellations, or skips. Oxlint exited 0 with zero warnings and errors (command 1.134 s). Vite exited 0 (build 2.77 s) with the known bundle-size warning.

## Phase 13 verification log

The sequential regression ran 39 backend tests in 9 suites against Atlas `taskflow_test` (120.096 s runner time), 32 mock frontend tests, and 12 live client contract tests. The first lint run found two alert-badge effect warnings. Passing an abort signal through the report request corrected the effect, and the final frontend rerun passed 32/32 mock tests (9.313 s) and 12/12 live client tests (0.349 s). The final backend and frontend tests had zero failures, cancellations, or skips. Explicit Oxlint output showed zero warnings and errors (0.404 s). Vite transformed 2,938 modules in 1.20 s with the established 500 kB chunk warning. All final commands exited 0.

The existing Vite server loaded the ignored live-mode settings. The local backend returned ready status and exposed CSV metadata for the Vite origin. Browser smoke verified both seeded logins, the wrong-password message, session restoration, sign-out, scoped dashboards, task pagination and search, a server CSV download, Member My Tasks, a task timeline, and persisted alert tabs and badge counts. Browser writes against disposable records remain for Phase 14. The regression exercised mutation endpoints using guarded test fixtures.

## Phase 14 verification log

An isolated loopback Vite and Express pair used Atlas taskflow_test with two disposable role accounts. The browser created and edited one project and six tasks, including multi-assignee and blocking-task cases. It verified both exact unblock destinations, blocker enforcement, completion and reopen, filtered pagination and a six-row CSV export, bulk partial success, assignee replacement, and due-date changes and clearing. The dashboard showed 5 open, 1 overdue, 2 due this week, and 2 completion events after the tested mutations.

A comment survived a browser refresh. Dismissal survived refresh and an edit that left the date unchanged. Moving the due date to another overdue day restored the alert. Archive and restore retained six tasks. Membership removal unassigned two tasks and wrote audit events, and the Member lost both project and task access. The Manager soft-deleted one disposable task. Direct API checks returned 403 for a nonassigned Manager dismissal and Member delete and archive attempts.

The initial protected-link attempt signed in successfully but ended on the dashboard. Removing the competing navigation restored the exact task URL with its query and fragment. Reloading that URL restored the authenticated task and its comment. The fixture then removed two users, one project, six tasks, and 37 events and verified that none remained. The backend suite ran after fixture teardown.

### Final regression

All four commands exited 0.

- Backend 39/39 across 9 suites on Atlas taskflow_test (123.871 s runner time).
- Frontend mock 32/32 across 5 suites (8.200 s) and API contracts 12/12 (0.347 s).
- Oxlint zero warnings and errors (0.327 s). Vite 2,938 modules transformed (1.63 s), with the established 500 kB chunk warning.

The final tests had zero failures, cancellations or skips. Active development time was not separately metered. Hosted refresh, production configuration and the deployed demo smoke remain Phase 15 work.

## Phase 15.1 verification

The backend foundation suite passed 6/6 in 14.841 s with exit 0. It covers the host port, exact production origin validation, CORS response behavior, and readiness when disconnected. A Vite production build with a safe example API URL transformed 2,938 modules in 4.86 s with exit 0. The existing chunk-size warning remains. Local preview served the built shell for direct and repeated requests to project and task URLs and served the compiled JavaScript asset. The bundle scan found neither backend secret canaries nor configured local backend credentials.

The direct read-only Atlas ping failed during server selection with TLS alert 80. The prior local readiness evidence is recorded in Phase 14. Verify Atlas access with the rotated credentials and Render's outbound ranges at deployment. The full Atlas regression and production seed were outside this preparation run.
