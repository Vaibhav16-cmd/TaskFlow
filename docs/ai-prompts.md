# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

---

## 1. Initial workspace inspection and Day 1 frontend architecture planning

### Prompt

Asked the assistant to read all existing repository files (`README.md`, `SUBMISSION.md`, `docs/*.md`, `.gitignore`) without modifying any files yet, and produce:
1. Understanding of the assignment
2. Summary of all 10 compulsory requirements
3. Proposed frontend architecture and `frontend/` folder structure
4. Required npm dependencies (React, Vite, JSX, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts)
5. Phase-wise Day 1 frontend implementation plan
6. Proposed routes and reusable components across all 9 required pages
7. MongoDB-compatible mock data schema
8. Any ambiguities, risks, or concerns

### What you got

A structured architecture and 7-phase Day 1 plan isolating mock data behind `src/services/*Service.js`, MongoDB `ObjectId`-compatible seed schemas (`users`, `projects`, `tasks`, `taskEvents`), routes for all 9 pages, and a list of open edge-case questions around backward status moves, archived projects, alert dismissal tracking, and completion timestamps.

### What you corrected

Reviewed the draft plan and corrected four important design details before authorizing code generation:
1. **Task lifecycle:** The draft suggested optionally allowing `In Review → In Progress` (rework) and `In Progress → Backlog`. Corrected this to the strict lifecycle required by `README.md` (`Backlog → In Progress`, `In Progress → In Review | Blocked`, `In Review → Done | Blocked`, `Blocked → exact previous status`, `Done → In Progress` reopen; reject everything else).
2. **Alert dismissal reset:** The draft proposed matching `forDueDate` snapshots on `alertDismissals` to detect due-date changes. Corrected this to explicitly clear alert dismissals whenever `dueDate` actually changes, because changing a date and changing it back to the original date would falsely restore a stale dismissal under snapshot matching.
3. **8-week completion chart:** The draft proposed powering the 8-week completions chart from `task.completedAt` (cleared on reopen). Corrected this to count immutable task completion events so reopening a task does not erase past completion history.
4. **Tailwind version consistency & Day 1 mock scope:** Explicitly pinned Tailwind CSS v4 with `@tailwindcss/vite` (no mixed v3 config instructions) and instructed keeping the Day 1 mock layer lightweight rather than over-engineering a duplicate backend before Day 2 Express development.

---

## 2. Phase 1 — Frontend initialization (Vite + React JSX + Tailwind CSS v4)

### Prompt

Authorized Phase 1 only: verify workspace and Git status; scaffold Vite React (JavaScript) inside `frontend/`; install `react-router-dom`, `axios`, `lucide-react`, `recharts`, `tailwindcss`, and `@tailwindcss/vite`; configure `@tailwindcss/vite` and Tailwind v4 `@theme` design tokens (`#111827`, `#4F46E5`, `#F8FAFC`, `#FFFFFF`, `#16A34A`, `#F59E0B`, `#DC2626`, `Inter` font); remove Vite demo assets; build a minimal TaskFlow welcome screen verifying React, Tailwind v4, and Lucide icons; create initial modular directories without empty placeholder files; add `frontend/.env.example`; verify `.gitignore`; run `npm run lint` and `npm run build`; start the dev server; and record actual Phase 1 progress in `docs/`.

### What you got

- Vite `8.4.2` + React `19.3.1` scaffolded in `frontend/` using `create-vite` (`--template react --no-interactive`).
- Tailwind CSS `4.3.5` configured purely with `@tailwindcss/vite` in `frontend/vite.config.js` and `@import "tailwindcss";` + `@theme` tokens in `frontend/src/index.css`.
- Removed starter demo assets (`App.css`, `src/assets/*`, `public/icons.svg`) and replaced them with a minimal TaskFlow welcome screen (`src/App.jsx`), reusable `Button.jsx`, `appConfig.js`, Axios `apiClient.js`, and `frontend/.env.example`.
- Passed `npm run lint` (`oxlint`, 0 warnings/0 errors) and `npm run build` (`vite build`), and launched the dev server on `http://localhost:5173/`.

### What you corrected

- Verified root `.gitignore` only matched `.env`, `.env.local`, and `.env.*.local`, which could allow files like `.env.production` or `.env.development` to be tracked. Updated both `.gitignore` and `frontend/.gitignore` to `.env`, `.env.*`, and `!.env.example`, then verified exclusion/inclusion behavior with `git check-ignore -v`.


---

## 3. Day 1, Phase 2 — Application foundation (Routing, Mock Fixtures, Auth, Layout & Reusable Components)

### Prompt

Authorized Phase 2 only: configure React Router DOM routes (`/login`, `/dashboard`, `/projects`, `/projects/:projectId`, `/tasks`, `/tasks/:taskId`, `/my-tasks`, `/alerts`, `/archived-projects`, root redirect, `*` NotFound); create centralized MongoDB-shaped mock fixtures with relative ISO timestamps covering both roles, active/archived projects, all 5 statuses, multi-assignees, task dependencies, overdue/upcoming dates, timeline events/comments, and alert dismissals; implement `AuthContext` and `authService.js` clearly separating demo mode from real API mode without fake JWTs or silent fallback; build responsive `LoginPage`, `MainLayout`, `Sidebar` (with live overdue alert count and manager-only Archived Projects link), `Navbar`, and 7 reusable primitives (`Input`, `LoadingSpinner`, `StatusBadge`, `PriorityBadge`, `EmptyState`, `PageHeader`, `ProtectedRoute`); run `lint` and `build`; verify all 11 browser test scenarios; and update `docs/`.

### What you got

- Centralized mock fixtures in `frontend/src/mocks/mockData.js` (5 users, demo-only credential map, 3 active + 1 archived project, 12 tasks across all 5 statuses, 8 immutable timeline/comment events) and lifecycle constants in `frontend/src/constants/taskConstants.js`.
- Async service layer (`authService.js`, `projectService.js`, `taskService.js`, `alertService.js`) enforcing archived-project exclusion, member project-membership scoping, and live overdue alert badge derivation (`4` for Manager Demo Aarav Mehta; `2` for Member Demo Priya Nair).
- `AuthProvider` (`AuthContext.jsx`) + `useAuth` (`useAuth.js`), `ProtectedRoute` with `allowedRoles` gating on `/archived-projects`, responsive split-panel `LoginPage`, dark-navy `Sidebar` + mobile drawer, `Navbar` breadcrumbs + Demo Mode pill, placeholder pages for Phases 3–7, and `NotFoundPage`.
- Verified `npm --prefix frontend run lint`, `npm --prefix frontend run build`, and live browser checks across all 11 login, session-refresh, logout, RBAC, routing, alert-badge, and `375x812` mobile drawer test scenarios.

### What you corrected

Running `npm --prefix frontend run lint` (`oxlint`) surfaced two real React warnings in the initial Phase 2 draft:
1. **`react(set-state-in-effect)` in `MainLayout.jsx`:** `useEffect` called a helper (`refreshAlertCount`) that synchronously invoked `setOverdueAlertCount(0)` when `!user`, risking cascading renders. Refactored the effect to run only the async `alertService.getOverdueAlerts(user)` call when `user` is present (with an `isMounted` cleanup flag) and derived `const displayedAlertCount = user ? overdueAlertCount : 0` during render.
2. **`react(only-export-components)` in `AuthContext.jsx`:** Exporting both `<AuthProvider>` and the `useAuth()` hook from the same `.jsx` file broke Vite Fast Refresh boundaries. Extracted `AuthContext` and `useAuth()` into `frontend/src/context/useAuth.js` so `AuthContext.jsx` exports only the `AuthProvider` component. Re-ran `oxlint` and confirmed `0 warnings and 0 errors` across all 34 files.


