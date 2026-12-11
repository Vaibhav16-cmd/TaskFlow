import mongoose from 'mongoose'
import { ROLES } from '../constants/domainConstants.js'
import Project from '../models/Project.js'
import User from '../models/User.js'
import AppError from '../utils/AppError.js'

function toDirectoryUserDTO(doc) {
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
 * Returns sanitized directory user entries scoped by role:
 * - Managers receive all workspace users (required for project creation, owner assignment, and staffing).
 * - Members receive only themselves and teammates who share at least one project membership,
 *   preventing enumeration of unrelated users across inaccessible projects.
 */
export async function listVisibleUsers(actor) {
  if (!actor || !actor._id) {
    throw new AppError('Authentication is required.', 401, 'AUTH_REQUIRED')
  }

  let filter = {}
  if (actor.role !== ROLES.MANAGER) {
    const actorObjId = new mongoose.Types.ObjectId(String(actor._id))
    const joinedProjects = await Project.find({ members: actorObjId })
      .select('members')
      .lean()

    const visibleIdSet = new Set([String(actor._id)])
    for (const proj of joinedProjects) {
      for (const memberId of proj.members || []) {
        visibleIdSet.add(String(memberId))
      }
    }

    filter = {
      _id: {
        $in: Array.from(visibleIdSet).map(
          (id) => new mongoose.Types.ObjectId(id),
        ),
      },
    }
  }

  const users = await User.find(filter)
    .select('name email role title avatarColor')
    .sort({ name: 1, _id: 1 })
    .lean()

  return users.map(toDirectoryUserDTO)
}
