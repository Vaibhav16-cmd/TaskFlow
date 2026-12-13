import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import request from 'supertest'
import '../src/config/env.js'
import { createApp } from '../src/app.js'
import { connectDatabase, describeSafeMongoTarget, disconnectDatabase } from '../src/config/db.js'
import { TASK_STATUSES as STATUS } from '../src/constants/domainConstants.js'
import { Project, Task, TaskEvent, User } from '../src/models/index.js'
import { signAccessToken } from '../src/utils/jwtUtils.js'
import { hashPassword } from '../src/utils/passwordUtils.js'
import { formatOverdueDuration, trailingUtcWeeks } from '../src/utils/reportDates.js'

const reference = new Date('2025-09-10T12:30:00.000Z')
const password = randomUUID()
const objectId = (suffix) => new mongoose.Types.ObjectId(suffix.padStart(24, '9'))
const ids = {
  manager: objectId('101'), member: objectId('102'), teammate: objectId('103'),
  outsider: objectId('104'), empty: objectId('105'), idle: objectId('106'),
  joined: objectId('201'), restricted: objectId('202'), archived: objectId('203'),
  joint: objectId('301'), unassigned: objectId('302'), future: objectId('303'),
  undated: objectId('304'), done: objectId('305'), equal: objectId('306'),
  nextMonday: objectId('307'), urgent: objectId('308'), deleted: objectId('309'),
  hidden: objectId('310'), archivedTask: objectId('311'),
}
const userNames = ['manager', 'member', 'teammate', 'outsider', 'empty', 'idle']
const projectNames = ['joined', 'restricted', 'archived']
const taskNames = [
  'joint', 'unassigned', 'future', 'undated', 'done', 'equal', 'nextMonday',
  'urgent', 'deleted', 'hidden', 'archivedTask',
]
const testUri = process.env.TEST_MONGODB_URI?.trim()
if (testUri && (
  describeSafeMongoTarget(testUri).database !== 'taskflow_test' ||
  testUri === process.env.MONGODB_URI?.trim()
)) {
  throw new Error('Phase 12 fixture writes require the isolated taskflow_test database.')
}

function assertIsolatedDatabase() {
  assert.equal(mongoose.connection.readyState, 1)
  assert.equal(mongoose.connection.name, 'taskflow_test')
  assert.equal(mongoose.connection.db.databaseName, 'taskflow_test')
}

async function cleanFixtures() {
  assertIsolatedDatabase()
  await TaskEvent.collection.deleteMany({ task: { $in: taskNames.map((name) => ids[name]) } })
  await Task.deleteMany({ _id: { $in: taskNames.map((name) => ids[name]) } })
  await Project.deleteMany({ _id: { $in: projectNames.map((name) => ids[name]) } })
  await User.deleteMany({ _id: { $in: userNames.map((name) => ids[name]) } })
}

function makeTask(name, key, attributes = {}) {
  return {
    _id: ids[name],
    project: ids.joined,
    taskKey: key,
    title: 'Phase 12 ' + name,
    createdBy: ids.manager,
    ...attributes,
  }
}

