import mongoose from 'mongoose'
import {
  ROLES,
  TASK_EVENT_TYPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../constants/domainConstants.js'
import {
  assertProjectAccess,
  canUserAccessProject,
} from '../middleware/authMiddleware.js'
import { Project, Task, TaskEvent, User } from '../models/index.js'
import AppError from '../utils/AppError.js'
import {
  getTaskTransitionOptions,
  getUnfinishedBlockers,
  isValidTaskPriority,
  normalizeTaskDueDate,
  validateStatusTransition,
  validateTaskAssignees,
  validateTaskDependencies,
} from '../utils/taskLifecycle.js'

const ALLOWED_CREATE_FIELDS = new Set([
  'title',
  'description',
  'priority',
  'dueDate',
  'assignees',
  'blockedBy',
  'project',
  'projectId',
])

const ALLOWED_UPDATE_FIELDS = new Set([
  'title',
  'description',
  'priority',
  'dueDate',
  'assignees',
  'blockedBy',
])

const ALLOWED_STATUS_FIELDS = new Set(['status'])
const ALLOWED_ASSIGN_FIELDS = new Set(['userIds'])
const ALLOWED_DEPENDENCY_FIELDS = new Set(['blockerTaskId'])
const ALLOWED_COMMENT_FIELDS = new Set(['commentBody'])

function assertAuthenticatedActor(actor) {
  if (!actor || !actor._id) {
    throw new AppError('Authentication is required.', 401, 'AUTH_REQUIRED')
  }
}

function assertManagerActor(actor) {
  assertAuthenticatedActor(actor)
  if (actor.role !== ROLES.MANAGER) {
    throw new AppError(
      'Manager permissions are required for this operation.',
      403,
      'FORBIDDEN',
    )
  }
}

function assertPlainObject(payload, label = 'Request body') {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(
      `${label} must be a valid JSON object.`,
      400,
      'VALIDATION_ERROR',
    )
  }
}

function assertValidObjectId(id, label = 'identifier') {
  const clean = typeof id === 'string' ? id.trim() : String(id || '').trim()
  if (!clean || !mongoose.Types.ObjectId.isValid(clean)) {
    throw new AppError(
      `Invalid ${label} format.`,
      400,
      'INVALID_IDENTIFIER',
    )
  }
  return clean
}

function assertAllowedFields(payload, allowedSet) {
  const unsupported = Object.keys(payload).filter((key) => !allowedSet.has(key))
  if (unsupported.length > 0) {
    throw new AppError(
      `Unsupported or protected field(s): ${unsupported.join(', ')}.`,
      400,
      'UNSUPPORTED_FIELDS',
    )
  }
}

function assertMutableTaskAndProject(task, project) {
  if (!task) {
    throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
  }
  if (task.isDeleted) {
    throw new AppError(
      'Deleted tasks are read-only and cannot be modified.',
      400,
      'DELETED_TASK_READ_ONLY',
    )
  }
  if (!project) {
    throw new AppError('Parent project not found.', 404, 'PROJECT_NOT_FOUND')
  }
  if (project.isArchived) {
    throw new AppError(
      'Archived projects are read-only. Restore the project before modifying tasks.',
      400,
      'ARCHIVED_PROJECT_READ_ONLY',
    )
  }
}

function isTransactionsUnsupportedError(error) {
  const msg = String(error?.message || '')
  return (
    error?.code === 20 ||
    error?.codeName === 'IllegalOperation' ||
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(
      msg,
    )
  )
}

/**
 * Executes multi-document task + timeline writes inside a MongoDB replica-set ACID transaction.
 * Falls back to non-transactional execution ONLY if run on a standalone non-replica-set `mongod`.
 */
export async function runWithTransaction(workFn) {
  const session = await mongoose.startSession()
  try {
    let txResult
    await session.withTransaction(async () => {
      txResult = await workFn(session)
    })
    return txResult
  } catch (error) {
    if (isTransactionsUnsupportedError(error)) {
      return workFn(null)
    }
    throw error
  } finally {
    await session.endSession()
  }
}

function toSanitizedUserSummary(doc) {
  if (!doc) return null
  return {
    _id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    title: doc.title || '',
    avatarColor: doc.avatarColor || '#4F46E5',
  }
}

function toProjectSummary(projectDoc) {
  if (!projectDoc) return null
  return {
    _id: String(projectDoc._id),
    key: projectDoc.key,
    name: projectDoc.name,
    description: projectDoc.description,
    owner: String(projectDoc.owner),
    members: (projectDoc.members || []).map((id) => String(id)),
    isArchived: Boolean(projectDoc.isArchived),
    archivedAt: projectDoc.archivedAt
      ? new Date(projectDoc.archivedAt).toISOString()
      : null,
    taskSeq: Number(projectDoc.taskSeq || 0),
    status: projectDoc.isArchived ? 'Archived' : 'Active',
  }
}

/**
 * Batch-enriches Mongoose Task documents into frontend-compatible TaskDTO objects
 * (`projectDetails`, `createdByDetails`, `deletedByDetails`, `assigneeDetails`,
 * `blockerDetails`, `dependentDetails`, `unfinishedBlockers`, `legalTransitions`).
 */
