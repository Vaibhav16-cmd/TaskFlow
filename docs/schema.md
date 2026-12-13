# Schema

Answer each of these, in your own words.

- Table by table: what columns and types does each one have?
- Which relationships are one-to-many, and which are many-to-many?
- Which constraints are enforced by the database, and which by application code — and why did you draw the line there?
- What did you deliberately denormalise?
- What would break first if this had 100x the data?

---

## Collections and document fields (MongoDB / Mongoose target schema & Day 1 `mockStore` shape)

All four collections use 24-character hex `ObjectId` primary keys (`_id`) and ISO-8601 UTC timestamps. Day 1's shared mock datastore (`frontend/src/mocks/mockStore.js`) mirrors these exact fields so Day 2 Mongoose models drop in without DTO translation.

### 1. `users`
| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed (`2–80` chars) |
| `email` | `String` | Required, lowercase, unique index |
| `passwordHash` | `String` | Required on Day 2 backend (`bcrypt` hash; `select: false`, never serialized to client or present in `mockStore.users`) |
| `role` | `String` | Required enum: `"manager"` \| `"member"` |
| `title` | `String` | Optional job title for staffing context |
| `avatarColor` | `String` | Hex badge color (e.g. `"#4F46E5"`) |
| `createdAt` | `Date` | Auto-managed timestamp |
| `updatedAt` | `Date` | Auto-managed timestamp |

### 2. `projects`
| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | `ObjectId` | Primary key |
| `key` | `String` | Required, unique index, uppercase `^[A-Z][A-Z0-9]{1,5}$`, **immutable after creation** |
| `name` | `String` | Required, trimmed (`2–100` chars) |
| `description` | `String` | Required, trimmed |
| `owner` | `ObjectId` (`ref: User`) | Required; owner is always included in `members` |
| `members` | `[ObjectId]` (`ref: User`) | Deduplicated set of project members |
| `isArchived` | `Boolean` | Default `false`; archived projects are read-only and excluded from default active views |
| `archivedAt` | `Date \| null` | Set on archive, cleared (`null`) on restore |
| `taskSeq` | `Number` | Monotonic per-project counter (`$inc: { taskSeq: 1 }`) used to mint human-readable `taskKey`s (`FINX-1`, `FINX-2`, ...) |
| `createdAt` | `Date` | Auto-managed timestamp |
| `updatedAt` | `Date` | Auto-managed timestamp |

### 3. `tasks`
| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | `ObjectId` | Primary key |
| `project` | `ObjectId` (`ref: Project`) | Required, indexed; every task belongs to **exactly one** project |
| `taskKey` | `String` | Required, unique index (e.g. `"FINX-3"`) |
| `title` | `String` | Required, trimmed |
| `description` | `String` | Optional/trimmed task specification |
| `status` | `String` | Required enum: `"Backlog"` \| `"In Progress"` \| `"In Review"` \| `"Done"` \| `"Blocked"` |
| `blockedFromStatus` | `String \| null` | `"In Progress"` \| `"In Review"` when `status === "Blocked"`, else `null` |
| `priority` | `String` | Required enum: `"low"` \| `"medium"` \| `"high"` \| `"urgent"` |
| `dueDate` | `Date \| null` | Optional deadline; `null` means no due date (never overdue) |
| `dueDateRevision` | `Number` | Monotonic counter (`default: 0, min: 0`) incremented alongside clearing `alertDismissals = []` whenever `dueDate` changes |
| `completedAt` | `Date \| null` | Set when moved to `"Done"`, cleared (`null`) when reopened |
| `assignees` | `[ObjectId]` (`ref: User`) | Deduplicated subset of `project.members` |
| `blockedBy` | `[ObjectId]` (`ref: Task`) | Deduplicated non-self tasks within the **same** `project` that block completion |
| `alertDismissals` | `[{ user: ObjectId, dismissedAt: Date, dueDateRevision: Number }]` | Per-user overdue alert dismissals (`_id: false`, unique per `user`); cleared (`[]`) whenever `dueDate` changes |
| `isDeleted` | `Boolean` | Default `false`; manager-only soft deletion preserves audit/completion history while excluding the task from active lists, project progress, alerts, and current-state KPIs |
| `deletedAt` | `Date \| null` | Timestamp of soft deletion (`null` while active) |
| `deletedBy` | `ObjectId \| null` (`ref: User`) | Manager who soft-deleted the task |
| `createdBy` | `ObjectId` (`ref: User`) | Creator reference |
| `createdAt` | `Date` | Auto-managed timestamp |
| `updatedAt` | `Date` | Auto-managed timestamp |

