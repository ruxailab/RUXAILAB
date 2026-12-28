/**
 * Resolve a task entry whether the session stored tasks as an array, a
 * numeric-key map, or a taskId map.
 *
 * @param {object|Array|null|undefined} tasks
 * @param {string|number} taskId
 * @returns {{ key: string, task: object|null }}
 */
export function resolveTaskEntry(tasks, taskId) {
  if (!tasks || taskId == null) {
    return { key: String(taskId ?? ''), task: null }
  }

  if (tasks[taskId] != null) {
    return { key: String(taskId), task: tasks[taskId] }
  }

  const asString = String(taskId)
  if (tasks[asString] != null) {
    return { key: asString, task: tasks[asString] }
  }

  const numeric = Number(taskId)
  if (Number.isInteger(numeric) && tasks[numeric] != null) {
    return { key: String(numeric), task: tasks[numeric] }
  }

  return { key: asString, task: null }
}

/**
 * @param {object|null|undefined} task
 * @returns {boolean}
 */
export function wasTaskCompletionOverridden(task) {
  return task?.completedOverridden === true
}

/**
 * Build the Firestore fields for an admin completion override.
 * Returns null when the requested value is already the stored outcome.
 *
 * @param {object} params
 * @param {object|null|undefined} params.task
 * @param {boolean} params.completed
 * @param {string|null|undefined} params.adminId
 * @param {number} [params.now]
 * @returns {object|null}
 */
export function buildTaskCompletionOverride({
  task,
  completed,
  adminId,
  now = Date.now(),
} = {}) {
  const nextCompleted = completed === true
  const currentCompleted = task?.completed === true
  const alreadyAttempted = task?.attempted === true || currentCompleted

  if (alreadyAttempted && currentCompleted === nextCompleted) {
    return null
  }

  const participantCompleted =
    task?.completedOverridden === true && task.participantCompleted != null
      ? task.participantCompleted === true
      : currentCompleted

  return {
    completed: nextCompleted,
    attempted: true,
    participantCompleted,
    completedOverridden: true,
    completedOverriddenAt: now,
    completedOverriddenBy: adminId || null,
  }
}