async function insertFixtures() {
  assertIsolatedDatabase()
  const passwordHash = await hashPassword(password)
  await User.insertMany(userNames.map((name) => ({
    _id: ids[name],
    name: 'Phase 12 ' + name,
    email: name + '@phase12.example.test',
    passwordHash,
    role: name === 'manager' ? 'manager' : 'member',
  })))
  await Project.insertMany([
    { _id: ids.joined, key: 'P12A', name: 'Phase 12 joined', members: [ids.manager, ids.member, ids.teammate, ids.idle] },
    { _id: ids.restricted, key: 'P12B', name: 'Phase 12 restricted', members: [ids.manager, ids.outsider] },
    { _id: ids.archived, key: 'P12C', name: 'Phase 12 archived', members: [ids.manager, ids.member], isArchived: true },
  ].map((project) => ({ ...project, owner: ids.manager, description: 'Isolated integration fixture' })))
  await Task.insertMany([
    makeTask('joint', 'P12A-1', { status: STATUS.IN_REVIEW, dueDate: '2025-09-08T18:00:00.000Z', assignees: [ids.member, ids.teammate] }),
    makeTask('unassigned', 'P12A-2', { dueDate: '2025-08-01' }),
    makeTask('future', 'P12A-3', { status: STATUS.IN_PROGRESS, dueDate: '2025-09-12', assignees: [ids.member] }),
    makeTask('undated', 'P12A-4'),
    makeTask('done', 'P12A-5', { status: STATUS.DONE, dueDate: '2025-09-09', completedAt: '2025-09-14T23:59:59.999Z', assignees: [ids.member] }),
    makeTask('equal', 'P12A-6', { status: STATUS.IN_PROGRESS, dueDate: reference }),
    makeTask('nextMonday', 'P12A-7', { dueDate: '2025-09-15' }),
    makeTask('urgent', 'P12A-8', { status: STATUS.IN_REVIEW, dueDate: '2025-09-08T18:00:00.000Z', priority: 'urgent' }),
    makeTask('deleted', 'P12A-9', { dueDate: '2025-08-01', isDeleted: true, deletedAt: reference, deletedBy: ids.manager }),
    makeTask('hidden', 'P12B-1', { project: ids.restricted, status: STATUS.IN_REVIEW, dueDate: '2025-09-05', assignees: [ids.outsider] }),
    makeTask('archivedTask', 'P12C-1', { project: ids.archived, dueDate: '2025-09-05', assignees: [ids.member] }),
  ])
  await TaskEvent.insertMany([
    ['joint', '2025-07-20T23:59:59.999Z'],
    ['joint', '2025-07-21T00:00:00.000Z'],
    ['joint', '2025-09-07T23:59:59.999Z'],
    ['joint', '2025-09-08T00:00:00.000Z'],
    ['done', '2025-09-14T23:59:59.999Z'],
    ['done', '2025-09-15T00:00:00.000Z'],
    ['deleted', '2025-09-09T10:00:00.000Z'],
    ['hidden', '2025-09-09T10:00:00.000Z'],
    ['archivedTask', '2025-09-09T10:00:00.000Z'],
  ].map(([name, createdAt]) => ({
    task: ids[name], actor: ids.manager, eventType: 'field_changed', field: 'status',
    oldValue: STATUS.IN_REVIEW, newValue: STATUS.DONE, createdAt,
  })))
}

it('formats exact UTC report boundaries, frontend labels, and overdue durations', () => {
  const weeks = trailingUtcWeeks(reference)
  assert.equal(weeks.length, 8)
  assert.equal(weeks[0].start.toISOString(), '2025-07-21T00:00:00.000Z')
  assert.equal(weeks[7].weekLabel, '08 Sep')
  assert.equal(weeks[7].weekRange, '08 Sep – 14 Sep UTC')
  assert.equal(weeks[7].end.toISOString(), '2025-09-15T00:00:00.000Z')
  assert.equal(trailingUtcWeeks(new Date('2025-09-15T00:00:00.000Z'))[7].weekKey, '2025-09-15')
  assert.equal(formatOverdueDuration(1), '1 min overdue')
  assert.equal(formatOverdueDuration(25 * 60 * 60 * 1000), '1 day, 1 hr overdue')
})

