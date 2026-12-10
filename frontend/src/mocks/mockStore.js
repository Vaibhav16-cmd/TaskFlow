import {
  MOCK_PROJECTS,
  MOCK_TASKS,
  MOCK_TASK_EVENTS,
  MOCK_USERS,
} from './mockData.js'

/**
 * Shared stateful mock datastore for Day 1 demo mode.
 *
 * - Persists mutations across browser refreshes under a versioned localStorage key.
 * - Falls back cleanly to in-memory storage when executed in Node.js regression tests.
 * - Exposes `transact(mutator)` so multi-collection operations (such as removing a
 *   project member, unassigning their project tasks, and appending immutable
 *   unassignment events) succeed or roll back atomically.
 */

export const MOCK_STORAGE_VERSION = 1
export const MOCK_STORAGE_KEY = `taskflow_mock_db_v${MOCK_STORAGE_VERSION}`

let memoryFallbackRaw = null
let objectIdCounter = Math.floor(Math.random() * 0xffffff)

function getStorageAdapter() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.localStorage &&
    typeof globalThis.localStorage.getItem === 'function'
  ) {
    return globalThis.localStorage
  }

  return {
    getItem(key) {
      return key === MOCK_STORAGE_KEY ? memoryFallbackRaw : null
    },
    setItem(key, value) {
      if (key === MOCK_STORAGE_KEY) {
        memoryFallbackRaw = String(value)
      }
    },
    removeItem(key) {
      if (key === MOCK_STORAGE_KEY) {
        memoryFallbackRaw = null
      }
    },
  }
}

function buildSeedState() {
  return structuredClone({
    version: MOCK_STORAGE_VERSION,
    users: MOCK_USERS,
    projects: MOCK_PROJECTS,
    tasks: MOCK_TASKS,
    taskEvents: MOCK_TASK_EVENTS,
  })
}

function isValidStoreShape(parsed) {
  return (
    Boolean(parsed) &&
    parsed.version === MOCK_STORAGE_VERSION &&
    Array.isArray(parsed.users) &&
    Array.isArray(parsed.projects) &&
    Array.isArray(parsed.tasks) &&
    Array.isArray(parsed.taskEvents)
  )
}

function readOrInitializeStore() {
  const storage = getStorageAdapter()
  const raw = storage.getItem(MOCK_STORAGE_KEY)

  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (isValidStoreShape(parsed)) {
        return parsed
      }
    } catch {
      // Corrupted demo payload; re-initialize from seed fixtures below.
    }
  }

  const seeded = buildSeedState()
  storage.setItem(MOCK_STORAGE_KEY, JSON.stringify(seeded))
  return seeded
}

function writeStore(nextState) {
  const storage = getStorageAdapter()
  const payload = {
    version: MOCK_STORAGE_VERSION,
    users: nextState.users,
    projects: nextState.projects,
    tasks: nextState.tasks,
    taskEvents: nextState.taskEvents,
  }
  storage.setItem(MOCK_STORAGE_KEY, JSON.stringify(payload))
  return payload
}

/**
 * Generates a valid 24-character lowercase hex MongoDB ObjectId string.
 */
export function generateMockObjectId() {
  const timestampHex = Math.floor(Date.now() / 1000)
    .toString(16)
    .padStart(8, '0')
    .slice(0, 8)
  const machinePidHex = '6757a1b2c3'
  objectIdCounter = (objectIdCounter + 1) & 0xffffff
  const counterHex = objectIdCounter.toString(16).padStart(6, '0')
  return `${timestampHex}${machinePidHex}${counterHex}`
}

export const mockStore = {
  /**
   * Returns a cloned snapshot of the current mock database so callers cannot
   * accidentally mutate store state outside `transact()`.
   */
  getState() {
    return structuredClone(readOrInitializeStore())
  },

  /**
   * Executes `mutator(draft)` against a deep-cloned draft of the store.
   * If `mutator` completes without throwing, commits the new state atomically
   * to storage and returns `mutator`'s return value.
   */
  transact(mutator) {
    const draft = structuredClone(readOrInitializeStore())
    const result = mutator(draft)
    writeStore(draft)
    return result
  },

  /**
   * Captures a raw serialized snapshot (useful for isolated regression tests).
   */
  snapshot() {
    return JSON.stringify(readOrInitializeStore())
  },

  /**
   * Restores a previously captured serialized snapshot.
   */
  restoreSnapshot(rawSnapshot) {
    if (!rawSnapshot) {
      return this.resetToSeed()
    }
    const parsed = JSON.parse(rawSnapshot)
    if (!isValidStoreShape(parsed)) {
      throw new Error('Invalid mock store snapshot.')
    }
    return structuredClone(writeStore(parsed))
  },

  /**
   * Resets storage back to the canonical initial fixtures.
   */
  resetToSeed() {
    const seeded = buildSeedState()
    writeStore(seeded)
    return structuredClone(seeded)
  },
}