export async function enrichTasks(taskDocs = []) {
  if (taskDocs.length === 0) return []

  const plainTasks = taskDocs.map((doc) =>
    typeof doc.toObject === 'function' ? doc.toObject() : { ...doc },
  )

  const projectIdSet = new Set(plainTasks.map((t) => String(t.project)))
  const projectObjectIds = Array.from(projectIdSet).map(
    (id) => new mongoose.Types.ObjectId(id),
  )

  const [projects, siblingProjectTasks] = await Promise.all([
    Project.find({ _id: { $in: projectObjectIds } }).lean(),
    Task.find({
      project: { $in: projectObjectIds },
      isDeleted: false,
    })
      .select('_id project taskKey title status blockedBy')
      .lean(),
  ])

  const projectMap = new Map(projects.map((p) => [String(p._id), p]))

  const activeTasksByProject = new Map()
  for (const st of siblingProjectTasks) {
    const pid = String(st.project)
    if (!activeTasksByProject.has(pid)) {
      activeTasksByProject.set(pid, [])
    }
    activeTasksByProject.get(pid).push(st)
  }

  const userIdSet = new Set()
  for (const task of plainTasks) {
    if (task.createdBy) userIdSet.add(String(task.createdBy))
    if (task.deletedBy) userIdSet.add(String(task.deletedBy))
    for (const uid of task.assignees || []) {
      if (uid) userIdSet.add(String(uid))
    }
  }

  const users =
    userIdSet.size > 0
      ? await User.find({
          _id: {
            $in: Array.from(userIdSet).map(
              (id) => new mongoose.Types.ObjectId(id),
            ),
          },
        })
          .select('name email role title avatarColor')
          .lean()
      : []

  const userMap = new Map(
    users.map((u) => [String(u._id), toSanitizedUserSummary(u)]),
  )

  return plainTasks.map((task) => {
    const taskIdStr = String(task._id)
    const projectIdStr = String(task.project)
    const projectDoc = projectMap.get(projectIdStr) || null
    const projectActiveTasks = activeTasksByProject.get(projectIdStr) || []
    const activeProjectTaskMap = new Map(
      projectActiveTasks.map((pt) => [String(pt._id), pt]),
    )

    const assigneeStrings = (task.assignees || []).map((id) => String(id))
    const blockedByStrings = (task.blockedBy || []).map((id) => String(id))

    const blockerTasks = blockedByStrings
      .map((bid) => activeProjectTaskMap.get(bid))
      .filter(Boolean)

    const blockerDetails = blockerTasks.map((b) => ({
      _id: String(b._id),
      taskKey: b.taskKey,
      title: b.title,
      status: b.status,
      isCompleted: b.status === TASK_STATUSES.DONE,
    }))

    const dependentDetails = projectActiveTasks
      .filter(
        (other) =>
          String(other._id) !== taskIdStr &&
          Array.isArray(other.blockedBy) &&
          other.blockedBy.some((id) => String(id) === taskIdStr),
      )
      .map((d) => ({
        _id: String(d._id),
        taskKey: d.taskKey,
        title: d.title,
        status: d.status,
      }))

    const unfinishedBlockers = getUnfinishedBlockers(blockerTasks).map((b) => ({
      _id: String(b._id),
      taskKey: b.taskKey,
      title: b.title,
      status: b.status,
    }))

    const legalTransitions =
      projectDoc?.isArchived || task.isDeleted
        ? []
        : getTaskTransitionOptions(task, blockerTasks)

    return {
      _id: taskIdStr,
      project: projectIdStr,
      taskKey: task.taskKey,
      title: task.title,
      description: task.description || '',
      status: task.status,
      blockedFromStatus: task.blockedFromStatus || null,
      priority: task.priority,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
      dueDateRevision: Number(task.dueDateRevision || 0),
      completedAt: task.completedAt
        ? new Date(task.completedAt).toISOString()
        : null,
      assignees: assigneeStrings,
      blockedBy: blockedByStrings,
      alertDismissals: Array.isArray(task.alertDismissals)
        ? task.alertDismissals.map((entry) => ({
            user: String(entry.user),
            dismissedAt: entry.dismissedAt
              ? new Date(entry.dismissedAt).toISOString()
              : null,
            dueDateRevision: Number(entry.dueDateRevision || 0),
          }))
        : [],
      isDeleted: Boolean(task.isDeleted),
      deletedAt: task.deletedAt
        ? new Date(task.deletedAt).toISOString()
        : null,
      deletedBy: task.deletedBy ? String(task.deletedBy) : null,
      createdBy: String(task.createdBy),
      createdAt: task.createdAt
        ? new Date(task.createdAt).toISOString()
        : null,
      updatedAt: task.updatedAt
        ? new Date(task.updatedAt).toISOString()
        : null,
      projectDetails: toProjectSummary(projectDoc),
      createdByDetails: userMap.get(String(task.createdBy)) || null,
      deletedByDetails: task.deletedBy
        ? userMap.get(String(task.deletedBy)) || null
        : null,
      assigneeDetails: assigneeStrings
        .map((uid) => userMap.get(uid))
        .filter(Boolean),
      blockerDetails,
      dependentDetails,
      unfinishedBlockers,
      legalTransitions,
    }
  })
}

async function enrichSingleTask(taskOrId) {
  const isTaskDocument =
    Boolean(taskOrId) &&
    typeof taskOrId === 'object' &&
    !(taskOrId instanceof mongoose.Types.ObjectId) &&
    taskOrId.taskKey !== undefined &&
    taskOrId._id !== undefined
  const doc = isTaskDocument
    ? taskOrId
    : await Task.findById(String(taskOrId)).lean()
  if (!doc) return null
  const [enriched] = await enrichTasks([doc])
  return enriched
}

/**
 * Enriches TaskEvent documents into frontend-compatible TaskEventDTO records
 * (`actorDetails`, `targetUserDetails`, `targetTaskDetails`).
 */
