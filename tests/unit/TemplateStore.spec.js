jest.mock('@/features/templates/controllers/TemplateController.js', () => {
  const methods = {
    createTemplate: jest.fn(),
    updateTemplate: jest.fn(),
    deleteTemplate: jest.fn(),
    getTemplateById: jest.fn(),
  }
  const Controller = jest.fn().mockImplementation(() => methods)
  Controller.methods = methods
  return Controller
})

import TemplateModule from '@/features/templates/store/Template.js'
import TemplateController from '@/features/templates/controllers/TemplateController.js'

const mockController = TemplateController.methods

describe('Template Store Module', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('rejects when creating a template fails', async () => {
    const error = new Error('permission-denied')
    mockController.createTemplate.mockRejectedValue(error)
    const commit = jest.fn()

    await expect(
      TemplateModule.actions.createTemplate({ commit }, { header: {} }),
    ).rejects.toBe(error)

    expect(commit).toHaveBeenCalledWith('setError', {
      errorCode: 'Error',
      message: 'createTemplate failed',
    })
    expect(commit).toHaveBeenLastCalledWith('setLoading', false)
  })

  it('rejects when updating a template fails', async () => {
    const error = new Error('permission-denied')
    mockController.updateTemplate.mockRejectedValue(error)
    const commit = jest.fn()

    await expect(
      TemplateModule.actions.updateTemplate(
        { commit },
        { id: 'template-1', data: { 'header.templateVersion': '1.0.1' } },
      ),
    ).rejects.toBe(error)

    expect(mockController.getTemplateById).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalledWith(
      'SET_CURRENT_TEMPLATE',
      expect.anything(),
    )
    expect(commit).toHaveBeenLastCalledWith('setLoading', false)
  })

  it('rejects when deleting a template fails', async () => {
    const error = new Error('permission-denied')
    mockController.deleteTemplate.mockRejectedValue(error)
    const commit = jest.fn()

    await expect(
      TemplateModule.actions.deleteTemplate({ commit }, 'template-1'),
    ).rejects.toBe(error)

    expect(commit).toHaveBeenLastCalledWith('setLoading', false)
  })

  it('returns the updated template when the update succeeds', async () => {
    const template = { id: 'template-1', header: { templateVersion: '1.0.1' } }
    mockController.updateTemplate.mockResolvedValue()
    mockController.getTemplateById.mockResolvedValue(template)
    const commit = jest.fn()

    await expect(
      TemplateModule.actions.updateTemplate(
        { commit },
        { id: 'template-1', data: { 'header.templateVersion': '1.0.1' } },
      ),
    ).resolves.toBe(template)

    expect(commit).toHaveBeenCalledWith('SET_CURRENT_TEMPLATE', template)
  })
})
