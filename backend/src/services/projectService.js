import mongoose from 'mongoose'
import { normalizeObjectId } from '../utils/objectId.js'
import {
  PROJECT_KEY_REGEX,
  ROLES,
  TASK_EVENT_TYPES,
  TASK_STATUSES,
} from '../constants/domainConstants.js'
import { assertProjectAccess } from '../middleware/authMiddleware.js'
import { Project, Task, TaskEvent, User } from '../models/index.js'
import AppError from '../utils/AppError.js'

const ALLOWED_CREATE_FIELDS = new Set([
  'key',
  'name',
  'description',
  'owner',
  'members',
])

const ALLOWED_UPDATE_FIELDS = new Set(['name', 'description', 'owner', 'key'])

const ALLOWED_ADD_MEMBER_FIELDS = new Set(['userId'])

export function normalizeProjectKey(rawKey) {
  return String(rawKey || '')
    .trim()
    .toUpperCase()
}

function escapeRegex(rawText) {
  return String(rawText).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function assertManagerActor(actor) {
  if (!actor || !actor._id) {
    throw new AppError('Authentication is required.', 401, 'AUTH_REQUIRED')
  }
  if (actor.role !== ROLES.MANAGER) {
    throw new AppError(
      'Manager permissions are required for this operation.',
      403,
      'FORBIDDEN',
    )
  }
}

function assertPlainObject(payload, contextLabel = 'Request body') {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(
      `${contextLabel} must be a valid JSON object.`,
      400,
      'VALIDATION_ERROR',
    )
  }
}