export async function enrichTimelineEvents(eventDocs = []) {
  if (eventDocs.length === 0) return []

  const plainEvents = eventDocs.map((doc) =>
    typeof doc.toObject === 'function' ? doc.toObject() : { ...doc },
  )

  const userIdSet = new Set()
  const taskIdSet = new Set()

  for (const evt of plainEvents) {
    if (evt.actor) userIdSet.add(String(evt.actor))
    if (
      evt.eventType === TASK_EVENT_TYPES.ASSIGNED &&
      evt.newValue &&
      mongoose.Types.ObjectId.isValid(String(evt.newValue))
    ) {
      userIdSet.add(String(evt.newValue))
    }
    if (
      evt.eventType === TASK_EVENT_TYPES.UNASSIGNED &&
      evt.oldValue &&
      mongoose.Types.ObjectId.isValid(String(evt.oldValue))
    ) {
      userIdSet.add(String(evt.oldValue))
    }
    if (
      evt.eventType === TASK_EVENT_TYPES.DEPENDENCY_ADDED &&
      evt.newValue &&
      mongoose.Types.ObjectId.isValid(String(evt.newValue))
    ) {
      taskIdSet.add(String(evt.newValue))
    }
    if (
      evt.eventType === TASK_EVENT_TYPES.DEPENDENCY_REMOVED &&
      evt.oldValue &&
      mongoose.Types.ObjectId.isValid(String(evt.oldValue))
    ) {
      taskIdSet.add(String(evt.oldValue))
    }
  }

  const [users, referencedTasks] = await Promise.all([
    userIdSet.size > 0
      ? User.find({
          _id: {
            $in: Array.from(userIdSet).map(
              (id) => new mongoose.Types.ObjectId(id),
            ),
          },
        })
          .select('name email role title avatarColor')
          .lean()
      : [],
    taskIdSet.size > 0
      ? Task.find({
          _id: {
            $in: Array.from(taskIdSet).map(
              (id) => new mongoose.Types.ObjectId(id),
            ),
          },
        })
          .select('_id taskKey title')
          .lean()
      : [],
  ])

  const userMap = new Map(
    users.map((u) => [String(u._id), toSanitizedUserSummary(u)]),
  )
  const taskMap = new Map(
    referencedTasks.map((t) => [
      String(t._id),
      { _id: String(t._id), taskKey: t.taskKey, title: t.title },
    ]),
  )

  return plainEvents.map((evt) => {
    let targetUserDetails = null
    if (evt.eventType === TASK_EVENT_TYPES.ASSIGNED && evt.newValue) {
      targetUserDetails = userMap.get(String(evt.newValue)) || null
    } else if (evt.eventType === TASK_EVENT_TYPES.UNASSIGNED && evt.oldValue) {
      targetUserDetails = userMap.get(String(evt.oldValue)) || null
    }

    let targetTaskDetails = null
    if (evt.eventType === TASK_EVENT_TYPES.DEPENDENCY_ADDED && evt.newValue) {
      targetTaskDetails = taskMap.get(String(evt.newValue)) || null
    } else if (
      evt.eventType === TASK_EVENT_TYPES.DEPENDENCY_REMOVED &&
      evt.oldValue
    ) {
      targetTaskDetails = taskMap.get(String(evt.oldValue)) || null
    }

    return {
      _id: String(evt._id),
      task: String(evt.task),
      actor: String(evt.actor),
      eventType: evt.eventType,
      field: evt.field ?? null,
      oldValue: evt.oldValue ?? null,
      newValue: evt.newValue ?? null,
      commentBody: evt.commentBody ?? null,
      metadata: evt.metadata ?? null,
      createdAt: evt.createdAt
        ? new Date(evt.createdAt).toISOString()
        : new Date().toISOString(),
      actorDetails: userMap.get(String(evt.actor)) || null,
      targetUserDetails,
      targetTaskDetails,
    }
  })
}

async function fetchUsersByIdMap(rawIds = [], session = null) {
  const validObjIds = Array.from(
    new Set(
      rawIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => mongoose.Types.ObjectId.isValid(id)),
    ),
  ).map((id) => new mongoose.Types.ObjectId(id))

  if (validObjIds.length === 0) return new Map()

  const query = User.find({ _id: { $in: validObjIds } })
    .select('_id name email role')
    .lean()
  if (session) query.session(session)
  const docs = await query

  return new Map(docs.map((u) => [String(u._id), u]))
}

async function fetchTasksByIdMap(rawIds = [], session = null) {
  const validObjIds = Array.from(
    new Set(
      rawIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => mongoose.Types.ObjectId.isValid(id)),
    ),
  ).map((id) => new mongoose.Types.ObjectId(id))

  if (validObjIds.length === 0) return new Map()

  const query = Task.find({ _id: { $in: validObjIds } })
    .select('_id project taskKey title status blockedBy isDeleted')
    .lean()
  if (session) query.session(session)
  const docs = await query

  return new Map(docs.map((t) => [String(t._id), t]))
}

/**
 * GET /api/projects/:projectId/tasks
 */
export async function listProjectTasks(projectId, actor) {
  assertAuthenticatedActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')

  const project = await Project.findById(cleanProjectId).lean()
  assertProjectAccess(project, actor)

  const tasks = await Task.find({
    project: project._id,
    isDeleted: false,
  })
    .sort({ createdAt: 1, _id: 1 })
    .lean()

  return enrichTasks(tasks)
}

/**
 * GET /api/tasks/my
 * Uses `actor._id` exclusively; rejects any client-supplied userId/actor query parameter.
 */
export async function listMyActiveTasks(actor, query = {}) {
  assertAuthenticatedActor(actor)

  const forbiddenIdentityParams = ['userId', 'user', 'actor', 'assignee'].filter(
    (param) => query && query[param] !== undefined,
  )
  if (forbiddenIdentityParams.length > 0) {
    throw new AppError(
      'My Tasks always scopes to the authenticated user and does not accept client-supplied identity parameters.',
      400,
      'UNSUPPORTED_QUERY_PARAM',
    )
  }

  const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
  const projectFilter = { isArchived: false }
  if (actor.role !== ROLES.MANAGER) {
    projectFilter.members = actorObjId
  }

  const accessibleProjects = await Project.find(projectFilter)
    .select('_id')
    .lean()

  if (accessibleProjects.length === 0) {
    return []
  }

  const projectIds = accessibleProjects.map((p) => p._id)
  const tasks = await Task.find({
    project: { $in: projectIds },
    assignees: actorObjId,
    isDeleted: false,
  })
    .sort({ updatedAt: -1, _id: 1 })
    .lean()

  return enrichTasks(tasks)
}

/**
 * GET /api/tasks/:taskId
 */
export async function getTaskDetails(taskId, actor) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')

  const task = await Task.findById(cleanTaskId).lean()
  if (!task) {
    throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
  }

  const project = await Project.findById(task.project).lean()
  assertProjectAccess(project, actor)

  return enrichSingleTask(task)
}

