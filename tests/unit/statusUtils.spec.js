import {
  getStatusColor,
  getStatusIcon,
  getStatusText,
} from '@/shared/utils/statusUtils'

describe('statusUtils', () => {
  describe('getStatusColor', () => {
    it('handles boolean values', () => {
      expect(getStatusColor(true)).toBe('success')
      expect(getStatusColor(false)).toBe('error')
    })

    it('returns "grey" for null, undefined, or empty values', () => {
      expect(getStatusColor(null)).toBe('grey')
      expect(getStatusColor(undefined)).toBe('grey')
      expect(getStatusColor('')).toBe('grey')
      expect(getStatusColor('   ')).toBe('grey')
    })

    it('returns mapped colors for standard statuses', () => {
      expect(getStatusColor('active')).toBe('success')
      expect(getStatusColor('completed')).toBe('success')
      expect(getStatusColor('failed')).toBe('error')
      expect(getStatusColor('error')).toBe('error')
      expect(getStatusColor('pending')).toBe('warning')
      expect(getStatusColor('draft')).toBe('info')
    })

    it('handles case insensitivity', () => {
      expect(getStatusColor('ACTIVE')).toBe('success')
      expect(getStatusColor('Pending')).toBe('warning')
      expect(getStatusColor('FAILED')).toBe('error')
    })

    it('handles leading and trailing whitespace', () => {
      expect(getStatusColor(' active ')).toBe('success')
      expect(getStatusColor('  pending  ')).toBe('warning')
      expect(getStatusColor(' rejected ')).toBe('error')
    })

    it('normalizes snake_case and space-separated statuses', () => {
      expect(getStatusColor('in_progress')).toBe('warning')
      expect(getStatusColor('in progress')).toBe('warning')
      expect(getStatusColor('not_active')).toBe('warning')
      expect(getStatusColor('not active')).toBe('warning')
    })

    it('supports extended study and task statuses', () => {
      expect(getStatusColor('cancelled')).toBe('error')
      expect(getStatusColor('canceled')).toBe('error')
      expect(getStatusColor('processing')).toBe('warning')
      expect(getStatusColor('queued')).toBe('warning')
      expect(getStatusColor('open')).toBe('success')
      expect(getStatusColor('ended')).toBe('info')
    })

    it('returns "grey" for unknown status values', () => {
      expect(getStatusColor('unknown_status')).toBe('grey')
      expect(getStatusColor('custom')).toBe('grey')
    })
  })

  describe('getStatusIcon', () => {
    it('handles boolean values', () => {
      expect(getStatusIcon(true)).toBe('mdi-check-circle')
      expect(getStatusIcon(false)).toBe('mdi-close-circle')
    })

    it('returns "mdi-help-circle" for null, undefined, or empty values', () => {
      expect(getStatusIcon(null)).toBe('mdi-help-circle')
      expect(getStatusIcon(undefined)).toBe('mdi-help-circle')
      expect(getStatusIcon('')).toBe('mdi-help-circle')
      expect(getStatusIcon('   ')).toBe('mdi-help-circle')
    })

    it('returns mapped icons for standard statuses', () => {
      expect(getStatusIcon('active')).toBe('mdi-play-circle')
      expect(getStatusIcon('completed')).toBe('mdi-check-circle')
      expect(getStatusIcon('failed')).toBe('mdi-close-circle')
      expect(getStatusIcon('error')).toBe('mdi-alert-circle')
      expect(getStatusIcon('pending')).toBe('mdi-clock-outline')
      expect(getStatusIcon('in-progress')).toBe('mdi-progress-clock')
    })

    it('handles case insensitivity and whitespace', () => {
      expect(getStatusIcon(' ACTIVE ')).toBe('mdi-play-circle')
      expect(getStatusIcon(' PENDING ')).toBe('mdi-clock-outline')
    })

    it('normalizes snake_case and space-separated statuses', () => {
      expect(getStatusIcon('in_progress')).toBe('mdi-progress-clock')
      expect(getStatusIcon('in progress')).toBe('mdi-progress-clock')
      expect(getStatusIcon('not_active')).toBe('mdi-pause-circle')
    })

    it('supports extended study and task statuses', () => {
      expect(getStatusIcon('cancelled')).toBe('mdi-close-circle')
      expect(getStatusIcon('processing')).toBe('mdi-progress-clock')
      expect(getStatusIcon('queued')).toBe('mdi-clock-outline')
      expect(getStatusIcon('open')).toBe('mdi-play-circle')
    })

    it('returns "mdi-help-circle" for unknown statuses', () => {
      expect(getStatusIcon('unknown_status')).toBe('mdi-help-circle')
    })
  })

  describe('getStatusText', () => {
    it('handles boolean values', () => {
      expect(getStatusText(true)).toBe('Accepted')
      expect(getStatusText(false)).toBe('Pending')
    })

    it('returns "Pending" fallback for null, undefined, and empty string', () => {
      expect(getStatusText(null)).toBe('Pending')
      expect(getStatusText(undefined)).toBe('Pending')
      expect(getStatusText('')).toBe('Pending')
      expect(getStatusText('   ')).toBe('Pending')
    })

    it('returns human-readable text for standard statuses', () => {
      expect(getStatusText('active')).toBe('Active')
      expect(getStatusText('completed')).toBe('Completed')
      expect(getStatusText('pending')).toBe('Pending')
      expect(getStatusText('draft')).toBe('Draft')
      expect(getStatusText('in-progress')).toBe('In Progress')
    })

    it('handles case insensitivity and whitespace', () => {
      expect(getStatusText(' active ')).toBe('Active')
      expect(getStatusText('PENDING')).toBe('Pending')
      expect(getStatusText('  completed  ')).toBe('Completed')
    })

    it('normalizes snake_case and space-separated statuses', () => {
      expect(getStatusText('in_progress')).toBe('In Progress')
      expect(getStatusText('in progress')).toBe('In Progress')
      expect(getStatusText('not_active')).toBe('Not Active')
      expect(getStatusText('not active')).toBe('Not Active')
    })

    it('supports extended study and task statuses', () => {
      expect(getStatusText('cancelled')).toBe('Cancelled')
      expect(getStatusText('canceled')).toBe('Canceled')
      expect(getStatusText('processing')).toBe('Processing')
      expect(getStatusText('queued')).toBe('Queued')
      expect(getStatusText('open')).toBe('Open')
      expect(getStatusText('ended')).toBe('Ended')
    })

    it('returns trimmed string for unknown custom statuses', () => {
      expect(getStatusText('custom_state')).toBe('custom_state')
      expect(getStatusText('  custom_state  ')).toBe('custom_state')
    })
  })
})
