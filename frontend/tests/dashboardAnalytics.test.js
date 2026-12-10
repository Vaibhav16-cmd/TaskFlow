import assert from 'node:assert/strict'
import { after, beforeEach, describe, it } from 'node:test'
import { mockStore } from '../src/mocks/mockStore.js'
import { alertService } from '../src/services/alertService.js'
import { dashboardService } from '../src/services/dashboardService.js'
import { computeDashboardAnalytics } from '../src/utils/dashboardAnalytics.js'
import {
  buildTrailingUtcWeeks,
  getUtcWeekBounds,
  isIsoWithinBounds,
} from '../src/utils/dateUtils.js'

describe('Phase 3 Dashboard Analytics Regression Suite', () => {
  beforeEach(() => {
    mockStore.resetToSeed()
  })

  after(() => {
    mockStore.resetToSeed()
  })

  it('computes Manager portfolio KPIs, status breakdown, workload, and 8-week completions excluding archived projects', async () => {
    const { users } = mockStore.getState()
    const manager = users.find((u) => u.email === 'manager@taskflow.demo')
    const analytics = await dashboardService.getDashboardAnalytics(manager)

    assert.equal(analytics.meta.visibleProjectCount, 3)
    assert.equal(analytics.meta.totalVisibleTasks, 13)
    assert.deepEqual(analytics.kpis, {
      openTasks: 9,
      overdueTasks: 4,
      dueThisWeek: 2,
      completedThisWeek: 2,
    })
    assert.deepEqual(
      analytics.statusBreakdown.map((s) => [s.status, s.count]),
      [
        ['Backlog', 3],
        ['In Progress', 3],
        ['In Review', 2],
        ['Blocked', 1],
        ['Done', 4],
      ],
    )
    assert.deepEqual(
      analytics.assigneeWorkload.map((w) => [w.name, w.openTasks]),
      [
        ['Marcus Vance', 4],
        ['Priya Nair', 4],
        ['Sofia Chen', 3],
        ['Aarav Mehta', 1],
        ['Elena Rostova', 0],
        ['Unassigned', 1],
      ],
    )
    assert.deepEqual(
      analytics.weeklyCompletions.map((w) => w.completions),
      [0, 1, 0, 1, 0, 1, 1, 2],
    )
  })

  it('scopes Member analytics to joined active projects and keeps overdue KPI independent of personal alert dismissals', async () => {
    const { users } = mockStore.getState()
    const member = users.find((u) => u.email === 'member@taskflow.demo')
    const analytics = await dashboardService.getDashboardAnalytics(member)
    const alerts = await alertService.getOverdueAlerts(member)

    assert.equal(analytics.meta.visibleProjectCount, 2)
    assert.equal(analytics.meta.totalVisibleTasks, 10)
    assert.deepEqual(analytics.kpis, {
      openTasks: 7,
      overdueTasks: 3,
      dueThisWeek: 2,
      completedThisWeek: 1,
    })
    assert.equal(alerts.activeCount, 2)
    assert.deepEqual(
      analytics.weeklyCompletions.map((w) => w.completions),
      [0, 1, 0, 1, 0, 1, 1, 1],
    )
  })

  it('enforces exact UTC Monday 00:00:00.000Z to Sunday 23:59:59.999Z boundaries and repeated completion event counting', () => {
    const ref = new Date('2026-12-10T12:00:00.000Z')
    const { weekStartMs, weekEndMs } = getUtcWeekBounds(ref)

    assert.equal(new Date(weekStartMs).toISOString(), '2026-12-07T00:00:00.000Z')
    assert.equal(new Date(weekEndMs).toISOString(), '2026-12-13T23:59:59.999Z')
    assert.equal(
      isIsoWithinBounds('2026-12-06T23:59:59.999Z', weekStartMs, weekEndMs),
      false,
    )
    assert.equal(
      isIsoWithinBounds('2026-12-07T00:00:00.000Z', weekStartMs, weekEndMs),
      true,
    )
    assert.equal(
      isIsoWithinBounds('2026-12-13T23:59:59.999Z', weekStartMs, weekEndMs),
      true,
    )
    assert.equal(
      isIsoWithinBounds('2026-12-14T00:00:00.000Z', weekStartMs, weekEndMs),
      false,
    )

    const weeks = buildTrailingUtcWeeks(ref, 8)
    assert.equal(weeks.length, 8)
    assert.equal(weeks[0].weekKey, '2026-10-19')
    assert.equal(weeks[7].weekKey, '2026-12-07')

    const reopenCheck = computeDashboardAnalytics({
      projects: [{ _id: 'p1', members: ['u1'], isArchived: false }],
      tasks: [
        {
          _id: 't1',
          project: 'p1',
          status: 'In Progress',
          dueDate: null,
          assignees: ['u1'],
        },
      ],
      users: [{ _id: 'u1', name: 'Alex', role: 'member' }],
      taskEvents: [
        {
          task: 't1',
          eventType: 'field_changed',
          field: 'status',
          oldValue: 'In Review',
          newValue: 'Done',
          createdAt: '2026-12-08T10:00:00.000Z',
        },
        {
          task: 't1',
          eventType: 'field_changed',
          field: 'status',
          oldValue: 'Done',
          newValue: 'In Progress',
          createdAt: '2026-12-09T10:00:00.000Z',
        },
        {
          task: 't1',
          eventType: 'field_changed',
          field: 'status',
          oldValue: 'In Review',
          newValue: 'Done',
          createdAt: '2026-12-10T10:00:00.000Z',
        },
      ],
      referenceDate: ref,
    })

    assert.equal(reopenCheck.kpis.openTasks, 1)
    assert.equal(reopenCheck.kpis.overdueTasks, 0)
    assert.equal(reopenCheck.kpis.dueThisWeek, 0)
    assert.equal(reopenCheck.kpis.completedThisWeek, 2)
  })

  it('handles empty workspace members with zero projects cleanly', async () => {
    const { users } = mockStore.getState()
    const emptyMember = users.find((u) => u.email === 'newmember@taskflow.demo')
    const analytics = await dashboardService.getDashboardAnalytics(emptyMember)

    assert.equal(analytics.meta.visibleProjectCount, 0)
    assert.equal(analytics.meta.totalVisibleTasks, 0)
    assert.deepEqual(analytics.kpis, {
      openTasks: 0,
      overdueTasks: 0,
      dueThisWeek: 0,
      completedThisWeek: 0,
    })
  })
})
