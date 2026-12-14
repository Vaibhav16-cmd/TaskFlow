import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { AxiosError } from 'axios'
import { APP_CONFIG } from '../src/constants/appConfig.js'
import { alertService } from '../src/services/alertService.js'
import apiClient, { getAccessToken, setAccessToken, subscribeToSessionExpiry } from '../src/services/apiClient.js'
import { authService } from '../src/services/authService.js'
import { dashboardService } from '../src/services/dashboardService.js'
import { projectService } from '../src/services/projectService.js'
import { taskService } from '../src/services/taskService.js'
import { userService } from '../src/services/userService.js'
import { downloadCsvBlob } from '../src/utils/csvExport.js'
import { formatTaskEventDescription } from '../src/utils/taskEventFormatter.js'

const storage = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  },
})

const actor = { _id: '999999999999999999999901', name: 'Manager', role: 'manager' }
const member = { _id: '999999999999999999999902', name: 'Member', role: 'member' }
const project = {
  _id: '999999999999999999999903', key: 'CHECK', owner: actor._id, ownerDetails: actor,
  members: [actor._id, member._id], memberDetails: [actor, member], isArchived: false,
}
const task = {
  _id: '999999999999999999999904', taskKey: 'CHECK-1', project: project._id,
  projectDetails: project, status: 'In Review', assignees: [actor._id, member._id],
  assigneeDetails: [actor, member], dueDate: '2025-03-07T18:00:00.000Z',
}
const blocker = '999999999999999999999905'

function json(data, status = 200, headers = {}) {
  return { data, headers: { 'content-type': 'application/json', ...headers }, status }
}

function fail(status, code, message, details) {
  return json({ success: false, error: { code, message, details } }, status)
}

function intercept(t, handler) {
  const original = apiClient.defaults.adapter
  apiClient.defaults.adapter = async (config) => {
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
    const response = { config, ...(await handler(config, body)) }
    if (response.status >= 400) {
      throw new AxiosError('HTTP ' + response.status, 'ERR_BAD_RESPONSE', config, {}, response)
    }
    return response
  }
  t.after(() => { apiClient.defaults.adapter = original })
}

afterEach(async () => {
  await authService.logout()
  storage.clear()
})

test('defaults to the live URL and attaches the JWT to authenticated JSON requests', async (t) => {
  assert.equal(APP_CONFIG.useMockApi, false)
  setAccessToken('example-access-token')
  intercept(t, (config) => {
    assert.equal(config.baseURL, 'http://localhost:5000/api')
    assert.equal(apiClient.getUri(config), 'http://localhost:5000/api/users')
    assert.equal(config.headers.get('Authorization'), 'Bearer example-access-token')
    return json({ success: true, users: [actor, member] })
  })
  assert.deepEqual(await userService.getUsers(actor), [actor, member])
})

test('normalizes login email, authenticates, restores /auth/me, and clears logout', async (t) => {
  let requestCount = 0
  setAccessToken('previous-token')
  intercept(t, (config, body) => {
    requestCount += 1
    if (config.url === '/auth/login') {
      assert.equal(config.method, 'post')
      assert.equal(config.headers.get('Authorization'), undefined)
      assert.deepEqual(body, { email: 'member@example.test', password: 'fixture-pass' })
      return json({ token: 'new-token', user: member })
    }
    assert.equal(config.url, '/auth/me')
    assert.equal(config.headers.get('Authorization'), 'Bearer new-token')
    return json({ success: true, user: member })
  })
  const expected = { user: member, isMockSession: false }
  assert.deepEqual(await authService.login({ email: ' Member@Example.test ', password: 'fixture-pass' }), expected)
  assert.deepEqual(await authService.restoreSession(), expected)
  await authService.logout()
  assert.equal(getAccessToken(), null)
  assert.equal(await authService.restoreSession(), null)
  assert.equal(requestCount, 2)
})

test('invalidates a rejected current token once and gives login failures their backend message', async (t) => {
  const notices = []
  t.after(subscribeToSessionExpiry((error) => notices.push(error.code)))
  intercept(t, (config) => config.url === '/auth/login'
    ? fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password.')
    : fail(401, 'TOKEN_EXPIRED', 'Authentication token has expired.'))
  setAccessToken('expired-token')
  await Promise.all(Array.from({ length: 2 }, () => assert.rejects(
    authService.restoreSession(),
    { status: 401, code: 'TOKEN_EXPIRED', message: 'Authentication token has expired.' },
  )))
  assert.equal(getAccessToken(), null)
  assert.deepEqual(notices, ['TOKEN_EXPIRED'])
  await assert.rejects(authService.login({ email: 'member@example.test', password: 'wrong' }), {
    status: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.',
  })
  assert.deepEqual(notices, ['TOKEN_EXPIRED'])
})

