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
   - **Service Layer (`src/services/{auth,user,project,task,alert,dashboard}Service.js`) & Analytics Utilities (`src/utils/{dateUtils,dashboardAnalytics,userUtils}.js`):** Every page and layout component talks **exclusively** to async service methods—never directly to mock arrays or Axios. `dashboardService.getDashboardAnalytics(user)` returns a structured payload (`{ meta, kpis, statusBreakdown, assigneeWorkload, weeklyCompletions }`) matching the planned Day 2 `GET /api/dashboard` endpoint, using UTC Monday `00:00:00.000Z` – Sunday `23:59:59.999Z` calendar weeks and counting immutable task completion events (`field === "status" && newValue === "Done"`). Each service checks `APP_CONFIG.useMockApi` (`VITE_USE_MOCK_API`):
     - **Day 1 (`VITE_USE_MOCK_API=true` — currently active):** Reads and mutates a shared versioned datastore in `src/mocks/mockStore.js` (`localStorage["taskflow_mock_db_v1"]` initialized from `src/mocks/mockData.js`, with an in-memory fallback for Node.js regression tests in `frontend/tests/*.test.js`). Multi-entity operations—such as removing a project member, cascading task unassignments across that project's tasks, and appending immutable `unassigned` `taskEvents`—run atomically via `mockStore.transact()`. **Important:** Client-side mock authentication and mock RBAC assertions are strictly for Day 1 demonstration and testing, *not* a security boundary.
     - **Day 2 (`VITE_USE_MOCK_API=false` — scheduled next):** Sends HTTP JSON requests through `src/services/apiClient.js` (Axios with `Authorization: Bearer <token>` interceptor) to the Express REST API. When real API mode is selected, services never silently fall back to mock authentication or mock data if the backend is unavailable.
2. **Express REST API (`backend/` — scheduled for Day 2):**
   - Node.js + Express.js server enforcing JWT authentication (`bcrypt` password hashes), server-side role-based access control (`manager` vs `member`), strict task lifecycle transitions, blocker checks, server-side search/filter/sort/pagination, partial-success bulk mutations, and append-only audit/comment persistence.
3. **Database (MongoDB Atlas via Mongoose — scheduled for Day 2):**
   - Stores `users`, `projects`, `tasks`, and immutable `taskEvents` documents using 24-character hex `ObjectId` keys (already matched 1-to-1 in `frontend/src/mocks/mockData.js`).

## Where each piece runs

- **Local development (current Day 1 state):** Vite 8 dev server runs locally at `http://localhost:5173` in the user's browser with `VITE_USE_MOCK_API=true`.
- **Target production deployment (Day 3):**
  - **Frontend SPA:** Hosted as a static Vite build on **Vercel**.
  - **Backend API:** Hosted as a Node.js web service on **Render** (`VITE_API_BASE_URL` pointing to Render's HTTPS URL).
  - **Database:** Hosted on **MongoDB Atlas** (free M0 cluster), credentials injected solely via Render environment variables.

## Representative end-to-end request path

**Current Phase 2 implemented path — Authenticated workspace load & role-scoped overdue alert badge:**
1. User submits credentials on `/login` (`LoginPage.jsx`) -> calls `useAuth().login({ email, password })` -> delegates to `authService.login()`.
2. In Day 1 mock mode, `authService.login()` validates against demo-only fixtures, writes an explicit `{ mode: "mock-demo", userId }` marker to `localStorage["taskflow_mock_session"]` (never a fake JWT), and updates `AuthProvider` state. *(In Day 2 real API mode, `POST /api/auth/login` verifies the bcrypt hash on Express, returns a signed JWT stored under `taskflow_token`, and returns the sanitized user DTO.)*
3. React Router redirects to `/dashboard`, passing through `ProtectedRoute` into `MainLayout`.
4. `MainLayout` invokes `alertService.getOverdueAlerts(user)`:
   - Calls `taskService.getVisibleActiveTasks(user)`, which excludes archived projects (`isArchived: true`) and, for `member` users, excludes projects where `user._id` is not in `project.members`.
   - Filters to unfinished tasks (`status !== "Done"`) whose `dueDate` is earlier than the current timestamp, checks whether the current user has dismissed an alert on an assigned task, and returns `{ alerts, activeCount, totalOverdueCount }`.
5. `Sidebar` renders the live `activeCount` badge next to **Alerts** (`4` for Manager Demo Aarav Mehta; `2` for Member Demo Priya Nair) and conditionally renders **Archived Projects** only when `user.role === "manager"`.

## What we decided *not* to build, and why

- **No Redux or external state library:** React Context (`AuthProvider`) for session identity paired with local async state per page keeps data flow explicit, lightweight, and directly compatible with server-paginated REST responses on Day 2.
- **No fake client-side JWTs or silent mock fallback:** Mock mode uses a separate `taskflow_mock_session` key and explicit UI badges (`Demo Mode (Mock Data)`) so mock demo state can never be confused with real backend authentication or mask a broken API connection on Day 2.
- **No permanent project deletion:** `README.md` specifies creating, editing, archiving, and restoring projects without destroying data; archive/restore fulfills lifecycle deactivation safely without risking irreversible task history loss.
- **No mutable project keys after creation:** `project.key` is locked once created so task identifiers (`FINX-1`, `FINX-2`) remain stable across comments, audit events, and exports.
- **No optional stretch features (drag-and-drop Kanban, @-mentions, time tracking, custom fields, email digests):** Deliberately omitted to ensure all 10 compulsory assignment goals are built, tested, and documented thoroughly within the 12-hour budget.
