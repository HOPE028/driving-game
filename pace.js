import { paceReference } from './pace-reference.js'

// Solo splits are measured on the simulation clock. The saved ghost supplies
// the comparison at the same point on the road, even if its mesh is hidden.
export class Pace {
  constructor(track, best, ghost, sampleSeconds) {
    this.track = track
    this.sampleSeconds = sampleSeconds
    this.gates = [track.length / 3, 2 * track.length / 3, track.length]
    this.current = []
    this.history = []
    this.optimal = []
    this.split = null
    this.previousReference = null
    this.setBest(best, ghost)
  }

  setBest(best, ghost) {
    this.best = best
    this.reference = paceReference(this.track, ghost, best, this.sampleSeconds)
  }

  gap(distance, elapsed) {
    // Centimetre rounding is most apparent just as a standing start moves.
    return this.reference && distance >= 5 ? elapsed - this.reference(distance) : null
  }

  advance(distance, ds, elapsed, step) {
    // Only the first forward crossing counts, including after a brief rollback.
    const gate = this.gates[this.current.length]
    if (this.current.length < 2 && ds > 0 && distance >= gate)
      this.record(elapsed - (distance - gate) / ds * step)
  }

  record(seconds) {
    const i = this.current.length
    // Difference the displayed timestamps so the sectors sum to the lap
    // exactly, including the existing whole-tick finish convention.
    const ms = Math.floor(seconds * 1000) - this.current.reduce((a, b) => a + b, 0)
    const ref = this.reference
    const delta = ref ? ms / 1000 - (ref(this.gates[i]) - ref(this.gates[i-1] ?? 0)) : null
    this.current.push(ms)
    this.split = { sector: i + 1, ms, delta, until: (i === 2 ? 0 : seconds) + 4 }
  }

  finish(lap, seconds, best, ghost) {
    // Compare S3 to the outgoing best before switching to a new reference.
    const sectors = seconds === null ? null : this.current
    // Keep the outgoing reference beside the last replay. Practice only
    // projects the new lap into section times if the driver opens the menu.
    this.previousReference = sectors ? this.reference : null
    if (sectors) {
      this.record(seconds)
      sectors.forEach((ms, i) => {
        this.optimal[i] = Math.min(this.optimal[i] ?? Infinity, ms)
      })
      if (best !== this.best) this.setBest(best, ghost)
    } else {
      this.split = null
    }
    this.history.unshift({ lap, sectors })
    if (this.history.length > 5) this.history.pop()
    this.current = []
  }
}