test('keeps newer sessions safe from old 401s and discards hydration or login after logout', async (t) => {
  let deliver
  let started
  const pending = () => new Promise((resolve) => { started = resolve })
  intercept(t, () => new Promise((resolve) => {
    deliver = resolve
    started()
  }))

  setAccessToken('first-token')
  let dispatched = pending()
  const stale = assert.rejects(authService.restoreSession(), { status: 401 })
  await dispatched
  setAccessToken('replacement-token')
  deliver(fail(401, 'INVALID_TOKEN', 'Old token is invalid.'))
  await stale
  assert.equal(getAccessToken(), 'replacement-token')

  dispatched = pending()
  const hydration = authService.restoreSession()
  await dispatched
  await authService.logout()
  deliver(json({ user: member }))
  assert.equal(await hydration, null)

  dispatched = pending()
  const login = assert.rejects(authService.login({ email: 'member@example.test', password: 'fixture-pass' }), /superseded/)
  await dispatched
  await authService.logout()
  deliver(json({ user: member, token: 'late-token' }))
  await login
  assert.equal(getAccessToken(), null)
})

test('normalizes network and server errors across real reads without returning mock data', async (t) => {
  let response
  intercept(t, (config) => {
    if (response) return response
    throw new AxiosError('Network Error', 'ERR_NETWORK', config)
  })
  setAccessToken('valid-token')
  await assert.rejects(dashboardService.getDashboardAnalytics(actor), {
    code: 'ERR_NETWORK',
    message: 'Unable to reach TaskFlow. Check your connection and try again.',
  })
  for (const status of [403, 404, 409, 422, 500, 503]) {
    response = fail(status, 'FIXTURE_ERROR', 'Backend explanation.', [{ field: 'title' }])
    await assert.rejects(projectService.getProjectById(project._id, actor), {
      status, code: 'FIXTURE_ERROR', message: 'Backend explanation.', details: [{ field: 'title' }],
    })
  }
  assert.equal(getAccessToken(), 'valid-token')
})

test('maps project search, owner and members, write responses, cascade removal, archive and restore', async (t) => {
  const url = '/projects/' + project._id
  const removeResult = { success: true, project, unassignedTaskCount: 1, affectedTaskKeys: [task.taskKey] }
  const calls = []
  intercept(t, (config, body) => {
    calls.push([config.method, config.url, config.params || body])
    if (config.method === 'delete') return json(removeResult)
    if (config.url === '/projects' && config.method === 'get') return json({ projects: [project] })
    return json({ project })
  })
  const payload = { name: 'Example', key: project.key, owner: actor._id, members: project.members, description: 'Fixture project' }
  assert.deepEqual(await projectService.getActiveProjects(actor, { search: 'check' }), [project])
  assert.deepEqual(await projectService.getArchivedProjects(actor), [project])
  assert.deepEqual(await projectService.getProjectById(project._id, actor), project)
  assert.deepEqual(await projectService.createProject(payload, actor), project)
  assert.deepEqual(await projectService.updateProject(project._id, { name: 'New name' }, actor), project)
  assert.deepEqual(await projectService.addProjectMember(project._id, member._id, actor), project)
  assert.deepEqual(await projectService.removeProjectMember(project._id, member._id, actor), removeResult)
  assert.deepEqual(await projectService.archiveProject(project._id, actor), project)
  assert.deepEqual(await projectService.restoreProject(project._id, actor), project)
  assert.deepEqual(calls, [
    ['get', '/projects', { archived: false, search: 'check' }],
    ['get', '/projects', { archived: true }],
    ['get', url, undefined],
    ['post', '/projects', payload],
    ['patch', url, { name: 'New name' }],
    ['post', url + '/members', { userId: member._id }],
    ['delete', url + '/members/' + member._id, undefined],
    ['patch', url + '/archive', undefined],
    ['patch', url + '/restore', undefined],
  ])
})