function assertAllowedFields(payload, allowedSet) {
  const unsupported = Object.keys(payload).filter(
    (key) => !allowedSet.has(key),
  )
  if (unsupported.length > 0) {
    throw new AppError(
      `Unsupported or protected field(s): ${unsupported.join(', ')}.`,
      400,
      'UNSUPPORTED_FIELDS',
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

/**
 * Batch-enriches Project documents into frontend-compatible ProjectDTO objects
 * (`ownerDetails`, `memberDetails`, `memberTaskCounts`, `taskStats`) in O(1) queries.
 */
export async function enrichProjects(projectDocs = []) {
  if (projectDocs.length === 0) return []

  const plainProjects = projectDocs.map((doc) =>
    typeof doc.toObject === 'function' ? doc.toObject() : { ...doc },
  )

  const projectObjectIds = plainProjects.map(
    (p) => new mongoose.Types.ObjectId(String(p._id)),
  )

  const userIdSet = new Set()
  for (const proj of plainProjects) {
    if (proj.owner) userIdSet.add(String(proj.owner))
    for (const memberId of proj.members || []) {
      if (memberId) userIdSet.add(String(memberId))
    }
  }

  const userObjectIds = Array.from(userIdSet).map(
    (id) => new mongoose.Types.ObjectId(id),
  )

  const [users, activeTasks] = await Promise.all([
    userObjectIds.length > 0
      ? User.find({ _id: { $in: userObjectIds } })
          .select('name email role title avatarColor')
          .lean()
      : [],
    Task.find({
      project: { $in: projectObjectIds },
      isDeleted: false,
    })
      .select('project status assignees')
      .lean(),
  ])

  const userMap = new Map(
    users.map((u) => [String(u._id), toSanitizedUserSummary(u)]),
  )

  const tasksByProject = new Map()
  for (const task of activeTasks) {
    const pid = String(task.project)
    if (!tasksByProject.has(pid)) {
      tasksByProject.set(pid, [])
    }
    tasksByProject.get(pid).push(task)
  }

  return plainProjects.map((project) => {
    const projectIdStr = String(project._id)
    const ownerIdStr = String(project.owner)
    const memberIdStrings = (project.members || []).map((id) => String(id))

    const ownerDetails = userMap.get(ownerIdStr) || null
    const memberDetails = memberIdStrings
      .map((id) => userMap.get(id))
      .filter(Boolean)

    const projectTasks = tasksByProject.get(projectIdStr) || []
    const totalTasks = projectTasks.length
    const completedTasks = projectTasks.filter(
      (t) => t.status === TASK_STATUSES.DONE,
    ).length
    const openTasks = totalTasks - completedTasks
    const completionPercentage =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

    const memberTaskCounts = {}
    for (const memberId of memberIdStrings) {
      memberTaskCounts[memberId] = 0
    }
    for (const task of projectTasks) {
      for (const assigneeId of task.assignees || []) {
        const aid = String(assigneeId)
        if (Object.hasOwn(memberTaskCounts, aid)) {
          memberTaskCounts[aid] += 1
        }
      }
    }

    return {
      _id: projectIdStr,
      key: project.key,
      name: project.name,
      description: project.description,
      owner: ownerIdStr,
      members: memberIdStrings,
      isArchived: Boolean(project.isArchived),
      archivedAt: project.archivedAt
        ? new Date(project.archivedAt).toISOString()
        : null,
      taskSeq: Number(project.taskSeq || 0),
      createdAt: project.createdAt
        ? new Date(project.createdAt).toISOString()
        : null,
      updatedAt: project.updatedAt
        ? new Date(project.updatedAt).toISOString()
        : null,
      status: project.isArchived ? 'Archived' : 'Active',
      memberCount: memberDetails.length,
      ownerDetails,
      memberDetails,
      memberTaskCounts,
      taskStats: {
        totalTasks,
        completedTasks,
        openTasks,
        completionPercentage,
      },
    }
  })
}

async function enrichSingleProject(projectOrId) {
  const doc =
    projectOrId && typeof projectOrId === 'object' && projectOrId._id
      ? projectOrId
      : await Project.findById(projectOrId).lean()
  if (!doc) return null
  const [enriched] = await enrichProjects([doc])
  return enriched
}

export async function listProjects(actor, query = {}) {
  if (!actor || !actor._id) {
    throw new AppError('Authentication is required.', 401, 'AUTH_REQUIRED')
  }

  let wantArchived = false
  if (query.archived !== undefined && query.archived !== '') {
    if (query.archived === true || query.archived === 'true') {
      wantArchived = true
    } else if (query.archived === false || query.archived === 'false') {
      wantArchived = false
    } else {
      throw new AppError(
        'Query parameter "archived" must be true or false.',
        400,
        'VALIDATION_ERROR',
      )
    }
  }

  if (wantArchived) {
    assertManagerActor(actor)
  }

  const filter = {
    isArchived: wantArchived,
  }

  if (actor.role !== ROLES.MANAGER) {
    filter.members = new mongoose.Types.ObjectId(String(actor._id))
  }

  const trimmedSearch = String(query.search || '').trim()
  if (trimmedSearch) {
    const safePattern = new RegExp(escapeRegex(trimmedSearch), 'i')
    filter.$or = [{ name: safePattern }, { key: safePattern }]
  }

  const sortSpec = wantArchived
    ? { archivedAt: -1, updatedAt: -1, _id: 1 }
    : { updatedAt: -1, _id: 1 }

  const docs = await Project.find(filter).sort(sortSpec).lean()
  return enrichProjects(docs)
}

export async function getProjectDetails(projectId, actor) {
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')
  const project = await Project.findById(cleanProjectId).lean()
  assertProjectAccess(project, actor)
  return enrichSingleProject(project)
}

export async function createProject(payload, actor) {
  assertManagerActor(actor)
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_CREATE_FIELDS)

  const trimmedName =
    typeof payload.name === 'string' ? payload.name.trim() : ''
  const normalizedKey = normalizeProjectKey(payload.key)
  const trimmedDescription =
    typeof payload.description === 'string' ? payload.description.trim() : ''

  if (!trimmedName) {
    throw new AppError('Project name is required.', 400, 'VALIDATION_ERROR')
  }
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    throw new AppError(
      'Project name must be between 2 and 100 characters.',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (!normalizedKey) {
    throw new AppError('Project key is required.', 400, 'VALIDATION_ERROR')
  }
  if (!PROJECT_KEY_REGEX.test(normalizedKey)) {
    throw new AppError(
      'Project key must be 2–6 uppercase letters or numbers and start with a letter (e.g., ACME).',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (!trimmedDescription) {
    throw new AppError(
      'Project description is required.',
      400,
      'VALIDATION_ERROR',
    )
  }
  if (trimmedDescription.length > 2000) {
    throw new AppError(
      'Project description must be 2000 characters or fewer.',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (!payload.owner) {
    throw new AppError('Project owner is required.', 400, 'VALIDATION_ERROR')
  }
  const cleanOwnerId = assertValidObjectId(payload.owner, 'owner')

  let rawMembers = []
  if (payload.members !== undefined) {
    if (!Array.isArray(payload.members)) {
      throw new AppError(
        'Project members must be an array of user identifiers.',
        400,
        'VALIDATION_ERROR',
      )
    }
    rawMembers = payload.members
  }

  const memberIdSet = new Set([cleanOwnerId])
  for (const candidateId of rawMembers) {
    const cleanMemberId = assertValidObjectId(candidateId, 'member')
    memberIdSet.add(cleanMemberId)
  }

  const uniqueMemberIds = Array.from(memberIdSet)
  const existingUsers = await User.find({
    _id: {
      $in: uniqueMemberIds.map((id) => new mongoose.Types.ObjectId(id)),
    },
  })
    .select('_id')
    .lean()

  const existingUserIdSet = new Set(existingUsers.map((u) => String(u._id)))
  if (!existingUserIdSet.has(cleanOwnerId)) {
    throw new AppError(
      'Selected project owner does not exist.',
      400,
      'INVALID_OWNER',
    )
  }
  if (existingUserIdSet.size !== uniqueMemberIds.length) {
    throw new AppError(
      'One or more selected project members do not exist.',
      400,
      'INVALID_MEMBER',
    )
  }

  const existingKey = await Project.findOne({ key: normalizedKey })
    .select('_id')
    .lean()
  if (existingKey) {
    throw new AppError(
      `Project key "${normalizedKey}" is already in use. Choose a unique key.`,
      409,
      'DUPLICATE_PROJECT_KEY',
    )
  }

  try {
    const created = await Project.create({
      key: normalizedKey,
      name: trimmedName,
      description: trimmedDescription,
      owner: new mongoose.Types.ObjectId(cleanOwnerId),
      members: uniqueMemberIds.map((id) => new mongoose.Types.ObjectId(id)),
      isArchived: false,
      archivedAt: null,
      taskSeq: 0,
    })
    return enrichSingleProject(created)
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        `Project key "${normalizedKey}" is already in use. Choose a unique key.`,
        409,
        'DUPLICATE_PROJECT_KEY',
      )
    }
    throw err
  }
}

export async function updateProject(projectId, payload, actor) {
  assertManagerActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_UPDATE_FIELDS)

  const project = await Project.findById(cleanProjectId)
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND')
  }

  if (project.isArchived) {
    throw new AppError(
      'Archived projects are read-only. Restore the project before editing.',
      400,
      'ARCHIVED_PROJECT_READ_ONLY',
    )
  }

  if (
    payload.key !== undefined &&
    normalizeProjectKey(payload.key) !== project.key
  ) {
    throw new AppError(
      'Project key cannot be changed after creation because existing task identifiers depend on it.',
      400,
      'IMMUTABLE_PROJECT_KEY',
    )
  }

  const hasEditableField =
    payload.name !== undefined ||
    payload.description !== undefined ||
    payload.owner !== undefined
  if (!hasEditableField) {
    throw new AppError(
      'Provide at least one editable project field (name, description, or owner).',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (payload.name !== undefined) {
    const trimmedName =
      typeof payload.name === 'string' ? payload.name.trim() : ''
    if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 100) {
      throw new AppError(
        'Project name must be between 2 and 100 characters.',
        400,
        'VALIDATION_ERROR',
      )
    }
    project.name = trimmedName
  }

  if (payload.description !== undefined) {
    const trimmedDesc =
      typeof payload.description === 'string' ? payload.description.trim() : ''
    if (!trimmedDesc || trimmedDesc.length > 2000) {
      throw new AppError(
        'Project description is required and must be 2000 characters or fewer.',
        400,
        'VALIDATION_ERROR',
      )
    }
    project.description = trimmedDesc
  }

  if (payload.owner !== undefined) {
    const cleanOwnerId = assertValidObjectId(payload.owner, 'owner')
    const ownerUser = await User.findById(cleanOwnerId).select('_id').lean()
    if (!ownerUser) {
      throw new AppError(
        'Selected project owner does not exist.',
        400,
        'INVALID_OWNER',
      )
    }

    project.owner = new mongoose.Types.ObjectId(cleanOwnerId)
    const alreadyMember = project.members.some(
      (id) => String(id) === cleanOwnerId,
    )
    if (!alreadyMember) {
      project.members.push(new mongoose.Types.ObjectId(cleanOwnerId))
    }
  }

  await project.save()
  return enrichSingleProject(project)
}

export async function addProjectMember(projectId, payload, actor) {
  assertManagerActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')
  assertPlainObject(payload)
  assertAllowedFields(payload, ALLOWED_ADD_MEMBER_FIELDS)

  if (!payload.userId) {
    throw new AppError('userId is required.', 400, 'VALIDATION_ERROR')
  }
  const cleanUserId = assertValidObjectId(payload.userId, 'userId')

  const project = await Project.findById(cleanProjectId)
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND')
  }

  if (project.isArchived) {
    throw new AppError(
      'Archived projects are read-only. Restore the project before modifying members.',
      400,
      'ARCHIVED_PROJECT_READ_ONLY',
    )
  }

  const targetUser = await User.findById(cleanUserId).select('_id name').lean()
  if (!targetUser) {
    throw new AppError('Selected user does not exist.', 404, 'USER_NOT_FOUND')
  }

  const alreadyMember = project.members.some(
    (id) => String(id) === cleanUserId,
  )
  if (alreadyMember) {
    throw new AppError(
      `${targetUser.name} is already a member of ${project.key}.`,
      409,
      'DUPLICATE_MEMBER',
    )
  }

  project.members.push(new mongoose.Types.ObjectId(cleanUserId))
  await project.save()
  return enrichSingleProject(project)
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

async function executeMemberRemovalOperations({
  cleanProjectId,
  cleanUserId,
  actorId,
  session = null,
}) {
  const sessionOpt = session ? { session } : {}

  const projectQuery = Project.findById(cleanProjectId)
  if (session) projectQuery.session(session)
  const project = await projectQuery

  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND')
  }

  if (project.isArchived) {
    throw new AppError(
      'Archived projects are read-only. Restore the project before modifying members.',
      400,
      'ARCHIVED_PROJECT_READ_ONLY',
    )
  }

  const userQuery = User.findById(cleanUserId).select('_id name').lean()
  if (session) userQuery.session(session)
  const targetUser = await userQuery

  if (!targetUser) {
    throw new AppError('Selected user does not exist.', 404, 'USER_NOT_FOUND')
  }

  if (String(project.owner) === cleanUserId) {
    throw new AppError(
      'Cannot remove the current project owner. Transfer project ownership in Edit Project first.',
      400,
      'CANNOT_REMOVE_OWNER',
    )
  }

  const isMember = project.members.some((id) => String(id) === cleanUserId)
  if (!isMember) {
    throw new AppError(
      'User is not currently a member of this project.',
      400,
      'NOT_PROJECT_MEMBER',
    )
  }

  project.members = project.members.filter((id) => String(id) !== cleanUserId)
  await project.save(sessionOpt)

  const targetObjId = new mongoose.Types.ObjectId(cleanUserId)
  const tasksQuery = Task.find({
    project: project._id,
    isDeleted: false,
    assignees: targetObjId,
  })
    .select('_id taskKey')
    .sort({ taskKey: 1, _id: 1 })
    .lean()
  if (session) tasksQuery.session(session)
  const affectedTasks = await tasksQuery

  const affectedTaskKeys = affectedTasks.map((t) => t.taskKey)

  if (affectedTasks.length > 0) {
    const affectedIds = affectedTasks.map((t) => t._id)
    const now = new Date()

    await Task.updateMany(
      { _id: { $in: affectedIds } },
      {
        $pull: {
          assignees: targetObjId,
          alertDismissals: { user: targetObjId },
        },
        $set: { updatedAt: now },
      },
      sessionOpt,
    )

    const actorObjId = new mongoose.Types.ObjectId(String(actorId))
    const unassignmentEvents = affectedTasks.map((task) => ({
      task: task._id,
      actor: actorObjId,
      eventType: TASK_EVENT_TYPES.UNASSIGNED,
      field: 'assignees',
      oldValue: cleanUserId,
      newValue: null,
      commentBody: null,
      metadata: {
        reason: 'project_member_removed',
        projectId: String(project._id),
      },
      createdAt: now,
    }))

    await TaskEvent.insertMany(unassignmentEvents, {
      ...sessionOpt,
      ordered: true,
    })
  }

  return affectedTaskKeys
}

/**
 * Removes a member from a project, cascades unassignment across active project tasks
 * (preserving co-assignees), and appends immutable `unassigned` TaskEvent records.
 *
 * Consistency strategy:
 * - Executes inside a multi-document ACID transaction (`session.withTransaction`) on
 *   MongoDB Atlas replica sets (including free M0 clusters).
 * - Falls back to ordered sequential writes ONLY if connected to a local standalone
 *   non-replica-set `mongod` (`code 20: IllegalOperation`), reporting `consistencyMode`
 *   honestly without claiming replica-set atomicity when unsupported.
 */
export async function removeProjectMember(projectId, targetUserId, actor) {
  assertManagerActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')
  const cleanUserId = assertValidObjectId(targetUserId, 'userId')

  let affectedTaskKeys = []
  let consistencyMode = 'replica_set_transaction'

  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      affectedTaskKeys = await executeMemberRemovalOperations({
        cleanProjectId,
        cleanUserId,
        actorId: actor._id,
        session,
      })
    })
  } catch (error) {
    if (isTransactionsUnsupportedError(error)) {
      consistencyMode = 'sequential_fallback'
      affectedTaskKeys = await executeMemberRemovalOperations({
        cleanProjectId,
        cleanUserId,
        actorId: actor._id,
        session: null,
      })
    } else {
      throw error
    }
  } finally {
    await session.endSession()
  }

  const enrichedProject = await enrichSingleProject(cleanProjectId)
  return {
    project: enrichedProject,
    unassignedTaskCount: affectedTaskKeys.length,
    affectedTaskKeys,
    consistencyMode,
  }
}

export async function archiveProject(projectId, actor) {
  assertManagerActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')

  const project = await Project.findById(cleanProjectId)
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND')
  }
  if (project.isArchived) {
    throw new AppError(
      'Project is already archived.',
      400,
      'ALREADY_ARCHIVED',
    )
  }

  project.isArchived = true
  project.archivedAt = new Date()
  await project.save()

  return enrichSingleProject(project)
}

export async function restoreProject(projectId, actor) {
  assertManagerActor(actor)
  const cleanProjectId = assertValidObjectId(projectId, 'projectId')

  const project = await Project.findById(cleanProjectId)
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND')
  }
  if (!project.isArchived) {
    throw new AppError('Project is already active.', 400, 'NOT_ARCHIVED')
  }

  project.isArchived = false
  project.archivedAt = null
  await project.save()

  return enrichSingleProject(project)
}