describe('Phase 12 dashboard and persistent overdue alerts on MongoDB', {
  skip: !testUri && 'TEST_MONGODB_URI for taskflow_test is required',
}, () => {
  const app = createApp()
  app.locals.reportNow = () => reference
  const tokens = {}
  const api = (method, path, actor = 'member', instance = app) =>
    request(instance)[method]('/api' + path).set('Authorization', 'Bearer ' + tokens[actor])
  const alerts = async (actor = 'member', instance = app) =>
    (await api('get', '/alerts', actor, instance).expect(200)).body
  const dismiss = (name, actor = 'member') => api('post', '/alerts/' + ids[name] + '/dismiss', actor)
  const changeDue = (dueDate) => api('patch', '/tasks/' + ids.joint).send({ dueDate }).expect(200)
  const changeStatus = (status) => api('patch', '/tasks/' + ids.joint + '/status').send({ status }).expect(200)
  const jointTask = () => Task.findById(ids.joint).lean()
  const includesJoint = (list) => list.some((alert) => alert._id === String(ids.joint))

  before(async () => {
    try {
      await connectDatabase(testUri, { silent: true })
      await cleanFixtures()
      await insertFixtures()
      for (const name of userNames) tokens[name] = signAccessToken({ _id: ids[name] })
    } catch (error) {
      try {
        if (mongoose.connection.readyState === 1) await cleanFixtures()
      } finally {
        await disconnectDatabase()
      }
      throw error
    }
  }, { timeout: 30_000 })

  after(async () => {
    try {
      if (mongoose.connection.readyState === 1) await cleanFixtures()
    } finally {
      await disconnectDatabase()
    }
  }, { timeout: 25_000 })

  it('rejects unauthenticated, invalid JWT, identity-override, and malformed requests', async () => {
    await request(app).get('/api/dashboard').expect(401)
    await request(app).get('/api/dashboard').set('Authorization', 'Bearer invalid').expect(401)
    await request(app).get('/api/alerts').expect(401)
    await request(app).get('/api/alerts/overdue').expect(401)
    await request(app).post('/api/alerts/' + ids.joint + '/dismiss').expect(401)
    await api('get', '/dashboard?userId=' + ids.manager).expect(400)
    await api('get', '/dashboard?role=manager').expect(400)
    await api('get', '/dashboard?project=' + ids.restricted).expect(400)
    await api('get', '/alerts?userId=' + ids.manager).expect(400)
    await api('post', '/alerts/invalid/dismiss').expect(400)
    await dismiss('joint').send({ userId: String(ids.teammate) }).expect(400)
    await dismiss('joint').send([]).expect(400)
    await dismiss('joint').type('text/plain').send('unsupported').expect(400)
    await dismiss('joint').query({ role: 'manager' }).expect(400)
    await dismiss('joint').type('json').send('{').expect(400)
  })

  it('scopes dashboards, counts open work and due dates, and returns the expected workload shape', async () => {
    const member = (await api('get', '/dashboard').expect(200)).body
    const manager = (await api('get', '/dashboard', 'manager').expect(200)).body
    const empty = (await api('get', '/dashboard', 'empty').expect(200)).body
    assert.deepEqual(Object.keys(member), ['meta', 'kpis', 'statusBreakdown', 'assigneeWorkload', 'weeklyCompletions'])
    assert.equal(member.meta.visibleProjectCount, 1)
    assert.equal(member.meta.totalVisibleTasks, 8)
    assert.deepEqual(member.kpis, { openTasks: 7, overdueTasks: 3, dueThisWeek: 4, completedThisWeek: 2 })
    assert.deepEqual(member.statusBreakdown.map(({ count }) => count), [3, 2, 2, 0, 1])
    assert.deepEqual(member.statusBreakdown.map(({ percentage }) => percentage), [38, 25, 25, 0, 13])
    assert.deepEqual(member.assigneeWorkload.map(({ assigneeId, openTasks }) => [assigneeId, openTasks]), [
      [String(ids.member), 2],
      [String(ids.teammate), 1],
      [String(ids.idle), 0],
      [String(ids.manager), 0],
      ['unassigned', 5],
    ])
    assert.equal(member.assigneeWorkload.at(-1).isUnassigned, true)
    assert.equal(manager.meta.visibleProjectCount, 2)
    assert.equal(manager.meta.totalVisibleTasks, 9)
    assert.deepEqual(manager.kpis, { openTasks: 8, overdueTasks: 4, dueThisWeek: 4, completedThisWeek: 3 })
    assert.equal(manager.assigneeWorkload.find(({ assigneeId }) => assigneeId === String(ids.outsider)).openTasks, 1)
    assert.equal(empty.meta.visibleProjectCount, 0)
    assert.equal(empty.meta.totalVisibleTasks, 0)
    assert.ok(Object.values(empty.kpis).every((value) => value === 0))
    assert.ok(empty.statusBreakdown.every(({ count }) => count === 0))
    assert.deepEqual(empty.assigneeWorkload, [])
    assert.equal(empty.weeklyCompletions.length, 8)
    assert.ok(empty.weeklyCompletions.every(({ completions }) => completions === 0))
    assert.doesNotMatch(JSON.stringify(member), /restricted|outsider|passwordHash|@phase12|P12[BC]/)
  })

  it('bins immutable completion events with UTC boundaries, zero weeks, and repeated completions', async () => {
    const { meta, weeklyCompletions } = (await api('get', '/dashboard').expect(200)).body
    assert.equal(meta.generatedAt, reference.toISOString())
    assert.equal(meta.timezone, 'UTC')
    assert.equal(meta.totalEightWeekCompletions, 4)
    assert.deepEqual(weeklyCompletions.map(({ weekKey }) => weekKey), [
      '2025-07-21', '2025-07-28', '2025-08-04', '2025-08-11',
      '2025-08-18', '2025-08-25', '2025-09-01', '2025-09-08',
    ])
    assert.deepEqual(weeklyCompletions.map(({ completions }) => completions), [1, 0, 0, 0, 0, 0, 1, 2])
    assert.deepEqual(weeklyCompletions.filter(({ isCurrentWeek }) => isCurrentWeek), [weeklyCompletions[7]])
  })

  it('returns only visible overdue items, the frontend alias and correct badge counts', async () => {
    const member = await alerts()
    const manager = await alerts('manager')
    assert.deepEqual((await api('get', '/alerts/overdue').expect(200)).body, member)
    assert.deepEqual(member.activeAlerts.map(({ taskKey }) => taskKey), ['P12A-2', 'P12A-8', 'P12A-1'])
    assert.deepEqual(manager.activeAlerts.map(({ taskKey }) => taskKey), ['P12A-2', 'P12B-1', 'P12A-8', 'P12A-1'])
    assert.equal(member.activeCount, member.activeAlerts.length)
    assert.equal(member.totalOverdueCount, member.alerts.length)
    assert.equal(member.dismissedCount, 0)
    assert.equal(member.assignedActiveCount, 1)
    assert.equal(manager.assignedActiveCount, 0)
    const empty = await alerts('empty')
    assert.deepEqual(empty, {
      alerts: [], activeAlerts: [], dismissedAlerts: [],
      activeCount: 0, dismissedCount: 0, assignedActiveCount: 0, totalOverdueCount: 0,
    })
    const joint = member.activeAlerts.at(-1)
    assert.equal(joint.projectDetails._id, String(ids.joined))
    assert.equal(joint.overdueMs, reference - new Date('2025-09-08T18:00:00.000Z'))
    assert.equal(joint.overdueDurationLabel, '1 day, 18 hrs overdue')
    assert.equal(joint.canDismiss, true)
    assert.deepEqual(joint.assigneeDetails.map(({ _id }) => _id), [String(ids.member), String(ids.teammate)])
    assert.doesNotMatch(JSON.stringify(member), /hidden|P12[BC]|passwordHash|@phase12|alertDismissals/)
  })

  it('checks assignee and project permissions, including for managers and ineligible tasks', async () => {
    await dismiss('unassigned').expect(403)
    await dismiss('joint', 'manager').expect(403)
    await dismiss('hidden').expect(403)
    await dismiss('archivedTask').expect(400)
    await dismiss('deleted').expect(404)
    await dismiss('done').expect(400)
    await dismiss('future').expect(400)
    await api('post', '/alerts/' + objectId('404') + '/dismiss').expect(404)
  })

  it('persists personal and idempotent dismissals through reauthentication and app recreation', async () => {
    const beforeTask = await jointTask()
    const eventCount = await TaskEvent.countDocuments({ task: ids.joint })
    const responses = await Promise.all([
      dismiss('joint').expect(200),
      dismiss('joint').send({}).expect(200),
      dismiss('joint').expect(200),
    ])
    const result = responses[0].body
    assert.deepEqual(result, {
      taskId: String(ids.joint), taskKey: 'P12A-1', userId: String(ids.member),
      dismissedAt: reference.toISOString(),
    })
    assert.ok(responses.every(({ body }) => body.dismissedAt === result.dismissedAt))
    assert.deepEqual((await dismiss('joint').expect(200)).body, result)
    const stored = await jointTask()
    assert.equal(stored.alertDismissals.length, 1)
    assert.equal(stored.alertDismissals[0].dueDateRevision, 0)
    for (const field of ['dueDate', 'updatedAt', 'assignees', 'status', 'dueDateRevision']) {
      assert.deepEqual(stored[field], beforeTask[field])
    }
    assert.equal(await TaskEvent.countDocuments({ task: ids.joint }), eventCount)
    const signedInAgain = createApp()
    signedInAgain.locals.reportNow = () => reference
    const login = await request(signedInAgain).post('/api/auth/login')
      .send({ email: 'member@phase12.example.test', password }).expect(200)
    tokens.member = login.body.token
    const member = await alerts('member', signedInAgain)
    assert.equal(member.activeCount, 2)
    assert.equal(member.dismissedCount, 1)
    assert.equal(member.assignedActiveCount, 0)
    assert.equal(member.totalOverdueCount, 3)
    assert.equal(includesJoint(member.dismissedAlerts), true)
    for (const actor of ['manager', 'teammate']) {
      assert.equal(includesJoint((await alerts(actor)).activeAlerts), true)
    }
    const dashboard = (await api('get', '/dashboard').expect(200)).body
    assert.equal(dashboard.kpis.overdueTasks, 3)
  })

  it('preserves dismissals for no-op dates and invalidates them on single and bulk changes', async () => {
    await api('post', '/alerts/' + String(ids.joint).toUpperCase() + '/dismiss').expect(200)
    const initially = await jointTask()
    await changeDue('2025-09-08T14:00:00-04:00')
    const noOp = await jointTask()
    assert.equal(noOp.dueDateRevision, initially.dueDateRevision)
    assert.deepEqual(noOp.alertDismissals, initially.alertDismissals)
    assert.equal(includesJoint((await alerts()).dismissedAlerts), true)

    await changeDue('2025-09-07')
    assert.equal((await jointTask()).dueDateRevision, initially.dueDateRevision + 1)
    assert.equal(includesJoint((await alerts()).activeAlerts), true)
    await dismiss('joint').expect(200)
    const bulk = await api('post', '/tasks/bulk')
      .send({ taskIds: [String(ids.joint)], action: 'dueDate', dueDate: '2025-09-08' }).expect(200)
    assert.equal(bulk.body.summary.succeededCount, 1)
    const afterBulk = await jointTask()
    assert.equal(afterBulk.dueDateRevision, initially.dueDateRevision + 2)
    assert.deepEqual(afterBulk.alertDismissals, [])
    assert.equal(includesJoint((await alerts()).activeAlerts), true)
    await dismiss('joint').expect(200)
    const bulkNoOp = await api('post', '/tasks/bulk')
      .send({ taskIds: [String(ids.joint).toUpperCase()], action: 'dueDate', dueDate: '2025-09-08T20:00:00+02:00' }).expect(200)
    assert.equal(bulkNoOp.body.results[0].code, 'NO_OP_DUE_DATE')
    assert.equal((await jointTask()).dueDateRevision, afterBulk.dueDateRevision)
    assert.equal(includesJoint((await alerts()).dismissedAlerts), true)
    await changeDue(null)
    assert.equal(includesJoint((await alerts()).alerts), false)
    await changeDue('2025-09-12')
    assert.equal(includesJoint((await alerts()).alerts), false)
    await changeDue('2025-09-08')
  })

  it('rejects a stale concurrent dismissal and replaces an obsolete dismissal record', async (t) => {
    const originalUpdate = Task.findOneAndUpdate
    const interposed = t.mock.method(Task, 'findOneAndUpdate', function (...args) {
      const query = originalUpdate.apply(this, args)
      const exec = query.exec.bind(query)
      query.exec = async () => {
        await changeDue('2025-09-06')
        return exec()
      }
      return query
    })
    const stale = await dismiss('joint').expect(409)
    assert.equal(stale.body.error.code, 'ALERT_CHANGED')
    interposed.mock.restore()
    const newRevision = (await jointTask()).dueDateRevision
    assert.deepEqual((await jointTask()).alertDismissals, [])
    assert.equal(includesJoint((await alerts()).activeAlerts), true)

    assertIsolatedDatabase()
    await Task.updateOne({ _id: ids.joint }, {
      $push: { alertDismissals: { user: ids.member, dismissedAt: reference, dueDateRevision: newRevision - 1 } },
    })
    assert.equal(includesJoint((await alerts()).activeAlerts), true)
    await Promise.all([dismiss('joint').expect(200), dismiss('joint', 'teammate').expect(200)])
    const stored = (await jointTask()).alertDismissals
    assert.deepEqual(stored.map(({ user }) => String(user)).sort(), [String(ids.member), String(ids.teammate)].sort())
    assert.ok(stored.every(({ dueDateRevision }) => dueDateRevision === newRevision))
  })

  it('honors completion, reopening, archive, restore, and assignment changes', async () => {
    await changeStatus(STATUS.DONE)
    assert.equal(includesJoint((await alerts()).alerts), false)
    await changeStatus(STATUS.IN_PROGRESS)
    assert.equal(includesJoint((await alerts()).dismissedAlerts), true)
    const projectUrl = '/projects/' + ids.joined
    await api('patch', projectUrl + '/archive', 'manager').expect(200)
    assert.equal((await alerts()).totalOverdueCount, 0)
    await dismiss('joint').expect(400)
    await api('patch', projectUrl + '/restore', 'manager').expect(200)
    assert.equal(includesJoint((await alerts()).dismissedAlerts), true)

    await api('delete', '/tasks/' + ids.joint + '/assignees/' + ids.member).expect(200)
    assert.equal((await jointTask()).alertDismissals.some(({ user }) => String(user) === String(ids.member)), false)
    assert.equal(includesJoint((await alerts()).activeAlerts), true)
    await dismiss('joint').expect(403)
    await api('delete', projectUrl + '/members/' + ids.teammate, 'manager').expect(200)
    const unassigned = await jointTask()
    assert.deepEqual(unassigned.assignees, [])
    assert.deepEqual(unassigned.alertDismissals, [])
    assert.equal((await alerts('teammate')).totalOverdueCount, 0)
  })
})
