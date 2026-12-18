import {CARS} from '../../../cars.js'
import {tracks, trackInfo} from '../../../tracks.js'
import {join, parseLink, keys} from './wire.js'

const el = id => document.getElementById(id)
const video = el('stream'), car = el('car'), track = el('track')
const label = (id, value) => {
  const node = el(id), text = String(value ?? '')
  if (node.textContent !== text) node.textContent = text
}
for (const [i, c] of CARS.entries()) car.add(new Option(c.name, i))
for (const name of new Set(tracks.map(t => t.group))) {
  const group = document.createElement('optgroup')
  group.label = name
  for (const t of tracks) if (t.group === name) group.append(new Option(t.name, t.id))
  track.add(group)
}
function describe() {
  const c = CARS[car.value], t = trackInfo(track.value)
  label('spec', [c.drivetrain, c.engine, c.horsepower + ' hp'].join(' · '))
  label('layout', [t.country, t.layout, t.character].join(' · '))
}
car.onchange = track.onchange = describe
describe()

let link, turn
function readLink() {
  link = parseLink(location.hash)
  el('join').disabled = !link || !window.RTCPeerConnection
  label('notice', !link ? 'Open the current trial link to join.' :
    !window.RTCPeerConnection ? 'This browser cannot receive a WebRTC stream.' : '')
}
readLink() // No networking until the user requests the seat.
window.addEventListener('hashchange', () => { leave(); readLink() })

// Track each finger independently. Releasing one steering finger must not
// release the throttle, even when a physical key is held at the same time.
const presses = new Map()
function press(source, code) {
  if (!turn?.connection) return
  const index = keys.indexOf(code)
  if (index < 0) presses.delete(source)
  else presses.set(source, 1 << index)
  let mask = 0
  for (const value of presses.values()) mask |= value
  if (turn.mask === mask) return
  turn.mask = mask
  turn.connection.input(mask)
}
function release() {
  presses.clear()
  if (turn?.mask) {
    turn.mask = 0
    turn.connection.input(0)
  }
}
window.addEventListener('blur', release)
document.addEventListener('visibilitychange', () => { if (document.hidden) release() })
window.addEventListener('keydown', e => {
  if (!turn?.playing || e.altKey || e.metaKey || e.ctrlKey || !keys.includes(e.code)) return
  if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
  e.preventDefault()
  if (e.target instanceof HTMLButtonElement) el('drive').focus()
  if (!e.repeat) press(e.code, e.code)
})
window.addEventListener('keyup', e => { if (presses.has(e.code)) press(e.code) })
for (const button of document.querySelectorAll('[data-code]')) {
  button.oncontextmenu = e => e.preventDefault()
  button.onpointerdown = e => {
    if (e.button !== 0 || !turn?.playing) return
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    press(e.pointerId, button.dataset.code)
  }
  button.onlostpointercapture = button.onpointercancel = button.onpointerup = e => press(e.pointerId)
  button.onkeydown = e => {
    if (turn?.playing && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault()
      if (!e.repeat) press(e.code, button.dataset.code)
    }
  }
}

function hud(data) {
  el('hud').hidden = false
  // Count presented frames at the receiver. Server render FPS alone cannot
  // show the effect of congestion, encoding or a slow client decoder.
  const now = performance.now()
  if (video.videoWidth && now - turn.sampleTime >= 1000) {
    const report = video.getVideoPlaybackQuality?.()
    const count = report && report.totalVideoFrames - report.droppedVideoFrames
    const measured = Number.isFinite(count) && turn.samples !== undefined && count >= turn.samples
      ? ' · ' + Math.round((count - turn.samples) * 1000 / (now - turn.sampleTime)) + ' FPS' : ''
    label('quality', video.videoWidth + '×' + video.videoHeight + measured)
    turn.samples = count
    turn.sampleTime = now
  }
  for (const field of ['speed', 'gear', 'lap', 'time', 'rpm', 'damage']) label(field, data[field])
  const ratio = Math.max(0, Math.min(1, data.rpm / data.redline)) || 0
  el('revs').style.transform = 'scaleX(' + ratio + ')'
  el('revs').classList.toggle('high', ratio >= .9)
  const seconds = Math.max(0, Math.floor(data.remaining))
  label('remaining', Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'))
  el('remaining').classList.toggle('low', seconds <= 15)
  label('status', data.status)
}

async function receive(stream, owner) {
  // ontrack fires once for video and once for audio on the same live stream.
  // Reattaching it would abort the initial play() and trip autoplay recovery.
  if (video.srcObject === stream) return
  video.srcObject = stream
  el('mute').disabled = false
  try {
    await video.play()
  } catch {
    // Some browsers require a second, local gesture for audible playback.
    if (turn !== owner || video.srcObject !== stream) return
    video.muted = true
    label('mute', 'Unmute')
    try { await video.play() }
    catch {
      if (turn === owner && video.srcObject === stream) leave('The stream could not play on this device.')
    }
  }
}
video.onplaying = () => {
  if (!turn || !video.srcObject) return
  turn.playing = true
  el('touch').hidden = false
  if (el('hud').hidden) label('status', 'Loading your car and circuit…')
}
el('mute').onclick = e => {
  video.muted = !video.muted
  label('mute', video.muted ? 'Unmute' : 'Mute')
  if (e.detail) el('drive').focus()
}

function leave(message) {
  if (!turn) return
  const {connection} = turn
  turn = null
  presses.clear()
  connection?.input(0)
  connection?.close()
  video.pause()
  video.srcObject = null
  el('drive').hidden = true
  el('garage').hidden = false
  label('notice', message || 'You left the cloud drive.')
  el('notice').focus()
}
el('exit').onclick = () => leave()
window.addEventListener('pagehide', () => leave())

el('setup').onsubmit = event => {
  event.preventDefault()
  if (turn || !link || el('join').disabled) return
  const owner = turn = {mask: 0, playing: false, sampleTime: performance.now()}
  label('quality', '')
  el('garage').hidden = true
  el('touch').hidden = el('hud').hidden = el('mute').disabled = true
  el('drive').hidden = false
  el('drive').focus()
  video.muted = false
  label('mute', 'Mute')
  label('remaining', '')
  label('status', 'Checking the seat…')
  try {
    const connection = join(link, {car: Number(car.value), track: track.value, ai: el('ai').checked}, {
      status: text => { if (turn === owner) label('status', text) },
      media: stream => { if (turn === owner) receive(stream, owner) },
      hud: data => { if (turn === owner) hud(data) },
      end: text => { if (turn === owner) leave(text || 'Your turn has ended.') },
    })
    if (turn === owner) owner.connection = connection
    else connection.close()
  } catch {
    leave('Could not join the cloud drive. Try again or play on this device.')
  }
}
