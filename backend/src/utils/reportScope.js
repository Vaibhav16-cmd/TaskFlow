import { ROLES } from '../constants/domainConstants.js'
import { Project } from '../models/index.js'

export function findActiveProjects(actor) {
  return Project.find({
    isArchived: false,
    ...(actor.role === ROLES.MANAGER ? {} : { members: actor._id }),
  })
    .select('key name members')
    .lean()
}

export function activeTaskFilter(projects) {
  return { project: { $in: projects.map(({ _id }) => _id) }, isDeleted: false }
}
