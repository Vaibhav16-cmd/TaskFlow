import mongoose from 'mongoose'
import {
  BLOCKED_ORIGIN_STATUSES,
  TASK_KEY_REGEX,
  TASK_PRIORITIES,
  TASK_PRIORITY_LIST,
  TASK_STATUSES,
  TASK_STATUS_LIST,
} from '../constants/domainConstants.js'

const { Schema } = mongoose

const alertDismissalSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Dismissing user reference is required.'],
    },
    dismissedAt: {
      type: Date,
      required: [true, 'Dismissal timestamp is required.'],
      default: Date.now,
    },
    dueDateRevision: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { _id: false },
)

const taskSchema = new Schema(
  {
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Parent project reference is required.'],
      immutable: true,
    },
    taskKey: {
      type: String,
      required: [true, 'Task key is required.'],
      trim: true,
      uppercase: true,
      immutable: true,
      match: [
        TASK_KEY_REGEX,
        'Task key must follow PROJECT-N format (for example FINX-1).',
      ],
    },
    title: {
      type: String,
      required: [true, 'Task title is required.'],
      trim: true,
      minlength: [2, 'Task title must be at least 2 characters.'],
      maxlength: [160, 'Task title must be 160 characters or fewer.'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [5000, 'Task description must be 5000 characters or fewer.'],
      default: '',
    },
    status: {
      type: String,
      required: [true, 'Task status is required.'],
      enum: {
        values: TASK_STATUS_LIST,
        message:
          'Status must be Backlog, In Progress, In Review, Blocked, or Done.',
      },
      default: TASK_STATUSES.BACKLOG,
    },
    blockedFromStatus: {
      type: String,
      default: null,
      enum: {
        values: [...BLOCKED_ORIGIN_STATUSES, null],
        message:
          'blockedFromStatus must be In Progress, In Review, or null.',
      },
    },
    priority: {
      type: String,
      required: [true, 'Task priority is required.'],
      enum: {
        values: TASK_PRIORITY_LIST,
        message: 'Priority must be low, medium, high, or urgent.',
      },
      default: TASK_PRIORITIES.MEDIUM,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    dueDateRevision: {
      type: Number,
      default: 0,
      min: [0, 'dueDateRevision cannot be negative.'],
    },
    completedAt: {
      type: Date,
      default: null,
    },
    assignees: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: [],
      validate: {
        validator(userIds) {
          if (!Array.isArray(userIds)) return false
          const strIds = userIds.map((id) => String(id))
          return new Set(strIds).size === strIds.length
        },
        message: 'Duplicate task assignees are not allowed.',
      },
    },
    blockedBy: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'Task',
        },
      ],
      default: [],
      validate: [
        {
          validator(blockerIds) {
            if (!Array.isArray(blockerIds)) return false
            const strIds = blockerIds.map((id) => String(id))
            return new Set(strIds).size === strIds.length
          },
          message: 'Duplicate blocking task dependencies are not allowed.',
        },
        {
          validator(blockerIds) {
            if (!Array.isArray(blockerIds) || !this._id) return true
            const selfId = String(this._id)
            return !blockerIds.some((id) => String(id) === selfId)
          },
          message: 'A task cannot list itself as a blocking dependency.',
        },
      ],
    },
    alertDismissals: {
      type: [alertDismissalSchema],
      default: [],
      validate: {
        validator(entries) {
          if (!Array.isArray(entries)) return false
          const userIds = entries
            .map((entry) => (entry?.user ? String(entry.user) : ''))
            .filter(Boolean)
          return new Set(userIds).size === userIds.length
        },
        message:
          'alertDismissals cannot contain multiple records for the same user.',
      },
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Task creator reference is required.'],
      immutable: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v
        return ret
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v
        return ret
      },
    },
  },
)

// Enforce single-document lifecycle state consistency on Blocked vs non-Blocked states.
// Note: Cross-document authorization, project-membership assignee checks, and same-project
// blocker completion rules are enforced in application services rather than Mongoose hooks.
taskSchema.pre('validate', function validateBlockedStateConsistency() {
  if (this.status === TASK_STATUSES.BLOCKED) {
    if (!BLOCKED_ORIGIN_STATUSES.includes(this.blockedFromStatus)) {
      this.invalidate(
        'blockedFromStatus',
        'Blocked tasks must record blockedFromStatus as either In Progress or In Review.',
      )
    }
  } else if (this.blockedFromStatus !== null) {
    this.invalidate(
      'blockedFromStatus',
      'blockedFromStatus must be null when task status is not Blocked.',
    )
  }
})

// Indexes supporting all mandatory TaskFlow queries with deterministic `_id` tie-breaking:
// 1. Unique taskKey lookup (e.g. FINX-3)
taskSchema.index({ taskKey: 1 }, { unique: true, name: 'idx_tasks_taskKey_unique' })
// 2. Project task list + status/priority filtered discovery
taskSchema.index(
  { project: 1, isDeleted: 1, status: 1, priority: 1, _id: 1 },
  { name: 'idx_tasks_project_status_priority' },
)
// 3. Due-date sorting and overdue task/alert discovery across visible projects
taskSchema.index(
  { project: 1, isDeleted: 1, dueDate: 1, _id: 1 },
  { name: 'idx_tasks_project_dueDate' },
)
// 4. Default last-updated sorting across visible projects
taskSchema.index(
  { project: 1, isDeleted: 1, updatedAt: -1, _id: 1 },
  { name: 'idx_tasks_project_updatedAt' },
)
// 5. My Tasks, assignee filters, workload analytics, and assignee overdue checks
taskSchema.index(
  { assignees: 1, isDeleted: 1, dueDate: 1, _id: 1 },
  { name: 'idx_tasks_assignees_dueDate' },
)
// 6. Reverse dependency lookup (checking active dependents prior to soft deletion)
taskSchema.index(
  { blockedBy: 1, isDeleted: 1 },
  { name: 'idx_tasks_blockedBy_active' },
)
// 7. User-specific overdue alert dismissal filtering
taskSchema.index(
  { 'alertDismissals.user': 1, isDeleted: 1, dueDate: 1 },
  { name: 'idx_tasks_alertDismissals_user' },
)

const Task = mongoose.models.Task || mongoose.model('Task', taskSchema)
export default Task
