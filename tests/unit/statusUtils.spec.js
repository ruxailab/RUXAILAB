import {
  getStatusColor,
  getStatusIcon,
  getStatusText,
} from '@/shared/utils/statusUtils'

describe('status presentation', () => {
  it.each([
    [null, 'grey', 'mdi-help-circle', 'Pending'],
    [undefined, 'grey', 'mdi-help-circle', 'Pending'],
    ['', 'grey', 'mdi-help-circle', 'Pending'],
    ['  ', 'grey', 'mdi-help-circle', 'Pending'],
    [' Active ', 'success', 'mdi-play-circle', 'Active'],
    ['IN_PROGRESS', 'warning', 'mdi-progress-clock', 'In Progress'],
    [' in-progress ', 'warning', 'mdi-progress-clock', 'In Progress'],
    ['not_active', 'warning', 'mdi-pause-circle', 'Not Active'],
    ['cancelled', 'error', 'mdi-cancel', 'Cancelled'],
    ['processing', 'warning', 'mdi-progress-clock', 'Processing'],
    ['queued', 'info', 'mdi-clock-outline', 'Queued'],
    ['open', 'info', 'mdi-progress-clock', 'Open'],
    [true, 'success', 'mdi-check-circle', 'Accepted'],
    [false, 'error', 'mdi-close-circle', 'Pending'],
    ['Custom State', 'grey', 'mdi-help-circle', 'Custom State'],
    ['constructor', 'grey', 'mdi-help-circle', 'constructor'],
  ])('formats %p', (input, color, icon, text) => {
    expect(getStatusColor(input)).toBe(color)
    expect(getStatusIcon(input)).toBe(icon)
    expect(getStatusText(input)).toBe(text)
  })
})