/**
 * POST /api/projects/:projectId/tasks
 * Allocates a concurrency-safe unique `PROJECT-N` task key and records initial
 * immutable `task_created`, `assigned`, and `dependency_added` timeline events atomically.
 */
export async function createTask(projectId, payload, actor, options = {}) {
  assertAuthenticatedActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')
  assertPlainObject(payload)

  if (payload.status !== undefined) {
    throw new AppError(
      'New tasks always start in Backlog; status cannot be overridden at creation.',
      400,
      'UNSUPPORTED_FIELDS',
    )
  }
  assertAllowedFields(payload, ALLOWED_CREATE_FIELDS)

  // If payload echoes project/projectId (from frontend TaskFormModal), ensure it matches URL :projectId
  if (
    payload.project !== undefined &&
    String(payload.project).trim() !== cleanProjectId
  ) {
    throw new AppError(
      'Body project identifier does not match URL projectId.',
      400,
      'PROJECT_MISMATCH',
    )
  }
  if (
    payload.projectId !== undefined &&
    String(payload.projectId).trim() !== cleanProjectId
  ) {
    throw new AppError(
      'Body projectId does not match URL projectId.',
      400,
      'PROJECT_MISMATCH',
    )
  }

  if (typeof payload.title !== 'string') {
    throw new AppError('Task title is required.', 400, 'VALIDATION_ERROR')
  }
  const trimmedTitle = payload.title.trim()
  if (!trimmedTitle) {
    throw new AppError('Task title is required.', 400, 'VALIDATION_ERROR')
  }
  if (trimmedTitle.length < 2 || trimmedTitle.length > 160) {
    throw new AppError(
      'Task title must be between 2 and 160 characters.',
      400,
      'VALIDATION_ERROR',
    )
  }

  let trimmedDescription = ''
  if (payload.description !== undefined && payload.description !== null) {
    if (typeof payload.description !== 'string') {
      throw new AppError(
        'Task description must be a string.',
        400,
        'VALIDATION_ERROR',
      )
    }
    trimmedDescription = payload.description.trim()
    if (trimmedDescription.length > 5000) {
      throw new AppError(
        'Task description must be 5000 characters or fewer.',
        400,
        'VALIDATION_ERROR',
      )
    }
  }

  const priority =
    payload.priority !== undefined ? payload.priority : TASK_PRIORITIES.MEDIUM
  if (!isValidTaskPriority(priority)) {
    throw new AppError(
      'Priority must be low, medium, high, or urgent.',
      400,
      'VALIDATION_ERROR',
    )
  }

  let dueDateVal = null
  if (payload.dueDate !== undefined) {
    const dueResult = normalizeTaskDueDate(payload.dueDate)
    if (!dueResult.valid) {
      throw new AppError(dueResult.reason, 400, dueResult.code)
    }
    dueDateVal = dueResult.date
  }

  const rawAssignees =
    payload.assignees !== undefined ? payload.assignees : []
  const rawBlockedBy =
    payload.blockedBy !== undefined ? payload.blockedBy : []

  if (!Array.isArray(rawAssignees)) {
    throw new AppError(
      'Assignees must be provided as an array of user IDs.',
      400,
      'INVALID_ASSIGNEES',
    )
  }
  if (!Array.isArray(rawBlockedBy)) {
    throw new AppError(
      'Blocking dependencies must be provided as an array of task IDs.',
      400,
      'INVALID_DEPENDENCIES',
    )
  }

  const createdTaskId = await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const projectQuery = Project.findById(cleanProjectId).lean()
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    if (project.isArchived) {
      throw new AppError(
        'Archived projects are read-only. Restore the project before creating tasks.',
        400,
        'ARCHIVED_PROJECT_READ_ONLY',
      )
    }

    // MongoDB ClientSession requires sequential operations within a single transaction
    const userDocsById = await fetchUsersByIdMap(rawAssignees, session)
    const blockerDocsById = await fetchTasksByIdMap(rawBlockedBy, session)

    const assigneeValidation = validateTaskAssignees({
      assigneeIds: rawAssignees,
      project,
      userDocsById,
    })
    if (!assigneeValidation.valid) {
      throw new AppError(
        assigneeValidation.reason,
        400,
        assigneeValidation.code,
      )
    }

    const dependencyValidation = validateTaskDependencies({
      taskId: null,
      taskKey: 'New task',
      projectId: project._id,
      projectKey: project.key,
      blockerIds: rawBlockedBy,
      blockerDocsById,
    })
    if (!dependencyValidation.valid) {
      throw new AppError(
        dependencyValidation.reason,
        400,
        dependencyValidation.code,
      )
    }

    const now = new Date()

    // Atomic per-project sequence increment inside transaction (never reused after deletion)
    const seqProject = await Project.findOneAndUpdate(
      { _id: project._id, isArchived: false },
      { $inc: { taskSeq: 1 } },
      { returnDocument: 'after', ...sessionOpt },
    )
    if (!seqProject) {
      throw new AppError(
        'Archived projects are read-only. Restore the project before creating tasks.',
        400,
        'ARCHIVED_PROJECT_READ_ONLY',
      )
    }

    const taskKey = `${seqProject.key}-${seqProject.taskSeq}`
    const actorObjId = new mongoose.Types.ObjectId(String(actor._id))

    const createdDoc = new Task({
      project: seqProject._id,
      taskKey,
      title: trimmedTitle,
      description: trimmedDescription,
      status: TASK_STATUSES.BACKLOG,
      blockedFromStatus: null,
      priority,
      dueDate: dueDateVal,
      dueDateRevision: 0,
      completedAt: null,
      assignees: assigneeValidation.assigneeIds.map(
        (id) => new mongoose.Types.ObjectId(id),
      ),
      blockedBy: dependencyValidation.blockerIds.map(
        (id) => new mongoose.Types.ObjectId(id),
      ),
      alertDismissals: [],
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      createdBy: actorObjId,
    })
    await createdDoc.save(sessionOpt)

    if (typeof options._afterTaskWriteHook === 'function') {
      await options._afterTaskWriteHook(createdDoc, session)
    }

    const initialEvents = [
      {
        task: createdDoc._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.TASK_CREATED,
        field: null,
        oldValue: null,
        newValue: createdDoc.title,
        commentBody: null,
        metadata: { taskKey: createdDoc.taskKey },
        createdAt: now,
      },
      ...assigneeValidation.assigneeIds.map((uid) => ({
        task: createdDoc._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.ASSIGNED,
        field: 'assignees',
        oldValue: null,
        newValue: uid,
        commentBody: null,
        createdAt: now,
      })),
      ...dependencyValidation.blockerIds.map((bid) => ({
        task: createdDoc._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.DEPENDENCY_ADDED,
        field: 'blockedBy',
        oldValue: null,
        newValue: bid,
        commentBody: null,
        metadata: {
          blockerTaskKey: blockerDocsById.get(bid)?.taskKey || null,
        },
        createdAt: now,
      })),
    ]

    await TaskEvent.insertMany(initialEvents, {
      ...sessionOpt,
      ordered: true,
    })

    return String(createdDoc._id)
  })

  return enrichSingleTask(createdTaskId)
}

