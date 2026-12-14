# AI prompts

I used AI to plan, build, debug and verify TaskFlow. The entries follow the order of the original requests and keep the recorded outcomes and corrections. Entries 1–13 come from the user messages in the Antigravity conversation for the main TaskFlow project. Long prompts are collapsed for reading. The earlier summaries remain in the [pre-audit record](https://github.com/Vaibhav16-cmd/TaskFlow/blob/2e238a5/docs/ai-prompts.md).

Later entries retain the available original requests. Where an entry marks a redaction, it covers a local path. The Phase 16C follow-up is summarized without its network address.

## 1. Initial workspace inspection and Day 1 frontend architecture planning

I wanted to understand the brief, review the starting files and agree on a frontend plan before coding.

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Interview Take-Home Assessment

Act as my full-stack development assistant. I am developing TaskFlow, a project and task management application for a company interview assessment. My submission deadline is Saturday, 12 December 2026.

## 1. Understand the existing project

Read the following files completely before making any changes:

- README.md
- SUBMISSION.md
- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md
- .gitignore

The original README.md contains the official assignment requirements. Treat it as the primary source of requirements.

## 2. Final technology stack

Frontend:
- React.js
- Vite
- JavaScript (JSX)
- Tailwind CSS
- React Router DOM
- Axios
- Lucide React
- Recharts

Backend:
- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- JWT authentication
- bcrypt

Deployment:
- Vercel — frontend
- Render — backend
- MongoDB Atlas — database
- GitHub — version control

Do not use PostgreSQL, Prisma, TypeScript or Next.js.

## 3. Development schedule

Day 1: Complete frontend development using mock data and API-ready components.

Day 2: Backend development and frontend-backend integration.

Day 3: Testing, deployment, documentation and final submission.

Currently, we are working only on Day 1.

## 4. Application design

Application name: TaskFlow

Tagline: Plan. Collaborate. Deliver.

Create a professional, modern SaaS-style project management application suitable for a technical interview demonstration.

Design system:
- Dark navy sidebar: #111827
- Primary indigo: #4F46E5
- Main background: #F8FAFC
- Card background: #FFFFFF
- Success: #16A34A
- Warning: #F59E0B
- Danger: #DC2626
- Typography: Inter
- Responsive desktop, tablet and mobile layouts
- Consistent spacing, icons, buttons, forms and status badges

Avoid excessive gradients, animations and unnecessary visual effects.

## 5. Required frontend pages

1. Login
2. Dashboard
3. Projects
4. Project Details
5. All Tasks
6. My Tasks
7. Task Details
8. Overdue Alerts
9. Archived Projects

Include appropriate forms, modals, filters, pagination, charts, comments, activity history and role-based interface controls according to the original assignment.

## 6. Development guidelines

- Use a modular and reusable component architecture.
- Keep the frontend inside the frontend/ directory.
- Use centralized mock data and a separate service layer so that real REST APIs can replace mock services later.
- Clearly distinguish mock authentication and mock data from real backend functionality.
- Follow all ten compulsory assignment requirements.
- Do not prioritize optional features over compulsory features.
- Keep the code simple, readable and suitable for interview explanations.
- Preserve the original assignment brief and documentation templates.
- Do not expose secrets or credentials.
- Work on one approved development phase at a time.
- Do not automatically commit or push changes to GitHub.
- Record genuine AI prompts, decisions and corrections during development.
- Never fabricate test results, development history or completed functionality.

## 7. Current task — Planning only

For now, inspect the existing workspace and provide:

1. Your understanding of the assignment.
2. A summary of all ten compulsory requirements.
3. Proposed frontend architecture and folder structure.
4. Required npm dependencies.
5. A phase-wise frontend implementation plan.
6. Proposed routes and reusable components.
7. Mock data structure compatible with a future MongoDB backend.
8. Any ambiguities, risks or concerns.

Do not create, modify or delete any files yet.

Do not install dependencies or implement the application yet.

Wait for my approval before beginning Phase 1.
````

</details>

### What I got

A structured architecture and 7-phase Day 1 plan isolating mock data behind `src/services/*Service.js`, MongoDB `ObjectId`-compatible seed schemas (`users`, `projects`, `tasks`, `taskEvents`), routes for all 9 pages, and a list of open edge-case questions around backward status moves, archived projects, alert dismissal tracking, and completion timestamps.

### What I corrected

Reviewed the draft plan and corrected four important design details before authorizing code generation:
1. **Task lifecycle:** The draft suggested optionally allowing `In Review → In Progress` (rework) and `In Progress → Backlog`. Corrected this to the strict lifecycle required by `README.md` (`Backlog → In Progress`, `In Progress → In Review | Blocked`, `In Review → Done | Blocked`, `Blocked → exact previous status`, `Done → In Progress` reopen; reject everything else).
2. **Alert dismissal reset:** The draft proposed matching `forDueDate` snapshots on `alertDismissals` to detect due-date changes. Corrected this to explicitly clear alert dismissals whenever `dueDate` actually changes, because changing a date and changing it back to the original date would falsely restore a stale dismissal under snapshot matching.
3. **8-week completion chart:** The draft proposed powering the 8-week completions chart from `task.completedAt` (cleared on reopen). Corrected this to count immutable task completion events so reopening a task does not erase past completion history.
4. **Tailwind version consistency & Day 1 mock scope:** Explicitly pinned Tailwind CSS v4 with `@tailwindcss/vite` (no mixed v3 config instructions) and instructed keeping the Day 1 mock layer lightweight rather than over-engineering a duplicate backend before Day 2 Express development.

---

## 2. Phase 1 — Frontend initialization (Vite + React JSX + Tailwind CSS v4)

I reviewed the proposed architecture with ChatGPT and asked for the initial frontend shell.

<details>
<summary>Read original prompt</summary>

````text
I have reviewed your proposed architecture and frontend development plan with ChatGPT. The overall architecture is approved with the following decisions and corrections.

## Final business rules

1. Use the following strict task lifecycle:
   - Backlog → In Progress
   - In Progress → In Review or Blocked
   - In Review → Done or Blocked
   - Blocked → exact previous status
   - Done → In Progress (reopen)
   - Reject all other transitions.
   - Reject completion when any blocking task is unfinished.

2. Archived projects and their tasks must be excluded from default Dashboard, All Tasks, My Tasks and Overdue Alerts views. Archived project details remain accessible to authorized users in read-only mode until restored.

3. Bulk assignee operations may support Add, Remove and Replace. Validate every task independently and report partial success with rejection reasons.

4. Managers can see all overdue tasks across active projects. Members can see overdue tasks in projects they belong to. Users may dismiss alerts only for tasks assigned to themselves.

5. Clear associated alert dismissals whenever a task's due date actually changes. Do not rely exclusively on matching the previous due date, because changing a date and then changing it back must not restore an old dismissal.

6. Use immutable task completion events for historical completion analytics. Clearing completedAt when reopening a task must not erase its previous completion from the eight-week chart. Document that the chart counts completion events.

7. Update documentation incrementally after each phase. Record only actual implementation progress, actual prompts, genuine decisions and verified test results.

8. Keep the mock service layer isolated from React components. Avoid building an unnecessarily complex duplicate backend during Day 1. Real authorization and business-rule enforcement will be implemented on the Express backend on Day 2.

## Approved technology choices

- React with Vite and JavaScript JSX
- Tailwind CSS v4 with @tailwindcss/vite
- React Router DOM
- Axios
- Lucide React
- Recharts
- MongoDB Atlas and Mongoose for Day 2

Use Tailwind v4 configuration consistently. Do not mix Tailwind v3 configuration instructions with v4.

My installed environment is Windows PowerShell, Node.js v24.12.0, npm 11.6.2 and Git 2.52.0.

## Begin Phase 1 only — Frontend initialization

You are now authorized to implement the following:

1. Verify the current workspace and Git status.
2. Scaffold a React JavaScript application using Vite inside the existing TaskFlow/frontend directory.
3. Install the required frontend dependencies:
   - react-router-dom
   - axios
   - lucide-react
   - recharts
   - tailwindcss
   - @tailwindcss/vite
4. Configure the Vite Tailwind CSS plugin.
5. Configure the global CSS and design tokens:
   - Sidebar: #111827
   - Primary: #4F46E5
   - Background: #F8FAFC
   - Card: #FFFFFF
   - Success: #16A34A
   - Warning: #F59E0B
   - Danger: #DC2626
   - Font: Inter with a system-font fallback
6. Remove unnecessary Vite starter assets and demo content.
7. Create a minimal TaskFlow welcome screen with the application name, tagline and a styled button to verify React, Tailwind and Lucide icons.
8. Create the initial modular frontend directory structure where needed. Avoid generating unnecessary empty files.
9. Create frontend/.env.example with VITE_API_BASE_URL and VITE_USE_MOCK_API=true. Do not include secrets.
10. Verify that .gitignore excludes node_modules, dist and real environment files while allowing .env.example.
11. Run npm run lint and npm run build. Fix any errors.
12. Start the development server and report its local URL.
13. Update the relevant documentation with actual Phase 1 progress and this AI prompt, preserving the existing templates and previous entries.

## Restrictions

- Do not create a second TaskFlow repository.
- Do not modify the original assignment README.md.
- Do not implement backend functionality.
- Do not implement all nine frontend pages yet.
- Do not generate the complete mock backend yet.
- Do not automatically commit or push changes to GitHub.
- Do not fabricate test results or claim unfinished features are complete.
- Request review before terminal commands or significant changes.

## Required completion report

After completing Phase 1, provide:

- Commands executed
- Files created and modified
- Installed dependency versions
- Updated folder structure
- Lint and build results
- Development server URL
- Errors encountered and their actual resolutions
- Explanation of important configuration files
- Recommended Git commit message

Stop after Phase 1 and wait for my approval before implementing Phase 2.
````

</details>

### What I got

- Vite `8.4.2` + React `19.3.1` scaffolded in `frontend/` using `create-vite` (`--template react --no-interactive`).
- Tailwind CSS `4.3.5` configured purely with `@tailwindcss/vite` in `frontend/vite.config.js` and `@import "tailwindcss";` + `@theme` tokens in `frontend/src/index.css`.
- Removed starter demo assets (`App.css`, `src/assets/*`, `public/icons.svg`) and replaced them with a minimal TaskFlow welcome screen (`src/App.jsx`), reusable `Button.jsx`, `appConfig.js`, Axios `apiClient.js`, and `frontend/.env.example`.
- Passed `npm run lint` (`oxlint`, 0 warnings/0 errors) and `npm run build` (`vite build`), and launched the dev server on `http://localhost:5173/`.

### What I corrected

- Verified root `.gitignore` only matched `.env`, `.env.local`, and `.env.*.local`, which could allow files like `.env.production` or `.env.development` to be tracked. Updated both `.gitignore` and `frontend/.gitignore` to `.env`, `.env.*`, and `!.env.example`, then verified exclusion/inclusion behavior with `git check-ignore -v`.


---

## 3. Day 1, Phase 2 — Application foundation (Routing, Mock Fixtures, Auth, Layout & Reusable Components)

I asked for routing, demo sign-in and a role-aware layout to support the core screens.

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Day 1, Phase 2: Application Foundation

Phase 1 has been completed and the TaskFlow welcome screen is running successfully. Continue working inside the existing TaskFlow repository.

Preserve the installed dependencies, Tailwind CSS v4 configuration, design tokens, reusable Button component, appConfig.js and apiClient.js.

Implement Phase 2 only.

## 1. Application routing

Use React Router DOM to configure the following routes:

- /login
- /dashboard
- /projects
- /projects/:projectId
- /tasks
- /tasks/:taskId
- /my-tasks
- /alerts
- /archived-projects

Redirect the root route to the dashboard for authenticated users and to login for unauthenticated users.

Implement ProtectedRoute, role-aware routing and a NotFound page.

Create simple placeholder pages for features scheduled for later phases. Do not implement complete dashboard analytics or task CRUD yet.

## 2. Centralized mock data

Create realistic and consistent mock fixtures inside frontend/src/mocks/.

Include:
- Users with manager and member roles.
- At least two manager/member demo login accounts.
- Active and archived projects.
- Project memberships.
- Tasks covering all five statuses.
- Multiple task assignees.
- Task dependencies.
- Overdue and upcoming due dates.
- Task activity and comment examples.
- Alert dismissal examples.

Use MongoDB-compatible string identifiers and ISO date strings. Ensure all references point to valid records.

Use relative dates where appropriate so overdue and upcoming demo tasks remain useful when the application is opened later.

Do not put mock datasets directly inside page components.

## 3. Authentication foundation

Implement AuthContext and authService.js.

Support:
- Email and password login.
- Mock credential validation.
- Manager and member demo accounts.
- Login loading state and validation errors.
- Session persistence after refresh.
- Logout.
- Protected routes.
- Role-aware navigation.

Mock authentication is for frontend demonstration only and is not a security boundary.

Clearly label demo mode. Do not store real passwords or generate fake JWTs that appear to be real backend tokens.

Use APP_CONFIG.useMockApi to select the appropriate service implementation. Keep mock and future real API behavior separated.

When real API mode is selected, do not silently fall back to mock authentication if the backend is unavailable.

## 4. Login page

Build a professional responsive login page.

Desktop layout:
- Dark navy branding panel on the left.
- White login form on the right.
- TaskFlow logo and tagline.
- Email and password inputs.
- Show/hide password control.
- Sign-in button.
- Validation and error messages.
- Clearly labelled manager and member demo login shortcuts.

Mobile layout:
- Single-column responsive login form.
- No horizontal overflow.

Use the existing Tailwind design tokens and reusable components.

## 5. Application layout

Create:
- MainLayout.jsx
- Sidebar.jsx
- Navbar.jsx

Use a dark navy sidebar and a light main content area.

Sidebar navigation:
- Dashboard
- Projects
- All Tasks
- My Tasks
- Alerts
- Archived Projects, visible to managers only
- Logout

Include:
- Active route highlighting.
- Current user name and role.
- Responsive mobile navigation drawer.
- TaskFlow logo.
- Overdue alert count derived from mock data, not a hardcoded number.
- Breadcrumb or page title in the navbar.

Apply the previously approved archived-project and overdue-alert visibility rules.

Members must not see projects they do not belong to. Mock services should simulate this filtering, but document that real enforcement will be implemented on the backend.

## 6. Reusable components

Create only components needed for this phase, such as:
- Input
- LoadingSpinner
- StatusBadge
- PriorityBadge
- EmptyState
- PageHeader
- ProtectedRoute

Use semantic HTML, accessible labels, visible focus states and consistent styling.

## 7. Service layer

Create clear service interfaces for authentication, projects, tasks and alerts.

Implement only the mock read operations needed by Phase 2. Avoid building a complete duplicate backend.

Use asynchronous service methods and keep data access outside UI components.

Do not implement unnecessary dependencies or introduce Redux.

## 8. Testing

Run:
- npm --prefix frontend run lint
- npm --prefix frontend run build

Verify in the browser:
1. Manager demo login.
2. Member demo login.
3. Invalid credentials display an error.
4. Session persists after refresh.
5. Logout works.
6. Unauthenticated access redirects to login.
7. Member cannot access manager-only routes.
8. Sidebar navigation works.
9. Unknown routes display NotFound.
10. Mobile navigation works without horizontal overflow.
11. Manager and member alert counts reflect visible mock data.

Report only tests actually performed. Identify any untested cases.

## 9. Documentation

Update the relevant sections of:
- docs/architecture.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Preserve existing entries and original assignment files.

Record this actual prompt, actual implementation decisions, errors, corrections and elapsed time.

Do not claim mock authentication is production authentication.

## 10. Restrictions

- Do not implement the Express backend or MongoDB connection yet.
- Do not implement all remaining frontend features.
- Do not modify the original assignment README.md.
- Do not automatically commit or push.
- Do not expose secrets.
- Do not fabricate test results.
- Request review for terminal commands and significant changes.

## Completion report

Provide:
- Files created and modified.
- Updated folder structure.
- Demo credentials for both roles.
- Explanation of authentication and routing flow.
- Mock service architecture.
- Browser testing results.
- Lint and build results.
- Errors and actual corrections.
- Recommended Git commit message.

Stop after Phase 2 and wait for my approval before implementing Phase 3 — Dashboard.
````

</details>

### What I got

- Centralized mock fixtures in `frontend/src/mocks/mockData.js` (5 users, demo-only credential map, 3 active + 1 archived project, 12 tasks across all 5 statuses, 8 immutable timeline/comment events) and lifecycle constants in `frontend/src/constants/taskConstants.js`.
- Async service layer (`authService.js`, `projectService.js`, `taskService.js`, `alertService.js`) enforcing archived-project exclusion, member project-membership scoping, and live overdue alert badge derivation (`4` for Manager Demo Aarav Mehta; `2` for Member Demo Priya Nair).
- `AuthProvider` (`AuthContext.jsx`) + `useAuth` (`useAuth.js`), `ProtectedRoute` with `allowedRoles` gating on `/archived-projects`, responsive split-panel `LoginPage`, dark-navy `Sidebar` + mobile drawer, `Navbar` breadcrumbs + Demo Mode pill, placeholder pages for Phases 3–7, and `NotFoundPage`.
- Verified `npm --prefix frontend run lint`, `npm --prefix frontend run build`, and live browser checks across all 11 login, session-refresh, logout, RBAC, routing, alert-badge, and `375x812` mobile drawer test scenarios.

### What I corrected

Running `npm --prefix frontend run lint` (`oxlint`) surfaced two real React warnings in the initial Phase 2 draft:
1. **`react(set-state-in-effect)` in `MainLayout.jsx`:** `useEffect` called a helper (`refreshAlertCount`) that synchronously invoked `setOverdueAlertCount(0)` when `!user`, risking cascading renders. Refactored the effect to run only the async `alertService.getOverdueAlerts(user)` call when `user` is present (with an `isMounted` cleanup flag) and derived `const displayedAlertCount = user ? overdueAlertCount : 0` during render.
2. **`react(only-export-components)` in `AuthContext.jsx`:** Exporting both `<AuthProvider>` and the `useAuth()` hook from the same `.jsx` file broke Vite Fast Refresh boundaries. Extracted `AuthContext` and `useAuth()` into `frontend/src/context/useAuth.js` so `AuthContext.jsx` exports only the `AuthProvider` component. Re-ran `oxlint` and confirmed `0 warnings and 0 errors` across all 34 files.


---

## 4. Day 1, Phase 3 — Dashboard Analytics (KPIs, Recharts Visualizations & UTC Week Utilities)

I asked for the dashboard after reviewing and committing the application shell.

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Day 1, Phase 3: Dashboard Analytics

Phase 2 has been reviewed and committed. Proceed with Phase 3 only.

## Objective

Replace the DashboardPage placeholder with a professional, responsive, functional analytics dashboard satisfying the dashboard requirements in the original README.md assessment.

## 1. Preserve Existing Implementation

- Read README.md and the existing documentation before implementation.
- Inspect the current mock fixtures, task constants, services, authentication context, and layout components.
- Preserve all working Phase 1 and Phase 2 functionality.
- Continue using React, Vite, Tailwind CSS v4, Lucide React, Recharts, and the existing MongoDB-compatible mock data.
- Maintain the existing TaskFlow design tokens, typography, colors, sidebar, and navbar.
- Do not initialize the backend yet.
- Do not install unnecessary dependencies.

## 2. Dashboard KPI Cards

Implement four required KPI cards:

- Open Tasks
- Overdue Tasks
- Due This Week
- Completed This Week

Calculate all values dynamically from the data available to the authenticated user.

Open tasks include all statuses except Done.

Overdue tasks are unfinished tasks whose due dates have passed. Tasks without a due date are not overdue.

Overdue task counts must remain independent of personal alert dismissals.

Due This Week should count unfinished tasks with due dates within the current calendar week.

Completed This Week should use actual completion events from the task activity history.

Use consistent date boundaries. Document the chosen timezone and Monday-to-Sunday calendar week convention.

## 3. Task Status Breakdown

Create a responsive Recharts donut chart displaying:

- Backlog
- In Progress
- In Review
- Blocked
- Done

Include counts, a legend, tooltips, and total visible tasks.

Use existing status colors and constants.

## 4. Assignee Workload Breakdown

Create a responsive horizontal bar chart showing the number of open tasks assigned to each user across visible active projects.

Support multiple assignees correctly.

A task assigned to two users contributes once to each user's workload.

Include an Unassigned category where appropriate.

## 5. Eight-Week Completion Chart

Implement a line or bar chart displaying completion activity across the last eight calendar weeks, including the current week.

Use task completion events rather than updatedAt as the source.

Include weeks with zero completions.

Document how repeated completion events after reopening are counted.

Inspect existing mock task events first. If necessary, extend the fixtures with realistic historical completion events while preserving consistency with task status and activity history.

Do not hardcode chart values inside React components.

## 6. Dashboard Service Architecture

Create a dedicated dashboardService.js.

The DashboardPage must consume dashboardService rather than directly importing mockData.js.

Keep mock and future real API implementations separate.

Define a consistent dashboard response structure suitable for a future GET /api/dashboard endpoint.

Extract reusable analytics and date utilities where appropriate.

## 7. Role-Based Data Visibility

Manager:

- Dashboard includes all active projects and their tasks.

Member:

- Dashboard includes only active projects the member belongs to.
- No analytics may include unauthorized project data.

Archived projects must be excluded from default dashboard calculations.

## 8. UI Requirements

- Professional enterprise dashboard appearance.
- Four responsive KPI cards.
- Status breakdown donut chart.
- Assignee workload bar chart.
- Eight-week completion chart.
- Loading, error, and empty states.
- Accessible chart labels and readable legends.
- Responsive desktop, tablet, and mobile layouts.
- Retain the Demo Mode indicator.
- Avoid horizontal overflow.

## 9. Testing

Run and verify:

1. Manager dashboard calculations.
2. Member dashboard calculations.
3. Archived project exclusion.
4. Overdue calculations independent of alert dismissals.
5. Completed tasks excluded from open and overdue counts.
6. Tasks without due dates handled correctly.
7. Calendar week boundary calculations.
8. Multiple-assignee workload calculations.
9. Eight-week chart with zero-completion weeks.
10. Empty dashboard data handling.
11. Responsive layout at desktop and mobile widths.
12. Existing login, logout, and protected routes still work.

Run npm --prefix frontend run lint and npm --prefix frontend run build.

Report actual results, including failures and untested cases.

## 10. Documentation

Update docs/architecture.md, docs/plan.md, docs/decisions.md, and docs/ai-prompts.md with actual Phase 3 implementation details.

Record the actual prompt and any genuine mistakes or corrections. Do not fabricate decisions, reversals, tests, or time spent.

Preserve the original assignment README.md.

## 11. Completion Report

Provide:

- Files created and modified.
- Dashboard architecture.
- KPI formulas and calculation rules.
- Actual Manager and Member dashboard values.
- Chart implementation explanation.
- Testing results.
- Lint and build results.
- Actual errors and corrections.
- Remaining limitations.
- Recommended Git commit message.

Do not commit or push automatically.

Stop after completing Phase 3 and wait for my review before proceeding to Phase 4.
````

</details>

### What I got

- Added `TASK_STATUS_COLORS` in `taskConstants.js`, UTC Monday-to-Sunday calendar-week helpers in `src/utils/dateUtils.js`, pure aggregation logic in `src/utils/dashboardAnalytics.js`, and `src/services/dashboardService.js`.
- Extended `src/mocks/mockData.js` with week-anchored completion events spanning the 8-week window (including prior completions on reopened tasks `FINX-4` and `HLTH-2`, current-week completions `FINX-6` and `RETL-3`, an archived-project completion `LEGC-1` excluded from active metrics, an unassigned/no-due-date open task `HLTH-4`, and a zero-project member `newmember@taskflow.demo` for real browser empty-state verification).
- Built `KpiCard.jsx`, `StatusBreakdownChart.jsx`, `AssigneeWorkloadChart.jsx`, `WeeklyCompletionsChart.jsx`, and updated `DashboardPage.jsx` with loading, error/retry, and empty-workspace states.
- Passed `oxlint` (0 warnings, 0 errors across 41 files), `vite build`, Node boundary/formula assertions, and live browser QA at `1280x800` and `375x812`.

### What I corrected

- **Scratch Node verification import path:** Our first run of the standalone Node assertion script (`scratch/verify-dashboard-analytics.mjs`) threw `ERR_MODULE_NOT_FOUND` due to an extra `../` in a relative path traversal from the scratch folder and importing `dashboardService.js` (which transitively imports Vite's `import.meta.env` via `appConfig.js`). Switched the scratch verification runner to explicit `file:///` imports targeting `mockData.js`, `dateUtils.js`, and `dashboardAnalytics.js`, confirming all 12 analytical and week-boundary assertions pass in Node while verifying `dashboardService.js` live in the Vite browser runtime.
- **Bundle chunk notice:** `vite build` succeeded cleanly (`exit code 0`) while printing an informational notice that including `recharts` pushed the single client JS chunk above `500 kB` (`835.56 kB` minified / `248.90 kB` gzipped), noted as a candidate for route-level `React.lazy` code-splitting during final optimization.


---

## 5. Day 1, Phase 4 — Project Management, Membership Controls, Cascade Unassignment & Archive/Restore

I asked for project management, membership, archive and restore before connecting the task workflows.

<details>
<summary>Read original prompt</summary>

````text
# Phase 4 — Project Management and Membership Controls

Continue developing the existing TaskFlow project. Phase 3 dashboard implementation has been reviewed and approved.

Before making changes, inspect the original README.md, SUBMISSION.md, all documentation files, current Git history, existing services, mock data, authentication context, routes, layouts, and dashboard analytics.

Preserve all working Phase 1–3 functionality and the existing professional UI design.

## 1. Shared Stateful Mock Storage

Replace static mock-only project reads with a centralized mutable mock data store.

- Initialize the store from existing mock fixtures.
- Preserve existing users, projects, tasks, task events, assignments, dependencies, and alert dismissals.
- Support persistence across page refreshes using localStorage in demo mode.
- Use a versioned storage key.
- Avoid direct mock fixture imports inside page components.
- Ensure all relevant services and dashboard analytics consume the same current data.
- Ensure project changes are reflected in dashboard analytics.
- Maintain clear separation between mock and future real API modes.
- Never silently fall back to mock data when real API mode fails.

## 2. Projects Page

Implement a complete responsive Projects page containing:

- Project name.
- Unique short project key.
- Project description.
- Project owner.
- Project members and member count.
- Total task count.
- Completed task count.
- Project completion percentage.
- Project status.
- Search by project name or key.
- Loading, error, and empty states.
- Manager-only Create Project button.

Managers can see all active projects.

Members can only see projects they belong to.

Archived projects must be excluded from the default active project list.

## 3. Create Project

Implement a manager-only project creation form.

Fields:

- Project name.
- Unique short project key.
- Description.
- Owner.
- Initial project members.

Validate required fields, duplicate keys, invalid users, and whitespace-only input.

Normalize project keys consistently.

Ensure the project owner is included in project membership.

Display meaningful validation messages and success feedback.

## 4. Edit Project

Allow managers to edit project details.

Preserve project identity, existing tasks, assignments, dependencies, and activity history.

Choose and document a consistent policy for whether project keys can be edited.

Members must not have access to project editing controls or mutation operations.

## 5. Project Details Page

Implement a responsive project details page containing:

- Project header.
- Project key and description.
- Owner information.
- Project progress.
- Project member list.
- Existing project task list.
- Manager-only edit, membership, and archive controls.
- Clear archived status when applicable.

Prepare the task list for Phase 5 without implementing unrelated task functionality prematurely.

Prevent members from accessing projects outside their membership, including through manually entered URLs.

## 6. Project Membership Management

Implement manager-only membership management.

Allow managers to:

- View current project members.
- Add existing users.
- Remove project members.
- Search available users.
- Prevent duplicate membership.

Prevent removal of the current project owner unless ownership is transferred through a valid operation.

When a member is removed from a project:

- Remove that user's assignments from every task belonging to that project.
- Preserve all other task assignees.
- Preserve tasks and dependencies.
- Record the corresponding unassignment activity events using the existing event model.
- Update My Tasks, dashboard analytics, and relevant alerts.
- Remove the former member's access to that project.

Perform the related mock changes as one consistent operation.

## 7. Archive and Restore Projects

Implement manager-only archive and restore functionality.

Archiving must:

- Preserve project data.
- Preserve tasks, memberships, dependencies, and activity history.
- Exclude the project from default active project lists.
- Exclude the project from dashboard analytics and default active task views.
- Exclude archived-project alerts from active alert counts.

Implement an Archived Projects view with Restore functionality.

Restoring must make the project and its preserved data available again.

Use confirmation dialogs for archive operations.

Do not implement permanent project deletion unless explicitly required by the original assignment.

## 8. Service Layer and Future API Integration

Extend the existing projectService and other relevant services without breaking their current contracts unnecessarily.

Define and document future API contracts for:

- Listing projects.
- Getting project details.
- Creating projects.
- Updating projects.
- Adding members.
- Removing members.
- Archiving projects.
- Restoring projects.

Follow existing API conventions.

Mock service methods must enforce manager/member permissions independently of UI visibility.

Clearly document that client-side mock permissions are not a security boundary and that real server-side authorization will be implemented during backend development.

## 9. UI Requirements

Maintain the existing TaskFlow design system:

- Indigo primary color.
- Professional typography.
- Consistent spacing.
- Responsive project cards.
- Accessible forms.
- Status badges.
- Confirmation dialogs.
- Toast notifications.
- Clear empty and error states.

Avoid unnecessary animations and dependencies.

## 10. Verification

Run programmatic assertions and live browser QA for:

1. Manager viewing all active projects.
2. Member viewing only their projects.
3. Unauthorized direct project URL access.
4. Manager creating a project.
5. Duplicate project key rejection.
6. Invalid project form rejection.
7. Manager editing project details.
8. Adding project members.
9. Duplicate membership rejection.
10. Removing project members.
11. Automatic task unassignment on membership removal.
12. Preservation of other assignees.
13. Unassignment activity event creation.
14. Project owner protection.
15. Manager archiving a project.
16. Archived project exclusion from dashboard and default views.
17. Restoring a project with its data intact.
18. Member mutation attempts rejected by mock services.
19. Data persistence after browser refresh.
20. Dashboard refresh button and updated analytics after mutations.
21. Empty project states.
22. Desktop and mobile responsiveness.
23. Existing login, logout, and protected routes.
24. Existing Phase 3 analytics regression tests.

Use isolated test data where appropriate and restore the original demo state after testing.

Run npm lint and production build.

Keep reusable regression tests in the repository using portable relative paths rather than machine-specific absolute file URLs.

## 11. Documentation

Update the relevant documentation files:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Document actual implementation decisions, trade-offs, test results, errors, corrections, limitations, and time spent.

Record this actual prompt in the AI prompt history.

Do not fabricate errors, time records, decisions, or test results.

Preserve the original assignment requirements in README.md.

## 12. Scope Restrictions

- Do not start backend implementation yet.
- Do not implement full Phase 5 task management yet.
- Do not add unnecessary stretch features.
- Do not commit or push automatically.
- Do not remove existing working functionality.
- Do not claim production-grade authorization from mock frontend checks.

## 13. Final Completion Report

After implementation, provide:

1. Files created and modified.
2. Shared mock storage architecture.
3. Project management functionality.
4. Membership management functionality.
5. Archive and restore behavior.
6. Permission enforcement.
7. Future API contracts.
8. Actual verification results.
9. Desktop and mobile browser QA.
10. Lint and build results.
11. Actual errors and corrections.
12. Remaining limitations.
13. Recommended Git commit message.

Stop after completing Phase 4 and wait for my approval before committing or starting Phase 5.
````

</details>

### What I got

- Built `frontend/src/mocks/mockStore.js` (`taskflow_mock_db_v1`) with `getState()`, atomic `transact()`, `resetToSeed()`, and Node.js in-memory storage fallback; updated `projectService.js`, `taskService.js`, `dashboardService.js`, `authService.js`, and new `userService.js` to consume the shared store.
- Built reusable `Modal.jsx`, `ConfirmDialog.jsx`, `AvatarGroup.jsx`, `ToastContext.jsx` + `useToast.js`, plus `ProjectCard.jsx`, `ProjectFormModal.jsx`, and `ProjectMembersModal.jsx`.
- Completed `ProjectsPage.jsx`, `ProjectDetailsPage.jsx`, and `ArchivedProjectsPage.jsx`, and added a demo-only `Reset Demo` button in `Navbar.jsx` so canonical seed fixtures can be restored in one click after browser persistence tests.
- Added portable `node:test` regression suites in `frontend/tests/dashboardAnalytics.test.js` and `frontend/tests/projectManagement.test.js` (`npm --prefix frontend test`: `12/12` passing), passed `oxlint` (`0 warnings, 0 errors`), passed `vite build`, and verified all desktop (`1280x800`) and mobile (`375x812`) flows in live browser QA.

### What I corrected

- **`oxlint` `react(only-export-components)` warning in `AvatarGroup.jsx`:** Initial Phase 4 draft exported both the `AvatarGroup` component and the `getUserInitials()` helper function from `src/components/common/AvatarGroup.jsx`, triggering `1 warning` on the first `npm --prefix frontend run lint` pass. Extracted `getUserInitials()` into `frontend/src/utils/userUtils.js` and updated imports in `AvatarGroup.jsx`, `ProjectMembersModal.jsx`, and `ProjectDetailsPage.jsx`, bringing `oxlint` back to `0 warnings and 0 errors` across all 54 files.


---

## 6. Day 1, Phase 5 — Task Management, Lifecycle, Dependencies, Assignments & Immutable Timeline

I asked for task management, strict status transitions, assignments, dependencies and append-only activity.

<details>
<summary>Read original prompt</summary>

````text
# Phase 5 — Complete Task Management, Lifecycle, Dependencies, Assignments and Immutable Activity Timeline

Continue developing the existing TaskFlow project. Phase 4 project management and membership controls have been reviewed and approved.

Before making changes, inspect the original README.md, SUBMISSION.md, all documentation files, recent Git history, existing frontend architecture, shared mockStore, taskService, projectService, dashboardService, alertService, authentication context, routes, constants, mock fixtures, and regression tests.

Preserve all working Phase 1–4 functionality and the existing professional TaskFlow design.

Use the existing technology stack and data conventions. Maintain compatibility with the planned Express + MongoDB Atlas backend.

## 1. Task Management Service

Extend the existing taskService to support:

- Create task.
- Get task by ID.
- Update task fields.
- Delete task.
- List tasks belonging to a project.
- List tasks assigned to the current user.
- Get legal status transitions.
- Transition task status.
- Assign and unassign users.
- Add and remove task dependencies.
- Retrieve immutable activity history.
- Add comments.

Use the existing shared stateful mockStore as the single source of truth.

Perform related mutations atomically using mockStore.transact().

Preserve the existing real API mode conventions and never silently fall back to mock mode.

## 2. Create Task

Implement a reusable Create Task modal or form.

Fields:

- Project.
- Task title.
- Task description.
- Priority: Low, Medium, High, Urgent.
- Optional due date.
- Multiple assignees.
- Multiple blocking tasks.

New tasks must start in Backlog.

Generate unique, stable task keys using the existing project key convention, such as FINX-7.

Never reuse previously issued task keys after deletion. Maintain a per-project sequence or another documented reliable mechanism.

Validate:

- Required fields.
- Whitespace-only title.
- Valid project.
- Active project.
- Valid priority.
- Valid optional due date.
- Existing assignees.
- Assignees belonging to the selected project.
- Existing dependencies belonging to the same project.
- Duplicate assignments and dependencies.
- Project access permissions.

Allow authorized managers and project members to create tasks in accessible active projects.

Record an immutable task creation event and relevant initial assignment/dependency events consistently.

## 3. Edit Task

Allow authorized users to update:

- Title.
- Description.
- Priority.
- Due date.
- Assignees.
- Blocking dependencies.

Preserve task identity, project identity, task key, creation timestamp, and existing activity history.

Do not allow moving a task to another project unless explicitly required by the original assignment.

Do not allow status changes through generic field updates. Status changes must use the dedicated lifecycle transition operation.

Record old and new values for every changed field.

Avoid generating unnecessary activity events for unchanged values.

Update updatedAt consistently for successful meaningful mutations.

## 4. Manager-Only Task Deletion

Implement manager-only task deletion.

- Hide Delete Task controls from members.
- Reject unauthorized deletion in taskService independently of UI visibility.
- Require confirmation.
- Preserve immutable activity history.
- Prefer soft deletion or another documented approach that preserves audit history.
- Exclude deleted tasks from active views, dashboard counts, assignments, alerts, and normal dependency selection.
- Prevent dangling dependencies.
- Define a safe deletion policy for tasks referenced as blockers.
- Prefer rejecting deletion while an active task depends on the task, with a clear explanation.
- Preserve historical completion events consistently according to a documented policy.

Do not silently remove important historical records.

## 5. Strict Task Lifecycle

Implement a centralized lifecycle validation module reusable by taskService, UI components, future bulk operations, and the planned backend.

Allowed transitions:

- Backlog → In Progress.
- In Progress → In Review.
- In Progress → Blocked.
- In Review → Done.
- In Review → Blocked.
- Blocked → Exact previous status.
- Done → In Progress (Reopen).

When entering Blocked, save the previous status.

When unblocking, restore the exact previous status and clear the temporary previous-status field appropriately.

Reject every illegal transition with a meaningful reason.

Do not allow users to bypass lifecycle rules through generic task updates.

Before allowing a transition to Done, verify that every blocking dependency is completed.

If any blocker is unfinished, reject the transition and identify the blocking task keys.

Do not automatically mark a task Done when its dependencies finish.

Define and document the behavior when a previously completed blocker is reopened.

The UI must expose only valid lifecycle actions and clearly explain dependency restrictions.

Record immutable status transition events with actor, timestamp, old status, and new status.

Ensure completion events integrate with the existing dashboard analytics.

## 6. Task Dependencies

Support multiple blocking dependencies per task.

- Dependencies must belong to the same project.
- Reject nonexistent or deleted dependency targets.
- Reject self-dependencies.
- Reject duplicate dependencies.
- Reject direct reciprocal dependencies.
- Preserve dependency information during unrelated updates.
- Display dependency task key, title, status, and completion state.
- Provide navigation to accessible blocking tasks.
- Display unfinished dependency warnings.
- Record dependency additions and removals in activity history.

Do not confuse having an unfinished dependency with the explicit Blocked lifecycle state.

Full indirect cycle detection is optional stretch scope. Implement it only if core functionality is complete and it does not delay required work.

## 7. Multiple Assignees

Implement reusable multi-assignee selection.

- Display only valid project members as eligible assignees.
- Support multiple assignees.
- Support unassigned tasks.
- Reject duplicate assignments.
- Reject users outside project membership.
- Record assignment and unassignment activity events.
- Preserve other assignees when removing one user.
- Maintain compatibility with the Phase 4 project membership removal cascade.

Assignment changes must update My Tasks, project details, dashboard workload, and relevant alerts.

## 8. Task Details Page

Replace the existing Task Details placeholder with a complete responsive page.

Include:

- Task key.
- Task title.
- Project breadcrumb.
- Project name.
- Description.
- Status badge.
- Priority badge.
- Due date and overdue indicator.
- Created by.
- Created date.
- Last updated date.
- Multiple assignees.
- Blocking dependencies.
- Dependency completion state.
- Legal status transition actions.
- Edit Task action.
- Manager-only Delete Task action.
- Immutable activity timeline.
- Comment input.

Handle loading, error, not-found, deleted-task, archived-project, and unauthorized-access states.

Archived-project tasks must remain read-only according to the existing Phase 4 policy.

Prevent unauthorized task access through manually entered URLs.

## 9. Immutable Activity Timeline

Implement a complete chronological task activity timeline.

Support events for:

- Task creation.
- Title changes.
- Description changes.
- Priority changes.
- Due date changes.
- Status changes.
- Assignment.
- Unassignment.
- Dependency addition.
- Dependency removal.
- Comments.
- Task deletion where appropriate.

Every event must include:

- Unique event ID.
- Task ID.
- Actor ID.
- Timestamp.
- Event type.
- Changed field where applicable.
- Old value where applicable.
- New value where applicable.
- Comment content or relevant metadata.

Use readable descriptions such as:

"Aarav Mehta changed status from In Progress to In Review."

"Priya Nair changed priority from Medium to High."

"Marcus Vance was assigned by Aarav Mehta."

Preserve existing Phase 4 unassignment events.

Do not provide edit or delete operations for timeline entries or comments, even for managers.

Validate comments and reject empty or whitespace-only content.

Render user-generated content safely without unsafe HTML injection.

## 10. Project Details Task List

Upgrade the existing project task table.

- Add Create Task button for authorized users.
- Make task keys and titles navigable.
- Display current status, priority, assignees, due date, and dependency indicators.
- Add appropriate task actions.
- Show loading and empty states.
- Update project progress after task changes.
- Preserve responsive behavior.
- Remove the Phase 5 placeholder description.

## 11. All Tasks and My Tasks

Implement functional basic All Tasks and My Tasks pages.

All Tasks:

- Managers see tasks from all active projects.
- Members see tasks only from projects they belong to.

My Tasks:

- Show tasks assigned to the current user across accessible active projects.
- Exclude archived projects and deleted tasks.
- Support tasks with multiple assignees.
- Show project, task key, title, status, priority, assignees, and due date.

Use reusable task table components.

Advanced search, filtering, sorting, pagination, bulk operations, and CSV export are reserved for Phase 6.

## 12. Permissions

Enforce permissions at both UI and mock service layers.

Manager:

- Access all projects and their tasks.
- Create and edit tasks in active projects.
- Change task status.
- Manage task assignments and dependencies.
- Add comments.
- Delete tasks subject to dependency and archival restrictions.

Member:

- Access only tasks belonging to their project memberships.
- Create and edit tasks in accessible active projects.
- Change task status.
- Manage task assignments and dependencies within the project.
- Add comments.
- Cannot delete tasks.
- Cannot access tasks outside project membership.
- Cannot mutate archived-project tasks.

Document that mock service checks are not a production security boundary.

## 13. Cross-Module Integration

Ensure every successful mutation is reflected consistently in:

- Project task list.
- Project progress.
- All Tasks.
- My Tasks.
- Dashboard KPI cards.
- Status distribution chart.
- Assignee workload chart.
- Eight-week completion chart.
- Relevant overdue alert counts.

Ensure due date changes integrate with the existing alert dismissal design, with full alert functionality reserved for Phase 7.

Persist changes across page refreshes.

Maintain the Reset Demo functionality.

## 14. UI Requirements

Preserve the existing TaskFlow design system.

- Indigo primary color.
- Existing status and priority colors.
- Consistent typography and spacing.
- Responsive tables and forms.
- Accessible dialogs.
- Clear error and success messages.
- Confirmation dialogs.
- Toast notifications.
- Loading and empty states.

Prevent task keys such as FINX-1 from wrapping onto multiple lines.

Avoid unnecessary dependencies and visual redesigns.

## 15. Future REST API Contracts

Define and document API contracts compatible with the planned Express + MongoDB backend.

Include:

- POST /api/projects/:projectId/tasks
- GET /api/projects/:projectId/tasks
- GET /api/tasks
- GET /api/tasks/my
- GET /api/tasks/:taskId
- PATCH /api/tasks/:taskId
- DELETE /api/tasks/:taskId
- PATCH /api/tasks/:taskId/status
- GET /api/tasks/:taskId/activity
- POST /api/tasks/:taskId/comments

Add assignment and dependency endpoints if required by the existing service design.

Follow existing response payload conventions.

Document validation rules, authorization requirements, error responses, and DTO structures.

## 16. Verification

Add portable automated regression tests and perform browser QA covering:

1. Manager creating a task.
2. Member creating a task in an accessible project.
3. Unauthorized project task creation rejected.
4. Invalid task fields rejected.
5. Unique task key generation.
6. Task editing.
7. No-op update handling.
8. Manager-only task deletion.
9. Member deletion attempt rejected.
10. Deleted-task exclusion from default views.
11. Backlog to In Progress.
12. In Progress to In Review.
13. In Review to Done.
14. Illegal status jumps rejected.
15. In Progress to Blocked.
16. In Review to Blocked.
17. Unblocking restores exact previous status.
18. Done task reopening.
19. Unfinished dependency prevents Done.
20. Completed dependencies permit Done.
21. Multiple dependencies supported.
22. Cross-project dependency rejected.
23. Self-dependency rejected.
24. Duplicate and reciprocal dependencies rejected.
25. Multiple assignees supported.
26. Non-project-member assignment rejected.
27. Unassignment preserves other assignees.
28. Phase 4 membership removal cascade regression.
29. Immutable creation event.
30. Field change events contain old and new values.
31. Assignment and dependency activity events.
32. Comment creation.
33. Empty comment rejected.
34. Timeline events cannot be edited or deleted through services.
35. Unauthorized direct task URL access.
36. Archived project task mutations rejected.
37. My Tasks correctly scoped.
38. All Tasks correctly scoped.
39. Dashboard and project progress update after mutations.
40. Completion chart updates after Done transition.
41. Data persistence after refresh.
42. Desktop and mobile responsiveness.
43. Demo reset restores canonical data.
44. Existing Phase 3 and Phase 4 regression tests.

Run lint, automated tests, and production build.

Use portable relative paths and reusable tests.

Restore the canonical demo state after browser QA.

## 17. Documentation

Update:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Document actual implementation decisions, trade-offs, errors, corrections, test results, limitations, and time spent.

Include the actual Phase 5 prompt in AI prompt history.

Do not fabricate decisions, errors, corrections, test results, or time records.

Preserve the original assignment README.md.

## 18. Scope Restrictions

- Do not start backend implementation in this phase.
- Do not implement advanced Phase 6 search, pagination, bulk actions, or CSV export.
- Do not implement full Phase 7 alert dismissal workflows.
- Do not add unnecessary stretch features.
- Do not redesign the existing working frontend.
- Do not commit or push automatically.
- Do not claim production-grade authorization from frontend mock checks.

Prioritize core functionality, reliable lifecycle rules, maintainable code, and reusable service logic.

## 19. Final Completion Report

After implementation, provide:

1. Files created and modified.
2. Task CRUD functionality.
3. Task lifecycle implementation and transition matrix.
4. Dependency validation.
5. Multiple assignee management.
6. Task deletion and audit preservation policy.
7. Immutable activity timeline.
8. My Tasks and All Tasks functionality.
9. Permission enforcement.
10. Dashboard and project integration.
11. Future REST API contracts.
12. Actual automated test results.
13. Actual browser QA results.
14. Lint and production build results.
15. Actual errors and corrections.
16. Remaining limitations.
17. Recommended Git commit message.

Stop after completing Phase 5 and wait for my approval before committing or starting Phase 6.
````

</details>

### What I got

- Built `frontend/src/utils/taskLifecycle.js` and `frontend/src/utils/taskEventFormatter.js`, extended `frontend/src/services/taskService.js` with all 12+ atomic `mockStore.transact()` operations, and synchronized soft-delete exclusion (`!task.isDeleted`) across `projectService.js`, `dashboardService.js`, and `dashboardAnalytics.js`.
- Built `TaskFormModal.jsx`, `TaskStatusControls.jsx`, `TaskTable.jsx`, and `TaskTimeline.jsx`, and upgraded `TaskDetailsPage.jsx`, `ProjectDetailsPage.jsx`, `AllTasksPage.jsx`, and `MyTasksPage.jsx`.
- Added `frontend/tests/taskManagement.test.js` covering all Phase 5 lifecycle, dependency, assignment, soft-delete, immutability, RBAC, and cross-module analytics integration scenarios (`20/20` tests passing across 3 suites).
- Passed `oxlint` (`0 warnings, 0 errors` across 61 files), `vite build`, and live browser QA at `1280x800` and `375x812`, restoring canonical demo data at completion.

### What I corrected

- **Overlapping multi-edit target in `dashboardAnalytics.js`:** While updating `dashboardAnalytics.js` to separate active non-deleted tasks from historical `completionTaskIds`, an initial multi-edit call failed because `for (const task of tasks)` matched two loops inside the file and overlapped another edit target. Read the full file and wrote the updated module cleanly in one pass before running `oxlint` and `npm test`.


---

## 7. Day 1, Phase 5 — Pre-Commit Audit, Verification & GitHub Push

I reported the results of my manual Phase 5 checks and asked for a final audit before committing.

<details>
<summary>Read original prompt</summary>

````text
Phase 5 manual frontend testing has been completed successfully.

I have manually tested task creation, editing, deletion, lifecycle transitions, blocking dependencies, blocking and unblocking from both In Progress and In Review, reopening completed tasks, multiple assignees, member permissions, My Tasks, comments, activity history, automatic unassignment on project membership removal, re-adding members, project progress recalculation and browser refresh persistence.

Before proceeding to Phase 6:

1. Run all available automated backend and frontend tests.
2. Run lint checks and production builds.
3. Fix any genuine errors without breaking existing functionality.
4. Review server-side authorization, lifecycle validation, dependency validation and immutable audit history.
5. Clearly distinguish mock-mode testing from real backend and database testing.
6. Update the relevant documentation files with actual implementation decisions and verified test results.
7. Record this prompt in docs/ai-prompts.md.
8. Review Git status and ensure no secrets or environment files are committed.
9. Create a Phase 5 Git commit after successful verification and push it to GitHub.

Do not implement Phase 6 yet. Provide a complete Phase 5 completion report, including test results, build results, remaining limitations and Git commit details. Do not fabricate any results.
````

</details>

### What I got

- Confirmed `backend/` does not exist yet on Day 1 (`0` backend/MongoDB automated tests exist yet), while executing all `20/20` portable frontend mock-mode regression tests (`npm --prefix frontend test`), `oxlint` (`0 warnings, 0 errors`), and `vite build` (`2932` modules transformed).
- Audited RBAC, lifecycle validation, dependency checks, and immutable timeline handling across `taskService`, `projectService`, `dashboardService`, and `taskLifecycle`.
- Verified `git status` excluded `node_modules/`, `dist/`, and real `.env` files with zero secrets staged, then created and pushed the Phase 5 commit to `origin/main`.

### What I corrected

- **Store-backed canonical role lookup (`resolveStoredActor`):** During the pre-commit authorization audit, noted that `projectService`, `taskService`, and `dashboardService` inspected `currentUser.role` directly from the caller-passed object rather than resolving the user's stored record from `mockStore.users` by `_id`. Hardened all three services to look up the canonical user record from `mockStore.users` (matching how Day 2 Express JWT middleware resolves `User.findById(decoded.sub)`), and added regression assertions confirming a forged `{ ...priyaMember, role: "manager" }` caller object is still rejected with `403`.
- **Deterministic same-millisecond timeline ordering:** Added `String(a._id).localeCompare(String(b._id))` as a secondary sort tie-breaker in `taskService.getTaskEvents()` so events created inside the same atomic millisecond (e.g., `task_created` followed by initial `assigned` and `dependency_added`) sort identically to MongoDB's `{ createdAt: 1, _id: 1 }`.


---

## 8. Phase 6 — Task Discovery, Advanced Filtering, Pagination, Bulk Operations & CSV Export

I asked for task search, filters, bulk actions and CSV export.

<details>
<summary>Read original prompt</summary>

````text
Proceed with Phase 6 of TaskFlow — Task Discovery, Advanced Filtering, Pagination, Bulk Operations, and CSV Export.

Phase 5 has been successfully completed, manually tested, committed, and pushed to GitHub.

Latest commit: 1b55d03

Git status:
- Branch: main
- Up to date with origin/main
- Working tree clean

IMPORTANT PRIORITY INSTRUCTIONS:

The submission deadline is Saturday, 12 December 2026. Today is Day 2. Focus exclusively on mandatory assignment requirements. Do not implement optional or stretch features, redesign existing interfaces, optimize bundle size, or introduce unnecessary architectural changes.

Before implementation, inspect the original assignment README.md, existing documentation, mockStore, taskService, projectService, taskLifecycle utilities, AllTasksPage, MyTasksPage, TaskTable, and existing automated tests.

Preserve all previously implemented and tested functionality.

## 1. Task Discovery

Implement a shared task-query service supporting:

- Case-insensitive text search across task titles and descriptions.
- Project filter.
- Status filter.
- Assignee filter.
- Priority filter.
- Overdue filter.
- Sorting by due date, priority, and last updated.
- Ascending and descending sorting where appropriate.
- Pagination with total matching task count.
- Clear/reset filters.
- Appropriate empty states.

Ensure managers and members can only retrieve tasks permitted by the established authorization policy.

Exclude archived projects and soft-deleted tasks from default task discovery.

Apply search and filters before sorting and pagination.

Use deterministic sorting and sensible handling of missing due dates.

Design the service interface so it can later be replaced with real server-side Express and MongoDB queries without rewriting the frontend.

## 2. All Tasks Page

Extend the existing All Tasks page with:

- Search input.
- Filter controls.
- Sorting controls.
- Total matching task count.
- Pagination controls.
- Row selection checkboxes.
- Select-all checkbox for the current page.
- Bulk action toolbar when tasks are selected.
- CSV export button.

Maintain the existing TaskFlow design system and responsive layout. Do not redesign unrelated pages.

Reset pagination appropriately when filters change. Prevent stale or hidden selections from causing unintended bulk changes.

## 3. Bulk Operations

Implement the following mandatory bulk operations:

- Bulk status change.
- Bulk assignee change.
- Bulk due-date change.

Reuse existing task service validation and lifecycle rules rather than duplicating business logic.

Every selected task must be evaluated independently.

Support partial success: if some tasks fail validation, successfully processed tasks must remain updated.

Return a result containing each task key, success or failure status, and a meaningful failure reason.

Display a clear bulk operation summary showing successful and failed updates.

Enforce all existing restrictions, including:

- Role and project membership permissions.
- Legal task status transitions.
- Unfinished blocking dependencies.
- Project-specific assignee eligibility.
- Archived project restrictions.
- Soft-deleted task restrictions.
- Immutable activity history.
- Due-date change alert dismissal reset.

Record successful field changes in each task's immutable activity timeline with the actor and old/new values.

Failed operations must not create misleading activity entries.

## 4. CSV Export

Implement CSV export for the currently filtered and sorted task results.

Export all matching tasks across pages, not just the currently displayed page.

Include useful columns such as:

- Task key
- Project
- Title
- Description
- Status
- Priority
- Assignees
- Due date
- Last updated
- Overdue status

Correctly escape commas, quotes, and multiline values. Protect against spreadsheet formula injection.

Ensure exported tasks follow the same authorization and visibility rules as task discovery.

## 5. Automated Testing

Add focused regression tests covering:

- Case-insensitive title and description search.
- Individual and combined filters.
- Overdue calculation.
- Sorting and deterministic ordering.
- Pagination and total matching counts.
- Manager and member visibility.
- Archived and deleted task exclusion.
- Successful bulk operations.
- Partial-success bulk operations.
- Illegal status transition rejection.
- Unfinished dependency rejection.
- Invalid assignee rejection.
- Immutable timeline updates.
- CSV filtering, escaping, and formula-injection protection.

Run all existing and new frontend tests, lint checks, and production build.

Fix any regressions before proceeding.

## 6. Documentation

Update the existing documentation files where relevant:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Record actual implementation decisions, actual testing results, and this prompt.

Clearly distinguish frontend mock-mode validation from real backend authorization and server-side query execution.

Do not claim that real backend requirements are completed until Express and MongoDB integration has been implemented and tested.

## 7. Git

Inspect the changed files and ensure no secrets or environment credentials are staged.

Create a focused Phase 6 commit after successful testing.

Suggested commit message:

feat(frontend): implement task discovery, bulk operations, and filtered CSV export

Attempt a normal GitHub push. If the agent environment encounters the previous TLS certificate trust error, do not disable SSL verification. Report the commit hash so I can push manually from PowerShell.

## 8. Final Report

After completing Phase 6, provide:

- Features implemented.
- Files created and modified.
- Automated test results.
- Lint and production build results.
- Manual browser testing instructions.
- Git commit hash and push status.
- Any remaining bugs or limitations.

Start implementation now. Prioritize mandatory functionality, avoid unnecessary exploration, and preserve existing working features.

Stop after Phase 6 implementation and verification. Do not begin Phase 7 until I have manually verified Phase 6.
````

</details>

### What I got

- Created `frontend/src/utils/taskQueryEngine.js` (`NULLS LAST` `dueDate` sorting, deterministic tie-breakers, `filterAndSortTasks`, `paginateTasks`) and `frontend/src/utils/csvExport.js` (RFC-4180 quoting + OWASP `' ` prefixing for `=`, `+`, `-`, `@`, `\t`, `\r` triggers, including after leading spaces).
- Extended `frontend/src/services/taskService.js` with `queryTasks`, `bulkUpdateTasks` (independent per-task validation against pre-batch blocker snapshots across `status`/`UNBLOCK`, `assignees` `add`/`remove`/`replace`, and `dueDate` set/clear with `alertDismissals` reset), and `exportTasksCsv` (all filtered/sorted matches across pages).
- Built `Pagination.jsx`, `TaskFilterBar.jsx`, `BulkActionBar.jsx`, and `BulkResultModal.jsx`, and upgraded `TaskTable.jsx` (optional checkbox column with indeterminate header checkbox) and `AllTasksPage.jsx` (clearing selections and resetting to page 1 on filter/sort/page changes).
- Added `frontend/tests/taskDiscoveryAndBulk.test.js` covering all 14 Phase 6 test areas (`27/27` total tests passing across 4 suites), verified `oxlint` (`0 warnings, 0 errors` across 68 files), and verified `vite build` (`2938` modules transformed, exit code `0`).

### What I corrected

- Removed a redundant duplicate assertion line in `frontend/tests/taskDiscoveryAndBulk.test.js` while testing leading-whitespace formula neutralization (`'  =HYPERLINK("http://evil")'`) before running the full `lint`, `test`, and `build` verification pass. All 27 automated tests, `oxlint`, and `vite build` passed with zero warnings or errors on the first run.


---

## 9. Phase 7 — Overdue Alerts Workflow, Assignee-Only Dismissal & Reappearance

I set the Git workflow for the remaining phases, then asked for personal overdue alerts.

<details>
<summary>Read original Git workflow instruction</summary>

````text
IMPORTANT WORKFLOW CHANGE — APPLY TO ALL REMAINING PHASES

From now on, do not execute Git staging, commit, or push commands. I will manually perform these operations through my external PowerShell terminal.

Continue handling:
- Feature implementation and development.
- Bug fixes and code reviews.
- Automated tests, lint checks, and production builds.
- Security and authorization validation.
- Updating all required documentation files.
- Reviewing changed files for secrets and unnecessary content.

You may execute read-only Git commands such as git status, git diff, and git log.

At the end of every phase, provide:
1. Features implemented.
2. Files created and modified.
3. Automated test results.
4. Lint and production build results.
5. Manual testing instructions.
6. Known limitations and pending work.
7. Exact Git staging, commit, and push commands for me to execute manually.

Do not attempt to stage, commit, or push changes yourself.

Prioritize mandatory assignment requirements. Do not implement optional or stretch features until all mandatory features, backend integration, testing, deployment, and submission documentation are complete.

Do not disable SSL verification or expose credentials and environment secrets.

Wait for my confirmation before proceeding to the next phase.
````

</details>

<details>
<summary>Read original prompt</summary>

````text
Proceed with Phase 7 — Overdue Alerts Workflow.

Phase 6 manual testing is complete. All 22 functional tests and 11 member authorization checks passed. Commit 628d727 has been successfully pushed to origin/main.

Continue from the existing implementation without rebuilding or unnecessarily modifying previously completed features.

Implement the following mandatory requirements:

1. Identify overdue tasks that have a due date in the past and are not Done.
2. Display overdue alerts for tasks assigned to the currently authenticated user.
3. Display a dynamic active-alert count badge in the navigation sidebar.
4. Implement the Alerts page using the existing TaskFlow design system.
5. Include task key, title, project, priority, due date, overdue duration, and navigation to task details.
6. Allow users to dismiss individual alerts.
7. Persist alert dismissals using the existing mock-store persistence architecture.
8. Ensure dismissed alerts remain dismissed after refreshing the page.
9. Ensure a dismissed alert becomes eligible to reappear when the task's due date changes and it is overdue again.
10. Ensure completed, deleted, archived-project, unassigned, and inaccessible tasks do not produce active alerts.
11. Ensure alerts and sidebar counts update correctly following task changes, bulk operations, assignment changes, project membership removal, and archive/restore operations.
12. Enforce user-specific dismissal and authorization rules. One user's dismissal must not affect another user's alerts.
13. Preserve existing task lifecycle rules and immutable audit history.
14. Add automated tests covering normal behavior, edge cases, persistence, authorization, and alert reappearance.
15. Run all existing and new tests, lint checks, and the production build.
16. Update architecture.md, schema.md, plan.md, decisions.md, and ai-prompts.md with accurate implementation details and actual decisions.

Important constraints:

- Work only on mandatory assignment requirements.
- Do not implement optional or stretch features.
- Preserve the existing UI design and functionality.
- Do not introduce unnecessary dependencies.
- Maintain compatibility with the planned backend integration.
- Clearly distinguish mock-mode functionality from actual server-side enforcement.
- Do not expose secrets or credentials.
- Do not run git add, git commit, or git push. Only read-only Git commands are permitted.

At the end of Phase 7, provide:

1. Features implemented.
2. Files created and modified.
3. Automated test results.
4. Lint and production build results.
5. Detailed manual testing instructions.
6. Known limitations and pending work.
7. Exact PowerShell commands for me to stage, commit, and push the changes manually.

Stop after completing Phase 7 and wait for my manual testing confirmation before starting the next phase.
````

</details>

### What I got

- Before coding, flagged a subtle wording tension between Phase 7 items #2/#10 (which read as strictly assignee-only alert visibility) and Approved Rule #4 / `README.md` Goal #10 / existing Phase 4–5 regression tests (role/project alert visibility + assignee-only dismissal). Confirmed the approved policy (**role/project visibility + assignee-only dismissal**) before writing code.
- Added `formatOverdueDuration` in `frontend/src/utils/dateUtils.js`, implemented store-backed `getOverdueAlerts` and `dismissAlert` in `frontend/src/services/alertService.js`, added unassignment dismissal cleanup in `taskService.js` and `projectService.js`, synced `MainLayout.jsx` alert counts on route navigation as well as mutations, and replaced the `/alerts` placeholder in `frontend/src/pages/OverdueAlertsPage.jsx` with a complete responsive Alerts view (`Active Alerts`, `Assigned to Me`, `Dismissed by You`, and `All Visible Overdue` tabs).
- Added `frontend/tests/overdueAlerts.test.js` (`32/32` total tests passing across all 5 suites), passed `oxlint` (`0 warnings, 0 errors` across 69 files), and passed `vite build` (`2938` modules transformed, exit code `0`).

### What I corrected

- **Stale dismissal cleanup on unassignment:** Identified during code inspection that if an assignee dismissed an overdue alert, was unassigned from the task (or removed from the project), and was later re-assigned to that same overdue task without a `dueDate` edit, an unpruned `alertDismissals` entry would suppress their alert on re-assignment. Added cleanup filtering on `task.alertDismissals` across `taskService.updateTask`, `taskService.unassignUser`, `taskService.bulkUpdateTasks` (`remove` and `replace` modes), and `projectService.removeProjectMember`, and verified re-assignment alert reappearance in `overdueAlerts.test.js`.


---

## 10. Phase 8 — Backend Foundation, MongoDB Atlas Integration & Database Models

I asked for the Express foundation, Atlas integration, models and isolated verification.

<details>
<summary>Read original prompt</summary>

````text
Proceed with Phase 8 — Backend Foundation, MongoDB Atlas Integration, and Database Models.

Phase 7 has been successfully implemented, manually tested, committed, and pushed to GitHub.

Current commit: de0c5c7
Branch: main
Working tree: clean

The submission deadline is Saturday, 12 December 2026. Prioritize mandatory assignment requirements exclusively. Do not implement optional or stretch features.

### 1. Inspect existing project

Before making changes, inspect:

- README.md
- SUBMISSION.md
- docs/architecture.md
- docs/schema.md
- docs/decisions.md
- docs/plan.md
- docs/ai-prompts.md
- Existing frontend services
- Mock store and seed data
- Existing authentication and authorization logic
- Task lifecycle utilities
- Dashboard analytics
- Alert dismissal and reappearance logic
- Existing automated tests

The existing frontend implementation and approved business rules must remain the reference for backend development.

Do not unnecessarily redesign or rewrite the frontend.

### 2. Initialize backend

Create a backend directory in the existing TaskFlow repository.

Use Node.js, Express.js, MongoDB, and Mongoose.

Install compatible dependencies for:

- Express
- Mongoose
- dotenv
- cors
- helmet
- bcrypt or bcryptjs
- jsonwebtoken
- nodemon
- Supertest for API testing

Use a consistent JavaScript module system.

Create development, production, testing, and seed scripts as appropriate.

Keep frontend and backend package configurations separate.

### 3. Backend folder structure

Create a maintainable structure similar to:

backend/
- src/
  - config/
  - models/
  - controllers/
  - routes/
  - middleware/
  - services/
  - utils/
  - seeds/
  - app.js
  - server.js
- tests/
- .env.example
- package.json
- package-lock.json

Adapt the structure when justified. Avoid unnecessary abstraction or overengineering.

### 4. Environment configuration

Configure environment variables for:

- PORT
- MONGODB_URI
- JWT_SECRET
- JWT_EXPIRES_IN
- CLIENT_URL
- NODE_ENV

Create backend/.env.example using safe placeholder values.

Ensure actual .env files, database credentials, JWT secrets, node_modules, and generated build files are excluded from Git.

Never hardcode credentials or expose secrets in frontend code, documentation, terminal summaries, or Git.

If MongoDB Atlas credentials are required, pause and provide exact instructions for me to configure them locally.

Do not invent database credentials.

### 5. MongoDB connection

Implement a reusable Mongoose database connection.

Include:

- Successful connection logging without revealing credentials
- Proper startup error handling
- Graceful shutdown
- Environment validation
- Connection failure handling

The application must not silently continue in mock mode when the production database is unavailable.

### 6. Database models

Inspect the existing schema documentation and frontend data structures before creating models.

Implement all database entities necessary for the mandatory requirements:

- Users
- Projects
- Project membership
- Tasks
- Task assignments
- Task dependencies
- Immutable task activity and comments
- Alert dismissals

Use references, embedded arrays, or separate collections according to the existing approved schema and justified MongoDB design decisions.

Preserve existing task status and priority values.

Support:

- Manager and member roles
- Unique user emails
- Secure password hashes
- Unique project keys
- Project ownership
- Project membership
- Archive and restore
- Unique task keys
- Multiple assignees
- Multiple same-project dependencies
- Previous status for blocked tasks
- Due dates
- Completion timestamps
- Soft deletion where required to preserve audit history
- Immutable activity events
- User-specific alert dismissals
- Due-date revision or equivalent mechanism for resetting dismissals

Add appropriate schema validation, unique constraints, timestamps, and indexes.

Clearly distinguish database-enforced constraints from business rules that will be enforced in backend services.

Do not rely solely on Mongoose schema validation for cross-document authorization or dependency rules.

### 7. Database indexes

Create appropriate indexes supporting:

- User email lookup
- Project key lookup
- Project membership queries
- Task key uniqueness
- Project task queries
- Assignee queries
- Status and priority filters
- Due-date and overdue queries
- Last-updated sorting
- Task activity timeline queries
- User-specific alert dismissals

Preserve deterministic sorting using appropriate tie-break fields.

Avoid redundant indexes and document important index decisions.

### 8. Express application foundation

Configure:

- Express JSON middleware
- Restricted CORS configuration
- Helmet
- Centralized error handling
- Consistent JSON error responses
- Unknown-route handling
- Request validation foundations

Create a health endpoint:

GET /api/health

The endpoint should provide safe application and database connectivity status without exposing internal configuration or credentials.

Separate app initialization from server startup to support automated testing.

### 9. Seed data

Create a reproducible database seed script using the existing TaskFlow demo data as the reference.

Preserve existing demo users, roles, projects, memberships, tasks, dependencies, activity events, and alert scenarios where practical.

Hash all seeded passwords.

Ensure the demo contains enough data to test all mandatory assignment requirements.

Provide usable manager and member demo credentials for eventual inclusion in SUBMISSION.md.

Make the seed process safe and repeatable. Do not silently delete existing production data or run destructive reset operations.

Use relative dates where appropriate so overdue and dashboard scenarios remain meaningful during evaluation.

### 10. Automated testing

Add tests for the backend foundation, including:

- Health endpoint
- Unknown routes
- Error handling
- Required environment configuration
- Model validation
- Important uniqueness constraints
- Password hashing
- Database relationships where applicable

Use an isolated test database for database-dependent tests. Never run destructive tests against the deployment database.

Run all available frontend regression tests, frontend lint checks, and frontend production build.

Report actual results. If any tests cannot run due to missing database credentials or infrastructure, explicitly report them as pending rather than claiming success.

### 11. Documentation

Update:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Document actual implementation decisions, database relationships, indexes, constraints, limitations, and actual testing results.

Record this prompt and any genuine corrections in the AI usage log.

Do not fabricate decisions, mistakes, testing results, or development time.

### 12. Git workflow — mandatory

Do not execute git add, git commit, or git push.

Only use read-only Git commands such as git status, git diff, and git log.

I will manually stage, commit, and push all changes using external PowerShell.

Audit all changed and untracked files for secrets before providing Git commands.

### 13. End-of-phase report

Provide:

1. Features implemented
2. Files created and modified
3. Automated test results
4. Lint and production build results
5. Exact manual testing instructions
6. Known limitations and remaining work
7. Exact Git staging, commit, and push commands for external PowerShell

Also provide exact commands for starting the backend, connecting MongoDB Atlas, running the seed script, and verifying the health endpoint.

Complete Phase 8 efficiently. Do not implement optional features. Preserve all existing frontend functionality.

Proceed now.
````

</details>

### What I got

- Initialized `backend/` (`"type": "module"`) with `express@5.3.0`, `mongoose@9.13.4`, `bcryptjs@3.0.3`, `jsonwebtoken@9.0.3`, `helmet@9.0.0`, `cors@2.8.6`, `dotenv@18.0.10`, `nodemon@3.1.14`, and `supertest@7.3.2`.
- Built `src/config/env.js` (rejecting missing or placeholder `MONGODB_URI` / `JWT_SECRET`), `src/config/db.js` (`describeSafeMongoTarget` stripping usernames/passwords/query strings, `connectDatabase`, `disconnectDatabase`, `getDatabaseHealth`), and `src/server.js` (fail-fast startup + `SIGINT`/`SIGTERM` shutdown).
- Implemented `User`, `Project`, `Task` (with `dueDateRevision`, `Blocked` <-> `blockedFromStatus` validation, duplicate/self-dependency guards, and 7 indexes), and `TaskEvent` (with query/document immutability hooks blocking all `update*`/`delete*` calls and 2 compound indexes).
- Built `src/app.js` (`createApp`), `GET /api/health` (plus `?ready=true` readiness probe), `errorHandler.js` (normalizing `AppError`, malformed JSON, Mongoose `ValidationError`/`CastError`, and `11000` duplicate keys while scrubbing accidental URIs), `validateRequest.js`, and non-destructive `seedDatabase.js` (`insert-if-missing` across 6 hashed-password demo users, 4 projects, 15 tasks, and 15 events).
- Verified `npm --prefix backend test` (`10/10` local unit/Supertest tests passing; `1` live DB integration suite explicitly skipped pending `TEST_MONGODB_URI`), `npm --prefix frontend test` (`32/32` passing), `npm --prefix frontend run lint` (`0 warnings, 0 errors`), and `npm --prefix frontend run build` (`exit code 0`).

### What I corrected

- **`dotenv@18` console banner suppression:** During the first `npm --prefix backend test` run, `dotenv@18.0.10` printed `◇ injected env (0) from .env` to stdout on module load. Updated `dotenv.config({ quiet: true })` in `backend/src/config/env.js` to keep server and test logs clean and deterministic.


---

## 11. Phase 8 Fix — MongoDB Atlas `MongoServerError (8000)` on `Db.dropDatabase()` & Hanging Test Teardown

I asked the AI to fix the Atlas integration failure and hanging teardown.

<details>
<summary>Read original prompt</summary>

````text
Fix the Phase 8 MongoDB live integration test failure and hanging test process.

Current verified results:
- MongoDB Atlas connection is successful.
- Main database is taskflow.
- Isolated testing database is taskflow_test.
- Demo database seeding is successful.
- Repeatable seeding is successful for tasks and task events.
- All 5 Express foundation tests passed.
- All 5 Mongoose model and security tests passed.
- Live MongoDB integration test failed and the terminal hangs.

Observed error:
- MongoServerError
- Error code: 8000
- Db.dropDatabase()
- backend/tests/modelsAndSecurity.test.js:295:7

Required fixes:

1. Inspect modelsAndSecurity.test.js, especially line 295 and all before/after lifecycle hooks.
2. Identify the exact cause of the MongoDB error.
3. Replace dropDatabase() with Atlas-compatible, non-destructive test cleanup where appropriate. Prefer isolated test records and preserve required indexes.
4. Strictly verify that integration tests operate only on taskflow_test, never taskflow. Validate the actual connected database name before performing cleanup.
5. Ensure all Mongoose connections are closed using try/finally or reliable teardown hooks, even when setup, assertions, or cleanup fail.
6. Add appropriate connection and test timeouts so the terminal cannot hang indefinitely.
7. Preserve all existing uniqueness, relationship, immutability and seed idempotency assertions.
8. Do not skip, disable or weaken any failing tests.
9. Do not modify production data, disable SSL verification, broaden database permissions unnecessarily, or expose credentials.
10. Do not introduce unrelated features or begin Phase 9.
11. Run the complete backend test suite and verify that the process exits normally.
12. Record the actual issue and correction in the relevant project documentation and AI prompt log.

Report:
- Exact root cause.
- Files modified.
- Explanation of the fix.
- Total tests passed, failed and skipped.
- Whether the process exits normally.
- Remaining limitations.
- Manual verification commands.
- Suggested Git commit commands.

Do not execute git add, git commit or git push. I will perform Git operations manually.
````

</details>

### What I got

- Identified the dual root cause:
  1. The development record reports that this Atlas test run rejected `mongoose.connection.db.dropDatabase()` with `MongoServerError` code `8000`. A successful database drop would also remove the indexes.
  2. When `dropDatabase()` threw inside `before()` (and again at line 300 in `after()` prior to reaching line 302 `await disconnectDatabase()`), Mongoose's pooled TLS sockets to Atlas were never closed, keeping the Node.js event loop alive indefinitely.
- Replaced `dropDatabase()` with `cleanupIsolatedTestFixtures()` in `backend/tests/modelsAndSecurity.test.js` (deleting only canonical seed/test fixture IDs inside `taskflow_test` while preserving all collection indexes and verifying `mongoose.connection.name === "taskflow_test"` and `mongoose.connection.db.databaseName === "taskflow_test"` before any operation).
- Hardened `disconnectDatabase()` in `backend/src/config/db.js` (`mongoose.connection.close(true)` + `mongoose.disconnect()` inside `try/finally`), wrapped both `before()` failure recovery and `after()` teardown in `try/finally`, added explicit `connectTimeoutMS` / `socketTimeoutMS` and `node --test --test-timeout=45000` suite/hook timeouts, and expanded the live integration test to verify `11000` uniqueness across `User.email`, `Project.key`, and `Task.taskKey`, preserved B-tree indexes, `.populate()` relationships, live `TaskEvent` immutability (`updateOne`/`deleteOne` rejection), and idempotent double seeding.
- Re-ran `npm --prefix backend test` against live MongoDB Atlas (`taskflow_test`): all `11/11` tests across 3 suites passed (`0` failed, `0` skipped) and the process exited cleanly with exit code `0`.

### What I corrected

- Suppressed spurious `[db] MongoDB connection disconnected.` console warnings during intentional `disconnectDatabase()` teardown by tracking an `isIntentionalDisconnect` flag in `backend/src/config/db.js`, while preserving runtime disconnect warnings for unexpected connection drops.


---

## 12. Phase 9 — Real Authentication, Role-Based Authorization & Project Management APIs

I asked for real authentication, server-side role checks and project APIs.

<details>
<summary>Read original prompt</summary>

````text
# Phase 9 — Real Authentication, Role-Based Authorization and Project Management APIs

Continue implementing the existing TaskFlow project.

## Current verified project state

- Phases 1–7 frontend mock functionality completed.
- Phase 8 backend foundation completed.
- React + Vite frontend.
- Node.js + Express backend.
- MongoDB Atlas + Mongoose.
- Main database: taskflow.
- Isolated testing database: taskflow_test.
- Demo database seeded with 6 users, 4 projects, 15 tasks and 15 task events.
- Backend tests: 11 passed, 0 failed, 0 skipped.
- Frontend tests: 32 passed, 0 failed, 0 skipped.
- Frontend production build successful.
- Health and readiness endpoints verified manually.
- MongoDB Atlas integration test and hanging process issue resolved.
- Latest Git commit: 1329196.
- Local and remote main branches synchronized.
- Working tree clean.

## Primary instructions

Read the original README.md, SUBMISSION.md, all five documentation files, existing frontend services, mock API contracts, domain constants, backend models, utilities, middleware and tests before implementing anything.

Follow the original assignment requirements strictly. Do not implement optional stretch features.

Preserve the existing frontend behavior, design, data contracts and all working Phase 8 functionality.

Do not execute git add, git commit, git push or other Git write operations. Read-only Git commands are allowed.

## Task 1 — Real authentication

Implement email/password authentication against MongoDB.

Required endpoints:

- POST /api/auth/login
- GET /api/auth/me

Requirements:

- Normalize and validate email addresses.
- Validate required request fields.
- Find the existing user in MongoDB.
- Compare passwords using existing bcrypt utilities.
- Generate signed JWT access tokens using environment configuration.
- Respect JWT_EXPIRES_IN.
- Reject invalid credentials using a generic error message.
- Never expose passwordHash, JWT_SECRET or database credentials.
- Return sanitized user information.
- Ensure existing seeded demo accounts can log in.
- Do not implement registration, password reset, email verification, OAuth or refresh tokens unless explicitly required by the assignment.

## Task 2 — Authentication middleware

Implement reusable JWT authentication middleware.

Requirements:

- Read Authorization: Bearer token.
- Verify token signature and expiration.
- Reject missing, malformed, expired or invalid tokens.
- Load the authenticated user from MongoDB.
- Reject tokens belonging to nonexistent users.
- Attach the authenticated user to the request.
- Use consistent structured errors.
- Do not trust client-supplied user IDs or roles.

## Task 3 — Role-based authorization

Implement reusable Manager and Member authorization middleware and project-access helpers.

Managers:

- Can access all projects.
- Can create and edit projects.
- Can archive and restore projects.
- Can manage project membership.

Members:

- Can access only projects they belong to.
- Cannot create, edit, archive or restore projects.
- Cannot modify project membership.
- Cannot bypass restrictions through direct API requests.

All permissions must be enforced on the backend, independently of frontend controls.

Use the existing domain constants and preserve established role naming conventions.

## Task 4 — User APIs

Implement the minimum user endpoints required by the existing frontend, including GET /api/users where appropriate.

Requirements:

- Require authentication.
- Return only necessary sanitized user information.
- Restrict directory visibility according to the operation and existing authorization rules.
- Prevent unauthorized access to unrelated user information.
- Never return password hashes.
- Do not introduce unrelated user administration functionality.

## Task 5 — Project listing and details

Implement:

- GET /api/projects
- GET /api/projects/:id

Requirements:

- Managers can access all projects.
- Members can access only joined projects.
- Exclude archived projects from default active listings.
- Support explicit archived-project retrieval according to existing frontend behavior.
- Support existing project search functionality.
- Return populated owner and membership information as required by the frontend.
- Preserve frontend-compatible project response shapes.
- Validate identifiers.
- Reject unauthorized direct access.
- Return appropriate errors for nonexistent projects.

## Task 6 — Project creation and editing

Implement:

- POST /api/projects
- PATCH /api/projects/:id

Manager-only operations.

Requirements:

- Validate project key, name, description and owner.
- Normalize project keys using existing domain rules.
- Reject duplicate project keys.
- Validate that selected users exist.
- Automatically include the owner in project membership.
- Preserve project key immutability.
- Preserve existing tasks and historical data during edits.
- Handle owner transfers correctly.
- Reject unsupported or unauthorized field updates.
- Prevent mass-assignment vulnerabilities.
- Handle database-level duplicate-key errors consistently.

## Task 7 — Project membership management

Implement endpoints equivalent to:

- POST /api/projects/:id/members
- DELETE /api/projects/:id/members/:userId

Use the existing frontend API contracts where they differ, and document the final endpoint choices.

Requirements:

- Manager-only operations.
- Validate project and user identifiers.
- Reject nonexistent users.
- Prevent duplicate membership.
- Prevent removing the current project owner.
- When a member is removed, automatically unassign that user from all applicable tasks belonging to that project.
- Preserve other task assignees.
- Record immutable task unassignment events with the authenticated actor and relevant old/new information.
- Preserve historical records.
- Immediately revoke removed-member access.
- Ensure archived-project mutation restrictions remain consistent.

Handle multi-document updates safely. Use transactions where supported and appropriate. Do not silently claim atomicity if the implementation cannot guarantee it. Document the consistency strategy and any remaining limitations.

## Task 8 — Archive and restore projects

Implement endpoints equivalent to:

- PATCH /api/projects/:id/archive
- PATCH /api/projects/:id/restore

Requirements:

- Manager-only operations.
- Archive without physically deleting the project.
- Preserve tasks, memberships, dependencies and timeline events.
- Exclude archived projects from default active listings.
- Prevent inappropriate mutations of archived projects.
- Restore projects with their existing data intact.
- Maintain compatibility with future task, dashboard and alert APIs.

## Task 9 — Backend architecture

Follow the established backend folder structure.

Separate responsibilities appropriately between:

- Routes
- Controllers
- Services
- Middleware
- Validation
- Models
- Utilities

Reuse AppError, asyncHandler, validation middleware, environment configuration and existing error handling.

Keep code readable, maintainable and understandable during an interview.

Do not introduce unnecessary dependencies, architectural complexity or duplicate business logic.

## Task 10 — Security and integration testing

Add automated tests covering:

Authentication:

1. Valid seeded manager login.
2. Valid seeded member login.
3. Invalid email/password rejection.
4. Missing or malformed login fields.
5. Missing, malformed, invalid and expired JWT rejection.
6. Authenticated current-user retrieval.
7. Password hash and secret redaction.

Authorization and project management:

8. Manager project visibility.
9. Member project visibility.
10. Unauthorized direct project access.
11. Manager project creation.
12. Member project creation rejection.
13. Duplicate project key rejection.
14. Project editing and immutable key enforcement.
15. Owner membership enforcement.
16. Membership addition.
17. Duplicate membership rejection.
18. Project owner removal rejection.
19. Automatic task unassignment on membership removal.
20. Preservation of co-assignees.
21. Immutable unassignment event creation.
22. Removed-member access revocation.
23. Manager project archive and restore.
24. Member archive and restore rejection.
25. Archived-project default exclusion.
26. Archived-project mutation restrictions.
27. Preservation of task and timeline data after archive and restore.
28. Invalid identifiers and nonexistent resources.
29. Rejection of client-supplied role or actor impersonation.

Use the existing Atlas-compatible test infrastructure.

Strictly verify the active database is taskflow_test before any test writes or cleanup.

Never execute dropDatabase().

Never modify or delete application data in taskflow.

Use targeted fixture cleanup, preserve indexes and guarantee connection teardown using try/finally.

Do not skip, weaken or disable existing tests.

## Task 11 — Regression verification

Run:

npm --prefix backend test

npm --prefix frontend test

npm --prefix frontend run lint

npm --prefix frontend run build

Verify all commands complete normally.

Report any pre-existing warnings separately from newly introduced issues.

Do not suppress warnings or test failures merely to obtain successful output.

## Task 12 — Documentation

Update relevant sections of:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Record actual implementation decisions, alternatives, trade-offs, API contracts, testing results and limitations.

Record this actual AI prompt and any genuine errors or corrections encountered.

Do not fabricate development history, time estimates, reversals, tests or implementation results.

## Strict phase boundaries

Do not implement Phase 10 task CRUD or lifecycle APIs yet.

Do not implement task search, bulk operations, CSV export, dashboard APIs or alert APIs yet.

Membership-related task unassignment is required in this phase.

Do not switch the entire frontend from mock APIs to real APIs yet.

Do not redesign the frontend.

Do not introduce optional stretch features.

Do not modify .env or expose secrets.

Do not disable SSL verification.

Do not deploy yet.

Do not execute Git write operations.

## Final report

After completing Phase 9, provide:

1. Features implemented.
2. Files created and modified.
3. Complete API endpoint table with methods, authorization and purpose.
4. Authentication and authorization flow.
5. Membership removal and task unassignment strategy.
6. Backend test results.
7. Frontend regression test results.
8. Lint and production build results.
9. Manual API testing instructions with PowerShell examples using placeholders for passwords and tokens.
10. Known limitations and incomplete requirements.
11. Documentation updates.
12. Read-only Git status.
13. Exact suggested Git commit and push commands.

Stop after completing Phase 9 and wait for my manual verification. Do not begin Phase 10 automatically.
````

</details>

### What I got

- Implemented `backend/src/utils/jwtUtils.js` (`HS256`-pinned `signAccessToken` / `verifyAccessToken`), `backend/src/middleware/authMiddleware.js` (`requireAuth`, `requireRole`, `requireManager`, `canUserAccessProject`, `assertProjectAccess`, `sanitizeUser`), and `authService` / `authController` / `authRoutes` (`POST /api/auth/login` with dummy-hash timing protection, `GET /api/auth/me`).
- Implemented role-scoped `userService` / `userController` / `userRoutes` (`GET /api/users`: full sanitized directory for Managers; co-project teammates + self only for Members).
- Implemented `projectService` / `projectController` / `projectRoutes` matching every frontend `ProjectDTO` property (`owner` string ID + `ownerDetails`, `members` string IDs + `memberDetails`, `memberTaskCounts`, `taskStats`, `status`), strict field allow-listing, immutable `key`, archive/restore read-only guards, and MongoDB replica-set ACID transactional `removeProjectMember` (`session.withTransaction` cascading task `$pull` unassignments, pruning `alertDismissals`, and inserting immutable `unassigned` `TaskEvent` records).
- Added `backend/tests/authAndProjects.test.js` verifying all 29 authentication, JWT edge-case, role-impersonation, mass-assignment, project CRUD, membership cascade, and archive/restore scenarios against `taskflow_test`.
- Verified `npm --prefix backend test` (`15/15` passing across 4 suites, clean exit code `0`), `npm --prefix frontend test` (`32/32` passing), `npm --prefix frontend run lint` (`0 warnings, 0 errors`), and `npm --prefix frontend run build` (`exit code 0`).

### What I corrected

- **Sequential test-file concurrency (`--test-concurrency=1`):** Before running the expanded multi-file backend test runner, identified that Node's `node --test` executes separate test files in parallel child processes by default, which would cause `modelsAndSecurity.test.js` and `authAndProjects.test.js` to run `cleanupIsolatedTestFixtures()` concurrently against the shared `taskflow_test` database. Added `--test-concurrency=1` in `backend/package.json` so database integration suites execute sequentially and deterministically without fixture races.


---

## 13. Phase 10 — Real Task Management APIs, Strict Lifecycle, Dependencies, Multiple Assignees & Immutable Timeline

I asked for live task APIs, then confirmed Atlas network access so isolated verification could continue.

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Phase 10: Real Task Management APIs, Strict Lifecycle, Dependencies, Multiple Assignees and Immutable Timeline

Proceed with Phase 10 of the existing TaskFlow project.

## Current project context

- Project: TaskFlow — Project & Task Management System.
- Frontend: React + Vite.
- Backend: Node.js + Express.
- Database: MongoDB Atlas + Mongoose.
- Repository: https://github.com/Vaibhav16-cmd/TaskFlow.git
- Current branch: main.
- Latest commit: 0382d1b.
- Phases 1–9 are completed and pushed.
- Backend tests: 15/15 passing.
- Frontend tests: 32/32 passing.
- Frontend lint and production build successful.
- Real authentication, JWT, RBAC, user directory, project management, membership management, archive/restore and transactional membership removal are implemented.
- MongoDB Atlas database connectivity is verified.
- Main database: taskflow.
- Isolated integration test database: taskflow_test.
- Frontend currently operates in mock mode.

We are approaching the submission deadline. Implement only compulsory assignment requirements. Do not add stretch features or perform unrelated refactoring.

## 1. Inspect existing implementation

Before modifying files, inspect:

- README.md and SUBMISSION.md.
- All five files inside docs/.
- Existing backend Task, TaskEvent, Project and User models.
- Backend authentication and project-access middleware.
- Existing projectService and transactional membership-removal implementation.
- Existing backend routes, controllers, error utilities and test configuration.
- Frontend taskService.js.
- Frontend taskLifecycle.js.
- Frontend taskEventFormatter.js.
- Frontend mock task data and datastore.
- Task detail, project task list and My Tasks pages.
- Existing frontend tests and real API service contracts.

Reuse established conventions, enums, models, DTOs and error response structures.

Do not rebuild working functionality.

## 2. Implement real task REST APIs

Implement backend task routes, controllers and service logic.

Suggested endpoints, subject to existing frontend service contracts:

- GET /api/projects/:projectId/tasks
- POST /api/projects/:projectId/tasks
- GET /api/tasks/my
- GET /api/tasks/:taskId
- PATCH /api/tasks/:taskId
- DELETE /api/tasks/:taskId
- PATCH /api/tasks/:taskId/status
- GET /api/tasks/:taskId/timeline
- POST /api/tasks/:taskId/comments

Support assignee and dependency updates through dedicated endpoints or the existing task update contract, whichever matches the frontend architecture most closely.

Document the final endpoint contracts.

Register static routes such as /my before dynamic /:taskId routes to prevent routing conflicts.

All task endpoints must require valid JWT authentication.

## 3. Task creation and editing

Support:

- Title.
- Description.
- Priority.
- Optional due date.
- Multiple assignees.
- Multiple blocking task dependencies.
- Exactly one project.
- Automatically generated unique task key.

Requirements:

- Generate task keys using the existing project key and taskSeq mechanism.
- Ensure sequence allocation is concurrency-safe.
- Validate required fields, data types, lengths, enums and ObjectIds.
- Normalize valid input consistently.
- Support clearing optional due dates.
- Reject invalid date values.
- Reject unsupported and protected fields using explicit allow-lists.
- Do not allow clients to set task IDs, actor IDs, task keys, project IDs on update, timestamps, completedAt, alertDismissals, dueDateRevision or deletion flags directly.
- Do not permit status changes to bypass the lifecycle service through generic PATCH requests.
- New tasks start in Backlog according to the existing domain contract.
- Preserve existing frontend DTO compatibility.
- Return appropriate HTTP status codes and actionable error messages.

## 4. Server-side authorization

Reuse Phase 9 authentication and project-access middleware.

Managers:

- Can access tasks across all projects.
- Can create, edit and delete tasks in active projects.
- Can manage assignments and dependencies.
- Can read authorized archived project data.

Members:

- Can access tasks only in projects they belong to.
- Can create and edit tasks within their active projects according to the existing assignment permissions.
- Can perform legal lifecycle transitions.
- Can manage valid assignments and dependencies where permitted by existing domain rules.
- Can add comments.
- Cannot delete tasks.
- Cannot access tasks belonging to unrelated projects.

Additional requirements:

- Resolve the authenticated actor from req.user, never from request-body fields.
- Prevent role and actor impersonation.
- Reject all task mutations within archived projects.
- Exclude archived projects and soft-deleted tasks from default active task lists.
- Preserve archived project tasks and history.
- Ensure membership removal immediately revokes access to affected project tasks.

## 5. Strict task lifecycle

Implement a reusable backend lifecycle utility or domain service.

Allowed transitions:

- Backlog → In Progress.
- In Progress → In Review.
- In Review → Done.
- In Progress → Blocked.
- In Review → Blocked.
- Blocked → exact previous status.
- Done → In Progress.

Use existing status enums and frontend domain behavior.

When blocking:

- Store the exact previous status in blockedFromStatus.

When unblocking:

- Restore only the stored previous status.
- Clear blockedFromStatus.
- Reject attempts to unblock into any other status.

When completing:

- Verify every blocking task is Done.
- Reject completion if any dependency remains unfinished.
- Return a meaningful error code and failure reason.
- Set completedAt correctly.

When reopening:

- Restore In Progress.
- Clear completedAt according to existing model semantics.

Reject:

- Illegal status jumps.
- Backlog → Done.
- Backlog → Blocked.
- Done → Blocked.
- Invalid unblock destinations.
- Client manipulation of blockedFromStatus.
- Any completion attempt with unfinished blockers.

Use this same lifecycle service in future Phase 11 bulk operations. Do not duplicate business rules.

## 6. Task dependency validation

Support multiple blocking tasks.

Validate that:

- Every dependency exists.
- Every dependency belongs to the same project.
- Dependencies are not soft-deleted.
- A task cannot depend on itself.
- Duplicate dependency IDs are rejected.
- Direct reciprocal dependencies are rejected, matching the existing frontend behavior.
- Invalid ObjectIds are rejected.
- Completion is prevented while any blocking task remains unfinished.

Prevent deletion of a task referenced by another active task's blockedBy array.

Return an appropriate conflict response with a meaningful explanation.

Do not implement advanced multi-level cycle detection as a stretch feature during this phase. Document that limitation accurately.

## 7. Multiple assignees and My Tasks

Implement assignment and unassignment functionality.

Requirements:

- A task may have zero, one or multiple assignees.
- Every assignee must exist and belong to the task's project.
- Reject duplicate or invalid assignee IDs.
- Reject assignments to users outside the project.
- Preserve unrelated co-assignees when one assignee is removed.
- Record individual assignment and unassignment timeline events.
- Clear the removed assignee's alert dismissal record when unassigned.
- Preserve Phase 9 transactional project-membership removal behavior.

Implement My Tasks:

- Use the authenticated user's ID.
- Return tasks assigned to that user across accessible active projects.
- Exclude soft-deleted tasks and archived projects.
- Do not accept a client-supplied user ID as the identity for My Tasks.
- Match the existing frontend service response contract.

## 8. Task deletion

Only managers may delete tasks.

Use the existing soft-deletion model.

Requirements:

- Reject deletion by members.
- Reject deletion in archived projects.
- Reject deletion if another active task depends on the task.
- Preserve existing timeline records.
- Exclude deleted tasks from default queries and project statistics.
- Record deletion actor and timestamp using the existing model and event conventions.
- Ensure related data is not accidentally destroyed.

## 9. Immutable task timeline

Use the existing TaskEvent model.

Automatically append events for:

- Task creation.
- Title changes.
- Description changes.
- Priority changes.
- Due date changes.
- Status changes.
- Blocking and unblocking.
- Reopening.
- Dependency changes.
- Individual assignments.
- Individual unassignments.
- Task deletion.
- Comments.

Each event should contain, as appropriate:

- Task ID.
- Authenticated actor ID.
- Event type.
- Changed field.
- Previous value.
- New value.
- Timestamp.
- Existing metadata fields.

Requirements:

- Record actual changes only.
- Do not generate misleading events for no-op updates.
- Preserve existing event type enums and frontend formatter compatibility.
- Return timeline entries in deterministic chronological order.
- Include sanitized actor details where required by the frontend.
- No update or delete timeline endpoints.
- No role, including managers, may edit or delete historical events.
- Comments must also be immutable.
- Reuse existing TaskEvent model-level immutability protection.

Where task mutations and timeline insertion require multiple documents, use MongoDB transactions on Atlas to avoid partially persisted changes.

Do not silently swallow timeline write failures.

Document any transaction limitations accurately.

## 10. Comments

Implement append-only task comments.

Requirements:

- Authenticated users with project access may comment on active project tasks.
- Reject empty or whitespace-only comments.
- Validate comment length.
- Store the actual authenticated actor and server-generated timestamp.
- Represent comments using the existing TaskEvent schema and conventions.
- Return comments through the task timeline.
- Do not implement comment editing or deletion.
- Reject comments on archived or soft-deleted tasks.

## 11. Due-date revision compatibility

Preserve the existing overdue-alert data model for Phase 12.

When the actual due date changes:

- Update dueDateRevision using existing schema conventions.
- Ensure previous dismissals cannot suppress an alert for the revised due date.
- Append an immutable due-date change event.

When the due date does not change:

- Do not increment dueDateRevision.
- Do not create unnecessary timeline events.

Preserve existing alertDismissals semantics and document how Phase 12 will consume them.

## 12. Integration test requirements

Create a dedicated backend task integration test file using the existing node:test and Supertest conventions.

Cover at minimum:

1. Authenticated manager task creation.
2. Authenticated project member task creation.
3. Unique and concurrency-safe task key generation.
4. Invalid task input.
5. Unauthorized requests.
6. Unauthorized cross-project access.
7. Project-specific task listing.
8. Task detail retrieval.
9. Valid task field updates.
10. Protected-field and actor impersonation rejection.
11. Valid lifecycle transitions.
12. Illegal lifecycle transitions.
13. Blocking from In Progress.
14. Unblocking back to In Progress.
15. Blocking from In Review.
16. Unblocking back to In Review.
17. Rejection of incorrect unblock destination.
18. Completion rejected with unfinished blockers.
19. Completion accepted when all blockers are Done.
20. Done task reopening.
21. Valid multiple assignees.
22. Rejection of non-project assignees.
23. Duplicate assignee rejection.
24. Valid same-project dependencies.
25. Cross-project dependency rejection.
26. Self-dependency and direct reciprocal dependency rejection.
27. My Tasks visibility and authenticated-user scoping.
28. Manager-only deletion.
29. Rejection of deletion of referenced blockers.
30. Archived project mutation restrictions.
31. Creation and field-change timeline events.
32. Assignment and unassignment events.
33. Immutable comment creation.
34. Timeline mutation and deletion rejection.
35. Due-date revision updates.
36. No-op update behavior.
37. Membership removal and task access revocation regression.
38. Transaction rollback or failure behavior where practical.

Group scenarios logically without unnecessary duplication.

Use the existing isolated taskflow_test database safety guards.

Never run destructive tests against taskflow.

Never call dropDatabase().

Use targeted fixture cleanup, preserve indexes, and guarantee connection teardown with try/finally.

Preserve sequential backend test-file execution to avoid fixture races.

Do not disable SSL verification or bypass database security.

## 13. Run verification

Execute:

- npm --prefix backend test
- npm --prefix frontend test
- npm --prefix frontend run lint
- npm --prefix frontend run build

Also run backend lint if an existing backend lint script is available.

Report actual test counts, failures, skipped tests and exit codes.

Do not claim live database integration success if tests were skipped or database access failed.

Fix Phase 10 regressions before declaring completion.

## 14. Documentation updates

Update:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Document:

- Implemented task API endpoints and request/response contracts.
- Lifecycle rules and server-side authorization.
- Task key generation and concurrency behavior.
- Dependency and assignee validation.
- Transaction boundaries.
- Immutable timeline implementation.
- Soft-deletion behavior.
- Due-date revision handling.
- Actual testing results.
- Actual implementation time.
- Remaining limitations and pending phases.
- Real AI prompts used and actual corrections made.

Do not fabricate prompts, corrections, decisions, test results or implementation times.

Keep documentation concise and consistent with the actual code.

## 15. Strict scope boundaries

Do NOT implement during Phase 10:

- Global task search, filtering, sorting and pagination.
- Bulk operations.
- CSV export.
- Dashboard analytics APIs.
- Overdue alert APIs.
- Frontend real API mode cutover.
- Deployment.
- Optional Kanban drag-and-drop.
- Time tracking.
- Email notifications.
- Custom fields.
- AI features.
- Unrelated UI changes.

These are either scheduled for subsequent phases or outside the compulsory scope.

Keep VITE_USE_MOCK_API=true until the required backend APIs are ready.

Do not expose real environment variables, database passwords, connection strings or JWT secrets in source code, documentation, logs or reports.

## 16. Git restrictions

I will perform all Git write operations manually from external PowerShell.

You may use read-only Git commands:

- git status
- git diff
- git diff --stat
- git diff --check
- git log

Do NOT execute:

- git add
- git commit
- git push
- git reset
- git checkout
- git restore
- Any other Git write operation.

## 17. Final implementation report

After completing Phase 10, provide:

1. Implementation summary.
2. Completed features.
3. All new and modified files.
4. Final API endpoint table with HTTP methods and permissions.
5. Lifecycle transition implementation details.
6. Dependency and assignee validation details.
7. Timeline and transaction implementation details.
8. Actual backend test results.
9. Actual frontend test results.
10. Lint and build results.
11. Essential PowerShell manual API verification commands.
12. Remaining limitations or unresolved issues.
13. Documentation updates.
14. Read-only Git audit results.
15. Exact recommended Git staging, commit and push commands for me to execute manually.

Recommended commit message:

feat(backend): implement task management APIs, strict lifecycle, dependencies and immutable timeline

Stop after completing Phase 10. Do not start Phase 11 without my explicit authorization.
````

</details>

<details>
<summary>Read original Atlas follow-up</summary>

````text
IP updated successfully. My current IP address is now whitelisted and Active in MongoDB Atlas.

Resume Phase 10 from where you stopped.

- Run the complete live backend integration test suite against taskflow_test.
- Fix any implementation failures.
- Verify all 38 task management scenarios.
- Confirm all backend and frontend regression tests pass.
- Finalize all five documentation files with actual results.
- Provide the complete Phase 10 implementation report.
- Provide essential manual verification commands.

Do not perform any Git write operations.
Do not start Phase 11 without my authorization.
````

</details>

### What I got

- Implemented `backend/src/utils/taskLifecycle.js` (reusable server-side status transition validator, blocker completion check, calendar-rollover-safe `normalizeTaskDueDate`, `validateTaskAssignees`, and `validateTaskDependencies`).
- Implemented `backend/src/services/taskService.js`, `backend/src/controllers/taskController.js`, and `backend/src/routes/taskRoutes.js`, and mounted `GET/POST /:projectId/tasks` in `backend/src/routes/projectRoutes.js` plus `/api/tasks` in `backend/src/routes/index.js` (with static `/my` mounted ahead of `/:taskId` and both `/activity` and `/timeline` supported).
- Added `backend/tests/taskLifecycleUnit.test.js` (`3/3` domain unit tests) and `backend/tests/taskManagement.test.js` (5 integration test blocks covering all 38 Phase 10 scenarios live against `taskflow_test`, including 4-way `Promise.all` concurrent task creation, lifecycle transitions, blocker/assignee/dependency edge cases, soft deletion, membership-removal access revocation, and simulated timeline-write failure transaction rollback).
- Verified `npm --prefix backend test` (`23/23` tests passing across 6 suites, `0` failed, `0` skipped, clean exit code `0`), `npm --prefix frontend test` (`32/32` passing), `npm --prefix frontend run lint` (`0 warnings, 0 errors`), and `npm --prefix frontend run build` (`2938` modules transformed, exit code `0`).

### What I corrected

- **MongoDB Atlas IP whitelist handshake pause:** During the initial live integration run against `taskflow_test`, Atlas rejected TLS handshakes (`SSL alert number 80`) because the local public IP had rotated overnight. Paused without altering SSL settings or touching `.env`, requested an IP whitelist refresh in MongoDB Atlas Network Access, and resumed once the current IP was `Active`.
- **`BSON.ObjectId` detection in `enrichSingleTask` + single-session sequential transaction operations:** On the first live `taskManagement.test.js` run against Atlas, `POST /api/projects/:projectId/tasks` (`createTask`) returned `500` while `PATCH /api/tasks/:taskId` (`updateTask`) passed `100%`. Capturing the stack trace revealed that `createTask` returned `createdDoc._id` (a `mongoose.Types.ObjectId`) to `enrichSingleTask(taskOrId)`, where `typeof taskOrId === "object" && taskOrId._id` evaluated truthy because BSON `ObjectId` instances expose an internal `._id` `Uint8Array(12)` property—causing `enrichTasks` to treat the raw `ObjectId` as a `Task` document (`doc.project === undefined` → `BSONError`). Updated `enrichSingleTask` to check `!(taskOrId instanceof mongoose.Types.ObjectId) && taskOrId.taskKey !== undefined`, returned `String(createdDoc._id)` from `createTask`, ensured all reads/writes sharing a MongoDB `ClientSession` inside `runWithTransaction` execute sequentially (using `new Model(...).save({ session })` and `TaskEvent.insertMany(..., { session, ordered: true })`), and re-verified all `23/23` backend tests passing cleanly.

## 14. Resume Phase 11 after the Antigravity handover

### Prompt

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Project Handover from Antigravity to Codex

You are taking over an existing, partially completed software engineering take-home assessment project from another AI coding agent called Antigravity.

Antigravity exhausted its usage quota. Continue the existing project without restarting, replacing or unnecessarily refactoring completed work.

## 1. Project information

Project name: TaskFlow — Project & Task Management System

Tagline: Plan. Collaborate. Deliver.

Local workspace:
`[machine-local workspace path omitted]`

GitHub repository:
`https://github.com/Vaibhav16-cmd/TaskFlow`

Git branch: `main`

Last known committed and pushed commit:
`fae37b1 feat(backend): implement task management APIs, strict lifecycle, dependencies and immutable timeline`

The project is a take-home assessment for an interview process. Prioritize correctness, assignment compliance, security, maintainability, deployment and submission readiness.

The original deadline has passed, so avoid unnecessary delays and optional features.

## 2. Technology stack

Frontend:

- React
- Vite
- JavaScript
- Axios
- Existing component and styling system
- Oxlint
- Node.js automated tests

Backend:

- Node.js
- Express 5
- Mongoose 9
- MongoDB Atlas
- JWT authentication
- bcryptjs
- Helmet
- CORS
- Supertest
- Node.js test runner

Database:

- Main demo database: `taskflow`
- Isolated integration test database: `taskflow_test`
- Existing MongoDB Atlas cluster and environment configuration are already established.

Planned deployment:

- Frontend: Vercel
- Backend: Render
- Database: MongoDB Atlas

Do not change the technology stack.

## 3. Mandatory assignment requirements

The original assignment requires ten compulsory features:

1. Email/password authentication, Manager and Member roles, server-side RBAC.
2. Project management, membership management, archive and restore.
3. Task CRUD, priority, optional due date and same-project blocking dependencies.
4. Strict task lifecycle with valid transitions, blocked-state restoration and dependency completion restrictions.
5. Multiple assignees and My Tasks across accessible projects.
6. Server-side task search, filtering, sorting, pagination and total matching count.
7. Bulk status, assignee and due-date operations with partial success and filtered CSV export.
8. Dashboard KPIs, status breakdown, assignee workload and eight-week completion chart.
9. Immutable task timeline with creation, field changes, assignment/unassignment and comments.
10. Overdue alerts, navigation badge, personal dismissal and reappearance after due-date changes.

The assignment also requires:

- Public GitHub repository.
- Incremental and meaningful Git history.
- Working deployed application.
- Seeded demonstration data.
- Demo credentials for both roles.
- Completed SUBMISSION.md.
- Completed architecture, schema, plan, decisions and AI prompt documentation.
- Honest reporting of limitations, actual development time and AI-generated mistakes/corrections.

Read README.md and SUBMISSION.md for authoritative requirements.

Do not implement optional stretch features before all compulsory requirements are finished.

## 4. Completed development phases

Phases 1–7:

- Frontend foundation and application layout.
- Mock authentication and role-based UI.
- Dashboard analytics.
- Project CRUD, membership and archive/restore.
- Task CRUD, strict lifecycle, dependencies, assignees and immutable timeline.
- Global search, filters, sorting, pagination, bulk operations and CSV export.
- Overdue alerts, dismissal and reappearance.

All frontend compulsory features have been implemented in mock mode.

Phases 8–10:

- Express backend foundation.
- MongoDB Atlas connection.
- Mongoose User, Project, Task and TaskEvent models.
- Non-destructive demo seeding.
- JWT authentication and server-side RBAC.
- Role-scoped user directory.
- Project management APIs.
- Transactional project membership removal and task unassignment.
- Real task management APIs.
- Strict lifecycle validation.
- Dependency validation.
- Multiple assignees.
- My Tasks.
- Manager-only task soft deletion.
- Immutable timeline and comments.
- Transactional task mutations and audit events.
- Due-date revision and alert dismissal reset behavior.

Phase 10 was independently verified, committed and pushed.

Phase 10 verification baseline:

- Backend: 23/23 tests passed.
- Frontend: 32/32 tests passed.
- Frontend lint: zero warnings and errors.
- Frontend production build: successful.

## 5. Phase 11 — Current interrupted phase

Phase 11 implements:

- GET /api/tasks
- POST /api/tasks/bulk
- GET /api/tasks/export/csv
- GET /api/tasks/export alias, if present in the existing implementation.

Antigravity already implemented these features.

Known Phase 11 created or modified files:

- backend/src/utils/csvExport.js
- backend/src/services/taskService.js
- backend/src/controllers/taskController.js
- backend/src/routes/taskRoutes.js
- backend/tests/taskDiscoveryBulkCsv.test.js
- backend/package.json

Verify these paths and their actual contents.

The implementation reportedly includes:

- MongoDB aggregation-based global task discovery.
- Role-scoped visibility.
- Case-insensitive title and description search.
- Project, status, assignee, priority and overdue filters.
- Combined filters.
- Deterministic sorting.
- Null due dates handled consistently.
- Business-priority ordering.
- Server-side pagination.
- Total matching count.
- Per-task transactional bulk operations.
- Partial-success responses.
- Immutable timeline updates.
- Filtered CSV export across all matching pages.
- RFC-4180 CSV escaping.
- Spreadsheet formula-injection protection.
- 48 requested integration scenarios.

## 6. Last Antigravity execution report

Antigravity recovered the working tree on main at commit fae37b1.

It reported that all six Phase 11 implementation and test files were intact.

The previous backend test execution, task-1145, reportedly completed with 29/29 passing tests.

However, subsequent backend verification was cancelled, killed or exited with code 1.

The final backend execution, task-1180, was launched against taskflow_test but its result was not confirmed because Antigravity reached its quota.

Latest confirmed frontend results:

- Frontend regression: 32/32 passed in 16.46 seconds.
- Frontend lint: zero warnings and zero errors in 857 milliseconds.
- Production build: 2938 modules transformed in 16.76 seconds, exit code 0.

All five documentation files were awaiting Phase 11 updates.

Do not treat Phase 11 as fully completed until you independently verify its current state.

Do not assume the cause of the latest backend failure. Investigate actual output.

## 7. Immediate task — Resume Phase 11 only

### A. Recover and inspect the project

Read:

- README.md
- SUBMISSION.md
- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md
- Any existing AGENTS.md or repository-specific instructions.
- Backend and frontend package.json files.
- Existing Phase 11 implementation and tests.
- Relevant frontend task discovery and bulk-operation contracts.

Inspect the current Git state using read-only commands:

- git status
- git log --oneline -5
- git diff --stat
- git diff --check

Confirm that previous work remains intact.

Do not reset, discard, overwrite or revert existing uncommitted changes.

### B. Verify backend test execution

Before starting tests, check whether an earlier TaskFlow integration test process is still running.

Do not run multiple integration suites concurrently against the shared taskflow_test database.

Do not terminate unrelated Node.js processes.

Run:

`npm --prefix backend test`

Capture the complete test results and diagnose any failures.

Expected previous baseline: 29 backend tests across 8 suites.

Verify the actual count instead of assuming it.

If tests fail:

- Identify the exact failing test and root cause.
- Distinguish application bugs from environment or connectivity failures.
- Make targeted fixes only.
- Preserve previous working functionality.
- Rerun affected tests and the complete regression suite.
- Do not remove tests or weaken assertions simply to obtain passing results.

### C. MongoDB Atlas safety

The user's public IP has previously changed, causing Atlas TLS handshake failures, including SSL alert number 80.

If connectivity fails:

- Report the actual error.
- Check whether Atlas Network Access or another connection issue is responsible.
- Ask me to update the Atlas IP access list if required.
- Do not bypass TLS.
- Do not disable certificate validation.
- Do not weaken database security.
- Do not expose real credentials.

All integration tests must use the isolated taskflow_test database.

Never run destructive test cleanup against the main taskflow database.

Preserve existing database-name guards, targeted fixture cleanup, indexes, sequential test execution and guaranteed connection teardown.

Do not use dropDatabase.

### D. Verify Phase 11 requirements

Confirm that the implementation and tests genuinely cover:

Discovery:

- Authentication.
- Manager and Member visibility.
- Empty results for users without memberships.
- Archived and deleted task exclusion.
- Case-insensitive title and description search.
- Project, status, assignee, priority and overdue filters.
- Combined filters.
- Due-date sorting in both directions.
- Null due-date ordering.
- Business-priority sorting.
- Last-updated sorting.
- Deterministic pagination.
- Total matching count.
- Invalid query rejection.
- Unauthorized project filtering.
- Safe regex search.

Bulk operations:

- Successful status changes.
- Mixed legal and illegal transitions.
- Unfinished dependency rejection.
- Per-task authorization.
- Archived and deleted task rejection.
- Multiple assignee operations.
- Non-project assignee rejection.
- Due-date updates and clearing.
- DueDateRevision and alertDismissals behavior.
- Immutable timeline events.
- No misleading events for failed or no-op operations.
- Duplicate task ID handling.
- Individual transaction rollback without losing unrelated successful updates.

CSV export:

- Authentication and authorization.
- Manager and Member visibility.
- Matching search, filters and sorting.
- Export across all matching pages.
- Archived and deleted task exclusion.
- Correct escaping.
- Formula-injection protection.
- Empty export.
- Correct response headers.

Use the existing 48-scenario Phase 11 test suite as the baseline.

### E. Final regression verification

Run:

`npm --prefix backend test`

`npm --prefix frontend test`

`npm --prefix frontend run lint`

`npm --prefix frontend run build`

Report actual results, test counts, execution durations, failures, skipped tests and exit codes.

The existing Vite bundle-size warning is known. Do not introduce unrelated code-splitting refactoring during Phase 11.

### F. Complete Phase 11 documentation

Update all five files:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Record:

- Actual implementation and API contracts.
- MongoDB aggregation and query strategy.
- Authorization and visibility rules.
- Pagination and bulk request limits.
- Deterministic sorting.
- Per-task transaction boundaries.
- Partial-success handling.
- CSV export security and trade-offs.
- Actual errors and corrections.
- Actual test results.
- Known limitations.
- Active development time, where known.
- Antigravity quota interruption.
- Migration from Antigravity to Codex.

Preserve all previous development history.

Do not invent AI prompts, mistakes, decisions, implementation times or test results.

If previous active implementation time is unknown, explicitly record that it was not measured or could not be recovered.

The assignment requires at least one genuinely reversed decision. Preserve and verify any existing reversal rather than inventing one.

Keep SUBMISSION.md for final submission preparation.

## 8. Strict business rules

Task lifecycle:

- Backlog → In Progress.
- In Progress → In Review or Blocked.
- In Review → Done or Blocked.
- Blocked → exact previous status.
- Done → In Progress when reopened.
- Unfinished blocking tasks prevent completion.
- Generic task PATCH cannot bypass lifecycle validation.

Authorization:

- Managers can access all projects.
- Members can access only projects they belong to.
- Managers alone can create, edit, archive and restore projects, manage project memberships and delete tasks.
- Members can perform permitted task operations inside their accessible active projects.
- Archived projects are read-only.
- Only project members can be task assignees.
- Removing project membership must revoke task access and remove relevant assignments.

Timeline:

- Append-only.
- No editing or deleting timeline events or comments.
- Every actual mutation must have appropriate audit events.
- No fabricated events for failed or no-op mutations.

Overdue alerts:

- Only unfinished overdue tasks are eligible.
- Respect role and project visibility.
- Only assigned users may dismiss their personal alerts.
- Due-date changes invalidate previous dismissals.

Reuse existing service-layer validation and transaction logic.

## 9. Git restrictions — Mandatory

You are authorized to read and edit project source files and run tests.

You are NOT authorized to perform Git write operations.

Do not execute:

- git add
- git commit
- git push
- git reset
- git restore
- git checkout
- git switch
- git stash
- git clean
- git merge
- git rebase

Do not automatically create branches or modify repository history.

I will execute all staging, commits and pushes manually using external PowerShell.

Read-only Git inspection is permitted.

Ensure actual .env files remain ignored and untracked.

Never print database passwords, JWT secrets or connection strings containing credentials.

Previously exposed development credentials must be rotated before production deployment. Do not rotate or change them yourself during Phase 11.

## 10. Remaining roadmap — For context only

Phase 11:
Complete discovery, bulk operations and CSV verification, documentation and manual Git push.

Phase 12:
Real backend dashboard analytics and overdue alert APIs.

Phase 13:
Connect the existing React frontend to the real Express backend, switch VITE_USE_MOCK_API=false, and verify all service contracts.

Phase 14:
Full end-to-end testing of all ten compulsory requirements, authorization, persistence and production readiness.

Phase 15:
Deployment using Render, Vercel and MongoDB Atlas, seeded demo verification, final documentation and SUBMISSION.md completion.

Do not start Phase 12 without my explicit authorization.

## 11. Required final Phase 11 report

After completing Phase 11, provide:

1. Implementation summary and recovered project state.
2. Completed features and API contracts.
3. All created and modified files.
4. MongoDB query and authorization strategy.
5. Bulk partial-success and transaction behavior.
6. CSV export behavior and security.
7. Exact backend test results and scenario coverage.
8. Frontend regression, lint and build results.
9. Actual bugs encountered and corrections.
10. Essential manual verification commands.
11. Documentation updates.
12. Known limitations and trade-offs.
13. Actual active development time for your work.
14. Read-only Git audit and
````

</details>

### What I got

Recovered the existing discovery, bulk update and CSV work without rewriting it. Verified against the isolated Atlas database.

### What I corrected

Preserved transaction-aware blocker checks and fixed same-ID casing, CSV escaping and batch rollback behavior. The handover attachment ends mid-list and is kept as supplied.

## 15. Add server-side dashboard and overdue alerts

### Prompt

<details>
<summary>Read original prompt</summary>

````text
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
````

</details>

### What I got

Added role-scoped dashboard and alert APIs with revision-aware personal dismissal, plus live integration coverage.

### What I corrected

The first no-op test was wrong. It seeded midnight UTC then sent a date-only edit that normalizes to 18:00 UTC. Using the actual stored timestamp made the test a genuine no-op.

## 16. Connect the frontend to the live API

### Prompt

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Phase 13: Complete Real Frontend-Backend Integration

## 1. Current project state

Continue the existing TaskFlow project.

Project directory:
`[machine-local workspace path omitted]`

Repository:
`https://github.com/Vaibhav16-cmd/TaskFlow.git`

Branch: main

Latest verified commit:
`0930558 feat(backend): implement dashboard analytics and persistent overdue alert APIs`

Phase 12 has been manually committed and pushed. The working tree is clean and main is synchronized with origin/main.

Verified baseline:
- Backend: 39 tests verified.
- Frontend: 32 tests passed.
- Total: 71 tests.
- Frontend lint: zero warnings and errors.
- Production build: successful.
- All ten mandatory backend requirements implemented.
- All ten mandatory frontend requirements implemented in mock mode.
- MongoDB Atlas connected successfully.
- Backend health endpoint verified.
- Backend server running on localhost:5000.
- Frontend Vite server running on localhost:5173.

The frontend must now use the real backend instead of mock data.

## 2. Execution constraints

We must finish the complete working project today, including deployment and submission.

Conserve Codex usage and execution time.

- Implement Phase 13 only.
- Reuse existing code and previously inspected context.
- Do not rebuild the frontend or backend.
- Avoid unnecessary refactoring, UI redesign and new dependencies.
- Do not implement stretch features.
- Keep intermediate updates concise.
- Ask for user intervention only when genuinely necessary.
- Resolve implementation errors independently where possible.
- Do not weaken security or test assertions.
- Keep Git operations strictly read-only.
- Do not stage, commit, push, reset, stash, checkout, merge or rebase.
- The user will manually commit and push.
- Never expose or commit real credentials or environment secrets.
- Do not disable TLS verification or bypass database security.
- All automated database tests must use taskflow_test.
- Do not use dropDatabase.
- Preserve the existing demo database and seed records.
- Do not invent test results, implementation timings or documentation records.

## 3. Inspect integration contracts

Inspect the existing frontend API client, configuration, authentication context, services, relevant pages and backend route/controller contracts.

Prioritize:

- frontend/src/services/apiClient.js
- Authentication service and context.
- Project service.
- Task service.
- Dashboard service.
- Alert service.
- Application configuration and environment variables.
- Existing mock-versus-real API switching logic.
- Backend API response wrappers.
- Backend validation and error-response contracts.
- Existing tests.
- README.md and assignment requirements.

Use the actual existing file paths if they differ.

Create a concise internal mapping between every frontend service operation and its corresponding backend endpoint.

Do not assume that mock response structures exactly match backend response structures.

Resolve mismatches in one consistent adapter layer wherever practical.

## 4. API client and environment configuration

Complete the real API client.

Requirements:

- Use the existing configurable API base URL.
- Configure the local API URL as `http://localhost:5000/api`.
- Set `VITE_USE_MOCK_API=false` in the ignored local frontend environment file, using the actual existing configuration key.
- Ensure the real API is the intended production mode.
- Preserve mock mode for existing isolated tests where necessary.
- Never silently fall back to mock data when the real API fails.
- Attach the JWT Authorization header to protected requests.
- Handle JSON responses and CSV/blob downloads correctly.
- Preserve backend validation messages and error codes.
- Handle network errors, 401, 403, 404, 409, 422 and 500-series responses appropriately.
- Handle expired or invalid sessions without infinite redirects.
- Prevent stale requests from restoring invalid authentication state.
- Preserve loading, empty and error states.
- Do not expose secrets in frontend environment variables.
- Update frontend/.env.example with safe configuration placeholders if necessary.
- Verify CORS for the actual frontend origin.

Do not change production environment settings or deploy yet.

## 5. Integrate all ten mandatory requirements

### A. Authentication and role-based access

Connect real login and authenticated user retrieval:

- POST /api/auth/login
- GET /api/auth/me
- GET /api/users

Verify:

- Manager and Member login.
- Incorrect credentials show a meaningful error.
- JWT storage and authenticated requests.
- Session restoration after page refresh.
- Logout clears authentication state.
- Expired or invalid tokens are handled correctly.
- Manager-only controls remain restricted.
- Server authorization remains authoritative.
- Demo login shortcuts, if present, authenticate against the real backend rather than mock users.

### B. Project management

Connect project listing, details, creation, editing, membership management, archive and restore to their actual backend endpoints.

Verify:

- Managers can create and edit projects.
- Members see only projects they belong to.
- Project search works.
- Project owner and member information render correctly.
- Membership changes persist.
- Removing a project member reflects cascade task unassignment.
- Archived projects disappear from default views.
- Archived projects can be restored by Managers.
- Archived projects remain read-only.
- Project details refresh correctly after mutations.

### C. Task CRUD and dependencies

Connect all existing task pages and operations to the real backend.

Include:

- Project task listing.
- Task creation.
- Task details.
- Task editing.
- Manager-only deletion.
- Multiple assignees.
- Same-project blocking dependencies.
- My Tasks across projects.

Verify actual backend field names, ObjectIds, task keys, populated user objects and project objects.

Ensure task forms and detail pages use the correct request payloads.

Do not send protected fields or client-supplied actor identities.

### D. Strict task lifecycle

Connect the existing lifecycle controls to the real status endpoint.

Preserve:

- Backlog → In Progress → In Review → Done.
- Blocking from In Progress or In Review.
- Exact previous-state restoration when unblocking.
- Done reopening to the established destination.
- Unfinished blockers preventing completion.
- Server-side rejection of illegal transitions.

Display meaningful backend errors.

After successful mutations, refresh affected task details, timeline, lists and relevant derived state.

### E. Multiple assignees and My Tasks

Connect assignment and unassignment operations.

Verify:

- Multiple project members can be assigned.
- Non-project users cannot be assigned.
- My Tasks uses the authenticated identity.
- Assignment changes persist after refresh.
- Project membership changes update available assignees.
- User names and identifiers are mapped consistently.

### F. Task discovery, filtering and pagination

Connect GET /api/tasks.

Use the backend for:

- Title and description search.
- Project filter.
- Status filter.
- Assignee filter.
- Priority filter.
- Overdue filter.
- Combined filters.
- Due-date sorting.
- Priority sorting.
- Last-updated sorting.
- Pagination.
- Total matching count.

Do not apply a second client-side filtering or pagination layer to an already paginated server response.

Ensure query parameters match the backend contract.

Reset pagination appropriately when filters change.

Handle empty pages after task mutations.

Prevent stale search responses from overwriting newer results.

### G. Bulk operations and CSV export

Connect POST /api/tasks/bulk and the real CSV export endpoint.

Verify:

- Bulk status updates.
- Bulk assignee add/remove/replace according to the existing UI.
- Bulk due-date update and clearing.
- Partial-success responses.
- Per-task success and failure reasons.
- Existing 50-unique-task request limit.
- Refresh after partial success.
- Accurate selection state.

CSV export must:

- Use the current filters and sorting.
- Download all matching accessible records across pages.
- Use the real server-generated CSV.
- Preserve backend download headers where available.
- Handle empty exports and API errors.
- Avoid duplicating CSV generation in real mode.

### H. Dashboard analytics

Connect GET /api/dashboard.

Render the actual backend response for:

- Open tasks.
- Overdue tasks.
- Due this week.
- Completed this week.
- Five-status breakdown.
- Assignee workload.
- Eight-week completion chart.

Preserve role-scoped data and existing chart design.

Handle empty dashboards correctly.

Do not recompute inconsistent KPIs from a paginated task list.

### I. Immutable task timeline and comments

Connect the existing activity/timeline and comment endpoints.

Verify:

- Task creation events.
- Field changes with old/new values.
- Status transitions.
- Assignment and unassignment.
- Dependency changes.
- Comments.
- Actor information.
- Chronological ordering.

Ensure backend event DTOs are compatible with the existing timeline formatter.

Comments must persist after refresh.

Do not introduce editing or deletion of timeline entries.

### J. Overdue alerts

Connect GET /api/alerts or the established frontend-compatible alias.

Connect POST /api/alerts/:taskId/dismiss.

Verify:

- Role-scoped overdue alerts.
- Active and dismissed lists.
- Navigation badge count.
- Assignee-only dismissal.
- Personal dismissal persistence.
- Manager cannot dismiss an unassigned alert.
- Alert reappearance after actual overdue due-date changes.
- No-op due-date changes preserve dismissal.
- Completion and archive remove eligible alerts.
- Relevant mutations refresh the badge and alert list.

Use backend-calculated eligibility and counts rather than independently recreating the business rules in real mode.

## 6. Date and response consistency

Pay particular attention to:

- UTC week boundaries.
- Existing date-only normalization to 18:00 UTC.
- Optional and cleared due dates.
- Null due dates.
- ObjectId strings versus populated objects.
- Task and project response wrappers.
- Pagination metadata.
- Error payloads.
- Status and priority enum values.
- Timeline event formatting.
- Alert dismissal timestamps.

Do not introduce timezone conversions that accidentally shift calendar dates.

Prefer shared mapping helpers over scattered response transformations.

## 7. Real-mode verification

Add focused automated tests for the real API integration layer.

Cover:

1. Correct API base URL and request construction.
2. JWT Authorization header.
3. Login and session restoration.
4. Invalid-token handling.
5. Network and backend error normalization.
6. Project response mapping.
7. Task CRUD request and response mapping.
8. Lifecycle and dependency error handling.
9. Assignment and My Tasks mapping.
10. Server-side search/filter/sort/pagination parameters.
11. Bulk partial-success response mapping.
12. CSV blob/download handling.
13. Dashboard response mapping.
14. Timeline and comment mapping.
15. Alert list, dismissal and badge mapping.
16. No silent mock fallback in real mode.

Retain existing mock-mode regression tests.

Use mocked HTTP transport for focused frontend contract tests where appropriate, but do not treat those tests alone as proof of real full-stack integration.

Verify the actual running frontend and backend using available browser tooling or safe API smoke tests.

Use an isolated or disposable environment for destructive test operations. Do not modify canonical demo records unnecessarily.

If browser verification is unavailable, report the limitation and provide exact manual steps for the user.

## 8. Local server handling

The user has already started both local servers.

- Backend: localhost:5000.
- Frontend: localhost:5173.

Check existing server availability before starting additional processes.

Do not start duplicate servers or kill unrelated processes.

If changing the frontend environment file requires a Vite restart, tell the user exactly which terminal to restart.

Use `/api/health` for backend health checks, not `/api`.

If Atlas connectivity fails, inspect the actual error and request only necessary network access or user intervention.

If a build encounters OneDrive write restrictions, request narrowly scoped permission.

## 9. Full regression verification

After integration is complete, run:

`npm --prefix backend test`

`npm --prefix frontend test`

`npm --prefix frontend run lint`

`npm --prefix frontend run build`

Run targeted tests during development and one complete regression at phase completion.

Preserve the previous 39 backend and 32 frontend test scenarios.

Report actual counts, failures, cancellations, skips, durations and exit codes.

If a transient database connection error cancels a suite, rerun the affected suite and accurately document the outcome.

Do not report cancelled tests as passed.

## 10. Documentation

Update the existing five documentation files concisely:

- docs/architecture.md: real frontend-backend request flow and environment configuration.
- docs/schema.md: actual mapping or schema changes, if any.
- docs/plan.md: Phase 13 progress, measured results and remaining work.
- docs/decisions.md: actual integration decisions and trade-offs.
- docs/ai-prompts.md: record this prompt, implementation outcomes and genuine corrections.

Do not invent decisions or duplicate existing documentation unnecessarily.

Do not finalize SUBMISSION.md yet.

## 11. Final acceptance criteria

Phase 13 is complete only when:

- Real API mode is enabled locally.
- All ten mandatory frontend features are connected to backend endpoints.
- No real-mode operation silently uses mock data.
- Authentication works with real demo accounts.
- Data persists in MongoDB.
- Server-side authorization remains enforced.
- Existing regression tests pass.
- New integration-layer tests pass.
- Lint and production build succeed.
- Any unverified browser workflows are explicitly identified.
- No critical integration blocker remains.

## 12. Final report and Git handoff

Provide a concise report containing:

1. Features integrated, with a ten-requirement status table.
2. Files created and modified.
3. Automated tests and actual outcomes.
4. Lint and production build results.
5. Actual real-mode browser/API verification performed and exact manual steps still required.
6. Known limitations, fixes, decisions, actual measured time and remaining work.
7. Exact Git staging, commit and push commands.

Perform a read-only Git audit and verify environment files remain ignored and untracked.

Recommended commit message:

`feat(frontend): integrate all application workflows with live backend APIs`

Do not stage, commit or push.

Stop after completing Phase 13. Do not begin deployment or Phase 14 until authorized.

Begin Phase 13 now.
````

</details>

### What I got

Enabled live mode, normalized errors, integrated CSV Blob downloads, and covered request shapes with frontend contract tests.

### What I corrected

The first badge refresh implementation triggered two React lint warnings. Used an abort signal and replayed the badge flow in the browser.

## 17. Verify the ten goals in a disposable browser environment

### Prompt

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Phase 14: Final End-to-End Verification and Bug Fixes

Phase 13 has been successfully committed and pushed.

Current Git state:
- Branch: main
- Latest commit: 8a9aaac
- Working tree: clean
- Local and remote branches synchronized
- Frontend: http://localhost:5173
- Backend: http://localhost:5000/api
- Frontend is running in real API mode.
- Previous automated results: 39 backend tests, 32 frontend mock regression tests and 12 frontend API contract tests passed.

We must finish the complete working project today. Be efficient with time and model usage. Avoid unnecessary repeated tests, excessive analysis, unrelated refactoring and optional features.

## Objective

Complete Phase 14 only: verify all mandatory requirements through real browser workflows, fix genuine defects, and establish deployment readiness.

## 1. Initial checks

- Read README.md, SUBMISSION.md and the existing five documentation files.
- Confirm the current Git state using read-only commands.
- Confirm frontend, backend and MongoDB connectivity.
- Confirm real API mode is enabled.
- Reuse existing running servers where possible.
- Do not repeat already successful read-only browser checks unless necessary.

## 2. Safe testing environment

Use a disposable, isolated, seeded browser-testing environment where possible.

- Do not modify or delete original demo records.
- Do not use production data for destructive testing.
- Do not drop any database.
- Do not bypass TLS or database security.
- Do not expose database credentials, JWT secrets or environment file contents.
- Keep automated tests restricted to the guarded taskflow_test database.
- Avoid running browser tests and automated database fixture cleanup concurrently against the same database.
- If isolation cannot be established safely, report the blocker before performing destructive operations.

## 3. Browser verification

Use the actual TaskFlow UI and live Express APIs. Do not substitute mock data.

### Authentication and authorization

- Verify Manager and Member login.
- Verify protected routes and session restoration.
- Verify role-specific controls.
- Confirm Members cannot perform Manager-only operations.

### Project management

- Create a uniquely named disposable project.
- Edit its name and description.
- Add the demo Member.
- Verify project membership and Member visibility.
- Verify archive and restore.
- Verify archived projects retain their data.

### Task management

- Create at least two disposable tasks in the test project.
- Edit title, description, priority and due date.
- Assign multiple project members.
- Verify My Tasks.
- Add and remove blocking dependencies.
- Verify Manager-only task deletion.

### Strict lifecycle

Verify:

- Backlog → In Progress → In Review → Done.
- In Progress → Blocked → In Progress.
- In Review → Blocked → In Review.
- Done → In Progress.
- Illegal transitions are unavailable or rejected.
- Unfinished dependencies prevent completion.
- Completing the blocker permits the dependent task to finish.

### Search, filters and sorting

Verify:

- Title and description search.
- Combined filters.
- Project, status, assignee and priority filters.
- Overdue-only filter.
- Due-date, priority and last-updated sorting.
- Pagination and matching count.
- Filter reset.

Reuse Phase 13 evidence for previously verified behavior where appropriate.

### Bulk operations and CSV

- Perform a bulk status update containing both a valid and an invalid task transition.
- Verify partial success and individual failure reasons.
- Verify bulk assignee changes.
- Verify bulk due-date changes and clearing.
- Verify CSV export respects active filters and includes matches across pages.

### Dashboard

- Verify open, overdue, due-this-week and completed-this-week counts.
- Verify status breakdown, assignee workload and eight-week completion chart.
- Verify dashboard changes after task mutations.

### Immutable timeline

- Verify task creation and field-change events.
- Verify assignment, dependency and status events.
- Add a comment.
- Refresh and confirm comment persistence.
- Confirm no edit or delete controls exist for timeline entries.

### Overdue alerts

- Create an overdue task assigned to the demo Member.
- Verify alert appearance and navigation badge.
- Dismiss the alert as its assignee.
- Refresh and verify persistence.
- Save an unchanged due date and verify the alert remains dismissed.
- Change the due date to another past date and verify the alert reappears.
- Verify unauthorized dismissal is rejected.

### Membership removal

- Remove the Member from the disposable project.
- Verify automatic unassignment from its tasks.
- Verify corresponding timeline events.
- Verify the Member loses project and task access.

## 4. Fix discovered defects

If a mandatory workflow fails:

- Identify the root cause.
- Apply the smallest maintainable fix.
- Add a focused regression test when appropriate.
- Recheck the failed workflow.
- Do not redesign the application.
- Do not introduce stretch features.
- Do not weaken server-side authorization or lifecycle validation.

## 5. Final regression

After all fixes, run each complete verification command once:

```powershell
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

Report actual test counts, failures, cancellations, skips, durations and exit codes.

If Atlas access fails because of a changed public IP, report the issue immediately rather than repeatedly retrying.

The existing bundle-size warning is acceptable unless it causes an actual application failure.

## 6. Deployment readiness

Perform a focused review of:

- Environment variable configuration.
- Production CORS configuration.
- Frontend API base URL.
- Backend start command.
- Health endpoint.
- SPA route refresh requirements.
- Secret handling.
- Demo seed readiness.
- Dependency and runtime requirements.

Report any deployment blockers. Do not deploy yet.

## 7. Documentation

Update the existing documentation files where appropriate:

- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Record actual testing outcomes, actual fixes, limitations and decisions.

Do not fabricate development time, test results, prompts or decisions.

Reserve final SUBMISSION.md completion for Phase 15.

## 8. Git restrictions

Git must remain strictly read-only.

Allowed: git status, git diff, git log, git check-ignore and other read-only inspections.

Do not run git add, git commit, git push, git reset, git checkout or other Git write operations.

I will manually commit and push.

## 9. Final report

Provide one concise but complete report containing:

1. All ten mandatory requirements with browser verification status.
2. Bugs discovered and fixes applied.
3. Files created or modified.
4. Automated test, lint and build results.
5. Test-data isolation and cleanup status.
6. Remaining limitations and deployment readiness.
7. Exact manual Git staging, commit and push commands.

Clearly distinguish actual browser verification, automated integration tests and unverified behavior.

Recommended commit message if changes are made:

test: complete end-to-end verification and fix integration defects

If no code changes are necessary, do not manufacture changes.

Stop after Phase 14. Do not start Phase 15 until I confirm.
````

</details>

### What I got

Exercised both roles and write flows on a loopback stack backed by guarded test fixtures. Removed the disposable records and ran the final full regression.

### What I corrected

The browser showed the login handler and authenticated render competing on a protected URL. Kept one redirect to the saved location and replayed it with query, fragment and reload.

## 18. Prepare the Render and Vercel deployment

### Prompt

<details>
<summary>Read original prompt</summary>

````text
# TaskFlow — Phase 15.1: Production Deployment Preparation

Phase 14 has been completed, committed and pushed successfully.

Current project state:

- Repository: [https://github.com/Vaibhav16-cmd/TaskFlow](https://github.com/Vaibhav16-cmd/TaskFlow)
- Branch: main
- Latest commit: 9031ee5
- Working tree: clean
- All ten mandatory requirements verified through live browser workflows.
- Backend tests: 39/39 passed.
- Frontend mock tests: 32/32 passed.
- Frontend API contract tests: 12/12 passed.
- Lint: zero warnings and errors.
- Production build: successful.

We must finish deployment and submission today while conserving Codex usage.

## Objective

Prepare TaskFlow for production deployment using Render for the Express backend, Vercel for the React frontend, and the existing MongoDB Atlas cluster.

Do not add features, redesign the application or perform unrelated refactoring.

## 1. Backend deployment preparation

Inspect the existing backend configuration and verify:

- Production start command.
- Node.js runtime compatibility.
- Host-provided PORT support.
- Appropriate production network binding.
- MongoDB Atlas connection.
- Production environment validation.
- Exact-origin CORS configuration through CLIENT_URL.
- JWT configuration.
- Health and readiness endpoints.
- Non-destructive demo seed command.

Provide the exact Render dashboard configuration, including root directory, build command, start command, runtime, health check path and required environment variable names.

Do not print actual secrets.

## 2. Frontend deployment preparation

Inspect the frontend configuration and:

- Create frontend/vercel.json with the necessary SPA rewrite if it does not already exist.
- Ensure nested routes work on direct visits and refresh.
- Verify VITE_API_BASE_URL supports the hosted backend HTTPS URL ending in /api.
- Ensure VITE_USE_MOCK_API=false is supported in production.
- Confirm the build output directory.
- Confirm no backend secrets are included in frontend configuration.

Provide exact Vercel dashboard configuration.

## 3. Production security

Verify that:

- Both local .env files remain ignored and untracked.
- Environment example files contain placeholders only.
- Database credentials and JWT secrets are never bundled into frontend assets.
- Production CORS does not unnecessarily allow arbitrary origins.
- Production deployment does not require TEST_MONGODB_URI unless genuinely necessary.
- No TLS verification bypasses are present.
- The demo seed does not delete existing data.
- Automated tests cannot accidentally target the production database.

I will manually rotate the previously exposed database credentials and JWT secret.

Do not change or expose my actual credentials.

## 4. Deployment configuration files

Create or modify only files genuinely necessary for deployment.

Avoid unnecessary infrastructure files and dependencies.

If the existing configuration already satisfies a requirement, do not rewrite it.

## 5. Verification

Run focused checks for any changed deployment configuration.

Run the frontend production build if frontend configuration changes.

Do not repeat the full Atlas regression suite unless backend application behavior changes.

## 6. Documentation

Update relevant deployment instructions in README.md and the existing documentation files where appropriate.

Record actual decisions and actions in docs/ai-prompts.md.

Do not mark deployment as successful before the hosted application is verified.

Do not finalize SUBMISSION.md with placeholder or invented live URLs.

## 7. Git restrictions

Git remains strictly read-only.

Do not run git add, git commit, git push, git reset or other Git write commands.

I will manually commit and push.

## 8. Final report

Provide:

1. Deployment readiness status.
2. Files created or modified.
3. Exact Render configuration.
4. Exact Vercel configuration.
5. Required environment variable names and safe example values.
6. Exact non-destructive seed command.
7. Security checks and remaining blockers.
8. Focused verification results.
9. Exact manual Git commands.
10. Recommended deployment order, including how to configure CORS once the Vercel URL is known.

Do not create hosting accounts or deploy automatically. I will perform the hosting dashboard steps manually with guidance.

Stop after Phase 15.1.
````

</details>

### What I got

Added the SPA rewrite, an explicit bind, exact-origin production validation and the manual dashboard settings.

### What I corrected

The first production validation test showed that Node's URL parser accepts a wildcard hostname. Added a separate wildcard check and reran the focused suite. The later hosted readiness check is recorded in the plan.

## 19. Audit the submission documents

### Prompt

<details>
<summary>Read original prompt</summary>

````text
# Phase 16A — Final Documentation Correction and Assignment Compliance Audit

We have successfully developed and deployed TaskFlow. An independent reviewer has identified significant documentation issues that must be corrected before submission.

## 1. Project context

Main project directory:
[machine-local workspace path omitted]

GitHub:
https://github.com/Vaibhav16-cmd/TaskFlow

Live frontend:
https://task-flow-gamma-rouge.vercel.app/

Live backend:
https://taskflow-api-u6wf.onrender.com

Backend health endpoint:
https://taskflow-api-u6wf.onrender.com/api/health?ready=true

Technology stack: React, Vite, Node.js, Express.js, MongoDB Atlas, Mongoose, JWT, Vercel and Render.

## 2. Strict working rules

- Verify that you are working in the main TaskFlow repository.
- Do not access or modify the experimental TaskFlow-main project.
- Git operations must remain read-only.
- Do not run git add, commit, push, reset, checkout, stash or destructive Git commands.
- Do not modify frontend or backend application code during this documentation phase.
- Do not modify production database records.
- Do not expose database credentials, JWT secrets or private environment variables.
- Do not fabricate development hours, prompts, test results, decisions or personal reflections.
- Preserve all existing functionality.
- Read the actual files before making corrections.
- Use the original assignment README and original documentation templates as the authoritative requirements. Retrieve the initial versions through read-only Git history if necessary.

## 3. Independent reviewer feedback

The reviewer identified the following issues:

1. SUBMISSION.md is still the blank template and is byte-identical to the first commit. The brief calls it "the first file we open".

2. SUBMISSION.md needs repository and live application links, demo credentials for both roles, the stack table, all ten goals, actual time spent, Render cold-start information and both reflection answers.

3. docs/plan.md is stale. Day 2 says In Progress and Day 3 says Pending. The last five phases have no actual time recorded.

4. The cuts section only lists stretch goals that were never started.

5. The documentation reads like AI-generated phase logs instead of the developer's reasoning. The five files together are approximately 145 KB.

6. architecture.md and schema.md should answer the original stub questions concisely in approximately one or two pages each.

7. decisions.md entries 16–20 do not follow the Chose / Rejected / Why format.

8. ai-prompts.md entry 15 pastes a full prompt using top-level Markdown headings, breaking document structure.

9. ai-prompts.md entries 1–13 summarize prompts rather than recording the actual prompts.

10. The reversed decision is weak because it occurred during planning before implementation.

11. The alert decision documentation appears inconsistent with alertService.js, which matches dismissals using dueDateRevision.

Investigate and correct every issue based on actual evidence.

## 4. Complete SUBMISSION.md

Preserve the original template's structure.

Include:

- Public GitHub repository URL.
- Live Vercel application URL.
- Backend URL and health endpoint as useful additional reviewer information.
- Render free-tier cold-start note explaining that the first request after inactivity may take approximately one minute or longer.
- Demo credentials for both roles.

Manager:
Email: manager@taskflow.demo
Password: DemoManager!26

Member:
Email: member@taskflow.demo
Password: DemoMember!26

Verify these credentials against the seed implementation without exposing private infrastructure secrets.

Complete the stack table and explain why each technology was selected.

Map all ten original assignment goals to actual implementation and test evidence.

Use Done, Partial or Not done honestly. Distinguish implementation, automated testing and production verification.

For actual time spent, use reliable existing records. If information is missing, identify the exact information Vaibhav must provide. Do not substitute the assignment's suggested 12-hour budget for actual time spent.

Draft both reflection answers based on genuine technical limitations and trade-offs, and flag them for Vaibhav's personal confirmation.

## 5. Rewrite docs/architecture.md

Make this a concise technical explanation rather than a phase-by-phase implementation log.

Answer all original questions:

- What are the moving pieces and how do they communicate?
- Where does each piece run?
- What is the request path for one representative action, end to end?
- What did we decide not to build and why?

Use one representative task status transition as the end-to-end example if supported by the actual implementation.

Explain the frontend, API client, JWT authentication, authorization, controllers, services, Mongoose, MongoDB, validation and immutable activity events.

Describe the actual deployed architecture.

Verify every technical statement against the source code.

Target approximately one or two pages of concise technical content.

## 6. Rewrite docs/schema.md

Inspect every actual Mongoose model and relevant index.

Answer all original questions:

- Collections, fields and data types.
- Required fields, defaults, enums and indexes.
- One-to-many and many-to-many relationships.
- Database-enforced constraints versus application-enforced constraints.
- Deliberate denormalization.
- What would break first at 100 times the current data volume?

Clearly distinguish MongoDB indexes and database guarantees from Mongoose validation and application business rules.

Explain task dependencies, multiple assignees, project membership, immutable task events, soft deletion and overdue dismissal revision tracking wherever implemented.

Do not invent collections or fields.

Target approximately one or two pages using compact tables where appropriate.

## 7. Correct docs/plan.md

- Remove outdated In Progress and Pending labels for completed work.
- Organize the development into meaningful sessions.
- Explain why the implementation order was selected.
- Compare original estimates with actual effort where evidence exists.
- Explain real delays, implementation difficulties and changes in scope.
- Separate intentionally excluded optional features from work genuinely deferred or cut due to time constraints.
- If no started feature was cut, say so honestly.
- Do not invent precise historical durations.
- Identify any time information requiring Vaibhav's confirmation.
- Remove repetitive test logs and phase completion reports.

## 8. Rewrite docs/decisions.md

Retain meaningful decisions that actually shaped the application.

Every retained decision must follow:

### Decision title

- Chose:
- Rejected:
- Why:

Where applicable, include consequences and limitations.

Correct entries 16–20 or consolidate them into fewer meaningful decisions.

The original assignment requires at least five genuine decisions, not an unnecessarily long list.

Investigate Git history to find a genuine decision that was reversed after implementation.

Potential candidates to investigate:

- Database test cleanup initially using dropDatabase, later replaced by targeted collection cleanup after Atlas permission failures.
- Frontend mock-first architecture later replaced by live API integration.
- Any actual change to overdue dismissal persistence.

Do not automatically classify planned mock-to-live migration as a reversed decision.

The dropDatabase-to-targeted-cleanup change may be a strong genuine reversal if the actual implementation history confirms it.

For the selected reversal, include:

- Original implemented approach.
- Evidence of the original approach.
- Problem encountered.
- Later reversed: what changed and why.
- Evidence of the replacement.
- Resulting trade-off.

If the original implementation was never committed, use authentic available development records and identify that evidence accurately.

## 9. Verify overdue alert documentation

Inspect:

- alertService.js
- Task model
- Task update service
- Bulk due-date update implementation
- Alert dismissal implementation
- Relevant tests

Determine exactly:

- Where dueDateRevision is stored.
- When it increments.
- Whether unchanged due dates leave the revision unchanged.
- How dismissals are stored.
- How alertService matches dismissals against revisions.
- Whether old dismissals are physically removed, logically invalidated or both.
- How concurrent due-date changes are handled.

Correct all inconsistent descriptions across the documentation.

Do not change working application logic merely to match outdated documentation.

If you discover a genuine implementation bug, report it for Phase 16B.

## 10. Correct docs/ai-prompts.md

Preserve authentic AI usage records in chronological order.

Use the original required structure:

## What I was trying to achieve

### Prompt

### What I got

### What I corrected

For each significant prompt:

- Include the actual prompt text, recovered from available conversation history or existing records.
- Preserve its original wording.
- Explain what the AI produced.
- Explain what was incorrect and how it was corrected.
- Include at least one genuine incorrect AI response and correction.

Fix entry 15 by placing its original prompt inside an appropriately fenced block so its headings do not break the surrounding Markdown structure.

Do not reconstruct summarized prompts and falsely present them as verbatim originals.

If actual prompts for entries 1–13 are unavailable, list exactly which prompts must be recovered from Vaibhav's ChatGPT or Antigravity conversations.

Keep the record useful and readable without removing genuine prompt evidence.

## 11. Cross-document consistency audit

Compare all six required documentation files against:

- Original assignment requirements.
- Current frontend implementation.
- Current backend implementation.
- Actual database models.
- Environment variable configuration.
- Test files and available test results.
- Deployment configuration.
- Git history.

Look for:

- Incorrect API endpoints.
- Incorrect database fields.
- Contradictory business rules.
- Outdated implementation status.
- Incorrect test counts.
- Incorrect role permissions.
- False claims about security.
- Broken Markdown structure.
- Broken links.
- Blank template placeholders.
- Repetitive phase reports.
- Unsupported claims.
- Exposed private credentials.

Use concise, natural technical English appropriate for a student developer explaining their own project. Avoid generic promotional language.

Do not remove evidence merely to reduce file size.

## 12. Final verification

Run read-only Git status and diff checks.

Verify that only intended documentation files were modified.

Check Markdown structure and remaining placeholders.

Report the before-and-after size of each documentation file.

Do not commit or push.

## 13. Required final report

Provide:

1. Original assignment compliance checklist.
2. Every reviewer issue and its resolution.
3. Files modified and important changes.
4. Evidence supporting the genuine reversed decision.
5. Exact dueDateRevision and dismissal behaviour.
6. Additional documentation or code inconsistencies discovered.
7. Missing information requiring Vaibhav's confirmation.
8. Before-and-after documentation sizes.
9. Verification results and remaining limitations.
10. Exact Git commands for committing the documentation after approval.

Stop after Phase 16A. Do not begin application code modifications until I approve the report.
````

</details>

### What I got

Rewrote the submission documents, checked both hosted roles with read-only calls, and traced the redirect reversal and alert revision behavior to the implementation.

### What I corrected

Separated the reported Atlas reset failure from the committed replacement, marked missing original prompts and time records, and fenced the Phase 12 request so its internal headings remain literal.

## 20. Audit the application and its security

<details>
<summary>Read original prompt</summary>

````text
# Phase 16B — Comprehensive TaskFlow Code, Security and Functional Audit

Phase 16A documentation correction is complete, but the six documentation files remain uncommitted.

Now perform a comprehensive technical audit of the main TaskFlow project before final submission.

## 1. Project and safety boundaries

Main repository:
C:\Users\vaibh\OneDrive\Desktop\TaskFlow

GitHub:
https://github.com/Vaibhav16-cmd/TaskFlow

Production frontend:
https://task-flow-gamma-rouge.vercel.app/

Production backend:
https://taskflow-api-u6wf.onrender.com

Strict rules:

- Work only in the main TaskFlow repository.
- Do not access or modify the experimental TaskFlow-main project.
- Preserve all six uncommitted documentation changes from Phase 16A.
- Git operations must remain read-only.
- Do not commit, push, stage, reset, stash or discard changes.
- Do not modify production database records.
- Use isolated test databases with explicit database-name safety guards.
- Never use dropDatabase.
- Do not expose secrets or private environment variables.
- Do not disable TLS verification or weaken authorization.
- Do not redesign the UI or introduce optional stretch features.
- Do not perform unnecessary refactoring.
- During this phase, investigate and report bugs. Do not modify application source code until I approve the findings.
- Temporary reproduction scripts must not become unintended repository changes.

## 2. Establish the baseline

Inspect:

- Current Git status and latest commits.
- Original assignment README and submission requirements.
- Frontend and backend package configuration.
- All application source directories.
- Database models and indexes.
- API routes, middleware, controllers and services.
- Existing automated tests.
- Deployment configuration.
- All six corrected documentation files.

Previously recorded regression baseline:

- 39 backend tests passed.
- 32 frontend mock tests passed.
- 12 frontend API contract tests passed.
- 83 total tests passed.
- A later focused foundation run passed six tests.

Verify current test inventory rather than assuming the counts are unchanged.

## 3. Investigate the known ObjectId bug

Phase 16A reproduced a dependency lookup issue:

An existing blocker's valid uppercase ObjectId can return DEPENDENCY_NOT_FOUND, while its lowercase spelling succeeds.

Investigate:

- Exact root cause.
- Affected file and function.
- Whether MongoDB ObjectId comparison is incorrectly performed using case-sensitive raw strings.
- Whether the issue also affects task IDs, project IDs, assignee IDs, membership IDs, bulk operations and alert IDs.
- Whether mixed-case IDs can bypass duplicate detection, self-dependency checks or authorization.
- Whether canonical ObjectId normalization would resolve the issue.

Create a safe reproduction and propose the smallest appropriate fix.

Do not assume this issue is limited to dependency lookup.

## 4. Audit all ten mandatory assignment goals

### Goal 1 — Accounts and roles

Check:

- Correct and incorrect login credentials.
- Invalid, expired and missing JWT.
- Password hashing and response sanitization.
- Server-side manager/member authorization.
- Unauthorized direct API access.
- Session restoration after refresh.
- Sign-out behaviour.
- Protected-route redirects.
- Previously fixed deep-link redirect behaviour.

Investigate the earlier user report that clicking Sign Out did not redirect to the login page.

Determine whether this remains reproducible.

### Goal 2 — Projects and membership

Check:

- Project creation and editing.
- Duplicate and case-sensitive project keys.
- Required field validation.
- Ownership and membership rules.
- Unauthorized member access.
- Archive and restore.
- Archived projects excluded from default views.
- Preservation of tasks and history.
- Membership removal and automatic task unassignment.
- Concurrent membership and assignment updates.

### Goal 3 — Task management

Check:

- Task creation, reading, editing and deletion.
- Exactly one project per task.
- Unique task keys.
- Required fields and invalid values.
- Optional due dates and invalid dates.
- Priority validation.
- Manager-only deletion.
- Soft-deleted task visibility.
- Tasks belonging to archived projects.
- Consistency between frontend validation and backend validation.

### Goal 4 — Strict lifecycle and dependencies

Verify the complete transition matrix:

- Backlog to In Progress.
- In Progress to In Review.
- In Review to Done.
- Blocking from In Progress and In Review.
- Unblocking to the exact previous state.
- Reopening Done tasks.
- Rejection of illegal jumps.
- Rejection of completion with unfinished blockers.

Also investigate:

- Self-dependencies.
- Duplicate dependencies.
- Cross-project dependencies.
- Deleted blockers.
- Mixed-case ObjectIds.
- Concurrent dependency and status updates.
- Consistency between individual and bulk transitions.

Distinguish mandatory dependency correctness from optional advanced cycle detection.

### Goal 5 — Multiple assignees and My Tasks

Check:

- Multiple assignees on one task.
- Assignment restricted to project members.
- Duplicate assignment prevention.
- Removal of an assignee.
- Membership-removal cascade.
- My Tasks across multiple projects.
- Archived and deleted task exclusion.
- Role-scoped visibility.

### Goal 6 — Search, filtering, sorting and pagination

Check:

- Title and description search.
- Combined filters.
- Project, status, assignee, priority and overdue filters.
- Literal handling of special search characters.
- Invalid query parameters.
- Sorting in both directions.
- Null due dates.
- Deterministic sorting.
- Pagination boundaries and total counts.
- Empty results.
- Page recovery after mutations.
- Superseded search requests.
- Member visibility across all queries.

### Goal 7 — Bulk operations and CSV export

Check:

- Bulk status changes.
- Bulk assignee changes.
- Bulk due-date changes and clearing.
- Mixed valid and invalid tasks.
- Partial success with individual reasons.
- Duplicate task IDs, including mixed-case ObjectIds.
- Unauthorized and deleted tasks.
- Dependency enforcement.
- No-op operations.
- Timeline event consistency.
- Transaction behaviour.
- CSV export of all filtered results, not just the current page.
- CSV escaping, formula injection protection and Unicode handling.

### Goal 8 — Dashboard

Check:

- Open-task counts.
- Overdue-task counts.
- Due-this-week counts.
- Completed-this-week counts.
- All five status categories.
- Workload by assignee.
- Multiple-assignee counting.
- Eight-week completion chart.
- UTC date boundaries.
- Reopened and repeatedly completed tasks.
- Archived and deleted task exclusion.
- Manager/member scope.
- KPI consistency after writes.

### Goal 9 — Immutable timeline

Check:

- Task creation events.
- Field changes with old and new values.
- Actor identity and timestamps.
- Assignment and unassignment events.
- Status changes.
- Comments.
- Bulk-operation events.
- Membership-removal events.
- Transaction consistency between task writes and event writes.
- Absence of supported event edit/delete operations.
- Event ordering and persistence.

Specifically investigate why seeded tasks such as HLTH-4 and FINX-5 previously displayed zero activity events.

Determine whether this is incomplete seed history, a query bug or a task creation bug.

Do not manufacture historical audit events or modify production seed records during the audit.

### Goal 10 — Overdue alerts

Check:

- Overdue unfinished tasks.
- Navigation badge counts.
- Personal dismissal.
- Assignee-only dismissal authorization.
- Persistence after refresh and relogin.
- Equal normalized due dates preserving dismissals.
- Actual due-date changes incrementing dueDateRevision.
- Physical dismissal cleanup and revision matching.
- Concurrent dismissal and due-date updates.
- Reappearance after due-date changes.
- Completed, archived and deleted task exclusion.
- Consistency between dashboard overdue counts and personal alert dismissal.

## 5. Security audit

Inspect for:

- Broken object-level authorization.
- Manager-only endpoint bypasses.
- MongoDB query injection.
- Unsafe request-body spreading and mass assignment.
- Unvalidated ObjectIds.
- Unexpected request fields.
- JWT validation weaknesses.
- Password exposure.
- Sensitive information in errors or logs.
- Hardcoded infrastructure secrets.
- Accidentally tracked environment files.
- CORS misconfiguration.
- Unsafe HTML rendering and XSS.
- CSV injection.
- Missing or ineffective request limits.
- Relevant dependency vulnerabilities.

Distinguish confirmed vulnerabilities from general production-hardening recommendations.

Do not run npm audit fix or upgrade dependencies automatically.

## 6. Frontend and UX audit

Check:

- Broken routes and navigation links.
- Authentication redirects.
- Browser refresh on nested routes.
- Loading, error and empty states.
- Duplicate form submissions.
- Stale UI after mutations.
- Incorrect role-based controls.
- API error messages.
- Browser console errors.
- Failed network requests.
- Reasonable desktop and mobile usability.
- Forms and modal behaviour.
- CSV downloads.
- Alert badge synchronization.
- Production configuration using the real API.

Preserve the current design.

## 7. Database and data integrity audit

Inspect:

- Actual schema fields and indexes.
- Unique constraints.
- References and relationships.
- Application-enforced integrity rules.
- Transaction boundaries.
- Race conditions.
- Atomic task-key generation.
- Orphaned references.
- Soft deletion.
- Membership removal.
- Immutable timeline writes.
- Alert revision consistency.
- Test database isolation.
- Idempotent seed behaviour.

Do not perform destructive operations or production writes.

## 8. Deployment audit

Perform safe read-only production checks:

- Vercel frontend availability.
- Render readiness endpoint.
- MongoDB connection status.
- Manager and Member demo authentication.
- Role-scoped project and task reads.
- Dashboard and alert reads.
- SPA nested-route loading.
- Exact production CORS origin.
- Correct frontend API base URL.
- No production mock API fallback.
- Cold-start behaviour where observable.

Do not create, edit, delete, archive, dismiss or comment on production records.

## 9. Testing strategy

Use existing automated tests and isolated browser testing.

- Run focused reproductions for suspected defects.
- Run one full regression baseline.
- Run frontend lint and production build.
- Run safe dependency vulnerability checks.
- Record exact commands and actual results.
- Report failures, cancellations, skipped tests and infrastructure errors separately.
- Do not claim a scenario passed if it was only inspected.
- Do not repeatedly run full suites without a reason.

## 10. Documentation consistency

Verify the corrected documentation against the actual source.

Identify any remaining:

- Incorrect endpoint descriptions.
- Incorrect field names.
- Contradictory role permissions.
- Unsupported test claims.
- Missing mandatory requirements.
- Incorrect deployment information.
- Unresolved placeholders.
- Incorrect descriptions of decisions or business logic.

Preserve the Phase 16A documentation changes.

## 11. Required audit report

For every finding, provide:

- Finding ID.
- Severity: Critical, High, Medium or Low.
- Mandatory requirement affected.
- File path and line number.
- Root cause.
- Reproduction steps.
- Expected behaviour.
- Actual behaviour.
- Evidence.
- Proposed minimal fix.
- Regression test required.

Separate findings into:

A. Confirmed bugs.
B. Confirmed security vulnerabilities.
C. Documentation inconsistencies.
D. Optional production-hardening improvements.
E. Unverified concerns requiring further investigation.

Also provide:

1. Executive summary.
2. Ten-goal compliance matrix.
3. Frontend audit results.
4. Backend audit results.
5. Database and security audit results.
6. Deployment verification.
7. Exact test, lint and build results.
8. Prioritized Phase 16C correction plan.
9. Final Git status.
10. Remaining limitations.

Do not claim that the application is completely bug-free.

Stop after the audit report. Do not implement fixes, commit or push until I approve the findings.
````

</details>

### What I got and corrected

The hosted browser could sign out and restore a nested route. Source and isolated checks found ObjectId casing defects, loose due-date parsing, incomplete demo creation history and two restricted-task errors. A TLS handshake error cancelled the database-backed cases. The audit kept those cases separate from tests that passed and recorded the corrections for Phase 16C.

## 21. Fix the confirmed audit findings

### What I was trying to achieve

Correct the verified functional and information-disclosure findings while preserving the submission documentation and keeping all writes in an isolated environment.

<details>
<summary>Read original prompt</summary>

````text
# Phase 16C — Implement Confirmed Bug Fixes and Security Corrections

Phase 16B is complete. I approve proceeding with targeted fixes for the confirmed functional and security findings.

Read your complete audit report:

C:/Users/vaibh/Documents/Codex/2026-12-13/c-users-vaibh-onedrive-desktop-taskflow-2/outputs/TaskFlow-Phase-16B-Audit.md

Use the detailed findings, evidence, file locations and prioritized correction plan from that report.

## 1. Strict project boundaries

Main repository:
C:\Users\vaibh\OneDrive\Desktop\TaskFlow

- Work only in the main TaskFlow repository.
- Do not access or modify the experimental TaskFlow-main repository.
- Preserve all six uncommitted Phase 16A documentation changes.
- Git operations must remain read-only.
- Do not stage, commit, push, reset, stash or discard changes.
- Do not modify production database records.
- Do not change Render or Vercel settings.
- Do not expose secrets.
- Do not disable TLS or certificate verification.
- Do not use dropDatabase.
- Do not redesign the frontend.
- Do not introduce stretch features or unrelated refactoring.
- Preserve existing functionality, API contracts and business rules wherever possible.

## 2. Fix both confirmed security findings

### Security finding 1: Restricted dependency information disclosure

Fix the dependency validation path that exposes the key of a task that the authenticated user cannot access.

Requirements:

- Validate authorization before exposing task-specific information.
- Do not disclose restricted task keys, titles, descriptions, project details or other metadata.
- Ensure inaccessible and nonexistent dependency IDs do not provide an existence oracle.
- Preserve useful validation errors for authorized tasks.
- Preserve same-project dependency restrictions.
- Apply the correction consistently to task creation, editing and dedicated dependency endpoints.

Add regression tests for Manager and Member accounts, including inaccessible and nonexistent task IDs.

### Security finding 2: Restricted task existence disclosure through bulk operations

Fix the bulk-operation response that allows an unauthorized caller to distinguish a restricted task from a nonexistent task.

Requirements:

- Return equivalent externally visible errors for inaccessible and nonexistent tasks.
- Do not expose restricted task metadata.
- Preserve partial success.
- Preserve per-task results for authorized tasks.
- Preserve lifecycle, dependency and assignment restrictions.
- Do not weaken authorization or transaction boundaries.

Add regression tests comparing restricted and nonexistent IDs across bulk status, assignee and due-date operations.

## 3. Fix ObjectId casing inconsistencies

Implement consistent canonical ObjectId handling at appropriate validation and service boundaries.

Investigate and correct all affected paths identified in the audit, including:

- Task dependencies.
- Task assignments.
- Project membership.
- Task creation and editing.
- Dedicated assignment and dependency endpoints.
- Bulk operations.
- Relevant route parameters and query filters.

Requirements:

- Valid uppercase, lowercase and mixed-case hexadecimal ObjectIds must identify the same record.
- Reject malformed IDs.
- Normalize IDs before equality checks, duplicate detection and set operations.
- Prevent mixed-case self-dependency bypasses.
- Prevent duplicate dependencies, assignees and memberships.
- Preserve authorization checks.
- Do not lowercase unrelated user-entered fields.

Use a small shared helper if appropriate rather than duplicating normalization logic.

Add regression tests covering uppercase, lowercase, mixed-case, malformed and duplicate IDs.

## 4. Fix invalid due-date acceptance

Inspect the current date normalization and validation logic.

Implement strict validation consistent with the existing supported API contract.

Requirements:

- Reject impossible calendar dates such as February 30.
- Reject invalid leap-year dates.
- Reject malformed date strings.
- Reject unsupported input types.
- Preserve valid date-only and supported timestamp inputs.
- Preserve existing UTC normalization rules.
- Preserve optional due dates and explicit clearing.
- Apply consistent validation to creation, editing and bulk updates.
- Preserve alert dismissal behaviour.

An unchanged normalized due date must not increment dueDateRevision or clear dismissals.

A genuine due-date change must increment dueDateRevision and clear the appropriate dismissals.

Add focused regression tests for these cases.

## 5. Address incomplete seeded task history

The audit established that FINX-5 and HLTH-4 show zero activity because their seed history is incomplete.

Inspect all seed tasks, not only these two examples.

Requirements:

- Ensure newly created tasks always receive their required creation event.
- Verify creation and audit-event writes remain transactionally consistent.
- Correct the seed fixtures so future clean demo installations contain a creation event for every seeded task.
- Ensure seed events agree with documented synthetic fixture data.
- Preserve existing legitimate history.
- Do not invent unsupported historical transitions, comments or field changes.
- Preserve seed idempotency.
- Do not modify the currently hosted database during this phase.

If existing production demo data requires a repair, prepare a separate, guarded and idempotent repair plan with a dry-run option. Do not execute it.

Add tests for seed-history completeness and repeated seeding.

## 6. Resolve the backend verification blocker

Phase 16B results:

- 44 frontend tests passed.
- 16 backend tests passed.
- 24 backend tests were cancelled because the isolated Atlas connection failed with TLS alert 80.
- Frontend lint and build passed.

Before running Atlas integration tests:

- Confirm the database target is explicitly isolated.
- Perform a safe connectivity preflight.
- Verify the current IP access configuration if connectivity fails.
- Distinguish network, TLS, DNS, credentials and database permission failures.
- Do not bypass certificate verification.
- Do not switch tests to the production database.
- Preserve connection teardown and fixture-cleanup safeguards.

If connectivity remains unavailable, stop the affected integration verification and clearly report the blocker. Do not claim cancelled tests passed.

## 7. Regression verification

First run focused tests for each correction.

Then run one complete regression:

- Full backend test suite.
- Full frontend mock and API contract test suites.
- Frontend lint.
- Frontend production build.
- Targeted isolated browser checks for affected workflows.
- Read-only Git diff and secret-safety checks.

Verify that the original ten mandatory goals still work.

Pay particular attention to:

- Manager and Member authorization.
- Task lifecycle and dependencies.
- Membership and assignment integrity.
- Bulk partial success.
- Immutable activity history.
- Alert dismissal and reappearance.
- Valid date handling.
- Existing frontend API compatibility.

Do not repeatedly run full suites unnecessarily.

## 8. Documentation

Preserve the concise Phase 16A documentation structure.

Update the relevant documents with:

- Actual confirmed bugs.
- Actual corrections.
- Regression test results.
- Important implementation decisions and rejected alternatives.
- Remaining limitations.
- This actual AI prompt and the resulting corrections.

Do not turn the documents back into lengthy repetitive phase logs.

Do not fabricate missing original prompts, development time or personal reflections.

Keep owner-confirmation placeholders clearly marked until I supply the information.

## 9. Final completion report

Provide:

1. Executive summary.
2. Finding-by-finding resolution table using the original audit finding IDs.
3. Root causes and implemented fixes.
4. Files created and modified.
5. Regression tests added.
6. Exact test commands and results, including failures, cancellations and skips.
7. Lint and production build results.
8. Manual browser verification results.
9. Ten-goal compliance matrix.
10. Security verification results.
11. Seed-data repair plan, if required.
12. Remaining limitations and unresolved findings.
13. Final Git status.
14. Exact recommended Git staging and commit commands, separated logically between code fixes and documentation.

Confirm that production records, deployment settings and the experimental repository remain untouched.

Do not claim that TaskFlow is completely bug-free.

Stop after implementing and verifying the approved corrections. Do not stage, commit, push or deploy anything until I review your report.
````

</details>

The accompanying message confirmed the current Atlas access entry and asked for the isolation preflight, the full Phase 16C verification, and no Git, deployment or production data changes. The network address is omitted from this public log.

### What I got and corrected

The isolated Atlas preflight passed. The implementation normalized ObjectIds before comparison, scoped dependency lookup, made bulk unavailable results equivalent, and validated calendar dates before applying offsets. Fresh MongoDB demo seeds now record fixture creation for every task. The browser labels these records as synthetic fixtures. Existing timelines remain intact. The first focused run exposed test setup dependencies. The corrected tests initialize their own login, blocker and dismissal state. [Verification](plan.md)

## 22. Review submission readiness

<details>
<summary>Read original prompt</summary>

````text
# Phase 16D — Final Documentation and Submission Readiness

Phase 16C is complete and committed locally.

Main repository:
C:\Users\vaibh\OneDrive\Desktop\TaskFlow

Current Git state:
- Local HEAD: 013547d
- Remote HEAD: 2e238a5
- Local branch is one commit ahead.
- All application and test changes are committed.
- Only six documentation files remain modified.
- All 89 regression tests passed: 45 backend, 32 frontend mock and 12 frontend API contract tests.
- Lint and production build passed.

## Objective

Finalize all mandatory submission documents according to the original assignment brief and the reviewer feedback from Phase 16A and Phase 16B.

## 1. Strict boundaries

- Work exclusively on the main TaskFlow repository.
- Modify only the six required documentation files.
- Do not modify application source code, tests or configuration.
- Do not modify production database records.
- Do not change deployment settings.
- Do not stage, commit, push or deploy anything.
- All Git operations must remain read-only.
- Do not expose private credentials, tokens or environment secrets.
- Do not add unnecessary features.
- Do not fabricate development time, prompts, personal experiences or testing results.

## 2. SUBMISSION.md

Review the original assignment brief and ensure every required field is addressed.

Include:

- Project name and concise description.
- Public GitHub repository:
  https://github.com/Vaibhav16-cmd/TaskFlow
- Live frontend:
  https://task-flow-gamma-rouge.vercel.app/
- Backend:
  https://taskflow-api-u6wf.onrender.com
- Demo credentials for Manager and Member.
- Reviewer instructions.
- Render cold-start warning.
- Technology stack and reasons for choosing it.
- Honest completion status for all ten mandatory goals.
- Actual regression results: 89 passed, zero failures, cancellations or skips.
- Actual development time.
- What I would implement with another 12 hours.
- Which part of the code I am least satisfied with and why.
- Known limitations.

Clearly distinguish locally committed corrections from the currently deployed version.

Do not claim that Phase 16C is deployed yet.

For personal reflections and actual development time, present suggested answers separately for my approval if the information is not already confirmed.

## 3. docs/architecture.md

Keep this document concise and technically accurate.

Verify:

- Frontend architecture.
- Backend architecture.
- MongoDB Atlas integration.
- JWT authentication.
- Server-side role authorization.
- API request flow.
- Task lifecycle enforcement.
- Transaction boundaries.
- Immutable timeline.
- Alert dismissal and dueDateRevision behavior.
- Deployment architecture.
- Security corrections from Phase 16C.
- Known architectural limitations.

Explain one representative request from the frontend through the backend and database to the response.

Avoid repetitive phase logs.

## 4. docs/schema.md

Cross-check every documented model against the actual Mongoose schemas.

Include:

- User.
- Project.
- Task.
- TaskEvent.
- Field types and defaults.
- Required fields.
- Relationships.
- Indexes and constraints.
- Database-level versus application-level enforcement.
- Soft deletion and archiving.
- Task dependencies.
- Alert dismissal revision handling.
- Denormalization decisions.
- Expected bottlenecks at 100 times the current data volume.

Do not document fields that do not exist.

## 5. docs/plan.md

Correct any remaining stale statuses.

Include:

- Original development plan.
- Actual implementation sequence.
- Completed phases.
- Estimates versus recorded actual effort.
- Real technical delays and corrections.
- Atlas connectivity problems.
- Integration defects.
- Security audit and regression testing.
- Deployment progress.
- Actual scope cuts, if any.

Distinguish optional stretch features that were never started from features that were genuinely cut.

Do not invent missing development durations.

## 6. docs/decisions.md

Ensure every decision follows a consistent structure:

- Context.
- Chose.
- Rejected.
- Why.
- Consequences or trade-offs.

Include at least five meaningful technical decisions.

Verify that the documented reversed decision represents an actual implementation change supported by evidence.

Review decisions involving:

- Technology stack.
- Authentication and authorization.
- Task lifecycle.
- MongoDB transactions.
- Soft deletion and archiving.
- Alert revision handling.
- Login redirect correction.
- ObjectId normalization.
- Restricted-resource information disclosure.

Prefer a small number of meaningful decisions over a long implementation log.

## 7. docs/ai-prompts.md

Review the prompt archive against the assignment requirements.

- Preserve original prompts where available.
- Keep prompts in chronological order.
- Use consistent numbered headings.
- Place long prompts inside fenced or collapsible sections.
- Record the actual AI response or outcome.
- Explain what was incorrect and how it was corrected.
- Include genuine examples of AI mistakes.
- Preserve explicitly labeled summaries where original wording is unavailable.
- Do not reconstruct missing prompts and present them as originals.
- Identify entries 1–13 that still require recovery.
- Include the actual Phase 16C and Phase 16D requests.
- Remove accidental duplication only where it does not remove meaningful evidence.

## 8. Final consistency audit

Cross-check all six documents against:

- Original assignment requirements.
- Actual application source.
- Database models.
- API endpoints.
- Git history.
- Phase 14 browser verification.
- Phase 15 deployment evidence.
- Phase 16A documentation corrections.
- Phase 16B audit findings.
- Phase 16C committed corrections.
- Latest regression results.

Check for:

- Incorrect claims.
- Contradictory descriptions.
- Stale phase statuses.
- Incorrect test counts.
- Broken Markdown.
- Broken links.
- Missing required sections.
- Private secrets.
- Unsupported claims of production verification.
- Excessively repetitive content.

Do not rerun the complete regression suite because this is a documentation-only phase.

## 9. Final report

Provide:

1. Assignment compliance checklist.
2. File-by-file summary of corrections.
3. Remaining owner confirmations.
4. Exact proposed personal reflection answers.
5. Recorded development time and missing durations.
6. Missing original AI prompts.
7. Remaining application or deployment limitations.
8. Documentation consistency verification.
9. Before and after file sizes.
10. Final Git status.
11. Exact manual Git staging and commit commands.

Confirm that no application source, tests, production records or deployment settings were modified.

Stop after completing the documentation review. Wait for my approval before any Git commit, push or deployment.
````

</details>

### What I got and corrected

I confirmed my estimated effort and approved both reflections. The documentation review checked the original brief, the code at `013547d`, the public links and the Phase 16C results. It also recovered and checked the original Antigravity requests for entries 1–13. At the time, the hosted app predated the local corrections.

## 23. Audit and prepare the hosted demo history repair

I wanted to verify which older demo tasks lacked creation history and prepare a separate, reviewable repair.

<details>
<summary>Read original prompt</summary>

````text
# Phase 16F — Safe Hosted Demo Task History Repair

Continue working on my main TaskFlow project.

## Project details

Main repository:
C:\Users\vaibh\OneDrive\Desktop\TaskFlow

GitHub:
https://github.com/Vaibhav16-cmd/TaskFlow

Current published commit:
60d62a0

Production frontend:
https://task-flow-gamma-rouge.vercel.app/

Production backend:
https://taskflow-api-u6wf.onrender.com/

Production database: taskflow

Isolated test database: taskflow_test

Phase 16C functional and security corrections have been committed, pushed and redeployed. Phase 16D documentation is complete.

The owner has confirmed that Render, Vercel and backend health verification have been completed.

## Objective

Safely resolve incomplete creation history for older hosted demo tasks without damaging existing data or changing existing business logic.

Phase 16C corrected the seed logic for newly inserted demo tasks. However, older seeded tasks may still lack creation events.

Do not run the ordinary seed command against production.

## 1. Repository preflight

- Verify the current working directory is the main TaskFlow repository.
- Check Git status, current branch, latest commit and remote synchronization.
- Confirm the working directory is clean.
- Inspect the existing Task, TaskEvent and User schemas.
- Inspect demoSeedData.js, seedDatabase.js and taskEventFormatter.js.
- Inspect existing transaction and immutable timeline implementations.
- Review Phase 16C tests and documented limitations.

Use Git in read-only mode only.

## 2. Read-only production audit

Inspect the existing production database without performing any writes.

Identify:

- Existing canonical demo task IDs.
- Existing task creation events.
- Demo tasks missing creation events.
- Tasks with duplicate creation events.
- Existing creation timestamps.
- Recorded creator references.
- Whether referenced creators still exist.
- Archived or soft-deleted demo tasks.
- Any conflicting or ambiguous records.

Use explicit canonical demo task identifiers and verified persisted data.

Do not assume that every task without a creation event is a demo task.

Do not expose passwords, connection strings, JWT secrets or private credentials.

## 3. Prepare a guarded repair utility

Create a narrowly scoped, maintainable repair utility if required.

Requirements:

- Dry-run mode must be the default.
- Applying changes must require an explicit flag and database confirmation.
- Validate the actual connected database name before any operation.
- Only allow explicitly supported database targets.
- Restrict repair candidates to verified canonical demo tasks.
- Use persisted task creation metadata where reliable.
- Clearly identify repaired records as reconstructed demo fixture history, not independently observed historical actions.
- Do not invent historical task titles, statuses, timestamps or actor information.
- If the original creation details cannot be established, skip the record and report the reason.
- Preserve all existing activity records.
- Never update or delete existing TaskEvent records.
- Never modify Task, Project or User records.
- Prevent duplicate creation events.
- Use appropriate transaction and concurrency protections.
- Ensure repeated execution cannot create duplicate history.
- Ensure the frontend displays accurate provenance for repaired events.

Reuse existing project utilities and conventions wherever practical.

Avoid unnecessary refactoring and new dependencies.

## 4. Isolated database testing

Use taskflow_test only for all write-based testing.

Test at least:

1. Eligible demo task missing its creation event.
2. Demo task already containing a creation event.
3. Non-demo task missing a creation event.
4. Missing or invalid creator reference.
5. Ambiguous creation metadata.
6. Dry-run performs zero writes.
7. Incorrect database name is rejected.
8. Applying without explicit confirmation is rejected.
9. Repeated repair creates no duplicate events.
10. Existing activity history remains unchanged.
11. Task, Project and User records remain unchanged.
12. Transaction failure does not leave partial unintended changes.
13. Archived and soft-deleted task handling is explicitly verified.
14. Frontend displays reconstructed demo history accurately.

Do not use dropDatabase.

Do not weaken TLS, authentication or database security.

## 5. Regression verification

Run:

- Complete backend regression suite.
- Complete frontend mock test suite.
- Complete frontend API contract test suite.
- Frontend lint.
- Frontend production build.

The previous baseline was 89 passing tests:

- Backend: 45
- Frontend mock: 32
- Frontend API contract: 12

Report the new actual test counts and any failures, cancellations or skips.

## 6. Production dry-run report

Run only a read-only production dry run.

Provide:

- Confirmed database name.
- Total existing canonical demo tasks.
- Number already containing creation events.
- Number missing creation events.
- Number eligible for safe repair.
- Number skipped and reasons.
- Exact task keys eligible for repair.
- Proposed event metadata and provenance.
- Expected number of new records.
- Confirmation that no existing records will be modified or deleted.
- Confirmation that the dry run performed zero production writes.
- Exact proposed production execution command for later owner approval.

If the available evidence is insufficient for an accurate repair, stop and explain the limitation rather than inventing history.

## 7. Documentation

Update relevant documentation only where necessary.

Preserve the existing natural, developer-owned writing style.

Record the actual repair decision, AI assistance, test evidence and limitations.

Do not claim that production repair has been completed.

Do not fabricate historical events, development activities or AI prompts.

## 8. Final report

Return a detailed report covering:

1. Audit findings.
2. Root cause.
3. Repair approach and safeguards.
4. Files created or modified.
5. Isolated test results.
6. Complete regression results.
7. Lint and build results.
8. Production dry-run results.
9. Remaining limitations.
10. Exact manual Git commands for later approval.
11. Proposed production repair command.
12. Final Git status.

## Strict restrictions

- Work only inside the main TaskFlow repository.
- No production database writes during this phase.
- No database resets.
- No deletion or modification of existing activity history.
- No unrelated UI changes.
- No additional stretch features.
- No Git staging, commits or pushes.
- No deployment changes.
- No credential exposure.

Stop after the production dry-run report and wait for my explicit approval before applying any production repair.
````

</details>

### What I got and reviewed

The AI prepared a utility that audits only canonical demo tasks. It skips incomplete or ambiguous evidence and requires a confirmed database and reviewed plan digest to apply. The existing timeline wording identifies the recorded creator as part of the demo fixture. The hosted API audit found 13 missing creation records among 15 canonical tasks. After I confirmed the Atlas access entry was active, the direct dry run found 11 eligible tasks and skipped two archived tasks. It wrote nothing. The isolated regressions passed 47 backend and 44 frontend tests, and lint and the production build passed. I kept production apply for separate approval.

## 24. Final interview submission checks

<details>
<summary>Read original prompt</summary>

````text
# Phase 16G — Finalize TaskFlow for Interview Submission

Complete the final verification and submission preparation of my main TaskFlow project.



Repository:\
C:\Users\vaibh\OneDrive\Desktop\TaskFlow



Current local commit: 512bfa5



Current remote commit: 60d62a0



The project is feature-complete. Do not introduce additional features, redesign the UI, refactor working business logic, or expand the assignment scope.

## Task 1 — Complete Phase 16F

The latest production dry run has successfully confirmed:

- Database: taskflow
- Canonical tasks: 15
- Existing creation events: 2
- Eligible repair records: 11
- Archived tasks excluded: 2
- Duplicate events: 0
- Production writes: 0

Reviewed plan digest:\
93c40924a0fdc943dcbb79a0a966e7b26fdfa6c0019384bec89628777aab5b7e



Verify that a recoverable production backup or export is available and that the demo fixtures are not being modified.



Request my explicit approval before executing the production repair.



After approval, use only the existing guarded repair utility and reviewed plan digest.



Verify afterward:

- Exactly 11 new creation events inserted.
- All 13 active canonical demo tasks have creation history.
- No duplicate creation events.
- Two archived tasks remain untouched.
- Existing events, tasks, projects and users remain unchanged.
- A repeated dry run reports zero eligible records.
- Reconstructed events display accurate fixture provenance.

If any prerequisite fails, stop and report the blocker. Do not bypass safeguards.

## Task 2 — Final mandatory requirements audit

Verify all ten original assignment requirements:

1. Authentication and role-based access control.
2. Project management and archive/restore.
3. Task management and dependencies.
4. Strict task lifecycle.
5. Multiple assignees and My Tasks.
6. Search, filtering, sorting and pagination.
7. Bulk operations and CSV export.
8. Dashboard analytics.
9. Immutable activity timeline and comments.
10. Overdue alerts and persistent dismissal.

Check these against the original assignment instructions.

## Task 3 — Final regression verification

Run the complete backend and frontend test suites.



Expected baseline:

- Backend: 47 tests.
- Frontend mock: 32 tests.
- Frontend API contract: 12 tests.
- Total: 91 tests.

Run frontend lint and production build.



Report actual results, including failures, warnings, cancellations and skipped tests. Use only taskflow_test for automated database mutation tests.

## Task 4 — Hosted application verification

Frontend:\
[https://task-flow-gamma-rouge.vercel.app/](https://task-flow-gamma-rouge.vercel.app/)



Backend:\
[https://taskflow-api-u6wf.onrender.com](https://taskflow-api-u6wf.onrender.com)



Verify:

- Backend readiness and database connectivity.
- Manager and Member login.
- Correct role-based permissions.
- Dashboard data.
- Projects and tasks.
- Search and pagination.
- CSV export.
- Activity history, including FINX-5 and HLTH-4.
- Overdue alerts.
- Session persistence after refresh.
- Nested route refresh.
- Sign out.
- Desktop and mobile responsiveness.
- Browser console errors and failed network requests.

Avoid unnecessary production data mutations.

## Task 5 — Final documentation verification

Review and update only where necessary:

- SUBMISSION.md
- docs/architecture.md
- docs/schema.md
- docs/plan.md
- docs/decisions.md
- docs/ai-prompts.md

Ensure SUBMISSION.md contains all mandatory submission information, public links, demo credentials for both roles, accurate feature checklist, estimated development time of 15–20 hours, approved personal reflections, hosting limitations and actual verification results.



Maintain natural student-authored documentation that accurately reflects my involvement, decisions, testing and development process.



Preserve actual AI prompts and corrections. Do not fabricate prompts, personal contributions, development times or test results. Do not misrepresent AI assistance.

## Task 6 — Final security and repository audit

Verify:

- No private credentials or secrets committed.
- Environment files remain ignored.
- Server-side authorization remains enforced.
- No TLS bypasses.
- No debug code or unnecessary temporary files.
- No unfinished mandatory features.
- No accidental changes outside the approved scope.
- Git diff check passes.

Git operations must remain read-only for Codex. I will manually stage, commit and push changes.

## Task 7 — Final submission report

Provide:

1. Final project completion status.
2. Ten-requirement verification matrix.
3. Complete automated test results.
4. Hosted application verification results.
5. Production history repair outcome.
6. Files changed.
7. Known limitations.
8. Security verification results.
9. Exact manual Git commands.
10. Final deployment verification steps.
11. Final submission links.
12. A clear READY FOR SUBMISSION or NOT READY FOR SUBMISSION verdict with reasons.

Do not claim completion of anything that has not been verified.



The objective is to finish TaskFlow, not continue developing unnecessary features.
````

</details>

### What I reviewed

I confirmed the demo fixtures were quiet and approved the repair after the encrypted local backup outside the repository was verified. The guarded utility appended 11 creation events. The comparison confirmed that the original events, tasks, projects and users were unchanged. FINX-5 and HLTH-4 now show one creation event with demo fixture provenance. The two archived fixtures stayed untouched. The final regression passed all 91 tests, along with lint and the production build.