### 4. `taskEvents` (Immutable Audit & Comment Timeline)
| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | `ObjectId` | Primary key |
| `task` | `ObjectId` (`ref: Task`) | Required, indexed (`{ task: 1, createdAt: 1 }`) |
| `actor` | `ObjectId` (`ref: User`) | Required user who triggered the change or left the comment |
| `eventType` | `String` | Required enum: `"task_created"` \| `"field_changed"` \| `"assigned"` \| `"unassigned"` \| `"dependency_added"` \| `"dependency_removed"` \| `"comment"` \| `"task_deleted"` |
| `field` | `String \| null` | Changed field name (e.g. `"status"`, `"dueDate"`, `"assignees"`), or `null` for comments |
| `oldValue` | `Mixed \| null` | Previous value before change |
| `newValue` | `Mixed \| null` | New value after change |
| `commentBody` | `String \| null` | Non-empty string only when `eventType === "comment"` |
| `metadata` | `Object` | Contextual audit metadata (e.g. `{ reason: "project_member_removed", projectId }`) |
| `createdAt` | `Date` | Immutable creation timestamp (no `updatedAt`; no edit or delete operations exist) |

---

## One-to-many vs. many-to-many relationships

- **One-to-many:**
  - `User (1) ──owns──> (0..N) Project` (`project.owner`)
  - `Project (1) ──contains──> (0..N) Task` (`task.project`)
  - `Task (1) ──has history──> (1..N) TaskEvent` (`taskEvent.task`)
  - `User (1) ──authors──> (0..N) TaskEvent` (`taskEvent.actor`)
- **Many-to-many:**
  - `Project (0..N) <──membership──> (1..N) User` (stored as `project.members: [ObjectId]`)
  - `Task (0..N) <──assigned to──> (0..N) User` (stored as `task.assignees: [ObjectId]`)
  - `Task (0..N) <──blocked by──> (0..N) Task` (self-referential `task.blockedBy: [ObjectId]` within the same project)

---

## Database constraints vs. application-code constraints

- **Enforced by the database & Mongoose model layer (`backend/src/models/{User,Project,Task,TaskEvent}.js`):**
  - **Unique B-tree indexes:** `idx_users_email_unique` (`{ email: 1 }`), `idx_projects_key_unique` (`{ key: 1 }`), and `idx_tasks_taskKey_unique` (`{ taskKey: 1 }`).
  - **Compound operational & deterministic-sort indexes (non-redundant, with `_id: 1` tie-breakers):**
    - `users`: `{ role: 1, name: 1 }` (`idx_users_role_name`).
    - `projects`: `{ isArchived: 1, members: 1, updatedAt: -1, _id: 1 }` (`idx_projects_archived_members_updated`), `{ isArchived: 1, updatedAt: -1, _id: 1 }` (`idx_projects_archived_updated`), and `{ owner: 1 }` (`idx_projects_owner`).
    - `tasks`: `{ project: 1, isDeleted: 1, status: 1, priority: 1, _id: 1 }` (`idx_tasks_project_status_priority`), `{ project: 1, isDeleted: 1, dueDate: 1, _id: 1 }` (`idx_tasks_project_dueDate`), `{ project: 1, isDeleted: 1, updatedAt: -1, _id: 1 }` (`idx_tasks_project_updatedAt`), `{ assignees: 1, isDeleted: 1, dueDate: 1, _id: 1 }` (`idx_tasks_assignees_dueDate`), `{ blockedBy: 1, isDeleted: 1 }` (`idx_tasks_blockedBy_active`), and `{ "alertDismissals.user": 1, isDeleted: 1, dueDate: 1 }` (`idx_tasks_alertDismissals_user`).
    - `taskevents`: `{ task: 1, createdAt: 1, _id: 1 }` (`idx_taskEvents_task_createdAt_id`) and `{ eventType: 1, field: 1, newValue: 1, createdAt: 1 }` (`idx_taskEvents_completions_window`).
  - **Single-document schema invariants:** Required fields, length bounds, uppercase regex & `immutable: true` on `Project.key` and `Task.taskKey`, closed enums, `User.passwordHash` `select: false` + `toJSON` stripping, automatic owner inclusion & deduplication in `Project.members`, `Blocked` <-> `blockedFromStatus` consistency on `Task`, self-dependency and duplicate-ID rejection on `assignees`/`blockedBy`/`alertDismissals`, and `TaskEvent` pre-save/pre-query hooks rejecting all `update*`, `replaceOne`, and `delete*` calls (`403 IMMUTABLE_EVENT`).
