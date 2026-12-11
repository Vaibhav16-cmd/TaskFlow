import mongoose from 'mongoose'
import {
  TASK_EVENT_TYPES,
  TASK_EVENT_TYPE_LIST,
} from '../constants/domainConstants.js'
import AppError from '../utils/AppError.js'

const { Schema } = mongoose

/**
 * Append-only immutable task activity & comment timeline document.
 * Every field is marked `immutable: true`, `updatedAt` is intentionally omitted,
 * and mutation/deletion query hooks reject any attempt to rewrite or delete history.
 */
const taskEventSchema = new Schema(
  {
    task: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: [true, 'Task reference is required on timeline events.'],
      immutable: true,
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Actor reference is required on timeline events.'],
      immutable: true,
    },
    eventType: {
      type: String,
      required: [true, 'Event type is required.'],
      immutable: true,
      enum: {
        values: TASK_EVENT_TYPE_LIST,
        message: 'Unsupported task timeline eventType.',
      },
    },
    field: {
      type: String,
      default: null,
      trim: true,
      immutable: true,
    },
    oldValue: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    newValue: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    commentBody: {
      type: String,
      default: null,
      maxlength: [2000, 'Comment must be 2000 characters or fewer.'],
      immutable: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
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

taskEventSchema.pre('validate', function validateCommentAndFieldShape() {
  if (this.eventType === TASK_EVENT_TYPES.COMMENT) {
    const trimmed =
      typeof this.commentBody === 'string' ? this.commentBody.trim() : ''
    if (!trimmed) {
      this.invalidate(
        'commentBody',
        'Comment timeline events require a non-empty commentBody.',
      )
    } else {
      this.commentBody = trimmed
    }
  } else if (this.commentBody !== null && this.commentBody !== undefined) {
    this.invalidate(
      'commentBody',
      'Non-comment timeline events must have commentBody set to null.',
    )
  }

  if (
    this.eventType === TASK_EVENT_TYPES.FIELD_CHANGED &&
    (!this.field || !String(this.field).trim())
  ) {
    this.invalidate(
      'field',
      'field_changed timeline events must specify the changed field name.',
    )
  }
})

taskEventSchema.pre('save', function blockExistingEventMutation() {
  if (!this.isNew) {
    throw new AppError(
      'Task activity timeline events are immutable and cannot be modified after creation.',
      403,
      'IMMUTABLE_EVENT',
    )
  }
})

const FORBIDDEN_MUTATION_HOOKS = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
]

for (const hookName of FORBIDDEN_MUTATION_HOOKS) {
  taskEventSchema.pre(hookName, function rejectTimelineRewrite() {
    throw new AppError(
      'Task activity timeline events are immutable and cannot be edited or deleted.',
      403,
      'IMMUTABLE_EVENT',
    )
  })
}

taskEventSchema.pre(
  'deleteOne',
  { document: true, query: false },
  function rejectDocumentDelete() {
    throw new AppError(
      'Task activity timeline events are immutable and cannot be deleted.',
      403,
      'IMMUTABLE_EVENT',
    )
  },
)

// Indexes:
// 1. Chronological per-task timeline query with deterministic `_id` tie-breaker
taskEventSchema.index(
  { task: 1, createdAt: 1, _id: 1 },
  { name: 'idx_taskEvents_task_createdAt_id' },
)
// 2. Dashboard 8-week completion throughput aggregation (`field: "status", newValue: "Done"`)
taskEventSchema.index(
  { eventType: 1, field: 1, newValue: 1, createdAt: 1 },
  { name: 'idx_taskEvents_completions_window' },
)

const TaskEvent =
  mongoose.models.TaskEvent || mongoose.model('TaskEvent', taskEventSchema)
export default TaskEvent
