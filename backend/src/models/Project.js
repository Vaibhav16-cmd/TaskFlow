import mongoose from 'mongoose'
import { PROJECT_KEY_REGEX } from '../constants/domainConstants.js'

const { Schema } = mongoose

const projectSchema = new Schema(
  {
    key: {
      type: String,
      required: [true, 'Project key is required.'],
      trim: true,
      uppercase: true,
      immutable: true,
      match: [
        PROJECT_KEY_REGEX,
        'Project key must be 2–6 uppercase alphanumeric characters starting with a letter.',
      ],
    },
    name: {
      type: String,
      required: [true, 'Project name is required.'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters.'],
      maxlength: [100, 'Project name must be 100 characters or fewer.'],
    },
    description: {
      type: String,
      required: [true, 'Project description is required.'],
      trim: true,
      maxlength: [2000, 'Project description must be 2000 characters or fewer.'],
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project owner is required.'],
    },
    members: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: [],
      validate: {
        validator(memberList) {
          if (!Array.isArray(memberList)) return false
          const strIds = memberList.map((id) => String(id))
          return new Set(strIds).size === strIds.length
        },
        message: 'Project members list cannot contain duplicate user IDs.',
      },
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    taskSeq: {
      type: Number,
      default: 0,
      min: [0, 'Task sequence counter cannot be negative.'],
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

// Ensure project owner is always included in deduplicated project members
projectSchema.pre('validate', function ensureOwnerInMembers() {
  const seen = new Set()
  const deduplicated = []

  const rawMembers = Array.isArray(this.members) ? this.members : []
  for (const memberId of rawMembers) {
    if (!memberId) continue
    const key = String(memberId)
    if (!seen.has(key)) {
      seen.add(key)
      deduplicated.push(memberId)
    }
  }

  if (this.owner) {
    const ownerKey = String(this.owner)
    if (!seen.has(ownerKey)) {
      deduplicated.unshift(this.owner)
    }
  }

  this.members = deduplicated

  if (this.isArchived && !this.archivedAt) {
    this.archivedAt = new Date()
  } else if (!this.isArchived) {
    this.archivedAt = null
  }
})

// Indexes:
// 1. Unique project key lookup
// 2. Member active/archived project discovery with deterministic updatedAt/_id sort
// 3. Manager portfolio active/archived listing
// 4. Owner reference lookup
projectSchema.index({ key: 1 }, { unique: true, name: 'idx_projects_key_unique' })
projectSchema.index(
  { isArchived: 1, members: 1, updatedAt: -1, _id: 1 },
  { name: 'idx_projects_archived_members_updated' },
)
projectSchema.index(
  { isArchived: 1, updatedAt: -1, _id: 1 },
  { name: 'idx_projects_archived_updated' },
)
projectSchema.index({ owner: 1 }, { name: 'idx_projects_owner' })

const Project =
  mongoose.models.Project || mongoose.model('Project', projectSchema)
export default Project