---

## 4. Day 1, Phase 3 — Dashboard Analytics (KPIs, Recharts Visualizations & UTC Week Utilities)

### Prompt

Authorized Phase 3 only: replace the `DashboardPage` placeholder with a responsive analytics dashboard satisfying Goal #8 in `README.md`; implement four dynamic KPI cards (`Open Tasks`, `Overdue Tasks` independent of personal alert dismissals, `Due This Week`, and `Completed This Week` driven by completion events under a Monday-to-Sunday calendar week convention); build a Recharts status donut chart, a horizontal multi-assignee open workload bar chart (with `Unassigned` support), and an 8-week completion chart including zero-completion weeks; isolate data access behind `dashboardService.js` matching a future `GET /api/dashboard` response; extend mock fixtures realistically if needed; verify all 12 test cases plus `lint` and `build`; and update `docs/`.

### What you got

- Added `TASK_STATUS_COLORS` in `taskConstants.js`, UTC Monday-to-Sunday calendar-week helpers in `src/utils/dateUtils.js`, pure aggregation logic in `src/utils/dashboardAnalytics.js`, and `src/services/dashboardService.js`.
- Extended `src/mocks/mockData.js` with week-anchored completion events spanning the 8-week window (including prior completions on reopened tasks `FINX-4` and `HLTH-2`, current-week completions `FINX-6` and `RETL-3`, an archived-project completion `LEGC-1` excluded from active metrics, an unassigned/no-due-date open task `HLTH-4`, and a zero-project member `newmember@taskflow.demo` for real browser empty-state verification).
- Built `KpiCard.jsx`, `StatusBreakdownChart.jsx`, `AssigneeWorkloadChart.jsx`, `WeeklyCompletionsChart.jsx`, and updated `DashboardPage.jsx` with loading, error/retry, and empty-workspace states.
- Passed `oxlint` (0 warnings, 0 errors across 41 files), `vite build`, Node boundary/formula assertions, and live browser QA at `1280x800` and `375x812`.

### What you corrected

