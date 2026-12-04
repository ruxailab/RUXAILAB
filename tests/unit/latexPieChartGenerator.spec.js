import { generatePieChartLatex } from '@/ux/UserTest/utils/latexPieChartGenerator'

describe('generatePieChartLatex', () => {
  it('escapes special characters in legend labels without changing their text', () => {
    const labels = ['Plan A', 'x^2', 'A~B', 'Path A\\B']
    const { content } = generatePieChartLatex(
      'Study choices',
      labels,
      Object.fromEntries(labels.map((label) => [label, 1])),
    )

    expect(content).toContain('Plan A (1)')
    expect(content).toContain('x\\textasciicircum{}2 (1)')
    expect(content).toContain('A\\textasciitilde{}B (1)')
    expect(content).toContain('Path A\\textbackslash{}B (1)')
    expect(content).not.toContain('textasciicircum2')
    expect(content).not.toContain('textasciitildeB')
  })
})
