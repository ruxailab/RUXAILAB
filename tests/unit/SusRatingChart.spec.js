import { mount } from '@vue/test-utils'
import SusRatingChart from '@/ux/UserTest/SusRatingChart.vue'

it('counts a 67.5 score in the OK bucket', () => {
  const wrapper = mount(SusRatingChart, {
    props: { scores: [50, 67.5, 75, 100] },
  })

  const counts = wrapper
    .findAll('.distribution-row')
    .map((row) => row.find('.progress-text').text())

  expect(counts).toEqual(['1', '1', '1', '1'])
})

it('counts an 82.5 score in the Excellent bucket, not Good', () => {
  const wrapper = mount(SusRatingChart, {
    props: { scores: [82.5] },
  })

  const buckets = wrapper.findAll('.distribution-row').map((row) => ({
    rating: row.find('.rating-label').text(),
    count: row.find('.progress-text').exists()
      ? row.find('.progress-text').text()
      : '0',
  }))

  expect(buckets).toEqual([
    { rating: 'Poor', count: '0' },
    { rating: 'OK', count: '0' },
    { rating: 'Good', count: '0' },
    { rating: 'Excellent', count: '1' },
  ])
})