test('maps task CRUD, assignments, dependencies and My Tasks using route and body IDs', async (t) => {
  const url = '/tasks/' + task._id
  const calls = []
  intercept(t, (config, body) => {
    calls.push([config.method, config.url, config.params || body])
    return json(config.method === 'get' && config.url.endsWith('/tasks') || config.url === '/tasks/my'
      ? { tasks: [task] }
      : { task })
  })
  assert.deepEqual(await taskService.getProjectTasks(project._id, actor), [task])
  assert.deepEqual(await taskService.getMyActiveTasks(actor), [task])
  assert.deepEqual(await taskService.getTaskById(task._id, actor), task)
  assert.deepEqual(await taskService.createTask({ project: project._id, title: 'Task', actor: actor._id, dueDate: '2025-03-07', assignees: task.assignees, blockedBy: [blocker] }, actor), task)
  assert.deepEqual(await taskService.updateTask(task._id, { title: 'Changed', dueDate: null, status: 'Done' }, actor), task)
  assert.deepEqual(await taskService.assignUsers(task._id, task.assignees, actor), task)
  assert.deepEqual(await taskService.unassignUser(task._id, member._id, actor), task)
  assert.deepEqual(await taskService.addTaskDependency(task._id, blocker, actor), task)
  assert.deepEqual(await taskService.removeTaskDependency(task._id, blocker, actor), task)
  assert.deepEqual(await taskService.transitionTaskStatus(task._id, 'Done', actor), task)
  assert.deepEqual(await taskService.deleteTask(task._id, actor), task)
  assert.deepEqual(calls, [
    ['get', '/projects/' + project._id + '/tasks', undefined],
    ['get', '/tasks/my', undefined],
    ['get', url, undefined],
    ['post', '/projects/' + project._id + '/tasks', { title: 'Task', dueDate: '2025-03-07', assignees: task.assignees, blockedBy: [blocker] }],
    ['patch', url, { title: 'Changed', dueDate: null }],
    ['post', url + '/assignees', { userIds: task.assignees }],
    ['delete', url + '/assignees/' + member._id, undefined],
    ['post', url + '/dependencies', { blockerTaskId: blocker }],
    ['delete', url + '/dependencies/' + blocker, undefined],
    ['patch', url + '/status', { status: 'Done' }],
    ['delete', url, undefined],
  ])
})

test('preserves lifecycle or dependency conflicts for the existing error UI', async (t) => {
  intercept(t, (config) => config.url.endsWith('/status')
    ? fail(409, 'UNFINISHED_DEPENDENCIES', 'Finish CHECK-2 first.')
    : fail(400, 'CROSS_PROJECT_DEPENDENCY', 'Choose a task from the same project.'))
  await assert.rejects(taskService.transitionTaskStatus(task._id, 'Done', actor), {
    status: 409, code: 'UNFINISHED_DEPENDENCIES', message: 'Finish CHECK-2 first.',
  })
  await assert.rejects(taskService.addTaskDependency(task._id, blocker, actor), {
    status: 400, code: 'CROSS_PROJECT_DEPENDENCY',
  })
})

test('uses task search, filters, sort and the server page and preserves partial bulk results', async (t) => {
  const filters = { search: 'phrase', project: project._id, status: 'In Review', assignee: member._id, priority: 'high', overdueOnly: true, sortBy: 'dueDate', sortOrder: 'asc', page: 2, limit: 5 }
  const page = { tasks: [task], pagination: { totalItems: 8, totalPages: 2, page: 2, limit: 5, hasNextPage: false } }
  const report = {
    summary: { totalRequested: 2, succeededCount: 1, failedCount: 1 },
    results: [{ taskId: task._id, success: true }, { taskId: blocker, success: false, reason: 'Archived project' }],
  }
  const payloads = [
    { taskIds: [task._id, blocker], action: 'status', status: 'Done' },
    ...['add', 'remove', 'replace'].map((mode) => ({ taskIds: [task._id, blocker], action: 'assignees', userIds: [member._id], mode })),
    { taskIds: [task._id, blocker], action: 'dueDate', dueDate: null },
  ]
  const seen = []
  const controller = new AbortController()
  intercept(t, (config, body) => {
    if (config.method === 'get') {
      assert.equal(config.url, '/tasks')
      assert.deepEqual(config.params, filters)
      assert.equal(config.signal, controller.signal)
      assert.match(apiClient.getUri(config), /overdueOnly=true/)
      return json(page)
    }
    assert.equal(config.url, '/tasks/bulk')
    seen.push(body)
    return json(report)
  })
  assert.deepEqual(await taskService.queryTasks({ ...filters, _nowMs: 5 }, actor, { signal: controller.signal }), page)
  for (const payload of payloads) assert.deepEqual(await taskService.bulkUpdateTasks(payload, actor), report)
  assert.deepEqual(seen, payloads)
})

