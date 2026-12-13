import mongoose from 'mongoose'
import {
  ROLES,
  TASK_EVENT_TYPES,
  TASK_PRIORITIES,
  TASK_PRIORITY_LIST,
  TASK_STATUSES,
  TASK_STATUS_LIST,
} from '../constants/domainConstants.js'
import {
  assertProjectAccess,
  canUserAccessProject,
} from '../middleware/authMiddleware.js'
import { Project, Task, TaskEvent, User } from '../models/index.js'
import AppError from '../utils/AppError.js'
import { generateTasksCsv } from '../utils/csvExport.js'
import { normalizeObjectId } from '../utils/objectId.js'
import {
  getTaskTransitionOptions,
  getUnfinishedBlockers,
  isValidTaskPriority,
  normalizeTaskDueDate,
  validateStatusTransition,
  validateTaskAssignees,
  validateTaskDependencies,
} from '../utils/taskLifecycle.js'

export const DEFAULT_TASK_PAGE_SIZE = 8
export const MAX_TASK_PAGE_SIZE = 100
export const MAX_SEARCH_QUERY_LENGTH = 200
export const MAX_BULK_TASK_IDS = 50

export const TASK_SORT_FIELDS = Object.freeze({
  UPDATED_AT: 'updatedAt',
  DUE_DATE: 'dueDate',
  PRIORITY: 'priority',
})

const VALID_SORT_FIELD_LIST = Object.freeze(Object.values(TASK_SORT_FIELDS))

const ALLOWED_DISCOVERY_QUERY_PARAMS = new Set([
  'search',
  'project',
  'status',
  'assignee',
  'priority',
  'overdue',
  'overdueOnly',
  'sortBy',
  'sortOrder',
  'page',
  'limit',
])