/**
 * PATCH /api/tasks/:taskId
 * Diff-only task field updates (`title`, `description`, `priority`, `dueDate`, `assignees`, `blockedBy`).
 * Never allows bypassing status transitions, project moves, or protected audit fields.
 */
export async function updateTask(taskId, payload, actor, options = {}) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  assertPlainObject(payload)

  if (payload.status !== undefined) {
    throw new AppError(
      'Status cannot be changed through generic field updates. Use PATCH /api/tasks/:taskId/status instead.',
      400,
      'STATUS_UPDATE_NOT_ALLOWED',
    )
  }
  if (payload.blockedFromStatus !== undefined) {
    throw new AppError(
      'blockedFromStatus is managed automatically by lifecycle transitions and cannot be edited directly.',
      400,
      'PROTECTED_FIELD',
    )
  }
  if (payload.project !== undefined || payload.projectId !== undefined) {
    throw new AppError(
      'Tasks cannot be moved to another project.',
      400,
      'IMMUTABLE_TASK_PROJECT',
    )
  }
  if (payload.taskKey !== undefined) {
    throw new AppError(
      'Task key is immutable.',
      400,
      'IMMUTABLE_TASK_KEY',
    )
  }

  assertAllowedFields(payload, ALLOWED_UPDATE_FIELDS)

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    let nextTitle = task.title
    if (payload.title !== undefined) {
      if (typeof payload.title !== 'string') {
        throw new AppError('Task title must be a string.', 400, 'VALIDATION_ERROR')
      }
      nextTitle = payload.title.trim()
      if (!nextTitle || nextTitle.length < 2 || nextTitle.length > 160) {
        throw new AppError(
          'Task title must be between 2 and 160 characters.',
          400,
          'VALIDATION_ERROR',
        )
      }
    }

    let nextDescription = task.description || ''
    if (payload.description !== undefined) {
      if (
        payload.description !== null &&
        typeof payload.description !== 'string'
      ) {
        throw new AppError(
          'Task description must be a string.',
          400,
          'VALIDATION_ERROR',
        )
      }
      nextDescription = String(payload.description ?? '').trim()
      if (nextDescription.length > 5000) {
        throw new AppError(
          'Task description must be 5000 characters or fewer.',
          400,
          'VALIDATION_ERROR',
        )
      }
    }

    let nextPriority = task.priority
    if (payload.priority !== undefined) {
      if (!isValidTaskPriority(payload.priority)) {
        throw new AppError(
          'Priority must be low, medium, high, or urgent.',
          400,
          'VALIDATION_ERROR',
        )
      }
      nextPriority = payload.priority
    }

    let nextDueDate = task.dueDate
    let nextDueIso = task.dueDate ? new Date(task.dueDate).toISOString() : null
    if (payload.dueDate !== undefined) {
      const dueResult = normalizeTaskDueDate(payload.dueDate)
      if (!dueResult.valid) {
        throw new AppError(dueResult.reason, 400, dueResult.code)
      }
      nextDueDate = dueResult.date
      nextDueIso = dueResult.iso
    }

    const currentAssigneeIds = (task.assignees || []).map((id) => String(id))
    let nextAssigneeIds = currentAssigneeIds
    if (payload.assignees !== undefined) {
      if (!Array.isArray(payload.assignees)) {
        throw new AppError(
          'Assignees must be provided as an array of user IDs.',
          400,
          'INVALID_ASSIGNEES',
        )
      }
      const userDocsById = await fetchUsersByIdMap(payload.assignees, session)
      const assigneeVal = validateTaskAssignees({
        assigneeIds: payload.assignees,
        project,
        userDocsById,
      })
      if (!assigneeVal.valid) {
        throw new AppError(assigneeVal.reason, 400, assigneeVal.code)
      }
      nextAssigneeIds = assigneeVal.assigneeIds
    }

    const currentBlockerIds = (task.blockedBy || []).map((id) => String(id))
    let nextBlockerIds = currentBlockerIds
    let blockerLookupMap = new Map()
    if (payload.blockedBy !== undefined) {
      if (!Array.isArray(payload.blockedBy)) {
        throw new AppError(
          'Blocking dependencies must be provided as an array of task IDs.',
          400,
          'INVALID_DEPENDENCIES',
        )
      }
      const combinedIdsForLookup = [
        ...payload.blockedBy,
        ...currentBlockerIds,
      ]
      blockerLookupMap = await fetchTasksByIdMap(combinedIdsForLookup, session)
      const depVal = validateTaskDependencies({
        taskId: task._id,
        taskKey: task.taskKey,
        projectId: project._id,
        projectKey: project.key,
        blockerIds: payload.blockedBy,
        blockerDocsById: blockerLookupMap,
      })
      if (!depVal.valid) {
        throw new AppError(depVal.reason, 400, depVal.code)
      }
      nextBlockerIds = depVal.blockerIds
    }

    const now = new Date()
    const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
    const pendingEvents = []

    if (nextTitle !== task.title) {
      pendingEvents.push({
        task: task._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
        field: 'title',
        oldValue: task.title,
        newValue: nextTitle,
        commentBody: null,
        createdAt: now,
      })
      task.title = nextTitle
    }

    if (nextDescription !== (task.description || '')) {
      pendingEvents.push({
        task: task._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
        field: 'description',
        oldValue: task.description || '',
        newValue: nextDescription,
        commentBody: null,
        createdAt: now,
      })
      task.description = nextDescription
    }

    if (nextPriority !== task.priority) {
      pendingEvents.push({
        task: task._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
        field: 'priority',
        oldValue: task.priority,
        newValue: nextPriority,
        commentBody: null,
        createdAt: now,
      })
      task.priority = nextPriority
    }

    const prevDueMs = task.dueDate ? new Date(task.dueDate).getTime() : null
    const nextDueMs = nextDueDate ? new Date(nextDueDate).getTime() : null
    if (prevDueMs !== nextDueMs) {
      const prevDueIso = task.dueDate
        ? new Date(task.dueDate).toISOString()
        : null
      const nextRevision = Number(task.dueDateRevision || 0) + 1

      task.dueDate = nextDueDate
      task.dueDateRevision = nextRevision
      // Approved Rule #5 & Phase 12 compatibility: wipe prior dismissals & increment dueDateRevision
      task.alertDismissals = []

      pendingEvents.push({
        task: task._id,
        actor: actorObjId,
        eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
        field: 'dueDate',
        oldValue: prevDueIso,
        newValue: nextDueIso,
        commentBody: null,
        metadata: { dueDateRevision: nextRevision },
        createdAt: now,
      })
    }

    if (payload.assignees !== undefined) {
      const prevSet = new Set(currentAssigneeIds)
      const nextSet = new Set(nextAssigneeIds)

      for (const uid of nextAssigneeIds) {
        if (!prevSet.has(uid)) {
          pendingEvents.push({
            task: task._id,
            actor: actorObjId,
            eventType: TASK_EVENT_TYPES.ASSIGNED,
            field: 'assignees',
            oldValue: null,
            newValue: uid,
            commentBody: null,
            createdAt: now,
          })
        }
      }

      for (const uid of currentAssigneeIds) {
        if (!nextSet.has(uid)) {
          pendingEvents.push({
            task: task._id,
            actor: actorObjId,
            eventType: TASK_EVENT_TYPES.UNASSIGNED,
            field: 'assignees',
            oldValue: uid,
            newValue: null,
            commentBody: null,
            createdAt: now,
          })
        }
      }

      if (
        prevSet.size !== nextSet.size ||
        currentAssigneeIds.some((id) => !nextSet.has(id))
      ) {
        task.assignees = nextAssigneeIds.map(
          (id) => new mongoose.Types.ObjectId(id),
        )
        task.alertDismissals = (task.alertDismissals || []).filter((entry) =>
          nextSet.has(String(entry.user)),
        )
      }
    }

    if (payload.blockedBy !== undefined) {
      const prevSet = new Set(currentBlockerIds)
      const nextSet = new Set(nextBlockerIds)

      for (const bid of nextBlockerIds) {
        if (!prevSet.has(bid)) {
          pendingEvents.push({
            task: task._id,
            actor: actorObjId,
            eventType: TASK_EVENT_TYPES.DEPENDENCY_ADDED,
            field: 'blockedBy',
            oldValue: null,
            newValue: bid,
            commentBody: null,
            metadata: {
              blockerTaskKey: blockerLookupMap.get(bid)?.taskKey || null,
            },
            createdAt: now,
          })
        }
      }

      for (const bid of currentBlockerIds) {
        if (!nextSet.has(bid)) {
          pendingEvents.push({
            task: task._id,
            actor: actorObjId,
            eventType: TASK_EVENT_TYPES.DEPENDENCY_REMOVED,
            field: 'blockedBy',
            oldValue: bid,
            newValue: null,
            commentBody: null,
            metadata: {
              blockerTaskKey: blockerLookupMap.get(bid)?.taskKey || null,
            },
            createdAt: now,
          })
        }
      }

      if (
        prevSet.size !== nextSet.size ||
        currentBlockerIds.some((id) => !nextSet.has(id))
      ) {
        task.blockedBy = nextBlockerIds.map(
          (id) => new mongoose.Types.ObjectId(id),
        )
      }
    }

    // No-op update handling: do not bump timestamps or emit misleading timeline events
    if (pendingEvents.length === 0) {
      return
    }

    await task.save(sessionOpt)
    project.updatedAt = now
    await project.save(sessionOpt)

    if (typeof options._afterTaskWriteHook === 'function') {
      await options._afterTaskWriteHook(task, session)
    }

    await TaskEvent.insertMany(pendingEvents, {
      ...sessionOpt,
      ordered: true,
    })
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * PATCH /api/tasks/:taskId/status
 */
