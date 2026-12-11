# Architecture

Answer each of these, in your own words, once the system has taken real shape.

- What are the moving pieces, and how do they talk to each other?
- Where does each piece run?
- What is the request path for one representative user action, end to end?
- What did you decide *not* to build, and why?

---

## Moving pieces and how they talk to each other

TaskFlow is structured as a decoupled client-server web application with a strict service boundary on the frontend:

1. **React SPA (`frontend/src/`):**
   - **Routing & Access Shell (`App.jsx`, `ProtectedRoute.jsx`, `MainLayout.jsx`, `Sidebar.jsx`, `Navbar.jsx`):** Manages client-side navigation with React Router DOM across `/login`, `/dashboard`, `/projects`, `/projects/:projectId`, `/tasks`, `/tasks/:taskId`, `/my-tasks`, `/alerts`, `/archived-projects` (manager-only), and `*` (`NotFoundPage`).
   - **Authentication State (`AuthContext.jsx` + `useAuth.js`):** Holds the current user profile, role helpers (`isManager`, `isMember`), initialization status, and `login` / `logout` actions.
   - **Service Layer (`src/services/{auth,user,project,task,alert,dashboard}Service.js`) & Domain/Analytics Utilities (`src/utils/{taskLifecycle,taskQueryEngine,csvExport,taskEventFormatter,dateUtils,dashboardAnalytics,userUtils}.js`):** Every page and layout component talks **exclusively** to async service methods—never directly to mock arrays or Axios. `taskLifecycle.js` centralizes the strict task state machine, blocker-completion checks, project-member assignee validation, and same-project dependency validation for reuse across `taskService`, `TaskStatusControls`, Phase 6 bulk operations (`taskService.bulkUpdateTasks`), and planned Express controllers. `taskQueryEngine.js` and `csvExport.js` power `taskService.queryTasks` and `taskService.exportTasksCsv` (applying RBAC/archive/soft-delete scoping first, then case-insensitive title/description search and filters, deterministic `NULLS LAST` sorting, server-style pagination, and RFC-4180 + OWASP formula-safe CSV generation across all matching pages). `alertService.js` (`getOverdueAlerts` and `dismissAlert`) computes overdue unfinished alerts across accessible active projects with formatted overdue durations (`formatOverdueDuration`), enforces assignee-only personal dismissal persistence in `task.alertDismissals` without mutating `taskEvents`, and drives `MainLayout`'s live sidebar badge across mutations and route navigations. `dashboardService.getDashboardAnalytics(user)` returns a structured payload (`{ meta, kpis, statusBreakdown, assigneeWorkload, weeklyCompletions }`) matching the planned `GET /api/dashboard` endpoint, using UTC Monday `00:00:00.000Z` – Sunday `23:59:59.999Z` calendar weeks and counting immutable task completion events (`field === "status" && newValue === "Done"`). Each service checks `APP_CONFIG.useMockApi` (`VITE_USE_MOCK_API`):
     - **Mock Mode (`VITE_USE_MOCK_API=true` — currently active across all 9 completed frontend pages):** Reads and mutates a shared versioned datastore in `src/mocks/mockStore.js` (`localStorage["taskflow_mock_db_v1"]` initialized from `src/mocks/mockData.js`, with an in-memory fallback for Node.js regression tests in `frontend/tests/*.test.js`). Services resolve the caller's canonical role from `mockStore.users` by `_id` (mirroring JWT `User.findById` lookup rather than trusting a caller-supplied `role` property), and multi-entity or partial-success batch operations run atomically via `mockStore.transact()`. **Important:** Client-side mock authentication, mock RBAC/assignee dismissal checks, mock query/pagination/CSV filtering, and `frontend/tests/*.test.js` validate frontend/domain logic only—they are *not* a production security boundary and do not substitute for real Express server-side authorization or MongoDB query execution (scheduled next).
     - **Day 2 (`VITE_USE_MOCK_API=false` — scheduled next):** Sends HTTP JSON requests through `src/services/apiClient.js` (Axios with `Authorization: Bearer <token>` interceptor) to the Express REST API. When real API mode is selected, services never silently fall back to mock authentication or mock data if the backend is unavailable.
