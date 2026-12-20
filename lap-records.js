// Keep the original Tsukuba keys and one best ghost per car, circuit and condition.
// Only the small timing entries are repeated for the rest of the leaderboard.
export const lapLimit = 10
const validTime = t => Number.isFinite(t) && t > 0

// A damaged optional pose must not invalidate a personal best or feed
// non-finite values into the camera. Keys are sample indices in frames.
function readCrashes(poses,frames) {
  if (!poses || typeof poses !== 'object' || Array.isArray(poses)) return
  for (const [key,pose] of Object.entries(poses)) {
    const i = Number(key)
    if (!Number.isInteger(i) || i < 0 || 3*i >= frames.length ||
        !Array.isArray(pose) || pose.length !== 4 || !pose.every(Number.isFinite) ||
        pose[2] < 0 || !Number.isInteger(pose[3]) || pose[3] < 0 || pose[3] > 3) return
  }
  return poses
}

export class LapRecords {
  constructor(carId,trackId='tsukuba') {
    this.prefix = 'apex.2.' + carId + '.' + trackId + '.'
    this.temporary = new Map()
  }

  read(wet) {
    const key = this.prefix + (wet ? 'wet' : 'dry')
    if (this.temporary.has(key)) return this.temporary.get(key)
    let saved
    try { saved = JSON.parse(localStorage.getItem(key)) } catch {}
    const times = Array.isArray(saved?.times)
      ? saved.times.filter(lap => validTime(lap?.time)).sort((a, b) => a.time - b.time)
      : []
    // Original saves only have a time and frames, with no date.
    if (validTime(saved?.time) && (!times.length || saved.time < times[0].time))
      times.unshift({ time: saved.time, date: null })
    const count = Number.isSafeInteger(saved?.count) ? Math.max(saved.count, times.length) : times.length
    const frames = Array.isArray(saved?.frames) && times[0]?.time === saved.time ? saved.frames : []
    return { times: times.slice(0, lapLimit), count, frames, crashes: readCrashes(saved?.crashes,frames) }
  }

  leaderboard(condition) {
    const laps = []
    let count = 0
    for (const weather of ['dry', 'wet']) {
      if (condition !== 'all' && condition !== weather) continue
      const record = this.read(weather === 'wet')
      count += record.count
      for (const { time, date } of record.times) laps.push({ time, date, weather })
    }
    laps.sort((a, b) => a.time - b.time)
    return { count, laps: laps.slice(0, lapLimit), temporary: this.temporary.size > 0 }
  }

  add(wet, time, frames, crashes) {
    // Read at the finish, so a run in another tab doesn't lose its place.
    const record = this.read(wet)
    const { times } = record
    const ahead = times.findIndex(lap => time < lap.time)
    const index = ahead < 0 ? times.length : ahead
    if (index === 0) {
      record.frames = frames
      record.crashes = crashes
    }
    if (index < lapLimit) {
      times.splice(index, 0, { time, date: Date.now() })
      if (times.length > lapLimit) times.pop()
    }
    record.count++
    record.time = times[0].time
    const key = this.prefix + (wet ? 'wet' : 'dry')
    try {
      localStorage.setItem(key, JSON.stringify(record))
      this.temporary.delete(key)
    } catch {
      // Private or full storage must not interrupt a run or a restart.
      this.temporary.set(key, record)
    }
    return { best: record.time, ghost: record.frames, crashes: record.crashes, rank: index < lapLimit ? index + 1 : null }
  }
}