export async function transitionTaskStatus(taskId, payload, actor, options = {}) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_STATUS_FIELDS)

  if (typeof payload.status !== 'string' || !payload.status.trim()) {
    throw new AppError(
      'Target status is required.',
      400,
      'VALIDATION_ERROR',
    )
  }
  const targetStatus = payload.status.trim()

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    const blockerIds = (task.blockedBy || []).map((id) => String(id))
    const blockerMap = await fetchTasksByIdMap(blockerIds, session)
    const activeBlockers = blockerIds
      .map((id) => blockerMap.get(id))
      .filter((b) => b && !b.isDeleted)

    const now = new Date()
    const check = validateStatusTransition(
      task,
      targetStatus,
      activeBlockers,
      now,
    )

    if (!check.valid) {
      throw new AppError(check.reason, check.statusCode, check.code)
    }

    const previousStatus = task.status
    task.status = check.nextFields.status
    task.blockedFromStatus = check.nextFields.blockedFromStatus
    task.completedAt = check.nextFields.completedAt
    await task.save(sessionOpt)

    project.updatedAt = now
    await project.save(sessionOpt)

    if (typeof options._afterTaskWriteHook === 'function') {
      await options._afterTaskWriteHook(task, session)
    }

    await TaskEvent.insertMany(
      [
        {
          task: task._id,
          actor: new mongoose.Types.ObjectId(String(actor._id)),
          eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
          field: 'status',
          oldValue: previousStatus,
          newValue: task.status,
          commentBody: null,
          createdAt: now,
        },
      ],
      { ...sessionOpt, ordered: true },
    )
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * POST /api/tasks/:taskId/assignees
 */
