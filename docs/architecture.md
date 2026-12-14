# Architecture

## Moving pieces

The React SPA uses React Router for screens and service modules for HTTP calls. The Axios client points to `VITE_API_BASE_URL` and adds the JWT to protected requests. The auth provider restores the session via `GET /api/auth/me`. A 401 clears the current token only if it belongs to that request. Mock mode remains opt-in for local use and tests. Live failures surface in the UI.

Express routes map requests to controllers and services. Authentication verifies an HS256 bearer token and loads the current user from MongoDB. Authorization uses that user's role and project membership. Managers can manage projects and delete tasks. Members work in projects they belong to. A client hiding a button is only a usability aid. The server checks permissions and the allowed changes. [Auth middleware](../backend/src/middleware/authMiddleware.js) · [API router](../backend/src/routes/index.js)

Mongoose models define document fields, validation and indexes. Services manage cross-document rules such as membership, assignees, dependencies and valid task transitions. MongoDB handles filtered task queries, pagination and dashboard aggregation. Bulk operations report results per task and use one unavailable response for missing tasks and tasks outside the caller's scope. Dependency validation can describe cross-project blockers only when the caller can read their project. Activity and comments are appended as TaskEvent documents. App routes and Mongoose hooks prevent timeline edits and deletes through supported app paths. [Task service](../backend/src/services/taskService.js) · [TaskEvent model](../backend/src/models/TaskEvent.js)

Phase 16C canonicalizes ObjectIds before comparison and scopes proposed dependency references to the caller's project access. A Member receives the same error for a missing and a hidden blocker. Bulk changes use one transaction per task on Atlas. Task edits that genuinely change the due date increment `dueDateRevision` and clear personal dismissals. A dismissal write checks the current due date, revision and assignment, so a stale request cannot dismiss a revised alert. [Dismissal service](../backend/src/services/alertService.js)

## Where it runs

| Piece | Deployed host | Configuration |
|---|---|---|
| React/Vite SPA | [Vercel](https://task-flow-gamma-rouge.vercel.app/) | Static `dist` build. [SPA rewrite](../frontend/vercel.json) serves `index.html` for client routes. |
| Express API | [Render](https://taskflow-api-u6wf.onrender.com/api/health?ready=true) | Hosts `/api`. The browser origin is allowed through `CLIENT_URL`. Database and JWT settings are server-side. |
| MongoDB | Atlas | Stores users, projects, tasks and events. A separate `taskflow_test` database supports integration fixtures. |

The Phase 16C corrections are included in public `main` at `60d62a0` and have been redeployed. The active hosted demo fixtures have creation history. Two archived legacy fixtures were outside the repair.

## Example · Finish a task

1. On the task detail page the UI shows the legal server-supplied transitions. Selecting **Done** sends `PATCH /api/tasks/:taskId/status` with the target status and bearer token.
2. The authentication middleware verifies the token and resolves the user. The controller calls the task service, which checks project access, archive and deletion state, the current status and unfinished blocking tasks.
3. On Atlas the service writes the task state, project update time and an immutable `field_changed` event in one transaction. The event records the actor and old and new statuses. If the transition is invalid, the client receives the reason.
4. The response carries the updated task. The screen reloads its activity and refreshes the alerts badge. An unfinished blocker prevents step 3 with `409 UNFINISHED_DEPENDENCIES`. [Status route](../backend/src/routes/taskRoutes.js) · [Task detail](../frontend/src/pages/TaskDetailsPage.jsx)

## Scope choices

The app uses soft deletion for tasks and archive/restore for projects so history can be retained. It checks self-dependencies and direct reciprocal dependencies. Full dependency-graph cycle detection, email digests and drag-and-drop were optional, so the time went to the required role, state, audit and alert behaviors. CSV export is synchronous and returns the full filtered set. Deep offset pages and large exports are likely pressure points. Some individual writes support a sequential standalone MongoDB fallback with weaker failure guarantees. Atlas supports the transaction path, and bulk writes require it.
