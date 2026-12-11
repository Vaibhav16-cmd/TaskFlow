import mongoose from 'mongoose'
import {
  EMAIL_REGEX,
  HEX_COLOR_REGEX,
  ROLES,
  ROLE_LIST,
} from '../constants/domainConstants.js'
import { verifyPassword } from '../utils/passwordUtils.js'

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'User name is required.'],
      trim: true,
      minlength: [2, 'User name must be at least 2 characters.'],
      maxlength: [80, 'User name must be 80 characters or fewer.'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      trim: true,
      lowercase: true,
      match: [EMAIL_REGEX, 'Enter a valid email address.'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required.'],
      select: false,
    },
    role: {
      type: String,
      required: [true, 'User role is required.'],
      enum: {
        values: ROLE_LIST,
        message: 'Role must be either manager or member.',
      },
      default: ROLES.MEMBER,
    },
    title: {
      type: String,
      trim: true,
      maxlength: [120, 'Job title must be 120 characters or fewer.'],
      default: '',
    },
    avatarColor: {
      type: String,
      trim: true,
      match: [
        HEX_COLOR_REGEX,
        'Avatar color must be a 6-digit hex code such as #4F46E5.',
      ],
      default: '#4F46E5',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash
        delete ret.__v
        return ret
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash
        delete ret.__v
        return ret
      },
    },
  },
)

// Indexes: unique email lookup for auth + role/name directory sorting
userSchema.index({ email: 1 }, { unique: true, name: 'idx_users_email_unique' })
userSchema.index({ role: 1, name: 1 }, { name: 'idx_users_role_name' })

userSchema.methods.verifyPassword = async function compareCandidatePassword(
  plainPassword,
) {
  return verifyPassword(plainPassword, this.passwordHash)
}

const User = mongoose.models.User || mongoose.model('User', userSchema)
export default User