- **Scratch Node verification import path:** Our first run of the standalone Node assertion script (`scratch/verify-dashboard-analytics.mjs`) threw `ERR_MODULE_NOT_FOUND` due to an extra `../` in a relative path traversal from the scratch folder and importing `dashboardService.js` (which transitively imports Vite's `import.meta.env` via `appConfig.js`). Switched the scratch verification runner to explicit `file:///` imports targeting `mockData.js`, `dateUtils.js`, and `dashboardAnalytics.js`, confirming all 12 analytical and week-boundary assertions pass in Node while verifying `dashboardService.js` live in the Vite browser runtime.
- **Bundle chunk notice:** `vite build` succeeded cleanly (`exit code 0`) while printing an informational notice that including `recharts` pushed the single client JS chunk above `500 kB` (`835.56 kB` minified / `248.90 kB` gzipped), noted as a candidate for route-level `React.lazy` code-splitting during final optimization.


---

## 5. Day 1, Phase 4 — Project Management, Membership Controls, Cascade Unassignment & Archive/Restore

### Prompt

Authorized Phase 4 only: replace static mock project reads with a shared versioned `localStorage` mock datastore (`mockStore`) consumed across project, task, alert, and dashboard services; build the complete `ProjectsPage` (name, unique key, description, owner, members/count, total/completed tasks, completion %, status, search by name/key, loading/error/empty states, manager-only Create Project); implement Create Project and Edit Project (documenting a consistent policy on project key editability); build `ProjectDetailsPage` (blocking direct URL access by non-members, showing project progress, roster, task table prepared for Phase 5, and read-only archived banner); implement manager-only Membership Management (owner removal protection, duplicate prevention, and atomic cascade task unassignment + immutable `unassigned` activity event logging on member removal); implement manager-only Archive (with confirmation dialog) and Restore on `ArchivedProjectsPage` / `ProjectDetailsPage`; add portable relative-path repository regression tests; verify all 24 test scenarios plus `lint`, `build`, and desktop/mobile browser QA (restoring canonical demo state afterwards); and update `docs/`.

### What you got

- Built `frontend/src/mocks/mockStore.js` (`taskflow_mock_db_v1`) with `getState()`, atomic `transact()`, `resetToSeed()`, and Node.js in-memory storage fallback; updated `projectService.js`, `taskService.js`, `dashboardService.js`, `authService.js`, and new `userService.js` to consume the shared store.
- Built reusable `Modal.jsx`, `ConfirmDialog.jsx`, `AvatarGroup.jsx`, `ToastContext.jsx` + `useToast.js`, plus `ProjectCard.jsx`, `ProjectFormModal.jsx`, and `ProjectMembersModal.jsx`.
- Completed `ProjectsPage.jsx`, `ProjectDetailsPage.jsx`, and `ArchivedProjectsPage.jsx`, and added a demo-only `Reset Demo` button in `Navbar.jsx` so canonical seed fixtures can be restored in one click after browser persistence tests.
- Added portable `node:test` regression suites in `frontend/tests/dashboardAnalytics.test.js` and `frontend/tests/projectManagement.test.js` (`npm --prefix frontend test`: `12/12` passing), passed `oxlint` (`0 warnings, 0 errors`), passed `vite build`, and verified all desktop (`1280x800`) and mobile (`375x812`) flows in live browser QA.

### What you corrected

- **`oxlint` `react(only-export-components)` warning in `AvatarGroup.jsx`:** Initial Phase 4 draft exported both the `AvatarGroup` component and the `getUserInitials()` helper function from `src/components/common/AvatarGroup.jsx`, triggering `1 warning` on the first `npm --prefix frontend run lint` pass. Extracted `getUserInitials()` into `frontend/src/utils/userUtils.js` and updated imports in `AvatarGroup.jsx`, `ProjectMembersModal.jsx`, and `ProjectDetailsPage.jsx`, bringing `oxlint` back to `0 warnings and 0 errors` across all 54 files.


---

## 6. Day 1, Phase 5 — Task Management, Lifecycle, Dependencies, Assignments & Immutable Timeline

### Prompt

Authorized Phase 5 only: extend `taskService` across create, read, diff-based update, manager-only delete, project/user task listing, legal transition calculation, status transition, multi-assignee management, multi-dependency validation, immutable timeline retrieval, and comment posting; implement `TaskFormModal` (starting tasks in `Backlog` with monotonic never-reused `PROJECT-N` keys, project-member assignees, and same-project blockers); enforce the strict lifecycle (`Backlog → In Progress`, `In Progress → In Review | Blocked`, `In Review → Done | Blocked`, `Blocked → exact previous status`, `Done → In Progress` reopen) and unfinished-blocker `Done` rejection in a reusable module; build the complete `TaskDetailsPage` (handling loading, error, not-found, deleted-task, archived-project, and 403 unauthorized states) with an append-only timeline and comment composer; upgrade `ProjectDetailsPage`, `AllTasksPage`, and `MyTasksPage` with reusable `TaskTable` (`whitespace-nowrap` task keys); verify all 44 test scenarios via portable `node:test` suites and live desktop/mobile browser QA (restoring canonical demo state afterwards); and update `docs/`.

### What you got

- Built `frontend/src/utils/taskLifecycle.js` and `frontend/src/utils/taskEventFormatter.js`, extended `frontend/src/services/taskService.js` with all 12+ atomic `mockStore.transact()` operations, and synchronized soft-delete exclusion (`!task.isDeleted`) across `projectService.js`, `dashboardService.js`, and `dashboardAnalytics.js`.
- Built `TaskFormModal.jsx`, `TaskStatusControls.jsx`, `TaskTable.jsx`, and `TaskTimeline.jsx`, and upgraded `TaskDetailsPage.jsx`, `ProjectDetailsPage.jsx`, `AllTasksPage.jsx`, and `MyTasksPage.jsx`.
- Added `frontend/tests/taskManagement.test.js` covering all Phase 5 lifecycle, dependency, assignment, soft-delete, immutability, RBAC, and cross-module analytics integration scenarios (`20/20` tests passing across 3 suites).
- Passed `oxlint` (`0 warnings, 0 errors` across 61 files), `vite build`, and live browser QA at `1280x800` and `375x812`, restoring canonical demo data at completion.

### What you corrected

- **Overlapping multi-edit target in `dashboardAnalytics.js`:** While updating `dashboardAnalytics.js` to separate active non-deleted tasks from historical `completionTaskIds`, an initial multi-edit call failed because `for (const task of tasks)` matched two loops inside the file and overlapped another edit target. Read the full file and wrote the updated module cleanly in one pass before running `oxlint` and `npm test`.


---

## 7. Day 1, Phase 5 — Pre-Commit Audit, Verification & GitHub Push

### Prompt

Confirmed manual frontend testing of Phase 5 completed across task creation, editing, deletion, lifecycle transitions, blocking dependencies, blocking/unblocking from `In Progress` and `In Review`, reopening `Done` tasks, multi-assignees, member permissions, `My Tasks`, comments, activity history, membership-removal cascade unassignment, re-adding members, project progress recalculation, and browser refresh persistence. Instructed the assistant before Phase 6 to: run all available automated backend and frontend tests, run lint and production builds, fix any genuine errors, audit authorization/lifecycle/dependency/audit-history logic, clearly distinguish mock-mode testing from real backend/database testing, update `docs/`, record this prompt in `docs/ai-prompts.md`, verify `git status` for secrets/env files, and commit and push Phase 5 to GitHub.

### What you got

- Confirmed `backend/` does not exist yet on Day 1 (`0` backend/MongoDB automated tests exist yet), while executing all `20/20` portable frontend mock-mode regression tests (`npm --prefix frontend test`), `oxlint` (`0 warnings, 0 errors`), and `vite build` (`2932` modules transformed).
- Audited RBAC, lifecycle validation, dependency checks, and immutable timeline handling across `taskService`, `projectService`, `dashboardService`, and `taskLifecycle`.
- Verified `git status` excluded `node_modules/`, `dist/`, and real `.env` files with zero secrets staged, then created and pushed the Phase 5 commit to `origin/main`.

### What you corrected

- **Store-backed canonical role lookup (`resolveStoredActor`):** During the pre-commit authorization audit, noted that `projectService`, `taskService`, and `dashboardService` inspected `currentUser.role` directly from the caller-passed object rather than resolving the user's stored record from `mockStore.users` by `_id`. Hardened all three services to look up the canonical user record from `mockStore.users` (matching how Day 2 Express JWT middleware resolves `User.findById(decoded.sub)`), and added regression assertions confirming a forged `{ ...priyaMember, role: "manager" }` caller object is still rejected with `403`.
- **Deterministic same-millisecond timeline ordering:** Added `String(a._id).localeCompare(String(b._id))` as a secondary sort tie-breaker in `taskService.getTaskEvents()` so events created inside the same atomic millisecond (e.g., `task_created` followed by initial `assigned` and `dependency_added`) sort identically to MongoDB's `{ createdAt: 1, _id: 1 }`.


---

## 8. Phase 6 — Task Discovery, Advanced Filtering, Pagination, Bulk Operations & CSV Export

### Prompt

Authorized Phase 6 (focusing strictly on mandatory assignment requirements without optional/stretch features, UI redesigns, or bundle optimizations): implement a shared task-query service supporting case-insensitive search across `title` and `description`, filters (`project`, `status`, `assignee`, `priority`, `overdue`), deterministic sorting (`dueDate`, `priority`, `updatedAt` asc/desc with sensible missing due-date handling), pagination with total matching count, and role/archive/soft-delete visibility; extend `AllTasksPage` with search, filters, sorting, matching count, pagination, row and current-page select-all checkboxes (preventing stale/hidden selections on filter/page changes), bulk action toolbar, and CSV export; implement partial-success bulk status, assignee, and due-date operations reusing existing lifecycle/service rules and recording immutable timeline events only for succeeded updates; implement filtered/sorted CSV export across all matching pages with RFC-4180 escaping and spreadsheet formula-injection protection; add automated regression tests (`lint`, `test`, `build`); update `docs/` clearly distinguishing mock-mode frontend validation from real Express/MongoDB execution; commit Phase 6 and attempt a normal GitHub push without disabling SSL verification.

### What you got

- Created `frontend/src/utils/taskQueryEngine.js` (`NULLS LAST` `dueDate` sorting, deterministic tie-breakers, `filterAndSortTasks`, `paginateTasks`) and `frontend/src/utils/csvExport.js` (RFC-4180 quoting + OWASP `' ` prefixing for `=`, `+`, `-`, `@`, `\t`, `\r` triggers, including after leading spaces).
- Extended `frontend/src/services/taskService.js` with `queryTasks`, `bulkUpdateTasks` (independent per-task validation against pre-batch blocker snapshots across `status`/`UNBLOCK`, `assignees` `add`/`remove`/`replace`, and `dueDate` set/clear with `alertDismissals` reset), and `exportTasksCsv` (all filtered/sorted matches across pages).
- Built `Pagination.jsx`, `TaskFilterBar.jsx`, `BulkActionBar.jsx`, and `BulkResultModal.jsx`, and upgraded `TaskTable.jsx` (optional checkbox column with indeterminate header checkbox) and `AllTasksPage.jsx` (clearing selections and resetting to page 1 on filter/sort/page changes).
- Added `frontend/tests/taskDiscoveryAndBulk.test.js` covering all 14 Phase 6 test areas (`27/27` total tests passing across 4 suites), verified `oxlint` (`0 warnings, 0 errors` across 68 files), and verified `vite build` (`2938` modules transformed, exit code `0`).

### What you corrected

- Removed a redundant duplicate assertion line in `frontend/tests/taskDiscoveryAndBulk.test.js` while testing leading-whitespace formula neutralization (`'  =HYPERLINK("http://evil")'`) before running the full `lint`, `test`, and `build` verification pass. All 27 automated tests, `oxlint`, and `vite build` passed with zero warnings or errors on the first run.


---

## 9. Phase 7 — Overdue Alerts Workflow, Assignee-Only Dismissal & Reappearance

### Prompt

Established a permanent workflow update (all `git add`, `git commit`, and `git push` operations performed manually by the user in external PowerShell; assistant restricted to read-only Git checks and providing exact manual Git commands at phase completion), then authorized Phase 7: identify non-`Done` tasks with past due dates, show a dynamic active-alert count badge in the sidebar, implement the `/alerts` page in the TaskFlow design system (task key, title, project, priority, due date, overdue duration, navigation to task details), support per-user alert dismissal persisted via `mockStore` across refreshes, ensure dismissed alerts reappear when `dueDate` changes and remains/becomes overdue, exclude completed/deleted/archived/inaccessible tasks, keep sidebar counts synchronized across task/bulk/assignment/membership/archive mutations, add automated regression tests, run `lint`, `test`, and `build`, and update `docs/`.

### What you got

- Before coding, flagged a subtle wording tension between Phase 7 items #2/#10 (which read as strictly assignee-only alert visibility) and Approved Rule #4 / `README.md` Goal #10 / existing Phase 4–5 regression tests (role/project alert visibility + assignee-only dismissal). Confirmed the approved policy (**role/project visibility + assignee-only dismissal**) before writing code.
- Added `formatOverdueDuration` in `frontend/src/utils/dateUtils.js`, implemented store-backed `getOverdueAlerts` and `dismissAlert` in `frontend/src/services/alertService.js`, added unassignment dismissal cleanup in `taskService.js` and `projectService.js`, synced `MainLayout.jsx` alert counts on route navigation as well as mutations, and replaced the `/alerts` placeholder in `frontend/src/pages/OverdueAlertsPage.jsx` with a complete responsive Alerts view (`Active Alerts`, `Assigned to Me`, `Dismissed by You`, and `All Visible Overdue` tabs).
- Added `frontend/tests/overdueAlerts.test.js` (`32/32` total tests passing across all 5 suites), passed `oxlint` (`0 warnings, 0 errors` across 69 files), and passed `vite build` (`2938` modules transformed, exit code `0`).

### What you corrected

- **Stale dismissal cleanup on unassignment:** Identified during code inspection that if an assignee dismissed an overdue alert, was unassigned from the task (or removed from the project), and was later re-assigned to that same overdue task without a `dueDate` edit, an unpruned `alertDismissals` entry would suppress their alert on re-assignment. Added cleanup filtering on `task.alertDismissals` across `taskService.updateTask`, `taskService.unassignUser`, `taskService.bulkUpdateTasks` (`remove` and `replace` modes), and `projectService.removeProjectMember`, and verified re-assignment alert reappearance in `overdueAlerts.test.js`.


---

## 10. Phase 8 — Backend Foundation, MongoDB Atlas Integration & Database Models

### Prompt

Authorized Phase 8: inspect all existing documentation and frontend services/models; initialize `backend/` as a separate Node.js + Express + MongoDB + Mongoose ES Module package (`express`, `mongoose`, `dotenv`, `cors`, `helmet`, `bcryptjs`, `jsonwebtoken`, `nodemon`, `supertest`); configure `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL`, and `NODE_ENV` with safe placeholders in `backend/.env.example` and Git exclusion for real `.env` files; implement fail-fast Mongoose connection handling with credential-redacted logging and graceful shutdown; implement `User`, `Project`, `Task`, and immutable `TaskEvent` models with validation and compound indexes; build the Express foundation with `GET /api/health`, restricted CORS, Helmet, and centralized error handling separated from `server.js`; build a safe, repeatable, non-destructive seed script with hashed passwords and relative demo dates; add automated backend tests (using an isolated test DB for DB-dependent tests and reporting pending status honestly if Atlas credentials are not yet configured locally) and run all frontend tests, lint, and build; update `docs/`; and audit workspace files via read-only Git commands only.

### What you got

- Initialized `backend/` (`"type": "module"`) with `express@5.3.0`, `mongoose@9.13.4`, `bcryptjs@3.0.3`, `jsonwebtoken@9.0.3`, `helmet@9.0.0`, `cors@2.8.6`, `dotenv@18.0.10`, `nodemon@3.1.14`, and `supertest@7.3.2`.
- Built `src/config/env.js` (rejecting missing or placeholder `MONGODB_URI` / `JWT_SECRET`), `src/config/db.js` (`describeSafeMongoTarget` stripping usernames/passwords/query strings, `connectDatabase`, `disconnectDatabase`, `getDatabaseHealth`), and `src/server.js` (fail-fast startup + `SIGINT`/`SIGTERM` shutdown).
- Implemented `User`, `Project`, `Task` (with `dueDateRevision`, `Blocked` <-> `blockedFromStatus` validation, duplicate/self-dependency guards, and 7 indexes), and `TaskEvent` (with query/document immutability hooks blocking all `update*`/`delete*` calls and 2 compound indexes).
- Built `src/app.js` (`createApp`), `GET /api/health` (plus `?ready=true` readiness probe), `errorHandler.js` (normalizing `AppError`, malformed JSON, Mongoose `ValidationError`/`CastError`, and `11000` duplicate keys while scrubbing accidental URIs), `validateRequest.js`, and non-destructive `seedDatabase.js` (`insert-if-missing` across 6 hashed-password demo users, 4 projects, 15 tasks, and 15 events).
- Verified `npm --prefix backend test` (`10/10` local unit/Supertest tests passing; `1` live DB integration suite explicitly skipped pending `TEST_MONGODB_URI`), `npm --prefix frontend test` (`32/32` passing), `npm --prefix frontend run lint` (`0 warnings, 0 errors`), and `npm --prefix frontend run build` (`exit code 0`).

### What you corrected

- **`dotenv@18` console banner suppression:** During the first `npm --prefix backend test` run, `dotenv@18.0.10` printed `◇ injected env (0) from .env` to stdout on module load. Updated `dotenv.config({ quiet: true })` in `backend/src/config/env.js` to keep server and test logs clean and deterministic.


---

## 11. Phase 8 Fix — MongoDB Atlas `MongoServerError (8000)` on `Db.dropDatabase()` & Hanging Test Teardown

### Prompt

Reported verified live MongoDB Atlas results (`taskflow` main database and `taskflow_test` isolated test database connected, demo seeding and repeatable seeding succeeded, and all 10 unit/Supertest tests passed), while the live MongoDB integration test threw `MongoServerError` (`code: 8000`) on `Db.dropDatabase()` at `backend/tests/modelsAndSecurity.test.js:295:7` and left the terminal hanging. Instructed the assistant to: identify the exact root cause; replace `dropDatabase()` with Atlas-compatible, index-preserving cleanup strictly verified against `taskflow_test` (never `taskflow`); guarantee Mongoose connection closure via `try/finally` even when hooks or assertions fail; add connection and test timeouts; preserve all uniqueness, relationship, immutability, and seed idempotency assertions without skipping or weakening tests; re-run the complete backend test suite confirming normal process exit; and document the root cause and fix.

### What you got

- Identified the dual root cause:
  1. `mongoose.connection.db.dropDatabase()` requires elevated `dbAdmin` privileges and is rejected by MongoDB Atlas M0/shared cluster proxies with `MongoServerError` (`code: 8000`) for least-privilege `readWrite` database users (while also dropping required schema indexes).
  2. When `dropDatabase()` threw inside `before()` (and again at line 300 in `after()` prior to reaching line 302 `await disconnectDatabase()`), Mongoose's pooled TLS sockets to Atlas were never closed, keeping the Node.js event loop alive indefinitely.
- Replaced `dropDatabase()` with `cleanupIsolatedTestFixtures()` in `backend/tests/modelsAndSecurity.test.js` (deleting only canonical seed/test fixture IDs inside `taskflow_test` while preserving all collection indexes and verifying `mongoose.connection.name === "taskflow_test"` and `mongoose.connection.db.databaseName === "taskflow_test"` before any operation).
- Hardened `disconnectDatabase()` in `backend/src/config/db.js` (`mongoose.connection.close(true)` + `mongoose.disconnect()` inside `try/finally`), wrapped both `before()` failure recovery and `after()` teardown in `try/finally`, added explicit `connectTimeoutMS` / `socketTimeoutMS` and `node --test --test-timeout=45000` suite/hook timeouts, and expanded the live integration test to verify `11000` uniqueness across `User.email`, `Project.key`, and `Task.taskKey`, preserved B-tree indexes, `.populate()` relationships, live `TaskEvent` immutability (`updateOne`/`deleteOne` rejection), and idempotent double seeding.
- Re-ran `npm --prefix backend test` against live MongoDB Atlas (`taskflow_test`): all `11/11` tests across 3 suites passed (`0` failed, `0` skipped) and the process exited cleanly with exit code `0`.

### What you corrected

- Suppressed spurious `[db] MongoDB connection disconnected.` console warnings during intentional `disconnectDatabase()` teardown by tracking an `isIntentionalDisconnect` flag in `backend/src/config/db.js`, while preserving runtime disconnect warnings for unexpected connection drops.


---

## 12. Phase 9 — Real Authentication, Role-Based Authorization & Project Management APIs

### Prompt

Authorized Phase 9: inspect existing docs, frontend service contracts, and Phase 8 backend modules; implement real MongoDB email/password login (`POST /api/auth/login`) and current-user session lookup (`GET /api/auth/me`) with `bcryptjs` and `jsonwebtoken` (`JWT_EXPIRES_IN`, generic invalid-credential messages, zero secret/hash exposure); build reusable JWT `requireAuth`, `requireRole`/`requireManager`, and project-access helpers resolving canonical user roles from MongoDB rather than client/token claims; implement role-scoped `GET /api/users`; implement complete Project Management endpoints (`GET /api/projects`, `GET /api/projects/:projectId`, `POST /api/projects`, `PATCH /api/projects/:projectId`, `POST /api/projects/:projectId/members`, `DELETE /api/projects/:projectId/members/:userId`, `PATCH /api/projects/:projectId/archive`, `PATCH /api/projects/:projectId/restore`) with anti-mass-assignment allow-lists, immutable project keys, owner protection, and transactional task unassignment + immutable `unassigned` event creation on member removal; add a 29-scenario security and integration test suite against isolated `taskflow_test` (never `taskflow`, never `dropDatabase()`); run all backend and frontend tests, lint, and build; update `docs/`; and audit changed files via read-only Git checks only.

### What you got

- Implemented `backend/src/utils/jwtUtils.js` (`HS256`-pinned `signAccessToken` / `verifyAccessToken`), `backend/src/middleware/authMiddleware.js` (`requireAuth`, `requireRole`, `requireManager`, `canUserAccessProject`, `assertProjectAccess`, `sanitizeUser`), and `authService` / `authController` / `authRoutes` (`POST /api/auth/login` with dummy-hash timing protection, `GET /api/auth/me`).
- Implemented role-scoped `userService` / `userController` / `userRoutes` (`GET /api/users`: full sanitized directory for Managers; co-project teammates + self only for Members).
- Implemented `projectService` / `projectController` / `projectRoutes` matching every frontend `ProjectDTO` property (`owner` string ID + `ownerDetails`, `members` string IDs + `memberDetails`, `memberTaskCounts`, `taskStats`, `status`), strict field allow-listing, immutable `key`, archive/restore read-only guards, and MongoDB replica-set ACID transactional `removeProjectMember` (`session.withTransaction` cascading task `$pull` unassignments, pruning `alertDismissals`, and inserting immutable `unassigned` `TaskEvent` records).
- Added `backend/tests/authAndProjects.test.js` verifying all 29 authentication, JWT edge-case, role-impersonation, mass-assignment, project CRUD, membership cascade, and archive/restore scenarios against `taskflow_test`.
- Verified `npm --prefix backend test` (`15/15` passing across 4 suites, clean exit code `0`), `npm --prefix frontend test` (`32/32` passing), `npm --prefix frontend run lint` (`0 warnings, 0 errors`), and `npm --prefix frontend run build` (`exit code 0`).

### What you corrected

- **Sequential test-file concurrency (`--test-concurrency=1`):** Before running the expanded multi-file backend test runner, identified that Node's `node --test` executes separate test files in parallel child processes by default, which would cause `modelsAndSecurity.test.js` and `authAndProjects.test.js` to run `cleanupIsolatedTestFixtures()` concurrently against the shared `taskflow_test` database. Added `--test-concurrency=1` in `backend/package.json` so database integration suites execute sequentially and deterministically without fixture races.


---

## 13. Phase 10 — Real Task Management APIs, Strict Lifecycle, Dependencies, Multiple Assignees & Immutable Timeline

### Prompt

Authorized Phase 10 (and subsequently confirmed MongoDB Atlas Network Access IP whitelist activation to resume live integration verification): inspect `README.md`, `SUBMISSION.md`, all 5 `docs/` files, backend models/middleware/services, and frontend `taskService.js` / `taskLifecycle.js` / `taskEventFormatter.js`; implement real Express + MongoDB task REST APIs (`GET/POST /api/projects/:projectId/tasks`, `GET /api/tasks/my` registered before `/:taskId`, `GET/PATCH/DELETE /api/tasks/:taskId`, `PATCH /api/tasks/:taskId/status`, assignee and dependency endpoints, `GET /api/tasks/:taskId/activity` & `/timeline`, and `POST /api/tasks/:taskId/comments`); enforce concurrency-safe `Project.taskSeq` task key allocation in `Backlog`, strict field allow-lists, server-side Manager/Member RBAC, archived-project read-only guards, reusable strict lifecycle validation (`Backlog → In Progress`, `In Progress → In Review | Blocked`, `In Review → Done | Blocked`, `Blocked → exact blockedFromStatus`, `Done → In Progress` reopen, and `409 UNFINISHED_DEPENDENCIES` blocker checks), project-member assignee validation, same-project/non-self/non-duplicate/non-reciprocal dependency validation, manager-only soft deletion (`409 ACTIVE_DEPENDENTS_EXIST` when referenced in active `blockedBy`), transactional `Task` + immutable `TaskEvent` writes, append-only comments, and `dueDateRevision` + `alertDismissals` reset on `dueDate` changes; verify all 38 task management scenarios live against `taskflow_test` alongside all backend and frontend regression suites, lint, and production build; update all 5 `docs/` files; and perform read-only Git checks only.

### What you got

- Implemented `backend/src/utils/taskLifecycle.js` (reusable server-side status transition validator, blocker completion check, calendar-rollover-safe `normalizeTaskDueDate`, `validateTaskAssignees`, and `validateTaskDependencies`).
- Implemented `backend/src/services/taskService.js`, `backend/src/controllers/taskController.js`, and `backend/src/routes/taskRoutes.js`, and mounted `GET/POST /:projectId/tasks` in `backend/src/routes/projectRoutes.js` plus `/api/tasks` in `backend/src/routes/index.js` (with static `/my` mounted ahead of `/:taskId` and both `/activity` and `/timeline` supported).
- Added `backend/tests/taskLifecycleUnit.test.js` (`3/3` domain unit tests) and `backend/tests/taskManagement.test.js` (5 integration test blocks covering all 38 Phase 10 scenarios live against `taskflow_test`, including 4-way `Promise.all` concurrent task creation, lifecycle transitions, blocker/assignee/dependency edge cases, soft deletion, membership-removal access revocation, and simulated timeline-write failure transaction rollback).
- Verified `npm --prefix backend test` (`23/23` tests passing across 6 suites, `0` failed, `0` skipped, clean exit code `0`), `npm --prefix frontend test` (`32/32` passing), `npm --prefix frontend run lint` (`0 warnings, 0 errors`), and `npm --prefix frontend run build` (`2938` modules transformed, exit code `0`).

### What you corrected

- **MongoDB Atlas IP whitelist handshake pause:** During the initial live integration run against `taskflow_test`, Atlas rejected TLS handshakes (`SSL alert number 80`) because the local public IP had rotated overnight. Paused without altering SSL settings or touching `.env`, requested an IP whitelist refresh in MongoDB Atlas Network Access, and resumed once the current IP was `Active`.
- **`BSON.ObjectId` detection in `enrichSingleTask` + single-session sequential transaction operations:** On the first live `taskManagement.test.js` run against Atlas, `POST /api/projects/:projectId/tasks` (`createTask`) returned `500` while `PATCH /api/tasks/:taskId` (`updateTask`) passed `100%`. Capturing the stack trace revealed that `createTask` returned `createdDoc._id` (a `mongoose.Types.ObjectId`) to `enrichSingleTask(taskOrId)`, where `typeof taskOrId === "object" && taskOrId._id` evaluated truthy because BSON `ObjectId` instances expose an internal `._id` `Uint8Array(12)` property—causing `enrichTasks` to treat the raw `ObjectId` as a `Task` document (`doc.project === undefined` → `BSONError`). Updated `enrichSingleTask` to check `!(taskOrId instanceof mongoose.Types.ObjectId) && taskOrId.taskKey !== undefined`, returned `String(createdDoc._id)` from `createTask`, ensured all reads/writes sharing a MongoDB `ClientSession` inside `runWithTransaction` execute sequentially (using `new Model(...).save({ session })` and `TaskEvent.insertMany(..., { session, ordered: true })`), and re-verified all `23/23` backend tests passing cleanly.

## 14. Phase 11 handover from Antigravity to Codex

### Prompt

The user supplied “TaskFlow — Project Handover from Antigravity to Codex.” It asked Codex to “Resume Phase 11 only,” “Use the existing 48-scenario Phase 11 test suite as the baseline,” “Do not assume the cause of the latest backend failure. Investigate actual output,” and “Do not invent AI prompts, mistakes, decisions, implementation times or test results.” The handover required sequential testing against `taskflow_test`, five documentation updates and read-only Git review. The original Phase 11 Antigravity prompt was unavailable during this takeover.

### What carried over

Antigravity had implemented the task list, per-task bulk reports, and CSV export with the frontend alias. The handover attributed the interruption to the Antigravity usage quota. Codex recovered all six listed files at `fae37b1` and retained the existing Git history and database safeguards. The earlier implementation time could not be recovered.

### What the review corrected

- A batch-endpoint status update used only pre-batch blocker data. A blocker reopened or added after that read could escape validation. Codex updated the completion path to read current blockers in the transaction, retaining the order-independent rule for blockers selected in the same batch.
- Hexadecimal ObjectIds were compared as case-sensitive strings before deduplication and project filtering. Canonical casing now makes equivalent IDs match consistently.
- The inherited transaction helper could fall back to standalone writes. Bulk now requires transaction support so an audit write failure can roll back the task mutation. The existing helper default remains available to earlier endpoints.
- CSV escaping now covers leading line feeds and formula markers after Unicode whitespace as well as common full-width formula markers.
- The initial Codex test command reported a DNS refusal in the restricted environment. With network access, DNS resolved and the backend reported Atlas TLS alert 80. This stopped integration setup on the early runs. The user confirmed the Atlas Network Access entry was Active, and the final run passed all 29 backend tests. The focused CSV check and frontend regression, lint and build also passed. The full counts and timings are in `docs/plan.md`.

## 15. Phase 12 — Dashboard analytics and overdue alert APIs

### Prompt

<details>
<summary>Original Phase 12 request</summary>

```text
# TaskFlow — Phase 12: Dashboard Analytics and Overdue Alert Backend APIs

## 1. Project context

Continue development of the existing TaskFlow project.

Project directory:
[machine-local workspace path omitted]

GitHub repository:
`https://github.com/Vaibhav16-cmd/TaskFlow.git`

Current branch: `main`

Latest verified commit:
`378b47d feat(backend): implement server-side task discovery, bulk operations and filtered CSV export`

Phase 11 has been independently verified, manually committed and pushed by the user. The working tree is clean and local main is synchronized with origin/main.

Previous verified results:
- Backend: 29/29 tests passed across 8 suites.
- Frontend: 32/32 tests passed across 5 suites.
- Frontend lint: zero warnings and errors.
- Production build: successful.
- MongoDB Atlas integration: verified against taskflow_test.

Antigravity was previously used for development. Codex Desktop is now the primary coding agent. Continue the existing implementation without rebuilding or replacing completed modules.

## 2. Mandatory working rules

- Implement Phase 12 only.
- Do not start Phase 13 frontend-backend integration.
- Do not implement optional stretch features.
- Preserve all previously implemented features and security rules.
- Do not perform Git write operations, including git add, commit, push, reset, stash, checkout, rebase or merge.
- Git operations must remain read-only.
- The user will manually commit and push using external PowerShell.
- Do not expose, print or commit database credentials, JWT secrets or real environment values.
- Do not disable TLS verification or bypass database security.
- Do not modify the production/demo database during automated testing.
- All integration tests must use the isolated taskflow_test database.
- Preserve the existing guarded fixture cleanup, sequential test execution and guaranteed database disconnection.
- Do not use dropDatabase.
- Do not invent development timings, prompts, decisions, test outcomes or implementation claims.

## 3. Inspect existing implementation

Before making changes, inspect:

- README.md
- SUBMISSION.md
- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md
- Backend models, authentication middleware, task services, controllers and routes.
- Frontend dashboardService.js
- Frontend dashboardAnalytics.js
- Frontend alertService.js
- Frontend dateUtils.js
- Dashboard page and components.
- OverdueAlertsPage.jsx
- MainLayout.jsx and navigation badge implementation.
- Existing frontend dashboard and overdue-alert regression tests.
- Demo seed data.
- Existing dueDateRevision and alertDismissals implementation.

Determine the exact frontend response contracts, date semantics and business rules before implementing the backend.

Reuse existing helpers and conventions rather than duplicating logic unnecessarily.

## 4. Dashboard Analytics API

Implement:

`GET /api/dashboard`

Require valid JWT authentication.

### Authorization

- Managers see analytics across all active projects.
- Members see analytics only for active projects they belong to.
- Members with no accessible projects receive a valid empty dashboard.
- Exclude archived projects and soft-deleted tasks.
- Resolve the authenticated identity and role from server-side middleware.
- Reject unsupported or identity-spoofing query parameters.
- Never expose password hashes, credentials or restricted project information.

### KPI calculations

Implement the following:

1. Open tasks: all visible tasks whose status is not Done.
2. Overdue tasks: visible unfinished tasks with a non-null due date strictly before the current time.
3. Due this week: follow the existing frontend analytics definition, including its treatment of completed tasks.
4. Completed this week: preserve the existing immutable completion-event-based definition.

Inspect the existing dashboard utilities and ensure exact compatibility with the frontend.

### Status breakdown

Return counts for:

- Backlog
- In Progress
- In Review
- Blocked
- Done

Include zero-count statuses where required by the existing frontend contract.

### Assignee workload breakdown

- Count visible tasks according to the existing frontend workload semantics.
- Support tasks with multiple assignees.
- Handle unassigned tasks according to the current frontend contract.
- Prevent unauthorized user or project information from appearing.
- Preserve the existing sorting and response structure.

### Eight-week completion chart

Return exactly eight chronological calendar-week buckets, including the current week.

Preserve the established UTC calendar-week semantics:

- Monday at 00:00:00.000 UTC.
- Use an exclusive next-Monday boundary for reliable comparisons.
- Include zero-completion weeks.
- Count immutable completion events consistently with the existing frontend dashboard.
- Handle reopened and subsequently completed tasks according to the established event-counting rule.
- Exclude completion events associated with inaccessible, archived or soft-deleted tasks.

Use a consistent reference time for all calculations within one request.

Prefer efficient MongoDB aggregation or bounded database queries. Avoid unnecessary N+1 queries.

### Response compatibility

The existing frontend expects a structured dashboard payload containing:

- meta
- kpis
- statusBreakdown
- assigneeWorkload
- weeklyCompletions

Inspect the exact property names, nested structures, response wrapper and data types before implementation.

Do not arbitrarily change the frontend contract.

## 5. Overdue Alerts API

Implement:

`GET /api/alerts`

Require valid JWT authentication.

### Alert eligibility

An alert exists only when:

- The task belongs to an accessible active project.
- The task is not soft-deleted.
- The task status is not Done.
- The task has a valid due date.
- The due date is strictly before the current time.
- The authenticated user has not dismissed the alert for its current dueDateRevision.

### Visibility

Preserve the previously established Phase 7 policy:

- Managers see overdue alerts across all active projects.
- Members see overdue alerts across active projects they belong to.
- Only a current task assignee may dismiss that task's alert.
- A manager who is not assigned to a task cannot dismiss its alert.
- Dismissals are personal and must not affect other users.

Return the alert data and count required by the existing OverdueAlertsPage and navigation badge.

Include the appropriate task, project, assignee, due-date and overdue-duration information required by the existing UI.

Ensure deterministic sorting consistent with the frontend.

Do not expose inaccessible project or user data.

## 6. Alert Dismissal API

Implement:

`POST /api/alerts/:taskId/dismiss`

Require valid JWT authentication.

Validate:

- Valid task ID.
- Task exists and is not soft-deleted.
- Project is accessible and active.
- Task is currently overdue and unfinished.
- Authenticated user is currently assigned to the task.

Use the authenticated user's ID, never a client-supplied actor or user ID.

Persist dismissal using the existing alertDismissals and dueDateRevision schema.

Requirements:

- Dismissal survives page reloads, logout/login and server restart.
- One user's dismissal does not dismiss another user's alert.
- Repeated dismissal must be idempotent and must not create duplicate records.
- Dismissal must not alter task status, due date or assignment.
- Preserve the existing design that personal alert dismissal does not create a task timeline event.
- Avoid unintended changes to task last-updated timestamps if inconsistent with the existing domain design.
- Use atomic conditional updates or appropriate transaction safeguards to prevent stale or duplicate dismissals.
- A concurrent due-date change must not accidentally dismiss the alert for the new revision.

Follow existing API error-response conventions.

## 7. Alert reappearance and lifecycle integration

Verify the existing behavior across all previously implemented task mutation endpoints.

An actual due-date change must:

- Increment dueDateRevision.
- Clear obsolete alert dismissals.
- Make the alert visible again if the new due date is overdue and the task remains unfinished.

A no-op due-date update must:

- Preserve dueDateRevision.
- Preserve existing dismissal state.

Also verify:

- Clearing a due date removes the alert.
- Changing the due date to the future removes the alert.
- Completing a task removes the alert.
- Reopening an overdue task follows the existing dismissal policy.
- Removing an assignee removes that user's dismissal record.
- Removing a project member preserves the existing cascade-unassignment behavior.
- Archiving a project removes its alerts from default views.
- Restoring a project restores eligible alerts according to existing dismissal state.
- Soft-deleted tasks never appear in alerts.
- Single-task and bulk due-date updates follow the same revision rules.

Reuse existing mutation services. Only modify previously completed modules when necessary to correct a demonstrated Phase 12 integration issue.

## 8. Backend architecture

Follow existing backend conventions.

Suggested files, subject to the existing structure:

- backend/src/services/dashboardService.js
- backend/src/controllers/dashboardController.js
- backend/src/routes/dashboardRoutes.js
- backend/src/services/alertService.js
- backend/src/controllers/alertController.js
- backend/src/routes/alertRoutes.js
- Shared date or authorization helpers where genuinely useful.
- Backend integration and unit test files.

Register routes correctly in the existing API router.

Avoid introducing unnecessary dependencies, architectural rewrites or duplicate business logic.

Keep frontend mock mode unchanged during Phase 12.

## 9. Required automated test scenarios

Add comprehensive tests covering at least the following scenarios.

### Dashboard tests

1. Unauthenticated dashboard request returns 401.
2. Invalid JWT is rejected.
3. Manager analytics include all active visible projects.
4. Member analytics include only joined active projects.
5. Member with no projects receives zero KPIs.
6. Archived projects are excluded.
7. Soft-deleted tasks are excluded.
8. Open task KPI is accurate.
9. Overdue task KPI is accurate.
10. Done tasks are excluded from overdue calculations.
11. Tasks without due dates are excluded from overdue calculations.
12. Due-this-week KPI matches the existing frontend definition.
13. Completed-this-week KPI is accurate.
14. Status breakdown contains correct counts.
15. Zero-count statuses are handled correctly.
16. Multiple-assignee workload counts are correct.
17. Unassigned task handling is correct.
18. Exactly eight chronological completion buckets are returned.
19. Empty weeks contain zero completions.
20. UTC week boundaries are correct.
21. Reopened and recompleted tasks follow existing event-counting semantics.
22. Unauthorized project data and credentials are not exposed.
23. Client-supplied identity overrides are rejected.

### Overdue alert tests

24. Unauthenticated alert request returns 401.
25. Manager alert visibility is correct.
26. Member alert visibility is correct.
27. Member without projects receives an empty alert list.
28. Completed tasks are excluded.
29. Future due dates and missing due dates are excluded.
30. Archived and soft-deleted tasks are excluded.
31. Alert count matches the eligible alert list.
32. Assigned user can dismiss an alert.
33. Unassigned member cannot dismiss an alert.
34. Unassigned manager cannot dismiss an alert.
35. Unauthorized project dismissal is rejected.
36. Dismissal is personal to the authenticated user.
37. Repeated dismissal does not create duplicate records.
38. Dismissal persists across subsequent requests and reauthentication.
39. Dismissal does not create timeline events.
40. Actual overdue due-date changes make dismissed alerts reappear.
41. No-op due-date updates preserve dismissal state.
42. Clearing a due date removes the alert.
43. Moving a due date into the future removes the alert.
44. Completing a task removes the alert.
45. Reopening behavior matches the existing policy.
46. Removing an assignee clears the relevant dismissal record.
47. Bulk due-date updates trigger correct alert reappearance.
48. Project archive and restore behavior is correct.
49. Invalid task IDs and malformed dismissal requests are rejected.
50. Concurrent dismissal or due-date revision changes cannot produce duplicate or stale dismissals.

Use deterministic reference dates or injected clocks where appropriate. Avoid flaky tests that depend on the real calendar date.

Group scenarios into sensible test cases. Report the actual number of tests and suites executed rather than claiming 50 individual tests if scenarios are grouped.

## 10. Full regression verification

Run sequentially:

`npm --prefix backend test`

`npm --prefix frontend test`

`npm --prefix frontend run lint`

`npm --prefix frontend run build`

All previous 29 backend tests and 32 frontend tests must continue passing.

Run the new Phase 12 tests against the isolated Atlas taskflow_test database.

If Atlas reports TLS alert 80, DNS refusal or another connection issue:

- Inspect the actual error.
- Check whether Codex requires network permission.
- Ask the user to refresh the Atlas IP access entry if necessary.
- Do not assume every TLS failure is caused by an IP change.
- Do not disable SSL or TLS verification.

If the Vite build encounters a OneDrive or sandbox write restriction, request narrowly scoped permission for the build command.

Do not move the repository or change system-wide security settings.

Report actual exit codes, counts, failures, cancellations, skips and build warnings.

## 11. Documentation updates

Update all five documentation files:

### docs/architecture.md
- Dashboard and alert API contracts.
- Authorization and data flow.
- Date calculations.
- Dismissal persistence and revision handling.

### docs/schema.md
- Existing alertDismissals and dueDateRevision semantics.
- Dashboard query patterns and relevant indexes.
- Any actual schema changes.
- Performance trade-offs at larger scale.

### docs/plan.md
- Phase 12 completion status.
- Actual test outcomes.
- Actual implementation time if measured.
- Remaining phases and limitations.

### docs/decisions.md
- Actual Phase 12 technical decisions.
- Alternatives considered and reasons for rejection.
- Preserve the existing documented design reversal.

### docs/ai-prompts.md
- Record this actual Phase 12 prompt.
- Record what Codex implemented.
- Record any actual mistakes, corrections or rejected approaches.
- Do not invent mistakes or prompts.

Do not finalize SUBMISSION.md yet. That remains part of Phase 15.

## 12. Read-only Git and security audit

At the end, run appropriate read-only checks:

- git status
- git diff --stat
- git diff --check
- git log --oneline -5
- Verify backend/.env and frontend/.env remain ignored and untracked.
- Review changed files for accidentally embedded credentials.
- Verify no unrelated changes were introduced.

Do not stage, commit or push.

## 13. Final Phase 12 report

Provide the following seven sections:

1. Features implemented and verified.
2. Files created and modified.
3. Automated test scenarios, actual test counts and outcomes.
4. Frontend lint and production build results.
5. Exact manual API verification steps for manager and member roles, using safe demo credentials and dynamically retrieved task IDs.
6. Known limitations, decisions, blockers, actual development time if measured, and remaining work.
7. Exact recommended Git staging, commit and push commands for the user to execute manually.

Recommended commit message:

`feat(backend): implement dashboard analytics and persistent overdue alert APIs`

Stop after completing Phase 12 and producing the final report.

Do not begin Phase 13 until explicitly authorized by the user.

Begin Phase 12 now.
```

</details>

### What Codex implemented

- Added authenticated role-scoped dashboard and alert routes, including the frontend's existing overdue alias. Aggregated dashboard counts and eight UTC weeks of immutable completion events in MongoDB. Implemented idempotent assignee-only dismissal with a date and revision condition.
- Added grouped integration tests that exercise real Atlas requests, task lifecycle and membership endpoints, and a controlled race between a due-date update and dismissal. Ran the full backend and frontend regressions. See `docs/plan.md` for counts and run times.

### What Codex corrected

The initial no-op fixture used midnight UTC while the date-only input normalizes to 18:00 UTC. The first focused run revealed that the test represented an actual date change. Codex corrected the stored fixture timestamp and reran the date-only PATCH and bulk no-op checks against Atlas.

## 16. Phase 13 — Complete real frontend-backend integration

The user asked Codex to “Implement Phase 13 only,” “Resolve mismatches in one consistent adapter layer wherever practical,” and “Set `VITE_USE_MOCK_API=false` in the ignored local frontend environment file.” The brief also required “focused automated tests for the real API integration layer,” tests against `taskflow_test`, use of the running local servers, a read-only Git audit, and verification of all ten workflow contracts. It reserved deployment and Phase 14 for later authorization.

Codex enabled live mode, retained the mock test suite, and connected the remaining session, task-query, CSV and badge behavior to the existing endpoints. The initial lint pass flagged two badge-effect warnings. Codex moved navigation refresh cancellation into an abort signal and reran lint, tests, and the build. The browser verified the live read journeys described in `docs/plan.md`. Mutation contracts were verified through mocked frontend transport and live isolated backend tests.

## 17. Phase 14 — Final end-to-end verification and bug fixes

The user asked to “verify all mandatory requirements through real browser workflows, fix genuine defects, and establish deployment readiness.” The brief specified “Do not modify or delete original demo records,” “Avoid running browser tests and automated database fixture cleanup concurrently against the same database,” and “Do not deploy yet.”

Codex ran Vite and Express on separate loopback ports backed by the guarded Atlas test database, exercised the disposable browser journeys in `docs/plan.md`, and removed the fixture records before the automated regression. The browser exposed conflicting login redirects. Codex fixed the authenticated redirect and replayed the protected task URL with its query and fragment. Phase 15 retains hosted configuration and submission work.

## 18. Phase 15.1 — Production deployment preparation

The user requested “Create frontend/vercel.json with the necessary SPA rewrite if it does not already exist,” “Do not repeat the full Atlas regression suite unless backend application behavior changes,” and “Do not create hosting accounts or deploy automatically.”

Codex added the documented Vercel rewrite, corrected the production localhost fallback, and made Render's network bind explicit. The first new test exposed that the URL parser accepts a wildcard hostname. An explicit wildcard check resolved it, and the focused suite passed. The frontend build and local preview passed, while a separate read-only Atlas diagnostic returned TLS alert 80. The README records dashboard settings and a manual deployment sequence. Hosted verification and submission remain pending.
