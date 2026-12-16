// Estimate when the saved ghost first reached each distance. Positions
// are in centimetres and the last sample may cover less than a full interval.
export function paceReference(track, frames, bestSeconds, sampleSeconds) {
  const length = track?.length
  if (!Number.isFinite(length) || length <= 0 || typeof track.locate !== 'function' ||
      !Number.isFinite(bestSeconds) || bestSeconds <= 0 ||
      !Number.isFinite(sampleSeconds) || sampleSeconds <= 0) return null
  const last = Math.ceil(bestSeconds / sampleSeconds - 1e-9)
  if (!Array.isArray(frames) || last < 1 || frames.length !== (last + 1) * 3) return null

  const position = new Float64Array(last + 1)
  const furthest = new Float64Array(last + 1)
  let hint, previous = 0
  for (let i = 0; i <= last; i++) {
    const j = 3 * i
    if (!Number.isSafeInteger(frames[j]) || !Number.isSafeInteger(frames[j+1]) ||
        !Number.isSafeInteger(frames[j+2])) return null
    const road = track.locate(frames[j] / 100, frames[j+1] / 100, hint)
    if (!Number.isFinite(road?.s) || road.s < 0 || road.s > length ||
        Math.abs(road.lateral) > road.barrier + .01) return null
    hint = road.index
    // Unwrap even when the driver rolls slightly backwards over the grid.
    let s = road.s + Math.round((previous - road.s) / length) * length
    // The start and finish samples can be up to one tick past the line.
    // Allow a centimetre for rounding, but reject a partial or different lap.
    if (i === 0 && (s < -.01 || s > 1.01)) return null
    if (i < last && s > length + .01) return null
    if (i === last) {
      if (s < length - .01 || s > length + 1.01) return null
      s = length
    }
    position[i] = previous = s
    furthest[i] = Math.max(i ? furthest[i-1] : 0, s)
  }

  return distance => {
    if (distance <= furthest[0]) return 0
    if (distance >= length) return bestSeconds
    // Find the first sample to reach this distance. Interpolate from the
    // actual preceding position to keep stops and rollbacks local.
    let lo = 0, hi = last
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1
      if (furthest[mid] >= distance) hi = mid
      else lo = mid
    }
    const fraction = (distance - position[lo]) / (position[hi] - position[lo])
    const start = lo * sampleSeconds
    return start + fraction * (hi === last ? bestSeconds - start : sampleSeconds)
  }
}