test('downloads the original server CSV Blob and uses its filename and count headers', async (t) => {
  const blob = new Blob(['Task Key,Title\r\n'], { type: 'text/csv' })
  intercept(t, (config) => {
    assert.equal(config.url, '/tasks/export/csv')
    assert.equal(config.responseType, 'blob')
    assert.deepEqual(config.params, { priority: 'high', sortBy: 'updatedAt' })
    return {
      data: blob, status: 200,
      headers: { 'content-disposition': 'attachment; filename="tasks-from-server.csv"', 'x-exported-count': '0' },
    }
  })
  const result = await taskService.exportTasksCsv({ priority: 'high', sortBy: 'updatedAt', page: 2, limit: 5 }, actor)
  assert.deepEqual(result, { csvContent: blob, filename: 'tasks-from-server.csv', exportedCount: 0 })
  assert.equal(await result.csvContent.text(), 'Task Key,Title\r\n')

  const calls = []
  t.mock.method(URL, 'createObjectURL', (data) => {
    assert.equal(data, blob)
    return 'blob:fixture'
  })
  t.mock.method(URL, 'revokeObjectURL', (url) => calls.push(['revoked', url]))
  globalThis.document = {
    createElement: () => ({ setAttribute: (...args) => calls.push(args), click: () => calls.push(['clicked']) }),
    body: { appendChild() {}, removeChild() {} },
  }
  t.after(() => { delete globalThis.document })
  assert.equal(downloadCsvBlob(result.csvContent, result.filename), true)
  assert.deepEqual(calls, [['download', 'tasks-from-server.csv'], ['clicked'], ['revoked', 'blob:fixture']])
})

test('normalizes backend JSON errors returned for a Blob request', async (t) => {
  intercept(t, () => ({
    status: 422,
    headers: { 'content-type': 'application/json' },
    data: new Blob([JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Invalid CSV filters.' } })]),
  }))
  await assert.rejects(taskService.exportTasksCsv({}, actor), {
    status: 422, code: 'VALIDATION_ERROR', message: 'Invalid CSV filters.',
  })
})

test('maps flat dashboard and alert payloads, badge count, timeline events and comment responses', async (t) => {
  const dashboard = { meta: { timezone: 'UTC' }, kpis: { overdueTasks: 12 }, statusBreakdown: [], assigneeWorkload: [], weeklyCompletions: [] }
  const alert = { _id: task._id, dueDate: task.dueDate, canDismiss: true }
  const alerts = { alerts: [alert], activeAlerts: [alert], dismissedAlerts: [], activeCount: 1, assignedActiveCount: 1, dismissedCount: 0, totalOverdueCount: 1 }
  const dismissal = { taskId: task._id, userId: member._id, dismissedAt: '2025-03-08T01:00:00.000Z' }
  const event = { eventType: 'comment', commentBody: 'Fixture comment', actorDetails: member }
  const url = '/tasks/' + task._id
  intercept(t, (config, body) => {
    switch (config.url) {
      case '/dashboard':
        return json(dashboard)
      case '/alerts/overdue':
        return json(alerts)
      case '/alerts/' + task._id + '/dismiss':
        assert.equal(config.method, 'post')
        assert.equal(body, undefined)
        return json(dismissal)
      case url + '/activity':
        return json({ events: [event] })
      case url + '/comments':
        assert.deepEqual(body, { commentBody: 'Fixture comment' })
        return json({ event, task }, 201)
      default:
        assert.fail(config.url)
    }
  })
  assert.deepEqual(await dashboardService.getDashboardAnalytics(actor), dashboard)
  assert.deepEqual(await alertService.getOverdueAlerts(member), alerts)
  assert.deepEqual(await alertService.dismissAlert(task._id, member), dismissal)
  const events = await taskService.getTaskEvents(task._id, member)
  assert.deepEqual(events, [event])
  assert.equal(formatTaskEventDescription(events[0]), 'Member commented')
  const fixtureCreation = {
    eventType: 'task_created',
    actorDetails: { name: 'Member' },
    metadata: { source: 'demo_seed_fixture' },
  }
  assert.equal(formatTaskEventDescription(fixtureCreation), 'Member is the recorded creator in the demo fixture.')
  assert.equal(formatTaskEventDescription({
    ...fixtureCreation,
    metadata: { ...fixtureCreation.metadata, reconstructed: true, reconstructedAt: '2026-12-14T10:00:00Z' },
  }), 'Member is the recorded creator in the demo fixture.')
  assert.equal(formatTaskEventDescription({ ...fixtureCreation, metadata: null }), 'Member created this task in Backlog.')
  assert.deepEqual(await taskService.addTaskComment(task._id, ' Fixture comment ', member), { event, task })
})
