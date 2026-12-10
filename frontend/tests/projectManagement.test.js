import assert from 'node:assert/strict'
import { after, beforeEach, describe, it } from 'node:test'
import { PROJECT_IDS, TASK_IDS, USER_IDS } from '../src/mocks/mockData.js'
import { mockStore } from '../src/mocks/mockStore.js'
import { alertService } from '../src/services/alertService.js'
import { dashboardService } from '../src/services/dashboardService.js'
import { projectService } from '../src/services/projectService.js'
import { taskService } from '../src/services/taskService.js'

describe('Phase 4 Project Management, Membership & Archive Suite', () => {
  let manager
  let elenaManager
  let priyaMember
  let marcusMember
  let kiranEmptyMember

  beforeEach(() => {
    const state = mockStore.resetToSeed()
    manager = state.users.find((u) => u._id === USER_IDS.AARAV_MANAGER)
    elenaManager = state.users.find((u) => u._id === USER_IDS.ELENA_MANAGER)
    priyaMember = state.users.find((u) => u._id === USER_IDS.PRIYA_MEMBER)
    marcusMember = state.users.find((u) => u._id === USER_IDS.MARCUS_MEMBER)
    kiranEmptyMember = state.users.find(
      (u) => u._id === USER_IDS.KIRAN_NEW_MEMBER,
    )
  })

  after(() => {
    mockStore.resetToSeed()
  })

  it('1 & 2 & 21. scopes active project list by role, supports search, and returns empty array for unassigned member', async () => {
    const mgrProjects = await projectService.getActiveProjects(manager)
    assert.equal(mgrProjects.length, 3)
    assert.deepEqual(
      mgrProjects.map((p) => p.key).sort(),
      ['FINX', 'HLTH', 'RETL'],
    )

    const searchByKey = await projectService.getActiveProjects(manager, {
      search: 'hlth',
    })
    assert.equal(searchByKey.length, 1)
    assert.equal(searchByKey[0].key, 'HLTH')
    assert.equal(searchByKey[0].taskStats.totalTasks, 4)
    assert.equal(searchByKey[0].taskStats.completedTasks, 1)
    assert.equal(searchByKey[0].taskStats.completionPercentage, 25)

    const priyaProjects = await projectService.getActiveProjects(priyaMember)
    assert.deepEqual(
      priyaProjects.map((p) => p.key).sort(),
      ['FINX', 'HLTH'],
    )

    const kiranProjects = await projectService.getActiveProjects(
      kiranEmptyMember,
    )
    assert.equal(kiranProjects.length, 0)
  })

  it('3. rejects unauthorized direct project access by a non-member with 403 status', async () => {
    await assert.rejects(
      () => projectService.getProjectById(PROJECT_IDS.RETL_ACTIVE, priyaMember),
      (err) => err.status === 403 && /permission/i.test(err.message),
    )

    await assert.rejects(
      () => taskService.getProjectTasks(PROJECT_IDS.RETL_ACTIVE, priyaMember),
      (err) => err.status === 403,
    )
  })

  it('4, 5 & 6. creates a project with normalized key and auto-included owner, while rejecting duplicate keys, whitespace, and invalid users', async () => {
    const created = await projectService.createProject(
      {
        name: '  Cloud Billing Modernization  ',
        key: '  cbill ',
        description: '  Subscription invoicing and usage metering APIs. ',
        owner: elenaManager._id,
        members: [priyaMember._id],
      },
      manager,
    )

    assert.equal(created.key, 'CBILL')
    assert.equal(created.name, 'Cloud Billing Modernization')
    assert.equal(created.owner, elenaManager._id)
    assert.ok(
      created.members.includes(elenaManager._id),
      'Owner automatically added to members',
    )
    assert.ok(created.members.includes(priyaMember._id))
    assert.equal(created.taskStats.totalTasks, 0)
    assert.equal(created.taskStats.completionPercentage, 0)

    // Reflected in Dashboard project count immediately
    const dashAfterCreate = await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashAfterCreate.meta.visibleProjectCount, 4)

    // Duplicate key rejected (including against archived LEGC)
    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: 'Duplicate Key Test',
            key: 'cbill',
            description: 'Should fail',
            owner: manager._id,
            members: [],
          },
          manager,
        ),
      (err) => err.status === 409 && /already in use/i.test(err.message),
    )

    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: 'Collision With Archived Project',
            key: 'legc',
            description: 'Should fail',
            owner: manager._id,
            members: [],
          },
          manager,
        ),
      (err) => err.status === 409,
    )

    // Whitespace-only & invalid key & invalid user rejections
    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: '   ',
            key: 'VALID',
            description: 'Desc',
            owner: manager._id,
          },
          manager,
        ),
      /Project name is required/i,
    )

    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: 'Bad Key Project',
            key: '1BAD',
            description: 'Desc',
            owner: manager._id,
          },
          manager,
        ),
      /Project key must be 2–6/i,
    )

    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: 'Invalid Member Project',
            key: 'INVM',
            description: 'Desc',
            owner: manager._id,
            members: ['nonexistent_user_id'],
          },
          manager,
        ),
      /invalid/i,
    )
  })

  it('7. edits project details, preserves tasks/history, enforces immutable project key, and auto-includes transferred owner', async () => {
    const updated = await projectService.updateProject(
      PROJECT_IDS.FINX_ACTIVE,
      {
        name: 'FinTech Client Portal v2',
        description: 'Updated scope including automated KYB onboarding.',
        owner: elenaManager._id, // Elena was not previously a member of FINX
      },
      manager,
    )

    assert.equal(updated.name, 'FinTech Client Portal v2')
    assert.equal(updated.key, 'FINX')
    assert.equal(updated.owner, elenaManager._id)
    assert.ok(
      updated.members.includes(elenaManager._id),
      'Transferred owner automatically added to membership',
    )
    assert.equal(updated.taskStats.totalTasks, 6)

    // Reject attempt to mutate project key
    await assert.rejects(
      () =>
        projectService.updateProject(
          PROJECT_IDS.FINX_ACTIVE,
          {
            name: 'FinTech Client Portal v2',
            key: 'NEWK',
            description: 'Updated scope',
          },
          manager,
        ),
      /Project key cannot be changed/i,
    )
  })

  it('8 & 9. adds project members and rejects duplicate membership', async () => {
    const afterAdd = await projectService.addProjectMember(
      PROJECT_IDS.RETL_ACTIVE,
      priyaMember._id,
      manager,
    )
    assert.ok(afterAdd.members.includes(priyaMember._id))

    // Priya can now view RETL
    const priyaProjects = await projectService.getActiveProjects(priyaMember)
    assert.equal(priyaProjects.length, 3)

    // Duplicate membership rejected with 409
    await assert.rejects(
      () =>
        projectService.addProjectMember(
          PROJECT_IDS.RETL_ACTIVE,
          priyaMember._id,
          manager,
        ),
      (err) => err.status === 409 && /already a member/i.test(err.message),
    )
  })

  it('10, 11, 12, 13, 14 & 20. protects project owner, and on member removal atomically unassigns tasks, preserves co-assignees, logs unassignment events, revokes access, and updates My Tasks/Dashboard/Alerts', async () => {
    // 14. Owner cannot be removed
    await assert.rejects(
      () =>
        projectService.removeProjectMember(
          PROJECT_IDS.FINX_ACTIVE,
          manager._id,
          manager,
        ),
      /Cannot remove the current project owner/i,
    )

    const eventsBefore = mockStore.getState().taskEvents.length

    // 10. Remove Priya from FINX (Priya was assigned to FINX-1, FINX-2, FINX-3, FINX-5, FINX-6 -> 5 tasks in FINX!)
    const removal = await projectService.removeProjectMember(
      PROJECT_IDS.FINX_ACTIVE,
      priyaMember._id,
      manager,
    )

    assert.equal(removal.unassignedTaskCount, 5)
    assert.deepEqual(
      removal.affectedTaskKeys.sort(),
      ['FINX-1', 'FINX-2', 'FINX-3', 'FINX-5', 'FINX-6'],
    )
    assert.equal(removal.project.members.includes(priyaMember._id), false)

    // 11 & 12. Verify FINX-2 unassigned Priya while preserving Marcus Vance and blockedBy dependencies on FINX-3
    const finxTasks = await taskService.getProjectTasks(
      PROJECT_IDS.FINX_ACTIVE,
      manager,
    )
    const finx2 = finxTasks.find((t) => t._id === TASK_IDS.FINX_2)
    const finx3 = finxTasks.find((t) => t._id === TASK_IDS.FINX_3)

    assert.deepEqual(finx2.assignees, [marcusMember._id])
    assert.deepEqual(finx3.assignees, []) // Now unassigned!
    assert.deepEqual(finx3.blockedBy, [TASK_IDS.FINX_2]) // Dependency preserved!

    // 13. Verify 5 immutable unassignment events were appended
    const stateAfter = mockStore.getState()
    assert.equal(stateAfter.taskEvents.length, eventsBefore + 5)
    const addedEvents = stateAfter.taskEvents.slice(eventsBefore)
    for (const evt of addedEvents) {
      assert.equal(evt.eventType, 'unassigned')
      assert.equal(evt.field, 'assignees')
      assert.equal(evt.oldValue, priyaMember._id)
      assert.equal(evt.actor, manager._id)
      assert.equal(evt.metadata.reason, 'project_member_removed')
    }

    // Former member loses access to FINX, My Tasks drops FINX tasks, Alerts & Dashboard update
    await assert.rejects(
      () => projectService.getProjectById(PROJECT_IDS.FINX_ACTIVE, priyaMember),
      (err) => err.status === 403,
    )
    const priyaMyTasks = await taskService.getMyActiveTasks(priyaMember)
    assert.ok(priyaMyTasks.every((t) => t.project !== PROJECT_IDS.FINX_ACTIVE))

    const priyaAlerts = await alertService.getOverdueAlerts(priyaMember)
    assert.equal(priyaAlerts.activeCount, 1) // Only HLTH-2 remains visible/overdue for Priya

    const mgrDashboard = await dashboardService.getDashboardAnalytics(manager)
    const priyaWorkload = mgrDashboard.assigneeWorkload.find(
      (w) => w.assigneeId === priyaMember._id,
    )
    const unassignedWorkload = mgrDashboard.assigneeWorkload.find(
      (w) => w.isUnassigned,
    )
    // Priya previously had 4 open tasks (3 in FINX + 1 in HLTH); now only HLTH-2 (1) remains!
    assert.equal(priyaWorkload.openTasks, 1)
    // Unassigned open tasks increased from 1 (HLTH-4) to 3 (HLTH-4 + FINX-3 + FINX-5)!
    assert.equal(unassignedWorkload.openTasks, 3)
  })

  it('15, 16 & 17. archives a project (excluding it from active views, dashboard, and alerts while preserving data read-only) and restores it intact', async () => {
    const archived = await projectService.archiveProject(
      PROJECT_IDS.FINX_ACTIVE,
      manager,
    )
    assert.equal(archived.isArchived, true)
    assert.ok(archived.archivedAt)

    // Excluded from active projects, dashboard, and overdue alerts
    const activeProjects = await projectService.getActiveProjects(manager)
    assert.equal(
      activeProjects.some((p) => p._id === PROJECT_IDS.FINX_ACTIVE),
      false,
    )

    const dashDuringArchive =
      await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashDuringArchive.meta.visibleProjectCount, 2)
    assert.equal(dashDuringArchive.meta.totalVisibleTasks, 7) // 13 - 6 FINX tasks

    const alertsDuringArchive = await alertService.getOverdueAlerts(manager)
    assert.equal(alertsDuringArchive.activeCount, 2) // HLTH-2 and RETL-1 only (FINX-2 & FINX-3 excluded)

    // Editing or modifying members while archived is rejected
    await assert.rejects(
      () =>
        projectService.updateProject(
          PROJECT_IDS.FINX_ACTIVE,
          { name: 'Edit Archived', description: 'Should fail' },
          manager,
        ),
      /read-only/i,
    )

    // Tasks & details remain readable in read-only mode
    const finxTasksWhileArchived = await taskService.getProjectTasks(
      PROJECT_IDS.FINX_ACTIVE,
      manager,
    )
    assert.equal(finxTasksWhileArchived.length, 6)

    // 17. Restore FINX and confirm all data & analytics return intact
    const restored = await projectService.restoreProject(
      PROJECT_IDS.FINX_ACTIVE,
      manager,
    )
    assert.equal(restored.isArchived, false)
    assert.equal(restored.archivedAt, null)
    assert.equal(restored.taskStats.totalTasks, 6)

    const dashAfterRestore =
      await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashAfterRestore.meta.visibleProjectCount, 3)
    assert.equal(dashAfterRestore.meta.totalVisibleTasks, 13)
    assert.equal(dashAfterRestore.kpis.overdueTasks, 4)
  })

  it('18. rejects all member mutation attempts in projectService independently of UI controls', async () => {
    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: 'Unauthorized',
            key: 'NOPE',
            description: 'Nope',
            owner: priyaMember._id,
          },
          priyaMember,
        ),
      (err) => err.status === 403,
    )

    await assert.rejects(
      () =>
        projectService.updateProject(
          PROJECT_IDS.FINX_ACTIVE,
          { name: 'Hack', description: 'Hack' },
          priyaMember,
        ),
      (err) => err.status === 403,
    )

    await assert.rejects(
      () =>
        projectService.addProjectMember(
          PROJECT_IDS.FINX_ACTIVE,
          kiranEmptyMember._id,
          priyaMember,
        ),
      (err) => err.status === 403,
    )

    await assert.rejects(
      () =>
        projectService.removeProjectMember(
          PROJECT_IDS.FINX_ACTIVE,
          marcusMember._id,
          priyaMember,
        ),
      (err) => err.status === 403,
    )

    await assert.rejects(
      () =>
        projectService.archiveProject(PROJECT_IDS.FINX_ACTIVE, priyaMember),
      (err) => err.status === 403,
    )

    await assert.rejects(
      () =>
        projectService.restoreProject(PROJECT_IDS.LEGC_ARCHIVED, priyaMember),
      (err) => err.status === 403,
    )

    await assert.rejects(
      () => projectService.getArchivedProjects(priyaMember),
      (err) => err.status === 403,
    )

    // Even if a caller passes a spoofed role property on the user object, canonical store lookup rejects with 403
    await assert.rejects(
      () =>
        projectService.createProject(
          {
            name: 'Spoofed Role Attempt',
            key: 'SPFR',
            description: 'Should be rejected by store role lookup',
            owner: priyaMember._id,
          },
          { ...priyaMember, role: 'manager' },
        ),
      (err) => err.status === 403,
    )
  })
})