export async function assignUsersToTask(taskId, payload, actor) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_ASSIGN_FIELDS)

  if (!Array.isArray(payload.userIds) || payload.userIds.length === 0) {
    throw new AppError(
      'Provide a non-empty userIds array to assign.',
      400,
      'VALIDATION_ERROR',
    )
  }

  const cleanAdditions = payload.userIds.map((id) =>
    assertValidObjectId(id, 'userId'),
  )
  if (new Set(cleanAdditions).size !== cleanAdditions.length) {
    throw new AppError(
      'Duplicate user IDs in assignment request.',
      400,
      'DUPLICATE_ASSIGNEES',
    )
  }

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    const existingIds = (task.assignees || []).map((id) => String(id))
    const existingSet = new Set(existingIds)
    for (const uid of cleanAdditions) {
      if (existingSet.has(uid)) {
        throw new AppError(
          'User is already assigned to this task.',
          409,
          'ALREADY_ASSIGNED',
        )
      }
    }

    const combinedIds = [...existingIds, ...cleanAdditions]
    const userDocsById = await fetchUsersByIdMap(combinedIds, session)
    const assigneeVal = validateTaskAssignees({
      assigneeIds: combinedIds,
      project,
      userDocsById,
    })
    if (!assigneeVal.valid) {
      throw new AppError(assigneeVal.reason, 400, assigneeVal.code)
    }

    const now = new Date()
    task.assignees = assigneeVal.assigneeIds.map(
      (id) => new mongoose.Types.ObjectId(id),
    )
    await task.save(sessionOpt)

    const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
    const events = cleanAdditions.map((uid) => ({
      task: task._id,
      actor: actorObjId,
      eventType: TASK_EVENT_TYPES.ASSIGNED,
      field: 'assignees',
      oldValue: null,
      newValue: uid,
      commentBody: null,
      createdAt: now,
    }))

    await TaskEvent.insertMany(events, { ...sessionOpt, ordered: true })
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * DELETE /api/tasks/:taskId/assignees/:userId
 */
export async function unassignUserFromTask(taskId, userIdToRemove, actor) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  const cleanUserId = assertValidObjectId(userIdToRemove, 'userId')

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    const existingIds = (task.assignees || []).map((id) => String(id))
    if (!existingIds.includes(cleanUserId)) {
      throw new AppError(
        'User is not assigned to this task.',
        400,
        'NOT_ASSIGNED',
      )
    }

    const now = new Date()
    task.assignees = task.assignees.filter(
      (id) => String(id) !== cleanUserId,
    )
    task.alertDismissals = (task.alertDismissals || []).filter(
      (entry) => String(entry.user) !== cleanUserId,
    )
    await task.save(sessionOpt)

    await TaskEvent.insertMany(
      [
        {
          task: task._id,
          actor: new mongoose.Types.ObjectId(String(actor._id)),
          eventType: TASK_EVENT_TYPES.UNASSIGNED,
          field: 'assignees',
          oldValue: cleanUserId,
          newValue: null,
          commentBody: null,
          createdAt: now,
        },
      ],
      { ...sessionOpt, ordered: true },
    )
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * POST /api/tasks/:taskId/dependencies
 */
export async function addTaskDependency(taskId, payload, actor) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_DEPENDENCY_FIELDS)

  if (!payload.blockerTaskId) {
    throw new AppError(
      'blockerTaskId is required.',
      400,
      'VALIDATION_ERROR',
    )
  }
  const cleanBlockerId = assertValidObjectId(
    payload.blockerTaskId,
    'blockerTaskId',
  )

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    const existingIds = (task.blockedBy || []).map((id) => String(id))
    if (existingIds.includes(cleanBlockerId)) {
      throw new AppError(
        'This blocking dependency is already linked.',
        409,
        'DUPLICATE_DEPENDENCIES',
      )
    }

    const combinedIds = [...existingIds, cleanBlockerId]
    const blockerDocsById = await fetchTasksByIdMap(combinedIds, session)
    const depVal = validateTaskDependencies({
      taskId: task._id,
      taskKey: task.taskKey,
      projectId: project._id,
      projectKey: project.key,
      blockerIds: combinedIds,
      blockerDocsById,
    })
    if (!depVal.valid) {
      throw new AppError(depVal.reason, 400, depVal.code)
    }

    const now = new Date()
    task.blockedBy = depVal.blockerIds.map(
      (id) => new mongoose.Types.ObjectId(id),
    )
    await task.save(sessionOpt)

    await TaskEvent.insertMany(
      [
        {
          task: task._id,
          actor: new mongoose.Types.ObjectId(String(actor._id)),
          eventType: TASK_EVENT_TYPES.DEPENDENCY_ADDED,
          field: 'blockedBy',
          oldValue: null,
          newValue: cleanBlockerId,
          commentBody: null,
          metadata: {
            blockerTaskKey: blockerDocsById.get(cleanBlockerId)?.taskKey || null,
          },
          createdAt: now,
        },
      ],
      { ...sessionOpt, ordered: true },
    )
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * DELETE /api/tasks/:taskId/dependencies/:blockerId
 */
