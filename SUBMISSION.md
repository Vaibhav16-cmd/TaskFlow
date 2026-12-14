# TaskFlow

TaskFlow is a project and task tracker for teams working across client projects. Managers can see the portfolio, deadlines and workload. Members can see their assigned work and update tasks in their projects.

I developed TaskFlow with AI assistance for planning, implementation, debugging and verification. I reviewed the plan, manually tested the Phase 5 workflows and requested corrections after the audits.

## Links

- **GitHub repository** [Vaibhav16-cmd/TaskFlow](https://github.com/Vaibhav16-cmd/TaskFlow)
- **Live application** [TaskFlow](https://task-flow-gamma-rouge.vercel.app/)
- **Backend** `https://taskflow-api-u6wf.onrender.com` (API routes are under `/api`)
- **Backend readiness** [Health check](https://taskflow-api-u6wf.onrender.com/api/health?ready=true)

## Notes for the reviewer

The first request after inactivity may take about a minute or longer while the Render free-tier service wakes up. [Render cold-start behavior](https://render.com/docs/free#spinning-down-on-idle)

Open the live app and use the demo accounts below. Start with the Dashboard and All Tasks as Manager, then use My Tasks and Alerts as Member to see the narrower project scope.

The earlier hosted audit verified both demo logins and role-scoped reads. The Phase 16D link check reached the public repository and frontend and confirmed Render readiness with MongoDB connected. Mutation checks used disposable Atlas test data.

Phase 16C is included in public `main` at `60d62a0`. The changes were redeployed and the owner verified Render, Vercel and backend health. Phase 16C passed **89 regression tests** (45 backend, 32 frontend mock, 12 frontend API contract) with zero failures, cancellations or skips. Lint and the production build passed. [Verification notes](docs/plan.md)

## Demo credentials

| Role | Email | Password |
|---|---|---|
| Manager | `manager@taskflow.demo` | `DemoManager!26` |
| Member | `member@taskflow.demo` | `DemoMember!26` |

## Stack

| Layer | What you used | Why |
|---|---|---|
| Frontend | React, Vite, React Router, Tailwind CSS, Axios, Recharts | React and Vite kept iteration quick. Service modules provided one boundary for the mock and live clients, and Recharts covered the dashboard charts. |
| Backend | Node.js, Express, JWT, bcryptjs, Mongoose | Express keeps routing and middleware explicit. Mongoose models define validation and use MongoDB sessions for operations spanning documents. |
| Database | MongoDB Atlas | Task and project documents can hold references and small arrays, and Atlas provides replica-set transactions and aggregation. |
| Hosting | Vercel and Render | Vercel serves the static SPA and Render runs the Express API. Each can be built from its own repository directory. |

## Goal checklist

| # | Goal | Status | Notes |
|---|---|---|---|
| 1 | Email/password accounts and server-side roles | Done | Both hosted demo accounts authenticated. Browser and `authAndProjects.test.js` verified Manager/Member scoping and restrictions. |
| 2 | Projects, membership, archive and restore | Done | Browser created and edited a project, changed membership and archived/restored it with tasks preserved. `authAndProjects.test.js` checks server enforcement. |
| 3 | Task CRUD, priority, due date and dependencies | Done | Browser created, edited and soft-deleted disposable tasks and changed blockers. `taskManagement.test.js` checks same-project dependencies and manager-only deletion. |
| 4 | Strict lifecycle | Done | Browser checked both unblock destinations, blocked completion, completion after the blocker finished, and reopen. `taskLifecycleUnit.test.js` checks transition rules. |
| 5 | Multiple assignees and My Tasks | Done | Browser verified multiple assignees, My Tasks and removal-driven unassignment. `taskManagement.test.js` covers membership and visibility checks. |
| 6 | Server search, filters, sorting and pagination | Done | Browser verified combined filters, all three sorts, paging and counts. Hosted task reads returned role-scoped totals. `taskDiscoveryBulkCsv.test.js` covers query behavior. |
| 7 | Partial-success bulk updates and filtered CSV | Done | Browser saw a mixed batch with an individual rejection reason and exported six filtered matches across two pages. `taskDiscoveryBulkCsv.test.js` checks updates, rollback and CSV output. |
| 8 | Dashboard KPIs, status, workload and eight-week chart | Done | Browser verified KPI changes after writes. Hosted dashboard reads returned eight weeks for both roles. `dashboardAlerts.test.js` checks UTC boundaries and event counts. |
| 9 | Immutable timeline and comments | Done locally | Browser saw task and assignment history and a comment survive refresh. `taskManagement.test.js` and `modelsAndSecurity.test.js` check append-only behavior through supported app paths and creation history for every task in a fresh MongoDB demo installation. Earlier hosted fixtures can still have incomplete history. |
| 10 | Overdue alerts, badge, dismissal and reappearance | Done | Browser checked personal dismissal, refresh, unchanged-date saves and reappearance after a new overdue date. Hosted alert lists returned for both roles. `dashboardAlerts.test.js` covers revision races. |

## Known limitations

Older hosted demo fixtures can lack a creation entry. The Phase 16F hosted read found 13 canonical tasks without one, including FINX-5 and HLTH-4. Phase 16C completes creation history on fresh MongoDB seeds. Existing hosted history has not been repaired. CSV export is synchronous and the production build reports a large JavaScript chunk. The mandatory workflows are implemented. Drag-and-drop, graph-wide dependency cycle detection and email digests were optional and were left out.

## How much time did you actually spend?

I estimate that I spent **approximately 15–20 hours** of active development time on TaskFlow. The earlier plan records about **6 h 35 min** through Phase 10. That subtotal is part of the overall estimate. I did not measure individual durations after Phase 10. [Time breakdown](docs/plan.md)

## What would you do next, with another 12 hours?

If I had another 12 hours, I would focus on improving the application's performance and reliability. I would test the application with a larger dataset, optimize database queries, improve CSV export for large numbers of tasks, and add automated end-to-end browser tests. I would also explore additional usability improvements after ensuring that all existing features remain stable.

## What are you least happy with in this codebase, and why?

The part I am least satisfied with is the backend task service because it handles several responsibilities, including task management, lifecycle validation, dependencies, activity history, bulk operations and CSV export.

Although the functionality is working and the regression tests have passed, separating these responsibilities into smaller service modules would make the code easier to understand, test and maintain. I would prioritize this improvement while preserving the existing business logic.
