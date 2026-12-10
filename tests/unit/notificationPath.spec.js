import { getNotificationPath } from '@/features/notifications/utils/notificationUtils'

const origin = 'https://ruxailab.example'

describe('getNotificationPath', () => {
  it.each([
    ['/userTest/manager/study-1', '/userTest/manager/study-1'],
    ['/focusGroup/session/s-1?session=a#top', '/focusGroup/session/s-1?session=a#top'],
    ['admin', '/admin'],
    [`${origin}/testview/study-1/session-1`, '/testview/study-1/session-1'],
  ])('keeps the in-app link %s', (redirectsTo, expected) => {
    expect(getNotificationPath(redirectsTo, origin)).toBe(expected)
  })

  it.each([
    'https://attacker.example/login',
    'http://ruxailab.example/admin',
    '//attacker.example/login',
    '/\\attacker.example/login',
    'javascript:alert(1)',
    '',
    '   ',
    null,
    undefined,
    42,
  ])('rejects %p', (redirectsTo) => {
    expect(getNotificationPath(redirectsTo, origin)).toBeNull()
  })
})