- **Enforced by application service logic (`backend/src/services/{auth,user,project,task}Service.js` & `backend/src/utils/taskLifecycle.js` on Express + frontend mock services):**
  - **Cross-document referential & transactional rules:** MongoDB does not execute foreign-key cascade triggers across collections. Application code enforces that:
    1. `project.owner` is always included in `project.members` (verified against existing `User` documents on create and ownership transfer, and cannot be removed via `DELETE /api/projects/:projectId/members/:userId` without transferring ownership first).
    2. Removing a user from `project.members` (`removeProjectMember`) executes inside a MongoDB replica-set ACID transaction (`session.withTransaction` on Atlas M0/dedicated clusters, with an explicit non-transactional sequential fallback only if run against a standalone non-replica-set `mongod`): it removes the member from `projects.members`, pulls the user from `tasks.assignees` and `tasks.alertDismissals` across all active (`isDeleted: false`) tasks in that project while preserving co-assignees and dependencies, and inserts immutable `unassigned` `TaskEvent` records (`metadata: { reason: "project_member_removed", projectId }`).
    3. Every task in `task.blockedBy` exists, is not soft-deleted, and belongs to the exact same `project` (no self-dependencies, duplicates, or direct 2-node reciprocal loops; >2-hop indirect cycle traversal is documented as an omitted stretch item), transitioning `In Review -> Done` is rejected (`409 UNFINISHED_DEPENDENCIES`) if any blocking task is not `Done`, and soft-deleting a task (`DELETE /api/tasks/:taskId`, manager-only) is rejected (`409 ACTIVE_DEPENDENTS_EXIST`) while any active non-deleted task lists it in `blockedBy`.
    4. Task creation (`POST /api/projects/:projectId/tasks`), field updates (`PATCH /api/tasks/:taskId`), status transitions (`PATCH /api/tasks/:taskId/status`), assignee/dependency mutations, soft deletion, and comment appends (`POST /api/tasks/:taskId/comments`) execute sequentially on a single `ClientSession` inside `runWithTransaction` (`session.withTransaction`), guaranteeing that `Project.taskSeq` `$inc` allocation, `Task` document writes, and `TaskEvent` audit inserts commit or roll back atomically on MongoDB Atlas replica sets (with a non-transactional fallback only on standalone `mongod` topologies).
    5. Task status changes follow the strict transition graph (`Backlog -> In Progress -> In Review -> Done`, `In Progress/In Review <-> Blocked` restoring exact `blockedFromStatus`, `Done -> In Progress` clearing `completedAt`), generic `PATCH /api/tasks/:taskId` requests reject `status`/`blockedFromStatus`/`project`/`taskKey` bypass attempts, no-op field edits emit zero timeline events, and all task/comment mutations on `isArchived: true` projects or `isDeleted: true` tasks are rejected.
    6. `taskEvents` exposes only insert/read paths (`GET /api/tasks/:taskId/activity` and `/timeline` alias, plus `POST /api/tasks/:taskId/comments`)—no update or delete endpoints exist for any role.
    7. Overdue alert dismissals (`task.alertDismissals`) only permit entries for users currently listed in `task.assignees` (`403` for non-assignees, including managers not assigned to the task), are pruned for a user whenever that user is unassigned from the task or removed from the project, and whenever `task.dueDate` actually changes, `task.dueDateRevision` increments by `+1` and `task.alertDismissals` is cleared (`[]`) atomically alongside a `field_changed` (`field: "dueDate"`) `TaskEvent`.

---

## Deliberate denormalisations

1. **`task.taskKey` (`"FINX-3"`) + `project.taskSeq`:** Storing the formatted human-readable key directly on `tasks` avoids joining `projects` on every task list/CSV query and keeps task keys permanently stable—made safe by locking `project.key` as immutable after creation.
2. **`task.alertDismissals` embedded subdocument array:** Dismissals only exist for a task's current assignees (typically 1–5 people), are pruned on unassignment, and must be wiped atomically (`alertDismissals = []`) whenever `task.dueDate` changes; embedding them on `tasks` makes clearing dismissals on due-date edits or unassignment a single-document atomic write without touching `taskEvents`.
3. **`task.completedAt` alongside `taskEvents`:** `completedAt` reflects whether/when the task's *current* cycle finished, while historical 8-week throughput queries immutable `taskEvents` (`field: "status", newValue: "Done"`) so reopening a task never rewrites historical completion counts.

---

## What would break first at 100x the data

