// Web Audio continues an exponential ramp until the target changes. Avoid
// posting duplicate automation to the render thread on every video frame.
// Weak keys let a retired source take its playback-rate state with it.
const targets = new WeakMap()
export function track(param, value, time, tau = .035) {
  const previous = targets.get(param)
  if (previous) {
    if (tau === previous.tau && Math.abs(value - previous.value) <= Math.abs(value) * .0001) return
    previous.value = value
    previous.tau = tau
  } else {
    targets.set(param, { value, tau })
  }
  param.setTargetAtTime(value, time, tau)
}

// For one-shot sources connected directly to shared gain or panner nodes.
export function disconnectSource(event) {
  const source = event.currentTarget
  source.onended = null
  source.disconnect()
}

// Gear changes, impacts, afterfire and crossfades own a short output chain.
export function releaseOnEnd(source, gain, filter) {
  source.onended = event => {
    disconnectSource(event)
    filter?.disconnect()
    gain.disconnect()
  }
}
