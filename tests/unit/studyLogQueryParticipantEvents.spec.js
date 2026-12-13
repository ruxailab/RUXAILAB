import { getParticipantEvents } from '@/shared/services/studyLogQuery'
import { getDocs } from 'firebase/firestore'

// Minimal Firestore stand-in: one participant's log, newest first, served in
// pages through startAfter/limit like the real query.
let mockStoredEvents = []

jest.mock('firebase/firestore', () => ({
  collection: () => 'logs',
  documentId: () => '__name__',
  endAt: () => null,
  getCountFromServer: () => null,
  where: () => null,
  orderBy: () => null,
  limit: (count) => ({ type: 'limit', count }),
  startAfter: (cursor) => ({ type: 'startAfter', cursor }),
  startAt: () => null,
  query: (collectionRef, ...constraints) => constraints,
  getDocs: jest.fn(),
}))

beforeEach(() => {
  mockStoredEvents = []
  getDocs.mockImplementation(async (constraints) => {
    const after = constraints.find((item) => item?.type === 'startAfter')
    const { count } = constraints.find((item) => item?.type === 'limit')
    const start = after ? mockStoredEvents.indexOf(after.cursor) + 1 : 0
    return { docs: mockStoredEvents.slice(start, start + count) }
  })
})

const logDocument = (id, eventType, occurredAt) => ({
  id,
  data: () => ({ participantLabel: 'P-001', eventType, occurredAt }),
})

describe('getParticipantEvents', () => {
  it('keeps the oldest verified events when the client budget is used up', async () => {
    // A Study Session may hold 1,000 client-observed events. Verified events
    // such as CONSENT_ACCEPTED do not count against that budget, so the
    // session below has 1,001 events and consent is the oldest one.
    const clientEvents = Array.from({ length: 1000 }, (_, index) =>
      logDocument(`client-${index}`, 'TASK_STARTED', 2000 - index),
    )
    mockStoredEvents = [
      ...clientEvents,
      logDocument('consent', 'CONSENT_ACCEPTED', 1),
    ]

    const events = await getParticipantEvents({
      db: {},
      studyId: 'study',
      participantLabel: 'P-001',
    })

    expect(events.length).toBe(1001)
    expect(events.map(({ rowKey }) => rowKey)).toEqual(
      mockStoredEvents.map(({ id }) => id),
    )
    expect(events.at(-1)).toMatchObject({
      rowKey: 'consent',
      eventType: 'CONSENT_ACCEPTED',
    })
  })

  it('loads a short history in one page', async () => {
    mockStoredEvents = [
      logDocument('submitted', 'STUDY_SUBMITTED', 3),
      logDocument('consent', 'CONSENT_ACCEPTED', 1),
    ]

    const events = await getParticipantEvents({
      db: {},
      studyId: 'study',
      participantLabel: 'P-001',
    })

    expect(events.map(({ rowKey }) => rowKey)).toEqual(['submitted', 'consent'])
    expect(getDocs).toHaveBeenCalledTimes(1)
  })

  it.each([0, 200, 201, 400, 1000, 1200, 1201])(
    'loads all %i events without skipping or duplicating page boundaries',
    async (count) => {
      mockStoredEvents = Array.from({ length: count }, (_, index) =>
        logDocument(`event-${index}`, 'TASK_STARTED', count - index),
      )

      const events = await getParticipantEvents({
        db: {},
        studyId: 'study',
        participantLabel: 'P-001',
      })

      expect(events.map(({ rowKey }) => rowKey)).toEqual(
        mockStoredEvents.map(({ id }) => id),
      )
      expect(getDocs).toHaveBeenCalledTimes(Math.max(1, Math.ceil(count / 200)))
    },
  )

  it('propagates a query failure after 1,000 events instead of returning partial history', async () => {
    mockStoredEvents = Array.from({ length: 1001 }, (_, index) =>
      logDocument(`event-${index}`, 'TASK_STARTED', 1001 - index),
    )
    const error = new Error('permission-denied')
    for (let start = 0; start < 1000; start += 200) {
      getDocs.mockResolvedValueOnce({
        docs: mockStoredEvents.slice(start, start + 201),
      })
    }
    getDocs.mockRejectedValueOnce(error)

    await expect(
      getParticipantEvents({
        db: {},
        studyId: 'study',
        participantLabel: 'P-001',
      }),
    ).rejects.toBe(error)
    expect(getDocs).toHaveBeenCalledTimes(6)
  })
})
