import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { TASK_PRIORITIES, TASK_STATUSES } from '../src/constants/domainConstants.js'
import {
  getLegalNextStatuses,
  getTaskTransitionOptions,
  isValidTaskPriority,
  normalizeTaskDueDate,
  validateStatusTransition,
  validateTaskAssignees,
  validateTaskDependencies,
} from '../src/utils/taskLifecycle.js'

describe(
  'Phase 10 Task Lifecycle, Dependency & Assignee Domain Unit Suite',
  { timeout: 10000 },
  () => {
    it('1. enforces the strict task status transition matrix and exact Blocked origin restoration', () => {
      assert.deepEqual(getLegalNextStatuses(TASK_STATUSES.BACKLOG), [
        TASK_STATUSES.IN_PROGRESS,
      ])
      assert.deepEqual(getLegalNextStatuses(TASK_STATUSES.IN_PROGRESS), [
        TASK_STATUSES.IN_REVIEW,
        TASK_STATUSES.BLOCKED,
      ])
      assert.deepEqual(getLegalNextStatuses(TASK_STATUSES.IN_REVIEW), [
        TASK_STATUSES.DONE,
        TASK_STATUSES.BLOCKED,
      ])
      assert.deepEqual(
        getLegalNextStatuses(TASK_STATUSES.BLOCKED, TASK_STATUSES.IN_PROGRESS),
        [TASK_STATUSES.IN_PROGRESS],
      )
      assert.deepEqual(
        getLegalNextStatuses(TASK_STATUSES.BLOCKED, TASK_STATUSES.IN_REVIEW),
        [TASK_STATUSES.IN_REVIEW],
      )
      assert.deepEqual(getLegalNextStatuses(TASK_STATUSES.BLOCKED, null), [])
      assert.deepEqual(getLegalNextStatuses(TASK_STATUSES.DONE), [
        TASK_STATUSES.IN_PROGRESS,
      ])

      // Illegal jumps rejected
      for (const [fromStatus, blockedOrigin, illegalTarget] of [
        [TASK_STATUSES.BACKLOG, null, TASK_STATUSES.DONE],
        [TASK_STATUSES.BACKLOG, null, TASK_STATUSES.BLOCKED],
        [TASK_STATUSES.BACKLOG, null, TASK_STATUSES.IN_REVIEW],
        [TASK_STATUSES.IN_PROGRESS, null, TASK_STATUSES.DONE],
        [TASK_STATUSES.IN_PROGRESS, null, TASK_STATUSES.BACKLOG],
        [TASK_STATUSES.IN_REVIEW, null, TASK_STATUSES.IN_PROGRESS],
        [TASK_STATUSES.DONE, null, TASK_STATUSES.BLOCKED],
        [TASK_STATUSES.DONE, null, TASK_STATUSES.BACKLOG],
        [
          TASK_STATUSES.BLOCKED,
          TASK_STATUSES.IN_PROGRESS,
          TASK_STATUSES.IN_REVIEW,
        ],
        [
          TASK_STATUSES.BLOCKED,
          TASK_STATUSES.IN_REVIEW,
          TASK_STATUSES.IN_PROGRESS,
        ],
      ]) {
        const check = validateStatusTransition(
          {
            taskKey: 'FINX-10',
            status: fromStatus,
            blockedFromStatus: blockedOrigin,
            isDeleted: false,
          },
          illegalTarget,
        )
        assert.equal(check.valid, false)
        assert.equal(check.code, 'ILLEGAL_STATUS_TRANSITION')
      }

      // Blocking saves exact previous status; unblocking restores it and clears blockedFromStatus
      const blockRes = validateStatusTransition(
        {
          taskKey: 'FINX-10',
          status: TASK_STATUSES.IN_REVIEW,
          blockedFromStatus: null,
          isDeleted: false,
        },
        TASK_STATUSES.BLOCKED,
      )
      assert.equal(blockRes.valid, true)
      assert.equal(
        blockRes.nextFields.blockedFromStatus,
        TASK_STATUSES.IN_REVIEW,
      )

      const unblockRes = validateStatusTransition(
        {
          taskKey: 'FINX-10',
          status: TASK_STATUSES.BLOCKED,
          blockedFromStatus: TASK_STATUSES.IN_REVIEW,
          isDeleted: false,
        },
        TASK_STATUSES.IN_REVIEW,
      )
      assert.equal(unblockRes.valid, true)
      assert.equal(unblockRes.nextFields.status, TASK_STATUSES.IN_REVIEW)
      assert.equal(unblockRes.nextFields.blockedFromStatus, null)
    })

    it('2. blocks Done transition when unfinished blockers exist, permits Done when blockers are Done, and clears completedAt on reopen', () => {
      const now = new Date('2026-12-11T20:00:00.000Z')
      const inReviewTask = {
        taskKey: 'FINX-11',
        status: TASK_STATUSES.IN_REVIEW,
        blockedFromStatus: null,
        isDeleted: false,
      }

      const unfinishedBlocker = {
        _id: new mongoose.Types.ObjectId(),
        taskKey: 'FINX-2',
        status: TASK_STATUSES.IN_PROGRESS,
        isDeleted: false,
      }

      const blockedCompletion = validateStatusTransition(
        inReviewTask,
        TASK_STATUSES.DONE,
        [unfinishedBlocker],
        now,
      )
      assert.equal(blockedCompletion.valid, false)
      assert.equal(blockedCompletion.statusCode, 409)
      assert.equal(blockedCompletion.code, 'UNFINISHED_DEPENDENCIES')
      assert.match(blockedCompletion.reason, /FINX-2/)

      const options = getTaskTransitionOptions(inReviewTask, [
        unfinishedBlocker,
      ])
      const doneOption = options.find(
        (o) => o.targetStatus === TASK_STATUSES.DONE,
      )
      assert.equal(doneOption.disabled, true)

      const completedBlocker = {
        ...unfinishedBlocker,
        status: TASK_STATUSES.DONE,
      }
      const allowedCompletion = validateStatusTransition(
        inReviewTask,
        TASK_STATUSES.DONE,
        [completedBlocker],
        now,
      )
      assert.equal(allowedCompletion.valid, true)
      assert.deepEqual(allowedCompletion.nextFields.completedAt, now)

      const reopen = validateStatusTransition(
        {
          taskKey: 'FINX-11',
          status: TASK_STATUSES.DONE,
          blockedFromStatus: null,
          completedAt: now,
          isDeleted: false,
        },
        TASK_STATUSES.IN_PROGRESS,
        [],
        now,
      )
      assert.equal(reopen.valid, true)
      assert.equal(reopen.nextFields.completedAt, null)
    })

    it('Phase 16C accepts documented due-date formats and rejects invalid calendars and types', () => {
      for (const [input, expected] of [
        ['2024-02-29', '2024-02-29T18:00:00.000Z'],
        ['2024-02-29T12:30:00.125Z', '2024-02-29T12:30:00.125Z'],
        ['2024-03-01T00:15:00+02:00', '2024-02-29T22:15:00.000Z'],
        ['2024-02-29T13:00-0500', '2024-02-29T18:00:00.000Z'],
        [null, null],
        ['  ', null],
      ]) {
        assert.equal(normalizeTaskDueDate(input).iso, expected, String(input))
      }
      for (const input of [
        '2026-02-29', '2026-02-30T18:00:00+00:00', '2026-02-30T18:00:00Z',
        '1900-02-29T12:00:00-0500', '2024-04-31T00:00:00+02:00',
        '02/28/2026', '2024-02-29T18:00:00', '2024-02-29T18:00:00+24:00',
        false, 0, {}, [], new Date(0),
      ]) {
        assert.equal(normalizeTaskDueDate(input).code, 'INVALID_DUE_DATE', String(input))
      }
    })

    it('3. validates priority, due date normalization (including calendar rollover rejection), assignees, and dependencies', () => {
      assert.equal(isValidTaskPriority(TASK_PRIORITIES.URGENT), true)
      assert.equal(isValidTaskPriority('critical'), false)

      assert.equal(normalizeTaskDueDate(null).date, null)
      assert.equal(normalizeTaskDueDate('').date, null)
      assert.equal(
        normalizeTaskDueDate('2026-12-25').iso,
        '2026-12-25T18:00:00.000Z',
      )
      assert.equal(normalizeTaskDueDate('2026-02-30').valid, false)
      assert.equal(normalizeTaskDueDate(12345).valid, false)

      const projId = new mongoose.Types.ObjectId()
      const memberA = new mongoose.Types.ObjectId()
      const outsider = new mongoose.Types.ObjectId()
      const userMap = new Map([
        [String(memberA), { _id: memberA, name: 'Priya Nair' }],
        [String(outsider), { _id: outsider, name: 'Sofia Chen' }],
      ])
      const project = { _id: projId, key: 'FINX', members: [memberA] }

      assert.equal(
        validateTaskAssignees({
          assigneeIds: [String(memberA)],
          project,
          userDocsById: userMap,
        }).valid,
        true,
      )
      assert.equal(
        validateTaskAssignees({
          assigneeIds: [String(outsider)],
          project,
          userDocsById: userMap,
        }).code,
        'ASSIGNEE_NOT_IN_PROJECT',
      )
      assert.equal(
        validateTaskAssignees({
          assigneeIds: [String(memberA), String(memberA)],
          project,
          userDocsById: userMap,
        }).code,
        'DUPLICATE_ASSIGNEES',
      )

      const selfId = new mongoose.Types.ObjectId()
      const blockerId = new mongoose.Types.ObjectId()
      const otherProjId = new mongoose.Types.ObjectId()

      assert.equal(
        validateTaskDependencies({
          taskId: selfId,
          taskKey: 'FINX-5',
          projectId: projId,
          projectKey: 'FINX',
          blockerIds: [String(selfId)],
          blockerDocsById: new Map(),
        }).code,
        'SELF_DEPENDENCY',
      )

      assert.equal(
        validateTaskDependencies({
          taskId: selfId,
          taskKey: 'FINX-5',
          projectId: projId,
          projectKey: 'FINX',
          blockerIds: [String(blockerId)],
          blockerDocsById: new Map([
            [
              String(blockerId),
              {
                _id: blockerId,
                project: otherProjId,
                taskKey: 'HLTH-1',
                blockedBy: [],
                isDeleted: false,
              },
            ],
          ]),
        }).code,
        'CROSS_PROJECT_DEPENDENCY',
      )

      assert.equal(
        validateTaskDependencies({
          taskId: selfId,
          taskKey: 'FINX-5',
          projectId: projId,
          projectKey: 'FINX',
          blockerIds: [String(blockerId)],
          blockerDocsById: new Map([
            [
              String(blockerId),
              {
                _id: blockerId,
                project: projId,
                taskKey: 'FINX-2',
                blockedBy: [selfId],
                isDeleted: false,
              },
            ],
          ]),
        }).code,
        'RECIPROCAL_DEPENDENCY',
      )
    })
  },
)