2. **Express REST API (`backend/` — Phase 8 foundation + Phase 9 Auth, Users & Project Management APIs active):**
   - Modular ES Module Node.js + Express 5 server separating `src/app.js` (`createApp()` factory with `helmet`, restricted `cors` against `CLIENT_URL`, `256kb` JSON body parser, and centralized `notFoundHandler` / `errorHandler` with URI scrubbing) from `src/server.js` (fail-fast `loadEnvConfig()`, `connectDatabase()`, and graceful `SIGINT`/`SIGTERM` shutdown).
   - **Implemented REST endpoints (Phase 8–9):** `GET /api/health`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/users` (role-scoped directory), `GET /api/projects` (`?archived=false|true&search=`), `POST /api/projects`, `GET /api/projects/:projectId`, `PATCH /api/projects/:projectId` (strict field allow-listing + immutable `key`), `POST /api/projects/:projectId/members`, `DELETE /api/projects/:projectId/members/:userId` (MongoDB replica-set ACID transaction cascading task `$pull` unassignment, pruning `alertDismissals`, and inserting immutable `unassigned` `TaskEvent` records), `PATCH /api/projects/:projectId/archive`, and `PATCH /api/projects/:projectId/restore`.
   - **Pending REST endpoints (Phase 10+):** Task CRUD/lifecycle/dependencies/comments/activity, server-side search/filter/sort/pagination, partial-success bulk updates, CSV export, dashboard analytics (`/api/dashboard`), overdue alerts (`/api/alerts`), and switching frontend `VITE_USE_MOCK_API=false`.
3. **Database (MongoDB Atlas via Mongoose 9 — models & indexes implemented in `backend/src/models/`):**
   - Implements `User`, `Project`, `Task`, and append-only `TaskEvent` Mongoose schemas with database-level unique/compound indexes (`_id` deterministic tie-breakers), `select: false` + `toJSON` password redaction, `TaskEvent` mutation/deletion query-hook blocking, and a repeatable non-destructive demo seeder (`backend/src/seeds/seedDatabase.js`).

## Where each piece runs

- **Local development (current state):** Vite 8 frontend runs at `http://localhost:5173` (still running with `VITE_USE_MOCK_API=true` until Phase 10+ task/dashboard/alert endpoints complete); Express 5 backend (`backend/src/server.js`) runs on `http://localhost:5000` serving `/api/health`, `/api/auth/*`, `/api/users`, and `/api/projects/*` against MongoDB Atlas.
- **Target production deployment (Day 3):**
  - **Frontend SPA:** Hosted as a static Vite build on **Vercel**.
  - **Backend API:** Hosted as a Node.js web service on **Render** (`VITE_API_BASE_URL` pointing to Render's HTTPS URL).
  - **Database:** Hosted on **MongoDB Atlas** (free M0 cluster), credentials injected solely via Render environment variables.

## Representative end-to-end request path

**Representative mutation path — Task status transition (`In Review → Done`):**
1. On `/tasks/:taskId` (`TaskDetailsPage.jsx`), `TaskStatusControls` renders only the legal next actions returned by `taskService.getLegalTransitions(task)` (`Mark Done` and `Mark Blocked`), disabling `Mark Done` with an explanatory banner if any blocking task is unfinished.
2. Clicking **Mark Done** calls `taskService.transitionTaskStatus(taskId, "Done", user)` (`PATCH /api/tasks/:taskId/status` in real API mode).
3. Inside `mockStore.transact()` (or the Day 2 Express controller), the service verifies project membership and active-project status, resolves live blocking tasks, runs `validateStatusTransition()`, updates `status = "Done"`, `blockedFromStatus = null`, `completedAt = nowIso`, and appends an immutable `field_changed` (`field: "status", oldValue: "In Review", newValue: "Done"`) document to `taskEvents`.
4. `TaskDetailsPage` refreshes the task + append-only timeline and invokes `MainLayout`'s `refreshAlertCount()`, while subsequent visits to `ProjectDetailsPage` (`completionPercentage`) and `DashboardPage` (`Completed This Week` & 8-week completions chart) immediately reflect the new completion event.

## What we decided *not* to build, and why

- **No Redux or external state library:** React Context (`AuthProvider`) for session identity paired with local async state per page keeps data flow explicit, lightweight, and directly compatible with server-paginated REST responses on Day 2.
- **No fake client-side JWTs or silent mock fallback:** Mock mode uses a separate `taskflow_mock_session` key and explicit UI badges (`Demo Mode (Mock Data)`) so mock demo state can never be confused with real backend authentication or mask a broken API connection on Day 2.
- **No permanent project deletion:** `README.md` specifies creating, editing, archiving, and restoring projects without destroying data; archive/restore fulfills lifecycle deactivation safely without risking irreversible task history loss.
- **No mutable project keys after creation:** `project.key` is locked once created so task identifiers (`FINX-1`, `FINX-2`) remain stable across comments, audit events, and exports.
- **No optional stretch features (drag-and-drop Kanban, @-mentions, time tracking, custom fields, email digests):** Deliberately omitted to ensure all 10 compulsory assignment goals are built, tested, and documented thoroughly within the 12-hour budget.
