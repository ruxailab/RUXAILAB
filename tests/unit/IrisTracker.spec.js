import { flushPromises, mount } from '@vue/test-utils'
import { createStore } from 'vuex'
import IrisTracker from '@/ux/UserTest/components/IrisTracker.vue'

jest.mock('@tensorflow/tfjs-core', () => ({
  setBackend: jest.fn(),
  ready: jest.fn(),
}))
jest.mock('@tensorflow/tfjs-backend-webgl', () => ({}))
jest.mock('@tensorflow-models/face-landmarks-detection', () => ({
  SupportedModels: { MediaPipeFaceMesh: 'face-mesh' },
  createDetector: jest.fn(),
}))

import { createDetector } from '@tensorflow-models/face-landmarks-detection'

const deferred = () => {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('IrisTracker task lifecycle', () => {
  let wrapper
  let streams
  let detector
  let getUserMedia

  beforeEach(() => {
    streams = []
    getUserMedia = jest.fn(() => {
      const stream = {
        getTracks: () => [{ stop: stream.stop }],
        stop: jest.fn(),
      }
      streams.push(stream)
      return Promise.resolve(stream)
    })
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })
    jest
      .spyOn(HTMLMediaElement.prototype, 'readyState', 'get')
      .mockReturnValue(3)
    detector = {
      estimateFaces: jest.fn().mockResolvedValue([
        {
          keypoints: Object.assign([], {
            468: { x: 1, y: 2 },
            473: { x: 3, y: 4 },
          }),
        },
      ]),
      dispose: jest.fn(),
    }
    createDetector.mockResolvedValue(detector)
    wrapper = mount(IrisTracker, {
      props: { testId: 'study', taskIndex: 0, msPerCapture: 60000 },
      global: { plugins: [createStore({})] },
    })
  })

  afterEach(() => {
    wrapper.unmount()
    jest.restoreAllMocks()
  })

  it('resumes capturing for a second consecutive eye-tracking task', async () => {
    await wrapper.setProps({ isRunning: true })
    await flushPromises()
    expect(wrapper.emitted('faceData')).toHaveLength(1)

    await wrapper.setProps({ isRunning: false })
    expect(streams[0].stop).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ taskIndex: 1, isRunning: true })
    await flushPromises()

    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(createDetector).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('faceData')).toHaveLength(2)
  })

  it('does not attribute a late prediction to the next task', async () => {
    const prediction = deferred()
    detector.estimateFaces.mockReturnValueOnce(prediction.promise)
    await wrapper.setProps({ isRunning: true })
    await flushPromises()
    await wrapper.setProps({ isRunning: false })
    await wrapper.setProps({ taskIndex: 1, isRunning: true })
    await flushPromises()
    expect(wrapper.emitted('faceData')).toHaveLength(1)

    prediction.resolve([{ keypoints: [] }])
    await flushPromises()

    expect(wrapper.emitted('faceData')).toHaveLength(1)
  })

  it('releases a camera acquired after tracking has stopped', async () => {
    const camera = deferred()
    getUserMedia.mockReturnValueOnce(camera.promise)
    await wrapper.setProps({ isRunning: true })
    await flushPromises()
    await wrapper.setProps({ isRunning: false })
    const stop = jest.fn()
    camera.resolve({ getTracks: () => [{ stop }] })
    await flushPromises()

    expect(stop).toHaveBeenCalledTimes(1)
    expect(createDetector).not.toHaveBeenCalled()
  })
})
