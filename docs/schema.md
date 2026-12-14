# Schema

## Documents

Each top-level document has an ObjectId `_id` and a Mongoose version key `__v`, which is omitted from serialized responses. Users, projects and tasks have `createdAt` and `updatedAt` Dates managed by Mongoose. Events have their own `createdAt` Date. IDs below are ObjectIds.

| Collection | Required fields and defaults | Other fields |
|---|---|---|
| `users` | `name` and `email` strings, `passwordHash` string, `role` enum `manager/member` (default `member`) | `title` string (empty by default), `avatarColor` hex string (default `#4F46E5`). Hashes are excluded from ordinary selection and serialization. |
| `projects` | `key`, `name`, `description` strings and `owner` ID. Key is uppercase, immutable in the model, and 2–6 characters. | `members` ID array (`[]` default, owner included by validation), `isArchived` boolean (`false`), `archivedAt` Date (`null`), `taskSeq` number (`0`). |
| `tasks` | `project` ID, `taskKey` and `title` strings, `createdBy` ID, `status` enum (Backlog, In Progress, In Review, Blocked, Done, default Backlog), `priority` enum (low, medium, high, urgent, default medium). | `description` string (empty), `blockedFromStatus` nullable enum (In Progress, In Review), `dueDate` and `completedAt` nullable Dates, `dueDateRevision` number (`0`), `assignees` and `blockedBy` ID arrays (`[]`), `alertDismissals` subdocument array (`[]`), `isDeleted` boolean (`false`), `deletedAt` nullable Date and `deletedBy` nullable ID. Dismissals have no separate `_id`. Each has required `user` ID and `dismissedAt` Date (defaults to now), plus `dueDateRevision` number (`0`). |
| `taskevents` | `task` and `actor` IDs, `eventType` enum (`task_created`, `field_changed`, `assigned`, `unassigned`, `dependency_added`, `dependency_removed`, `comment`, `task_deleted`) | `field` and `commentBody` nullable strings, `oldValue`, `newValue` and `metadata` nullable Mixed values, `createdAt` Date (defaults to now). Field changes require a field, and comments require a non-empty body of at most 2,000 characters. Other event types require a null comment body. |

[Mongoose models](../backend/src/models) · [Enums and key formats](../backend/src/constants/domainConstants.js)

Project keys start with a letter and contain only uppercase letters and digits. Task keys have the form `PROJECT-N`. Model limits include user names of 2–80 characters, project names of 2–100, project descriptions up to 2,000, task titles of 2–160 and task descriptions up to 5,000.

## Relationships and enforcement

- One user can own many projects, one project has many tasks, and one task has many events. One actor can author many events. Project membership and task assignment are many-to-many through arrays. Blockers are a directed many-to-many self-reference on tasks.
- MongoDB provides unique indexes for normalized email, project key and task key, and atomic document writes and replica-set transactions. Mongoose enforces declared types, required fields, enums, application-level immutability and subdocument validation. MongoDB references do not enforce foreign keys. An operator with direct database write access is outside the app's timeline protections.
- The task model makes `project`, `taskKey` and `createdBy` immutable. Model validators enforce unique assignees, blockers and dismissal users, reject self-links, and require a valid `blockedFromStatus` on blocked tasks. TaskEvent fields are immutable and model hooks protect supported updates and deletes.
- Services enforce project access, assignee membership, same-project blockers and valid transitions. Removing a project member removes their assignments and dismissals from its active tasks. Task mutations and activity entries share a transaction on Atlas.
- Archiving sets `isArchived` and `archivedAt`. It hides a project from default views and keeps its records read-only until restored. Soft deletion sets the task's `isDeleted`, `deletedAt` and `deletedBy`, retaining its events.

| Collection | Additional indexes (field order) |
|---|---|
| `users` | `role, name` |
| `projects` | `isArchived, members, updatedAt↓, _id` · `isArchived, updatedAt↓, _id` · `owner` |
| `tasks` | `project, isDeleted, status, priority, _id` · `project, isDeleted, dueDate, _id` · `project, isDeleted, updatedAt↓, _id` · `assignees, isDeleted, dueDate, _id` · `blockedBy, isDeleted` · `alertDismissals.user, isDeleted, dueDate` |
| `taskevents` | `task, createdAt, _id` · `eventType, field, newValue, createdAt` |

## Denormalization and overdue alerts

`taskSeq` allocates human-readable task keys. `completedAt` records the current completion state, while historical completion counts come from events so reopening preserves prior history. Dismissals are embedded with the task so mutations can update them atomically.

Due-date writes accept a valid `YYYY-MM-DD` at 18:00 UTC, an ISO timestamp with a timezone, or null/blank to clear. Calendar dates are validated before offset conversion. Single edits and bulk due-date updates compare normalized timestamps. A real change, including setting or clearing the date, increments `Task.dueDateRevision` and physically clears `alertDismissals`. Matching timestamps preserve both. Removal of an assignee prunes their entry. A dismissal applies only to the current assignee when their stored revision matches the task revision. Missing revision values are read as zero. The dismissal write checks the expected date and revision, active task state and assignment. A same-revision retry returns the existing timestamp. If the condition loses a race, the service rereads and returns the appropriate access/eligibility error or `409 ALERT_CHANGED`. [Alert service](../backend/src/services/alertService.js)

## Demo history

Fresh canonical MongoDB fixtures have one creation event per seeded task. Supplemental events use the fixture's creator and creation timestamp and carry `metadata.source = demo_seed_fixture`. The seed writes new tasks and their events together on Atlas. A reseed leaves supplemental creation history for preexisting tasks untouched. The final hosted repair added creation events to 11 active canonical tasks. All 13 active canonical tasks now have one creation event each. The two archived legacy tasks were excluded. The [guarded repair utility](../backend/src/seeds/repairDemoTaskHistory.js) defaults to a dry run. It checks exact fixture identity, persisted creator and timestamps, and existing creation events. It skips ambiguous records, archived projects and soft-deleted tasks. A reviewed apply can only append new events in a transaction. Reconstructed entries retain the persisted creation time, label their source `demo_seed_fixture`, and set `metadata.reconstructed` and `metadata.reconstructedAt` to distinguish the repair from the recorded fixture time.

## At 100× the data

The first bottlenecks would likely be substring matching, computed sorts, deep offset pages and in-memory CSV export. I would measure with realistic queries and use a search index, cursor pagination and streaming where the results justify them. Large membership arrays and event volume would also warrant checking index size and query plans.
