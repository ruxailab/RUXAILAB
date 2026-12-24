<template>
  <video ref="videoRef" autoplay playsinline style="display: none" />
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount, toRaw } from 'vue'
import { useStore } from 'vuex'

let tf
let faceLandmarksDetection

const loadDependencies = async (store) => {
  try {
    ;[tf, faceLandmarksDetection] = await Promise.all([
      import('@tensorflow/tfjs-core'),
      import('@tensorflow-models/face-landmarks-detection'),
      import('@tensorflow/tfjs-backend-webgl'),
    ])

    return true
  } catch (error) {
    console.error('Failed to load TensorFlow dependencies:', error)
    store.commit('SET_TOAST', {
      type: 'error',
      message: 'Failed to load AI components. Eye tracking will be disabled.',
    })

    return false
  }
}

const props = defineProps({
  msPerCapture: { type: Number, default: 100 },
  isRunning: { type: Boolean, default: false },
  testId: { type: String, required: true },
  taskIndex: { type: Number, required: true },
})

const emit = defineEmits(['faceData', 'screenRecording'])

const store = useStore()
const videoRef = ref(null)
const mediaStream = ref(null)
const model = ref(null)
let trackingLoop = null
let trackingRun = 0

watch(
  () => props.isRunning,
  (val) => {
    if (val) {
      void startIrisTracking(++trackingRun)
    } else {
      trackingRun++
      stopTracking()
      stopWebcam()
    }
  },
)

onMounted(() => {
  if (props.isRunning) void startIrisTracking(++trackingRun)
})

onBeforeUnmount(() => {
  trackingRun++
  stopTracking()
  stopWebcam()
})

const startIrisTracking = async (run) => {
  const isCurrentRun = () => run === trackingRun && props.isRunning
  try {
    const loaded = await loadDependencies(store)
    if (!loaded || !isCurrentRun()) return

    await tf.setBackend('webgl')
    await tf.ready()
    if (!isCurrentRun()) return

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480 },
      audio: false,
    })
    if (!isCurrentRun()) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    mediaStream.value = stream
    if (videoRef.value) videoRef.value.srcObject = stream

    const ready = await new Promise((resolve) => {
      const check = () => {
        if (!isCurrentRun()) resolve(false)
        else if (videoRef.value?.readyState >= 3) resolve(true)
        else requestAnimationFrame(check)
      }
      check()
    })
    if (!ready) return

    if (!model.value) {
      const detector = await faceLandmarksDetection.createDetector(
        faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh,
        {
          runtime: 'mediapipe',
          solutionPath: 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh',
          refineLandmarks: true,
          maxFaces: 1,
        },
      )
      if (!isCurrentRun()) {
        detector.dispose()
        return
      }
      model.value = detector
    }

    startTracking(run)
  } catch (error) {
    if (!isCurrentRun()) return
    stopWebcam()
    console.error('Failed to start eye tracking:', error)
    store.commit('SET_TOAST', {
      type: 'error',
      message: 'Failed to start eye tracking.',
    })
  }
}

const startTracking = async (run) => {
  if (!model.value) return
  const isCurrentRun = () => run === trackingRun && props.isRunning
  const loop = async () => {
    if (!isCurrentRun()) return
    try {
      await tf.ready()
      if (!isCurrentRun()) return
      const rawModel = toRaw(model.value)
      const predictions = await rawModel.estimateFaces(videoRef.value, {
        flipHorizontal: false,
      })
      if (!isCurrentRun()) return
      if (predictions.length > 0) {
        const keypoints = predictions[0].keypoints
        emit('faceData', {
          timestamp: Date.now(),
          left_iris_x: keypoints[468]?.x,
          left_iris_y: keypoints[468]?.y,
          right_iris_x: keypoints[473]?.x,
          right_iris_y: keypoints[473]?.y,
        })
      }
    } catch (err) {
      console.error('Erro durante rastreamento:', err)
    }
    if (isCurrentRun()) trackingLoop = setTimeout(loop, props.msPerCapture)
  }
  loop()
}

const stopTracking = () => {
  if (trackingLoop) {
    clearTimeout(trackingLoop)
    trackingLoop = null
  }
}

const stopWebcam = () => {
  if (mediaStream.value) {
    mediaStream.value.getTracks().forEach((t) => t.stop())
    mediaStream.value = null
  }
}
</script>
