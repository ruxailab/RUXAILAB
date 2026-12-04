/**
 * Lists the study tasks of one answer type (for example 'sus' or 'nasa-tlx'),
 * keeping each task's position in the study so answers can be matched to it.
 */
export function getTaskDefinitionsOfType(userTasks, taskType) {
  const tasks = Array.isArray(userTasks)
    ? userTasks.map((task, index) => [String(index), task])
    : Object.entries(userTasks || {})

  return tasks
    .map(([key, task], index) => ({
      task,
      index,
      id: String(task?.taskId ?? task?.id ?? key),
    }))
    .filter(({ task }) => task?.taskType === taskType)
}

/**
 * Finds a participant's answer to one study task. Answers saved with a taskId
 * are matched by it; older answers without one are matched by position.
 */
export function getTaskAnswerForDefinition(tasks, taskDefinition) {
  if (!tasks || typeof tasks !== 'object') return null

  const entries = Array.isArray(tasks)
    ? tasks.map((taskAnswer, index) => [String(index), taskAnswer])
    : Object.entries(tasks)

  const matchingId = entries.find(
    ([, taskAnswer]) =>
      taskAnswer?.taskId != null &&
      String(taskAnswer.taskId) === taskDefinition.id,
  )
  if (matchingId) return matchingId[1]

  const legacyEntry = entries.find(
    ([key, taskAnswer]) =>
      taskAnswer?.taskId == null &&
      (key === String(taskDefinition.index) || key === taskDefinition.id),
  )
  return legacyEntry?.[1] ?? null
}