export async function removeTaskDependency(taskId, blockerTaskId, actor) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  const cleanBlockerId = assertValidObjectId(blockerTaskId, 'blockerId')

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    const existingIds = (task.blockedBy || []).map((id) => String(id))
    if (!existingIds.includes(cleanBlockerId)) {
      throw new AppError(
        'Specified task is not a blocking dependency of this task.',
        400,
        'NOT_A_DEPENDENCY',
      )
    }

    const blockerMap = await fetchTasksByIdMap([cleanBlockerId], session)
    const now = new Date()
    task.blockedBy = task.blockedBy.filter(
      (id) => String(id) !== cleanBlockerId,
    )
    await task.save(sessionOpt)

    await TaskEvent.insertMany(
      [
        {
          task: task._id,
          actor: new mongoose.Types.ObjectId(String(actor._id)),
          eventType: TASK_EVENT_TYPES.DEPENDENCY_REMOVED,
          field: 'blockedBy',
          oldValue: cleanBlockerId,
          newValue: null,
          commentBody: null,
          metadata: {
            blockerTaskKey: blockerMap.get(cleanBlockerId)?.taskKey || null,
          },
          createdAt: now,
        },
      ],
      { ...sessionOpt, ordered: true },
    )
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * DELETE /api/tasks/:taskId
 * Manager-only soft deletion preserving immutable audit history and rejecting
 * deletion (`409 ACTIVE_DEPENDENTS_EXIST`) while any active task lists `taskId` in `blockedBy`.
 */
export async function deleteTask(taskId, actor, options = {}) {
  assertManagerActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')

  await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }
    if (task.isDeleted) {
      throw new AppError(
        'Task has already been deleted.',
        400,
        'ALREADY_DELETED',
      )
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery
    if (!project) {
      throw new AppError('Parent project not found.', 404, 'PROJECT_NOT_FOUND')
    }
    if (project.isArchived) {
      throw new AppError(
        'Archived projects are read-only. Restore the project before deleting tasks.',
        400,
        'ARCHIVED_PROJECT_READ_ONLY',
      )
    }

    const dependentsQuery = Task.find({
      blockedBy: task._id,
      isDeleted: false,
      _id: { $ne: task._id },
    })
      .select('taskKey')
      .sort({ taskKey: 1, _id: 1 })
      .lean()
    if (session) dependentsQuery.session(session)
    const activeDependents = await dependentsQuery

    if (activeDependents.length > 0) {
      const dependentKeys = activeDependents.map((d) => d.taskKey).join(', ')
      throw new AppError(
        `Cannot delete ${task.taskKey} while active project tasks depend on it: ${dependentKeys}. Remove those dependency links first.`,
        409,
        'ACTIVE_DEPENDENTS_EXIST',
      )
    }

    const now = new Date()
    const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
    const previousStatus = task.status

    task.isDeleted = true
    task.deletedAt = now
    task.deletedBy = actorObjId
    await task.save(sessionOpt)

    project.updatedAt = now
    await project.save(sessionOpt)

    if (typeof options._afterTaskWriteHook === 'function') {
      await options._afterTaskWriteHook(task, session)
    }

    await TaskEvent.insertMany(
      [
        {
          task: task._id,
          actor: actorObjId,
          eventType: TASK_EVENT_TYPES.TASK_DELETED,
          field: null,
          oldValue: previousStatus,
          newValue: 'Deleted',
          commentBody: null,
          createdAt: now,
        },
      ],
      { ...sessionOpt, ordered: true },
    )
  })

  return enrichSingleTask(cleanTaskId)
}

/**
 * GET /api/tasks/:taskId/activity (aliased as GET /api/tasks/:taskId/timeline)
 */
export async function getTaskTimeline(taskId, actor) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')

  const task = await Task.findById(cleanTaskId).select('_id project').lean()
  if (!task) {
    throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
  }

  const project = await Project.findById(task.project).lean()
  if (!project || !canUserAccessProject(project, actor)) {
    throw new AppError(
      'You do not have permission to access this task timeline.',
      403,
      'FORBIDDEN',
    )
  }

  const events = await TaskEvent.find({ task: task._id })
    .sort({ createdAt: 1, _id: 1 })
    .lean()

  return enrichTimelineEvents(events)
}

/**
 * POST /api/tasks/:taskId/comments
 * Appends an immutable comment event and updates `task.updatedAt` atomically.
 */
export async function addTaskComment(taskId, payload, actor, options = {}) {
  assertAuthenticatedActor(actor)
  const cleanTaskId = assertValidObjectId(taskId, 'taskId')
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_COMMENT_FIELDS)

  if (typeof payload.commentBody !== 'string') {
    throw new AppError(
      'Comment cannot be empty.',
      400,
      'VALIDATION_ERROR',
    )
  }

  const trimmedComment = payload.commentBody.trim()
  if (!trimmedComment) {
    throw new AppError(
      'Comment cannot be empty.',
      400,
      'VALIDATION_ERROR',
    )
  }
  if (trimmedComment.length > 2000) {
    throw new AppError(
      'Comment must be 2000 characters or fewer.',
      400,
      'VALIDATION_ERROR',
    )
  }

  const createdEventId = await runWithTransaction(async (session) => {
    const sessionOpt = session ? { session } : {}

    const taskQuery = Task.findById(cleanTaskId)
    if (session) taskQuery.session(session)
    const task = await taskQuery
    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND')
    }

    const projectQuery = Project.findById(task.project)
    if (session) projectQuery.session(session)
    const project = await projectQuery

    assertProjectAccess(project, actor)
    assertMutableTaskAndProject(task, project)

    const now = new Date()
    task.updatedAt = now
    await task.save(sessionOpt)

    if (typeof options._afterTaskWriteHook === 'function') {
      await options._afterTaskWriteHook(task, session)
    }

    const createdEvent = new TaskEvent({
      task: task._id,
      actor: new mongoose.Types.ObjectId(String(actor._id)),
      eventType: TASK_EVENT_TYPES.COMMENT,
      field: null,
      oldValue: null,
      newValue: null,
      commentBody: trimmedComment,
      createdAt: now,
    })
    await createdEvent.save(sessionOpt)

    return String(createdEvent._id)
  })

  const [enrichedTask, createdEventDoc] = await Promise.all([
    enrichSingleTask(cleanTaskId),
    TaskEvent.findById(createdEventId).lean(),
  ])
  const [enrichedEvent] = await enrichTimelineEvents(
    createdEventDoc ? [createdEventDoc] : [],
  )

  return {
    event: enrichedEvent,
    task: enrichedTask,
  }
}
