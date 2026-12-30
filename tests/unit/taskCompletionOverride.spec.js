import {
  buildTaskCompletionOverride,
  resolveTaskEntry,
  wasTaskCompletionOverridden,
} from '@/ux/UserTest/utils/taskCompletionOverride'
import TaskAnswer from '@/ux/UserTest/models/TaskAnswer'
import UserStudyEvaluatorAnswer from '@/ux/UserTest/models/UserStudyEvaluatorAnswer'

describe('taskCompletionOverride helpers', () => {
  it('resolves tasks stored by index or task id', () => {
    expect(resolveTaskEntry({ 0: { completed: true } }, 0).task.completed).toBe(
      true,
    )
    expect(
      resolveTaskEntry({ 'task-a': { completed: false } }, 'task-a').key,
    ).toBe('task-a')
  })

  it('records the participant value on the first admin override', () => {
    expect(
      buildTaskCompletionOverride({
        task: { completed: true, attempted: true },
        completed: false,
        adminId: 'admin-1',
        now: 50,
      }),
    ).toEqual({
      completed: false,
      attempted: true,
      participantCompleted: true,
      completedOverridden: true,
      completedOverriddenAt: 50,
      completedOverriddenBy: 'admin-1',
    })
  })

  it('keeps the original participant value on later overrides', () => {
    expect(
      buildTaskCompletionOverride({
        task: {
          completed: false,
          attempted: true,
          participantCompleted: true,
          completedOverridden: true,
        },
        completed: true,
        adminId: 'admin-2',
        now: 80,
      }).participantCompleted,
    ).toBe(true)
  })

  it('returns null when the stored outcome is already the requested value', () => {
    expect(
      buildTaskCompletionOverride({
        task: { completed: true, attempted: true },
        completed: true,
        adminId: 'admin-1',
      }),
    ).toBeNull()
  })

  it('detects an admin override flag', () => {
    expect(wasTaskCompletionOverridden({ completedOverridden: true })).toBe(
      true,
    )
    expect(wasTaskCompletionOverridden({ completed: true })).toBe(false)
  })
})

describe('TaskAnswer admin completion override', () => {
  it('serializes override fields only after an admin change', () => {
    expect(new TaskAnswer({ completed: true }).toFirestore()).not.toHaveProperty(
      'completedOverridden',
    )

    expect(
      new TaskAnswer({
        completed: false,
        attempted: true,
        participantCompleted: true,
        completedOverridden: true,
        completedOverriddenAt: 10,
        completedOverriddenBy: 'admin-1',
      }).toFirestore(),
    ).toMatchObject({
      completed: false,
      participantCompleted: true,
      completedOverridden: true,
      completedOverriddenAt: 10,
      completedOverriddenBy: 'admin-1',
    })
  })

  it('keeps the admin override when a later participant save arrives', () => {
    const merged = UserStudyEvaluatorAnswer.mergeProgress(
      {
        userDocId: 'u1',
        tasks: {
          0: {
            completed: false,
            attempted: true,
            participantCompleted: true,
            completedOverridden: true,
            completedOverriddenBy: 'admin-1',
          },
        },
      },
      {
        userDocId: 'u1',
        tasks: {
          0: { completed: true, attempted: true },
        },
      },
    )

    expect(merged.tasks[0].completed).toBe(false)
    expect(merged.tasks[0].completedOverridden).toBe(true)
    expect(merged.tasks[0].participantCompleted).toBe(true)
  })
})
