# Decisions

### Build the UI behind a service boundary

- **Context** — The screens and workflow rules had to take shape while the database and API were still being built.
- **Chose** — React, Vite and React Router for the SPA, Express for the API, and Mongoose on Atlas for task data and transactions. Use the same frontend service boundary for mock and live requests.
- **Rejected** — Give each page its own data access or fall back to mock data when a live request fails.
- **Why** — The UI could exercise the workflows early, and backend failures stay visible to the user.
- **Trade-off** — Keeping an opt-in mock mode means testing both service implementations.

### Resolve authorization on the server

- **Context** — Roles and project rosters can change during an active session.
- **Chose** — Verify a signed bearer token, load the current user and check project membership when accessing a resource.
- **Rejected** — Trust a client-supplied role or use a role claim as the sole authority until expiry.
- **Why** — A removed member should lose access on the next server check.
- **Trade-off** — Protected requests require database reads for current identity and scope.

### Enforce the lifecycle in the task service

- **Context** — Detail views and bulk actions both change task state.
- **Chose** — Use shared transition rules, save the exact previous state when blocking, and reject completion with unfinished blockers.
- **Rejected** — Let the UI or each endpoint define its own status moves.
- **Why** — Both write paths must preserve the same workflow and return useful rejection reasons.
- **Trade-off** — Completion requires dependency reads. Validation covers self-links and direct reciprocal links. Full graph cycle detection was a stretch feature.

### Preserve history with archive, soft delete and transactions

- **Context** — Restoring a project or reopening a task should keep earlier activity and completion history available.
- **Chose** — Archive projects, soft-delete tasks and append events. Write related records together on Atlas. Run bulk writes in one transaction per task.
- **Rejected** — Hard-delete active records, infer past completions from current status, or roll back an entire batch because one item failed.
- **Why** — The timeline keeps earlier evidence, and bulk operations can report partial success.
- **Trade-off** — History increases storage and query costs. Some individual operations have a sequential standalone fallback with weaker failure guarantees. Bulk requires transaction support.

### Share the query for discovery and CSV

- **Context** — The task table displays a page while the export must include every matching row.
- **Chose** — Share server-side role scope, filters and sorting. Paginate the list and return all filtered matches for export.
- **Rejected** — Load the portfolio into the browser or keep separate filtering logic for CSV.
- **Why** — Export and discovery follow the same predicates and ordering.
- **Trade-off** — Large synchronous exports and deep offset pages will need profiling as data grows.

### Version personal overdue dismissals

- **Context** — A user can dismiss an assigned alert. A deadline can change away from an instant and later return to it.
- **Chose** — Track a revision on the task and each dismissal. Compare normalized timestamps, and increment the revision and clear dismissals on a real change.
- **Rejected** — Match only the previous calendar date or use a global dismissal flag.
- **Why** — A stale dismissal should neither return after a date is restored nor affect another assignee.
- **Trade-off** — Writes need revision-aware filters and compatibility with records created before revisions were added.

### Reverse the implemented sign-in redirect

- **Context** — The live integration used an imperative success redirect alongside an authenticated render redirect to the dashboard. A browser check showed the dashboard redirect winning. [Original implementation at `8a9aaac`](https://github.com/Vaibhav16-cmd/TaskFlow/blob/8a9aaac/frontend/src/pages/LoginPage.jsx)
- **Chose** — At `9031ee5`, replace the two paths with one declarative authenticated redirect to the guard's saved location. [Reversal commit](https://github.com/Vaibhav16-cmd/TaskFlow/commit/9031ee5)
- **Rejected** — Keep both navigation paths or preserve only the pathname.
- **Why** — The browser replay preserved the requested path, query and fragment after sign-in.
- **Trade-off** — The route guard owns destination state. Direct sign-in falls back to the dashboard.

### Clean up fixtures by explicit ID

- **Context** — An early development record describes a database reset failing on Atlas with error 8000 and leaving the test runner open. [Contemporaneous record](https://github.com/Vaibhav16-cmd/TaskFlow/blob/1329196/docs/ai-prompts.md)
- **Chose** — Guard `taskflow_test`, delete only known fixtures, and close the connection in `finally`. [First committed cleanup](https://github.com/Vaibhav16-cmd/TaskFlow/blob/1329196/backend/tests/modelsAndSecurity.test.js)
- **Rejected** — Broaden database privileges to enable whole-database resets.
- **Why** — Fixture cleanup preserves indexes and keeps test mutations limited to known records.
- **Trade-off** — New fixture IDs must be tracked. The attempted reset is documented in development notes. The first committed backend already uses targeted cleanup.

### Normalize IDs and scope restricted-resource errors

- **Context** — Phase 16B found that valid ObjectId spellings could produce different results, and two error paths exposed details about restricted tasks.
- **Chose** — Canonicalize ObjectIds before comparing them, scope blocker candidate reads to caller-visible projects, and use the same unavailable result for missing and restricted bulk items.
- **Rejected** — Normalize only in the browser or redact only the restricted task key while leaving distinct outcomes.
- **Why** — API callers must get consistent validation, and hidden records should remain undisclosed in errors.
- **Trade-off** — Authorized cross-project dependency errors remain specific. Unavailable bulk targets share a generic rejection reason. [Task service](../backend/src/services/taskService.js)

### Record the provenance of demo creation events

- **Context** — Some seeded tasks lacked creation history even though ordinary task creation already wrote an event.
- **Chose** — Derive missing creation events in fresh seeds from the fixture's recorded actor, title and time, and label the supplemental entries as demo fixture data.
- **Rejected** — Infer past status moves, or silently backfill earlier installations on reseed.
- **Why** — Reviewers can distinguish fixture provenance from the history of operations performed through the app.
- **Trade-off** — I approved a separate repair for the active hosted fixtures after verifying a backup and a read-only plan. The repair matched the stored creator, title and timestamps against the fixture. The two archived tasks still lack creation events, and the existing events were preserved. [Seed fixtures](../backend/src/seeds/demoSeedData.js)
