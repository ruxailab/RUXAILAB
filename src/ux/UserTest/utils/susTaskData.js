import { calculateSUSScore } from './susCalculator'
import {
  getTaskAnswerForDefinition,
  getTaskDefinitionsOfType,
} from './taskDefinitions'

export function isCompleteSUSAnswer(susAnswers) {
  if (!Array.isArray(susAnswers) || susAnswers.length !== 10) return false

  // Read every slot: Array#every skips holes in a partially answered form.
  for (let index = 0; index < susAnswers.length; index++) {
    const answer = susAnswers[index]
    if (!Number.isInteger(answer) || answer < 1 || answer > 5) return false
  }

  return true
}

export function getSUSTaskDefinitions(userTasks) {
  return getTaskDefinitionsOfType(userTasks, 'sus')
}

/**
 * The SUS task whose results are shown: the selected one, or the first SUS
 * task when nothing (or a task that no longer exists) is selected.
 */
export function resolveSUSTaskIndex(taskDefinitions, selectedTaskIndex) {
  if (taskDefinitions.some(({ index }) => index === selectedTaskIndex)) {
    return selectedTaskIndex
  }
  return taskDefinitions[0]?.index ?? null
}

/**
 * One row per participant who completed the SUS questionnaire of a single
 * task. Several SUS tasks are never averaged together: each task describes a
 * different part of the product, so its score only makes sense on its own.
 *
 * Studies without a configured SUS task (older data) keep every complete SUS
 * answer, as before.
 */
export function getSUSResponses(answersByUser, taskDefinitions, taskIndex) {
  const answers = Object.values(answersByUser || {})

  if (!taskDefinitions.length) {
    return answers.flatMap((answer) =>
      Object.values(answer?.tasks || {})
        .filter((taskAnswer) => isCompleteSUSAnswer(taskAnswer?.susAnswers))
        .map((taskAnswer) => ({
          ...taskAnswer,
          susScore: calculateSUSScore(taskAnswer.susAnswers),
          name: answer.fullName,
        })),
    )
  }

  const definition = taskDefinitions.find(({ index }) => index === taskIndex)
  if (!definition) return []

  return answers.flatMap((answer) => {
    const taskAnswer = getTaskAnswerForDefinition(answer?.tasks, definition)
    if (!isCompleteSUSAnswer(taskAnswer?.susAnswers)) return []

    return [
      {
        ...taskAnswer,
        susScore: calculateSUSScore(taskAnswer.susAnswers),
        taskIndex: definition.index,
        taskName: definition.task.taskName || null,
        name: answer.fullName,
      },
    ]
  })
}