const ALLOWED_BULK_STATUS_FIELDS = new Set(['taskIds', 'action', 'status'])
const ALLOWED_BULK_ASSIGNEE_FIELDS = new Set([
  'taskIds',
  'action',
  'mode',
  'userIds',
])
const ALLOWED_BULK_DUEDATE_FIELDS = new Set(['taskIds', 'action', 'dueDate'])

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
  const clean = normalizeObjectId(id)
  if (!clean) {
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
export async function runWithTransaction(workFn, { allowStandalone = true } = {}) {
  const session = await mongoose.startSession()
  try {
    let txResult
    await session.withTransaction(async () => {
      txResult = await workFn(session)
    })
    return txResult
  } catch (error) {
    if (isTransactionsUnsupportedError(error)) {
      if (allowStandalone) return workFn(null)
      throw new AppError(
        'Bulk task updates require MongoDB transaction support.',
        503,
        'TRANSACTIONS_REQUIRED',
      )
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
        .map(normalizeObjectId)
        .filter(Boolean),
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

async function fetchTasksByIdMap(rawIds = [], session = null, scope = {}) {
  const validObjIds = Array.from(
    new Set(
      rawIds
        .map(normalizeObjectId)
        .filter(Boolean),
    ),
  ).map((id) => new mongoose.Types.ObjectId(id))

  if (validObjIds.length === 0) return new Map()

  const query = Task.find({ _id: { $in: validObjIds }, ...scope })
    .select('_id project taskKey title status blockedBy isDeleted')
    .lean()
  if (session) query.session(session)
  const docs = await query

  return new Map(docs.map((t) => [String(t._id), t]))
}

// Restrict caller-supplied references before dependency validation can report task details.
async function fetchVisibleBlockers(rawIds, actor, session) {
  if (!rawIds.some((id) => typeof id === 'string' && normalizeObjectId(id))) {
    return new Map()
  }
  if (actor.role === ROLES.MANAGER) return fetchTasksByIdMap(rawIds, session)

  const projectsQuery = Project.distinct('_id', { members: actor._id })
  if (session) projectsQuery.session(session)
  const projectIds = await projectsQuery
  return fetchTasksByIdMap(rawIds, session, { project: { $in: projectIds } })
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
    normalizeObjectId(payload.project) !== cleanProjectId
  ) {
    throw new AppError(
      'Body project identifier does not match URL projectId.',
      400,
      'PROJECT_MISMATCH',
    )
  }
  if (
    payload.projectId !== undefined &&
    normalizeObjectId(payload.projectId) !== cleanProjectId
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
    const blockerDocsById = await fetchVisibleBlockers(rawBlockedBy, actor, session)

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
      blockerLookupMap = await fetchVisibleBlockers(combinedIdsForLookup, actor, session)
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
    const blockerDocsById = await fetchVisibleBlockers(combinedIds, actor, session)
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

    const blockerMap = await fetchVisibleBlockers([cleanBlockerId], actor, session)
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

function escapeRegexLiteral(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseOptionalBooleanQueryParam(rawValue, paramName) {
  if (rawValue === undefined || rawValue === '') {
    return null
  }
  if (rawValue === true || rawValue === 'true') {
    return true
  }
  if (rawValue === false || rawValue === 'false') {
    return false
  }
  throw new AppError(
    `Query parameter "${paramName}" must be true or false.`,
    400,
    'VALIDATION_ERROR',
  )
}

function parseBoundedPositiveIntParam(
  rawValue,
  paramName,
  defaultValue,
  maxValue,
) {
  if (rawValue === undefined || rawValue === '') {
    return defaultValue
  }
  if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
    throw new AppError(
      `Query parameter "${paramName}" must be a positive integer.`,
      400,
      'VALIDATION_ERROR',
    )
  }
  const strVal = String(rawValue).trim()
  if (!/^[1-9][0-9]*$/.test(strVal)) {
    throw new AppError(
      `Query parameter "${paramName}" must be a positive integer (>= 1).`,
      400,
      'VALIDATION_ERROR',
    )
  }
  const parsed = Number.parseInt(strVal, 10)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maxValue) {
    throw new AppError(
      `Query parameter "${paramName}" must be between 1 and ${maxValue}.`,
      400,
      'VALIDATION_ERROR',
    )
  }
  return parsed
}

/**
 * Validates discovery/export query parameters and builds a server-side MongoDB aggregation
 * pipeline applying authorization scope FIRST (active projects accessible to `actor`,
 * `isDeleted: false`), followed by filters and deterministic sorting (`_id: 1` tie-breaker).
 */
async function buildServerDiscoverySpec(
  rawQuery = {},
  actor,
  nowDate = new Date(),
) {
  assertAuthenticatedActor(actor)
  assertPlainObject(rawQuery, 'Query parameters')

  const unsupportedParams = Object.keys(rawQuery).filter(
    (key) => !ALLOWED_DISCOVERY_QUERY_PARAMS.has(key),
  )
  if (unsupportedParams.length > 0) {
    throw new AppError(
      `Unsupported query parameter(s): ${unsupportedParams.join(', ')}.`,
      400,
      'UNSUPPORTED_QUERY_PARAM',
    )
  }

  let trimmedSearch = ''
  if (rawQuery.search !== undefined && rawQuery.search !== null) {
    if (typeof rawQuery.search !== 'string') {
      throw new AppError(
        'Query parameter "search" must be a string.',
        400,
        'VALIDATION_ERROR',
      )
    }
    trimmedSearch = rawQuery.search.trim()
    if (trimmedSearch.length > MAX_SEARCH_QUERY_LENGTH) {
      throw new AppError(
        `Search query must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.`,
        400,
        'VALIDATION_ERROR',
      )
    }
  }

  let projectFilterId = ''
  if (
    rawQuery.project !== undefined &&
    rawQuery.project !== '' &&
    rawQuery.project !== 'all'
  ) {
    if (typeof rawQuery.project !== 'string') {
      throw new AppError(
        'Invalid project filter format.',
        400,
        'INVALID_IDENTIFIER',
      )
    }
    projectFilterId = assertValidObjectId(rawQuery.project, 'project')
  }

  let statusFilter = ''
  if (
    rawQuery.status !== undefined &&
    rawQuery.status !== '' &&
    rawQuery.status !== 'all'
  ) {
    if (
      typeof rawQuery.status !== 'string' ||
      !TASK_STATUS_LIST.includes(rawQuery.status.trim())
    ) {
      throw new AppError(
        `Status filter must be one of: ${TASK_STATUS_LIST.join(', ')}.`,
        400,
        'VALIDATION_ERROR',
      )
    }
    statusFilter = rawQuery.status.trim()
  }

  let priorityFilter = ''
  if (
    rawQuery.priority !== undefined &&
    rawQuery.priority !== '' &&
    rawQuery.priority !== 'all'
  ) {
    if (
      typeof rawQuery.priority !== 'string' ||
      !TASK_PRIORITY_LIST.includes(rawQuery.priority.trim())
    ) {
      throw new AppError(
        `Priority filter must be one of: ${TASK_PRIORITY_LIST.join(', ')}.`,
        400,
        'VALIDATION_ERROR',
      )
    }
    priorityFilter = rawQuery.priority.trim()
  }

  let assigneeFilter = ''
  if (
    rawQuery.assignee !== undefined &&
    rawQuery.assignee !== '' &&
    rawQuery.assignee !== 'all'
  ) {
    if (typeof rawQuery.assignee !== 'string') {
      throw new AppError(
        'Invalid assignee filter format.',
        400,
        'INVALID_IDENTIFIER',
      )
    }
    const candidateAssignee = rawQuery.assignee.trim()
    if (candidateAssignee === 'unassigned') {
      assigneeFilter = 'unassigned'
    } else {
      assigneeFilter = assertValidObjectId(candidateAssignee, 'assignee')
    }
  }

  const overdueParsed = parseOptionalBooleanQueryParam(
    rawQuery.overdue,
    'overdue',
  )
  const overdueOnlyParsed = parseOptionalBooleanQueryParam(
    rawQuery.overdueOnly,
    'overdueOnly',
  )
  if (
    overdueParsed !== null &&
    overdueOnlyParsed !== null &&
    overdueParsed !== overdueOnlyParsed
  ) {
    throw new AppError(
      'Conflicting "overdue" and "overdueOnly" query parameters.',
      400,
      'VALIDATION_ERROR',
    )
  }
  const overdueOnly = Boolean(overdueParsed || overdueOnlyParsed)

  let sortBy = TASK_SORT_FIELDS.UPDATED_AT
  if (rawQuery.sortBy !== undefined && rawQuery.sortBy !== '') {
    if (
      typeof rawQuery.sortBy !== 'string' ||
      !VALID_SORT_FIELD_LIST.includes(rawQuery.sortBy.trim())
    ) {
      throw new AppError(
        `sortBy must be one of: ${VALID_SORT_FIELD_LIST.join(', ')}.`,
        400,
        'VALIDATION_ERROR',
      )
    }
    sortBy = rawQuery.sortBy.trim()
  }

  let sortOrder = 'desc'
  if (rawQuery.sortOrder !== undefined && rawQuery.sortOrder !== '') {
    if (
      typeof rawQuery.sortOrder !== 'string' ||
      !['asc', 'desc'].includes(rawQuery.sortOrder.trim())
    ) {
      throw new AppError(
        'sortOrder must be either "asc" or "desc".',
        400,
        'VALIDATION_ERROR',
      )
    }
    sortOrder = rawQuery.sortOrder.trim()
  }

  const page = parseBoundedPositiveIntParam(rawQuery.page, 'page', 1, 100000)
  const limit = parseBoundedPositiveIntParam(
    rawQuery.limit,
    'limit',
    DEFAULT_TASK_PAGE_SIZE,
    MAX_TASK_PAGE_SIZE,
  )

  // Step 1: Resolve authorized active project IDs on the server BEFORE querying tasks
  const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
  const projectScopeFilter = { isArchived: false }
  if (actor.role !== ROLES.MANAGER) {
    projectScopeFilter.members = actorObjId
  }

  const accessibleProjects = await Project.find(projectScopeFilter)
    .select('_id')
    .lean()
  const accessibleIdSet = new Set(accessibleProjects.map((p) => String(p._id)))

  let scopedProjectIds = []
  if (projectFilterId) {
    // Intersect user-supplied project filter with authorized active project scope
    if (accessibleIdSet.has(projectFilterId)) {
      scopedProjectIds = [new mongoose.Types.ObjectId(projectFilterId)]
    } else {
      scopedProjectIds = []
    }
  } else {
    scopedProjectIds = accessibleProjects.map((p) => p._id)
  }

  if (scopedProjectIds.length === 0) {
    return {
      isEmptyScope: true,
      page,
      limit,
      sortBy,
      sortOrder,
      nowDate,
      pipelineStages: [],
    }
  }

  // Step 2: Build server-side MongoDB $match clauses
  const andClauses = [
    {
      project:
        scopedProjectIds.length === 1
          ? scopedProjectIds[0]
          : { $in: scopedProjectIds },
    },
    { isDeleted: false },
  ]

  if (statusFilter) {
    andClauses.push({ status: statusFilter })
  }

  if (priorityFilter) {
    andClauses.push({ priority: priorityFilter })
  }

  if (assigneeFilter === 'unassigned') {
    andClauses.push({ assignees: { $size: 0 } })
  } else if (assigneeFilter) {
    andClauses.push({ assignees: new mongoose.Types.ObjectId(assigneeFilter) })
  }

  if (overdueOnly) {
    andClauses.push({
      status: { $ne: TASK_STATUSES.DONE },
      dueDate: { $ne: null, $lt: nowDate },
    })
  }

  if (trimmedSearch) {
    const safeRegex = new RegExp(escapeRegexLiteral(trimmedSearch), 'i')
    andClauses.push({
      $or: [{ title: safeRegex }, { description: safeRegex }],
    })
  }

  const pipelineStages = [{ $match: { $and: andClauses } }]

  // Step 3: Build deterministic server-side sorting stages (with `_id: 1` tie-breaker)
  const sortDirection = sortOrder === 'asc' ? 1 : -1

  if (sortBy === TASK_SORT_FIELDS.DUE_DATE) {
    // NULLS LAST in both ascending and descending directions
    pipelineStages.push(
      {
        $addFields: {
          _hasNullDueDate: {
            $cond: [{ $eq: [{ $ifNull: ['$dueDate', null] }, null] }, 1, 0],
          },
        },
      },
      {
        $sort: {
          _hasNullDueDate: 1,
          dueDate: sortDirection,
          updatedAt: -1,
          _id: 1,
        },
      },
      {
        $project: { _hasNullDueDate: 0 },
      },
    )
  } else if (sortBy === TASK_SORT_FIELDS.PRIORITY) {
    // Business priority rank (`low: 1 < medium: 2 < high: 3 < urgent: 4`) rather than alphabetical
    pipelineStages.push(
      {
        $addFields: {
          _priorityRank: {
            $switch: {
              branches: [
                {
                  case: { $eq: ['$priority', TASK_PRIORITIES.URGENT] },
                  then: 4,
                },
                {
                  case: { $eq: ['$priority', TASK_PRIORITIES.HIGH] },
                  then: 3,
                },
                {
                  case: { $eq: ['$priority', TASK_PRIORITIES.MEDIUM] },
                  then: 2,
                },
                {
                  case: { $eq: ['$priority', TASK_PRIORITIES.LOW] },
                  then: 1,
                },
              ],
              default: 0,
            },
          },
        },
      },
      {
        $sort: {
          _priorityRank: sortDirection,
          updatedAt: -1,
          _id: 1,
        },
      },
      {
        $project: { _priorityRank: 0 },
      },
    )
  } else {
    pipelineStages.push({
      $sort: {
        updatedAt: sortDirection,
        _id: 1,
      },
    })
  }

  return {
    isEmptyScope: false,
    page,
    limit,
    sortBy,
    sortOrder,
    nowDate,
    pipelineStages,
  }
}

/**
 * GET /api/tasks
 * Server-side global task discovery executing authorization scoping, search, multi-criteria
 * filtering, deterministic sorting, total count, and pagination inside MongoDB (`$facet`).
 */
export async function queryTasks(rawQuery = {}, actor) {
  const nowDate = new Date()
  const spec = await buildServerDiscoverySpec(rawQuery, actor, nowDate)

  if (spec.isEmptyScope) {
    return {
      tasks: [],
      pagination: {
        totalItems: 0,
        page: spec.page,
        limit: spec.limit,
        totalPages: 1,
        hasPrevPage: spec.page > 1,
        hasNextPage: false,
      },
    }
  }

  const skipCount = (spec.page - 1) * spec.limit
  const [facetResult] = await Task.aggregate([
    ...spec.pipelineStages,
    {
      $facet: {
        metadata: [{ $count: 'totalItems' }],
        docs: [{ $skip: skipCount }, { $limit: spec.limit }],
      },
    },
  ])

  const totalItems = facetResult?.metadata?.[0]?.totalItems ?? 0
  const pageDocs = facetResult?.docs ?? []
  const totalPages = Math.max(1, Math.ceil(totalItems / spec.limit))
  const enrichedTasks = await enrichTasks(pageDocs)

  return {
    tasks: enrichedTasks,
    pagination: {
      totalItems,
      page: spec.page,
      limit: spec.limit,
      totalPages,
      hasPrevPage: spec.page > 1,
      hasNextPage: spec.page < totalPages,
    },
  }
}

/**
 * GET /api/tasks/export/csv (aliased at GET /api/tasks/export)
 * Reuses `buildServerDiscoverySpec` so authorization scope, search, filters, and sorting match
 * `GET /api/tasks` identically while exporting ALL matching rows across every page.
 */
export async function exportTasksCsv(rawQuery = {}, actor) {
  const nowDate = new Date()
  const spec = await buildServerDiscoverySpec(rawQuery, actor, nowDate)

  const matchedDocs = spec.isEmptyScope
    ? []
    : await Task.aggregate(spec.pipelineStages)
  const enrichedTasks = await enrichTasks(matchedDocs)
  const csvContent = generateTasksCsv(enrichedTasks, nowDate.getTime())
  const dateStamp = nowDate.toISOString().slice(0, 10)

  return {
    csvContent,
    filename: `taskflow-tasks-${dateStamp}.csv`,
    exportedCount: enrichedTasks.length,
  }
}

/**
 * POST /api/tasks/bulk
 * Evaluates and executes per-task bulk mutations (`status`, `assignees`, `dueDate`) independently
 * with partial-success reporting, per-task ACID transaction atomicity (`Task` + `TaskEvent`),
 * pre-batch blocker snapshot determinism, and zero unauthorized task detail leakage.
 */
export async function bulkUpdateTasks(payload, actor, options = {}) {
  assertAuthenticatedActor(actor)
  assertPlainObject(payload)

  const action =
    typeof payload.action === 'string' ? payload.action.trim() : ''
  if (!['status', 'assignees', 'dueDate'].includes(action)) {
    throw new AppError(
      'Unsupported bulk operation. Expected action to be "status", "assignees", or "dueDate".',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (action === 'status') {
    assertAllowedFields(payload, ALLOWED_BULK_STATUS_FIELDS)
  } else if (action === 'assignees') {
    assertAllowedFields(payload, ALLOWED_BULK_ASSIGNEE_FIELDS)
  } else {
    assertAllowedFields(payload, ALLOWED_BULK_DUEDATE_FIELDS)
  }

  if (!Array.isArray(payload.taskIds) || payload.taskIds.length === 0) {
    throw new AppError(
      'Select at least one task for a bulk operation.',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (payload.taskIds.length > MAX_BULK_TASK_IDS * 2) {
    throw new AppError(
      `Bulk operations accept at most ${MAX_BULK_TASK_IDS} unique tasks per request.`,
      400,
      'BULK_LIMIT_EXCEEDED',
    )
  }

  const normalizedTaskIds = []
  for (const rawId of payload.taskIds) {
    if (typeof rawId !== 'string') {
      throw new AppError(
        'Every entry in taskIds must be a valid 24-character ObjectId string.',
        400,
        'INVALID_IDENTIFIER',
      )
    }
    normalizedTaskIds.push(assertValidObjectId(rawId, 'taskId'))
  }

  const uniqueTaskIds = Array.from(new Set(normalizedTaskIds))
  if (uniqueTaskIds.length === 0) {
    throw new AppError(
      'Select at least one task for a bulk operation.',
      400,
      'VALIDATION_ERROR',
    )
  }
  if (uniqueTaskIds.length > MAX_BULK_TASK_IDS) {
    throw new AppError(
      `Bulk operations support at most ${MAX_BULK_TASK_IDS} tasks per request.`,
      400,
      'BULK_LIMIT_EXCEEDED',
    )
  }

  let rawTargetStatus = ''
  if (action === 'status') {
    if (typeof payload.status !== 'string' || !payload.status.trim()) {
      throw new AppError(
        'Target status is required for bulk status update.',
        400,
        'VALIDATION_ERROR',
      )
    }
    rawTargetStatus = payload.status.trim()
    if (
      rawTargetStatus !== 'UNBLOCK' &&
      !TASK_STATUS_LIST.includes(rawTargetStatus)
    ) {
      throw new AppError(
        `"${rawTargetStatus}" is not a valid target status.`,
        400,
        'INVALID_STATUS',
      )
    }
  }

  let assigneeMode = 'add'
  let cleanUserIds = []
  if (action === 'assignees') {
    assigneeMode =
      payload.mode !== undefined
        ? typeof payload.mode === 'string'
          ? payload.mode.trim()
          : ''
        : 'add'
    if (!['add', 'remove', 'replace'].includes(assigneeMode)) {
      throw new AppError(
        'Bulk assignee mode must be "add", "remove", or "replace".',
        400,
        'VALIDATION_ERROR',
      )
    }
    if (!Array.isArray(payload.userIds)) {
      throw new AppError(
        'userIds must be provided as an array for bulk assignee updates.',
        400,
        'VALIDATION_ERROR',
      )
    }
    const validatedUsers = payload.userIds.map((uid) => {
      if (typeof uid !== 'string') {
        throw new AppError(
          'Every userId in userIds must be a valid 24-character ObjectId string.',
          400,
          'INVALID_IDENTIFIER',
        )
      }
      return assertValidObjectId(uid, 'userId')
    })
    cleanUserIds = Array.from(new Set(validatedUsers))
    if (
      (assigneeMode === 'add' || assigneeMode === 'remove') &&
      cleanUserIds.length === 0
    ) {
      throw new AppError(
        'Select at least one team member to add or remove.',
        400,
        'VALIDATION_ERROR',
      )
    }
  }

  let dueResult = { valid: true, date: null, iso: null }
  if (action === 'dueDate') {
    if (!Object.hasOwn(payload, 'dueDate')) {
      throw new AppError(
        'Field "dueDate" is required for bulk due-date updates (pass null or "" to clear).',
        400,
        'VALIDATION_ERROR',
      )
    }
    dueResult = normalizeTaskDueDate(payload.dueDate)
    if (!dueResult.valid) {
      throw new AppError(dueResult.reason, 400, dueResult.code)
    }
  }

  // An unfinished blocker cannot be satisfied by completing it earlier in this batch.
  const preBatchTasks =
    rawTargetStatus === TASK_STATUSES.DONE
      ? await fetchTasksByIdMap(uniqueTaskIds)
      : new Map()

  const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
  const results = []

  for (const taskId of uniqueTaskIds) {
    let authorizedTaskMeta = null

    try {
      const itemOutcome = await runWithTransaction(async (session) => {
        const sessionOpt = session ? { session } : {}
        authorizedTaskMeta = null

        const taskQuery = Task.findById(taskId)
        if (session) taskQuery.session(session)
        const task = await taskQuery

        let project = null
        if (task) {
          const projectQuery = Project.findById(task.project)
          if (session) projectQuery.session(session)
          project = await projectQuery
        }

        if (!canUserAccessProject(project, actor)) {
          return {
            taskId,
            taskKey: 'Unavailable',
            title: 'Unavailable task',
            success: false,
            code: 'TASK_NOT_FOUND',
            message: null,
            reason:
              'Task does not exist or you do not have permission to modify it.',
          }
        }

        authorizedTaskMeta = {
          taskKey: task.taskKey,
          title: task.title,
        }

        if (task.isDeleted) {
          return {
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: false,
            code: 'DELETED_TASK_READ_ONLY',
            message: null,
            reason: 'Deleted tasks are read-only and cannot be modified.',
          }
        }

        if (project.isArchived) {
          return {
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: false,
            code: 'ARCHIVED_PROJECT_READ_ONLY',
            message: null,
            reason: `Project ${project.key} is archived and read-only.`,
          }
        }

        const now = new Date()

        if (action === 'status') {
          let resolvedTargetStatus = rawTargetStatus
          if (rawTargetStatus === 'UNBLOCK') {
            if (task.status !== TASK_STATUSES.BLOCKED) {
              return {
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                code: 'ILLEGAL_STATUS_TRANSITION',
                message: null,
                reason: `Task ${task.taskKey} is currently "${task.status}"; only Blocked tasks can be unblocked.`,
              }
            }
            resolvedTargetStatus = task.blockedFromStatus || ''
          }

          const activeBlockers = []
          if (resolvedTargetStatus === TASK_STATUSES.DONE) {
            const blockerIds = (task.blockedBy || []).map((id) => String(id))
            const currentBlockers = await fetchTasksByIdMap(blockerIds, session)
            for (const [id, blocker] of currentBlockers) {
              if (blocker.isDeleted) continue
              const beforeBatch = preBatchTasks.get(id)
              // Honor current dependencies and reject blockers completed by this batch.
              activeBlockers.push(
                blocker.status === TASK_STATUSES.DONE &&
                  beforeBatch &&
                  !beforeBatch.isDeleted &&
                  beforeBatch.status !== TASK_STATUSES.DONE
                  ? beforeBatch
                  : blocker,
              )
            }
          }

          const check = validateStatusTransition(
            task,
            resolvedTargetStatus,
            activeBlockers,
            now,
          )
          if (!check.valid) {
            return {
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: false,
              code: check.code,
              message: null,
              reason: check.reason,
            }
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
                actor: actorObjId,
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

          return {
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: true,
            code: null,
            message: `Status changed from ${previousStatus} to ${task.status}.`,
            reason: null,
          }
        }

        if (action === 'assignees') {
          const currentAssigneeIds = (task.assignees || []).map((id) =>
            String(id),
          )
          const currentSet = new Set(currentAssigneeIds)
          const userDocsById = await fetchUsersByIdMap(cleanUserIds, session)

          if (assigneeMode === 'add') {
            const val = validateTaskAssignees({
              assigneeIds: cleanUserIds,
              project,
              userDocsById,
            })
            if (!val.valid) {
              return {
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                code: val.code,
                message: null,
                reason: val.reason,
              }
            }

            const addedUsers = val.assigneeIds.filter(
              (uid) => !currentSet.has(uid),
            )
            if (addedUsers.length === 0) {
              return {
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                code: 'NO_OP_ASSIGNEES',
                message: null,
                reason:
                  'Selected team member(s) are already assigned to this task.',
              }
            }

            const nextAssigneeIds = [...currentAssigneeIds, ...addedUsers]
            task.assignees = nextAssigneeIds.map(
              (id) => new mongoose.Types.ObjectId(id),
            )
            await task.save(sessionOpt)

            project.updatedAt = now
            await project.save(sessionOpt)

            if (typeof options._afterTaskWriteHook === 'function') {
              await options._afterTaskWriteHook(task, session)
            }

            const events = addedUsers.map((uid) => ({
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

            const addedNames = addedUsers
              .map((uid) => userDocsById.get(uid)?.name || uid)
              .join(', ')
            return {
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: true,
              code: null,
              message: `Assigned ${addedNames}.`,
              reason: null,
            }
          }

          if (assigneeMode === 'remove') {
            const unknownUser = cleanUserIds.find(
              (uid) => !userDocsById.has(uid),
            )
            if (unknownUser) {
              return {
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                code: 'ASSIGNEE_NOT_FOUND',
                message: null,
                reason: 'Selected assignee does not exist.',
              }
            }

            const removeSet = new Set(cleanUserIds)
            const removedUsers = currentAssigneeIds.filter((uid) =>
              removeSet.has(uid),
            )
            if (removedUsers.length === 0) {
              return {
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                code: 'NO_OP_ASSIGNEES',
                message: null,
                reason:
                  'Selected team member(s) are not currently assigned to this task.',
              }
            }

            task.assignees = task.assignees.filter(
              (id) => !removeSet.has(String(id)),
            )
            task.alertDismissals = (task.alertDismissals || []).filter(
              (entry) => !removeSet.has(String(entry.user)),
            )
            await task.save(sessionOpt)

            project.updatedAt = now
            await project.save(sessionOpt)

            if (typeof options._afterTaskWriteHook === 'function') {
              await options._afterTaskWriteHook(task, session)
            }

            const events = removedUsers.map((uid) => ({
              task: task._id,
              actor: actorObjId,
              eventType: TASK_EVENT_TYPES.UNASSIGNED,
              field: 'assignees',
              oldValue: uid,
              newValue: null,
              commentBody: null,
              createdAt: now,
            }))
            await TaskEvent.insertMany(events, { ...sessionOpt, ordered: true })

            const removedNames = removedUsers
              .map((uid) => userDocsById.get(uid)?.name || uid)
              .join(', ')
            return {
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: true,
              code: null,
              message: `Unassigned ${removedNames}.`,
              reason: null,
            }
          }

          // replace mode
          const val = validateTaskAssignees({
            assigneeIds: cleanUserIds,
            project,
            userDocsById,
          })
          if (!val.valid) {
            return {
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: false,
              code: val.code,
              message: null,
              reason: val.reason,
            }
          }

          const nextSet = new Set(val.assigneeIds)
          const addedUsers = val.assigneeIds.filter(
            (uid) => !currentSet.has(uid),
          )
          const removedUsers = currentAssigneeIds.filter(
            (uid) => !nextSet.has(uid),
          )

          if (addedUsers.length === 0 && removedUsers.length === 0) {
            return {
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: false,
              code: 'NO_OP_ASSIGNEES',
              message: null,
              reason: 'Task already has the exact selected assignee set.',
            }
          }

          task.assignees = val.assigneeIds.map(
            (id) => new mongoose.Types.ObjectId(id),
          )
          task.alertDismissals = (task.alertDismissals || []).filter((entry) =>
            nextSet.has(String(entry.user)),
          )
          await task.save(sessionOpt)

          project.updatedAt = now
          await project.save(sessionOpt)

          if (typeof options._afterTaskWriteHook === 'function') {
            await options._afterTaskWriteHook(task, session)
          }

          const events = [
            ...addedUsers.map((uid) => ({
              task: task._id,
              actor: actorObjId,
              eventType: TASK_EVENT_TYPES.ASSIGNED,
              field: 'assignees',
              oldValue: null,
              newValue: uid,
              commentBody: null,
              createdAt: now,
            })),
            ...removedUsers.map((uid) => ({
              task: task._id,
              actor: actorObjId,
              eventType: TASK_EVENT_TYPES.UNASSIGNED,
              field: 'assignees',
              oldValue: uid,
              newValue: null,
              commentBody: null,
              createdAt: now,
            })),
          ]
          await TaskEvent.insertMany(events, { ...sessionOpt, ordered: true })

          const summaryLabel =
            val.assigneeIds.length === 0
              ? 'Cleared all assignees.'
              : `Replaced assignees with ${val.assigneeIds
                  .map((uid) => userDocsById.get(uid)?.name || uid)
                  .join(', ')}.`

          return {
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: true,
            code: null,
            message: summaryLabel,
            reason: null,
          }
        }

        // dueDate action
        const prevDueMs = task.dueDate ? new Date(task.dueDate).getTime() : null
        const nextDueMs = dueResult.date
          ? new Date(dueResult.date).getTime()
          : null

        if (prevDueMs === nextDueMs) {
          return {
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: false,
            code: 'NO_OP_DUE_DATE',
            message: null,
            reason: dueResult.iso
              ? `Task already has due date ${dueResult.iso.slice(0, 10)}.`
              : 'Task already has no due date.',
          }
        }

        const prevDueIso = task.dueDate
          ? new Date(task.dueDate).toISOString()
          : null
        const nextRevision = Number(task.dueDateRevision || 0) + 1

        task.dueDate = dueResult.date
        task.dueDateRevision = nextRevision
        task.alertDismissals = []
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
              eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
              field: 'dueDate',
              oldValue: prevDueIso,
              newValue: dueResult.iso,
              commentBody: null,
              metadata: { dueDateRevision: nextRevision },
              createdAt: now,
            },
          ],
          { ...sessionOpt, ordered: true },
        )

        return {
          taskId,
          taskKey: task.taskKey,
          title: task.title,
          success: true,
          code: null,
          message: dueResult.iso
            ? `Due date set to ${dueResult.iso.slice(0, 10)}.`
            : 'Due date cleared.',
          reason: null,
        }
      }, { allowStandalone: false })

      results.push(itemOutcome)
    } catch (itemError) {
      const safeReason =
        itemError instanceof AppError || itemError?.isOperational
          ? itemError.message
          : 'Task update rolled back due to an internal persistence error.'
      results.push({
        taskId,
        taskKey: authorizedTaskMeta?.taskKey || 'Unavailable',
        title: authorizedTaskMeta?.title || 'Unavailable task',
        success: false,
        code: itemError?.code || 'TRANSACTION_ABORTED',
        message: null,
        reason: safeReason,
      })
    }
  }

  const succeededCount = results.filter((r) => r.success).length
  const failedCount = results.length - succeededCount

  return {
    summary: {
      action,
      totalRequested: results.length,
      succeededCount,
      failedCount,
    },
    results,
  }
}
