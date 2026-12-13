import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { loadEnvConfig } from '../config/env.js'
import { Project, Task, TaskEvent, User } from '../models/index.js'
import { runWithTransaction } from '../services/taskService.js'
import { buildDemoSeedPayload } from './demoSeedData.js'

/**
 * Safe, repeatable, non-destructive demo seeder.
 * - Never deletes or drops existing collections or documents.
 * - Inserts missing canonical TaskFlow demo records (`users`, `projects`, `tasks`, `taskEvents`)
 *   and skips any record that already exists by `_id` or natural unique key.
 */
export async function seedDemoDatabase(options = {}) {
  const referenceDate = options.referenceDate || new Date()
  const payload = await buildDemoSeedPayload(referenceDate)

  const summary = {
    users: { inserted: 0, skipped: 0 },
    projects: { inserted: 0, skipped: 0 },
  }

  // Ensure schema indexes are created before inserting records
  await Promise.all([
    User.createIndexes(),
    Project.createIndexes(),
    Task.createIndexes(),
    TaskEvent.createIndexes(),
  ])

  for (const userData of payload.users) {
    const existing = await User.findOne({
      $or: [{ _id: userData._id }, { email: userData.email }],
    }).lean()
    if (existing) {
      summary.users.skipped += 1
    } else {
      await User.create(userData)
      summary.users.inserted += 1
    }
  }

  for (const projectData of payload.projects) {
    const existing = await Project.findOne({
      $or: [{ _id: projectData._id }, { key: projectData.key }],
    }).lean()
    if (existing) {
      summary.projects.skipped += 1
    } else {
      await Project.create(projectData)
      summary.projects.inserted += 1
    }
  }

  const taskSummary = await runWithTransaction(async (session) => {
    const sessionOptions = session ? { session } : {}
    const tasks = { inserted: 0, skipped: 0 }
    const taskEvents = { inserted: 0, skipped: 0 }
    const canonicalTasks = new Set()
    const insertedTasks = new Set()

    for (const taskData of payload.tasks) {
      const existing = await Task.findOne({
        $or: [{ _id: taskData._id }, { taskKey: taskData.taskKey }],
      }).select('_id').session(session).lean()
      if (existing) {
        tasks.skipped += 1
        if (String(existing._id) === taskData._id) canonicalTasks.add(taskData._id)
      } else {
        await Task.create([taskData], sessionOptions)
        tasks.inserted += 1
        canonicalTasks.add(taskData._id)
        insertedTasks.add(taskData._id)
      }
    }

    for (const eventData of payload.taskEvents) {
      const isSupplementalCreation = eventData.metadata?.source === 'demo_seed_fixture'
      if (
        !canonicalTasks.has(eventData.task) ||
        (isSupplementalCreation && !insertedTasks.has(eventData.task))
      ) {
        taskEvents.skipped += 1
        continue
      }
      const existing = await TaskEvent.exists({ _id: eventData._id }).session(session)
      if (existing) {
        taskEvents.skipped += 1
      } else {
        await TaskEvent.create([eventData], sessionOptions)
        taskEvents.inserted += 1
      }
    }

    return { tasks, taskEvents }
  })

  return { ...summary, ...taskSummary }
}

async function runCliSeed() {
  try {
    const config = loadEnvConfig(process.env, {
      requireDatabase: true,
      requireJwt: false,
    })

    await connectDatabase(config.mongodbUri)
    const summary = await seedDemoDatabase()

    console.log('[seed] Safe non-destructive seed completed:')
    console.log(
      `  Users:      ${summary.users.inserted} inserted, ${summary.users.skipped} existing skipped`,
    )
    console.log(
      `  Projects:   ${summary.projects.inserted} inserted, ${summary.projects.skipped} existing skipped`,
    )
    console.log(
      `  Tasks:      ${summary.tasks.inserted} inserted, ${summary.tasks.skipped} existing skipped`,
    )
    console.log(
      `  TaskEvents: ${summary.taskEvents.inserted} inserted, ${summary.taskEvents.skipped} existing skipped`,
    )

    await disconnectDatabase()
    process.exit(0)
  } catch (error) {
    console.error(`[seed] Failed: ${error?.message || 'Unknown error'}`)
    await disconnectDatabase().catch(() => {})
    process.exit(1)
  }
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]

if (isDirectExecution) {
  runCliSeed()
}
