import {
  getSUSResponses,
  getSUSTaskDefinitions,
  resolveSUSTaskIndex,
} from '@/ux/UserTest/utils/susTaskData'

// SUS 100: every positive item 5, every negative item 1.
const BEST = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1]
// SUS 0: every positive item 1, every negative item 5.
const WORST = [1, 5, 1, 5, 1, 5, 1, 5, 1, 5]
// SUS 50: every item 3.
const NEUTRAL = Array(10).fill(3)

describe('SUS results per task', () => {
  const userTasks = [
    { id: 'search', taskName: 'Search', taskType: 'sus' },
    { id: 'notes', taskName: 'Notes', taskType: 'text-area' },
    { id: 'checkout', taskName: 'Checkout', taskType: 'sus' },
  ]
  const answers = {
    user1: {
      fullName: 'User 1',
      tasks: {
        0: { taskId: 'search', susAnswers: BEST },
        1: { taskId: 'notes', taskAnswer: 'fine' },
        2: { taskId: 'checkout', susAnswers: WORST },
      },
    },
    user2: {
      fullName: 'User 2',
      tasks: {
        0: { taskId: 'search', susAnswers: NEUTRAL },
        2: { taskId: 'checkout', susAnswers: [5, 1] },
      },
    },
  }

  it('lists only the tasks that contain a SUS questionnaire', () => {
    expect(getSUSTaskDefinitions(userTasks)).toEqual([
      { task: userTasks[0], index: 0, id: 'search' },
      { task: userTasks[2], index: 2, id: 'checkout' },
    ])
  })

  it('scores one task at a time instead of averaging the tasks together', () => {
    const definitions = getSUSTaskDefinitions(userTasks)

    const search = getSUSResponses(answers, definitions, 0)
    expect(search.map(({ name, susScore }) => [name, susScore])).toEqual([
      ['User 1', 100],
      ['User 2', 50],
    ])
    expect(search.every(({ taskName }) => taskName === 'Search')).toBe(true)

    const checkout = getSUSResponses(answers, definitions, 2)
    expect(checkout.map(({ name, susScore }) => [name, susScore])).toEqual([
      ['User 1', 0],
    ])
  })

  it('skips incomplete questionnaires', () => {
    const definitions = getSUSTaskDefinitions(userTasks)

    expect(
      getSUSResponses(answers, definitions, 2).some(
        ({ name }) => name === 'User 2',
      ),
    ).toBe(false)
  })

  it('matches older answers saved without a taskId by task position', () => {
    const definitions = getSUSTaskDefinitions(userTasks)
    const legacyAnswers = {
      user: { fullName: 'Legacy', tasks: { 2: { susAnswers: BEST } } },
    }

    expect(getSUSResponses(legacyAnswers, definitions, 2)).toMatchObject([
      { name: 'Legacy', susScore: 100, taskIndex: 2 },
    ])
  })

  it('keeps every SUS answer for studies without a configured SUS task', () => {
    const rows = getSUSResponses(answers, [], null)

    expect(rows.map(({ susScore }) => susScore)).toEqual([100, 0, 50])
  })

  it('shows the first SUS task until another existing task is selected', () => {
    const definitions = getSUSTaskDefinitions(userTasks)

    expect(resolveSUSTaskIndex(definitions, null)).toBe(0)
    expect(resolveSUSTaskIndex(definitions, 2)).toBe(2)
    expect(resolveSUSTaskIndex(definitions, 1)).toBe(0)
    expect(resolveSUSTaskIndex([], 2)).toBeNull()
  })
})

describe('SUS response completeness', () => {
  const complete = Array(10).fill(3)
  const sparse = complete.slice()
  delete sparse[4]

  it.each([
    ['unanswered slots', [null, null, null, null, null, null, null, null, null, 4]],
    ['sparse slots', sparse],
    ['an out-of-range answer', [...complete.slice(0, 9), 6]],
    ['a fractional answer', [...complete.slice(0, 9), 3.5]],
  ])(
    'excludes a questionnaire with %s from current and legacy studies',
    (_label, invalid) => {
      const definitions = getSUSTaskDefinitions([{ taskType: 'sus' }])
      const answers = {
        partial: { tasks: { 0: { susAnswers: invalid } } },
        complete: { tasks: { 0: { susAnswers: complete } } },
      }

      expect(
        getSUSResponses(answers, definitions, 0).map((row) => row.susScore),
      ).toEqual([50])
      expect(getSUSResponses(answers, [], null).map((row) => row.susScore)).toEqual([
        50,
      ])
    },
  )
})