1. **Per-project task count enrichment & dashboard scans:** At ~150,000 tasks and ~1,000,000 `taskEvents`, scanning all visible tasks in application memory to compute project completion percentages and 8-week charts would saturate Node memory and latency. **Fix:** Replace in-memory scans with indexed MongoDB `$group` / `$facet` aggregation pipelines backed by compound indexes (`{ project: 1, status: 1, dueDate: 1 }` and `{ eventType: 1, field: 1, newValue: 1, createdAt: 1 }`).
2. **Case-insensitive substring search over task `title` and `description`:** `$regex` substring matching cannot use standard B-tree prefix indexes and degrades into a collection scan over visible projects. **Fix:** Add a MongoDB text index (`{ title: "text", description: "text" }`) or Atlas Search index.
3. **Unbounded `project.members` array on very large org-wide projects:** Works cleanly for client-services teams (5–50 people per project), but if a single project held 10,000+ members, membership array checks and document growth would warrant extracting a dedicated `projectMemberships` collection indexed on `{ userId: 1, projectId: 1 }`.

## Phase 11 query and transaction behavior

Phase 11 reuses the existing collections and indexes. `Project.find()` first selects active project IDs, adding a `members` constraint for Members. The task aggregation matches the authorized IDs and `isDeleted: false` before applying filters. Ordinary filters can benefit from the existing project, status, due-date, update-time and assignee indexes. Case-insensitive unanchored regexes scan candidate text and computed priority and null-date ranks require a computed sort. Search escapes regex metacharacters before building the expression.

Due dates sort with missing values last in both directions. Priorities rank Low < Medium < High < Urgent. Those sorts break ties with `updatedAt desc` and then `_id asc`. The updated-time sort breaks ties with `_id asc`. Discovery uses `$facet` to return a count and an offset-limited task page from the same filtered aggregation. DTO enrichment happens after page selection. The project scope and subsequent task aggregation are separate reads. Pagination is deterministic for a fixed dataset, and writes between requests can shift offset boundaries.

CSV reuses the scope and sort pipeline, then enriches every matching record and produces a single in-memory response. Large exports, computed sorts, deep offsets and literal substring scans are the first Phase 11 operations likely to need performance work. Cursor pagination and streamed export are deferred.

Bulk requests update each task in its own transaction. The transaction checks current project access and mutability, applies the existing lifecycle and assignee rules, and writes `Task`, `Project.updatedAt` and any `TaskEvent` records together. A transition to Done reads the current blockers in the task's transaction. Completing a blocker earlier in the same batch cannot satisfy the dependent task. The blocker must already have been Done when the batch began and still be Done when the dependent task is checked.

## Phase 12 analytics and alert queries

The existing `tasks.dueDateRevision` and `tasks.alertDismissals[]` fields support alert persistence. Each dismissal stores the user ID, dismissal time and due-date revision. Readers compare the viewer's current task revision with the viewer's dismissal revision. Missing revision values are interpreted as zero for older records. Single and bulk due-date changes increment the revision and clear the array. Equal timestamps preserve it. Unassignment and project membership removal prune the affected user's record.

Dismissal uses one atomic update on `tasks`. The filter compares the selected date and revision and checks that the task remains unfinished, undeleted and assigned to the viewer. It excludes an existing dismissal for that viewer and revision. The update pipeline replaces any older record for the viewer and preserves other users' entries. Disabling Mongoose timestamps on this write keeps task list recency tied to task changes. Project authorization is resolved before this task write, while due-date and assignment races are enforced on the task document itself.

Dashboard aggregation uses the active project scope and the existing task indexes led by project and deletion state. One task aggregation groups status, due KPIs and open assignment counts. A separate completion aggregation uses the event-type, field, new-value and created-at index to bound the eight-week window, joins to visible tasks by ID, and groups by UTC week. Workload names come from one projected user lookup restricted to visible project members. Alert reads similarly use the scoped due-date index and batch-load minimal assignee profiles. Phase 12 reuses the existing collections and indexes.

At larger scale, task aggregation still scans the active task population, the completion join has work proportional to matching events, and the current alert contract returns every visible overdue item. Large portfolios may benefit from examining execution plans, paging alerts, and adding a dedicated count request for the navigation badge.

## Phase 13 frontend mapping

Express DTOs provide string IDs for project, assignee and dependency references, plus separate populated summaries for display. The React services unwrap project, user, task and activity responses, and render the dashboard and alert bodies as returned. Creation gets the project ID from the route. Task create and edit payloads use the editable field allowlist. On edit, an untouched calendar input omits `dueDate` so an existing ISO timestamp and alert revision are preserved. A changed date-only value follows the server's existing 18:00 UTC convention, and clearing sends `null`. Phase 13 uses the existing MongoDB schema and indexes.

## Phase 14 fixture verification

Browser writes exercised the existing project, task, event and alert-dismissal fields in Atlas `taskflow_test`. The isolated stack used two disposable users. Cleanup selected the disposable project by its unique key and fixture owner, selected only that project's task IDs, and removed their events, tasks and project before removing the two fixture users. The run verified zero remaining fixture records. The ordinary demo database stayed outside the browser write path.
