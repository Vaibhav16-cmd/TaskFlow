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
  - **Next Phases (Pending):** JWT auth & user routes, project/membership/archive routes, task lifecycle/dependency/discovery/bulk/CSV/timeline routes, dashboard & overdue alert routes, and switching frontend `VITE_USE_MOCK_API=false` for end-to-end integration.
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
| Day 2 — Remaining backend REST APIs & frontend integration | ~3–4 hrs | *Pending* | Scheduled next. |
| Day 3 — Testing, deployment & docs | ~2–3 hrs | *Pending* | To be recorded on Day 3. |

## Scope cuts / trade-offs (updated incrementally)

- Deliberately excluded all optional stretch goals (drag-and-drop Kanban board, time tracking, @-mentions, email digests, custom fields) during planning so 100% of effort goes toward completing all 10 compulsory requirements cleanly.
- Additional scope adjustments, if any, will be logged here honestly as implementation progresses.
