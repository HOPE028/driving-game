import {songs} from './songs.js'

// Add an app here, then give it a view in carplay-screen.js (the dash)
// and carplay-panel.js (the pop-up). Icons use a 24 unit box.
export const apps = [
  {id:'spootify',name:'Spootify',colors:['#3ddc6c','#12813a'],
    icon:'M5 21V11a7 7 0 0 1 14 0v10l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2zM8.3 11.3a1.4 1.7 0 1 0 2.8 0a1.4 1.7 0 1 0-2.8 0zM12.9 11.3a1.4 1.7 0 1 0 2.8 0a1.4 1.7 0 1 0-2.8 0z'},
  {id:'maps',name:'Maps',colors:['#00b4e6','#0a58d6'],icon:'M12 2.5l7.5 18.5L12 17l-7.5 4z'},
  {id:'car',name:'Car',colors:['#7b79e8','#4340ae'],
    icon:'M5.1 10l1.7-4.6A2 2 0 0 1 8.7 4h6.6a2 2 0 0 1 1.9 1.4L18.9 10A3 3 0 0 1 21 13v7h-3.5v-2h-11v2H3v-7a3 3 0 0 1 2.1-3zM7.3 10h9.4l-1.3-3.7H8.6zM5.5 14a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0zM15.9 14a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0z'}
]
export const icons = {
  dash:'M12 4A10 10 0 0 0 3.3 19h4.2v-2.2H4.6A7.8 7.8 0 0 1 11 6.3V9h2V6.3a7.8 7.8 0 0 1 6.4 10.5h-2.9V19h4.2A10 10 0 0 0 12 4zM15.8 9.6l-4.9 4.2a1.8 1.8 0 1 0 2.4 2.5z',
  home:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  play:'M6 3.5v17l14-8.5z',
  pause:'M6 4h4.5v16H6zM13.5 4H18v16h-4.5z',
  next:'M4 4.5v15l10.5-7.5zM16 4.5h3.5v15H16z',
  previous:'M20 4.5v15L9.5 12zM4.5 4.5H8v15H4.5z',
  shuffle:'M3 6h4.5l9 10.5H18V14l4 4-4 4v-2.5h-3L6 9H3zM3 16.5h3l2-2.3 2 2.3L7.5 19.5H3zM12 9.2 15 6h3V3l4 4-4 4V9h-1.5L14 11.6z'
}

export function songTime(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

// One state drives the dash screen, the pop-up and the stereo. Views read
// it and dispatch actions. They never keep a second copy. No DOM here.
export class CarPlay {
  constructor(list = songs, random = Math.random) {
    this.songs = list
    this.random = random
    this.listeners = new Set()
    this.enabled = true
    this.app = 'home'
    this.index = 0
    this.playing = this.shuffle = this.muted = false
    this.position = 0
    this.error = ''
    this.revision = 0
    // Straight through the list, or a shuffled order with no repeats.
    this.order = list.map((song, i) => i)
  }
  get song() { return this.songs[this.index] }
  get duration() { return this.length || this.song.seconds }
  get notice() { return this.error || (this.playing && this.muted ? 'Sound is off' : '') }

  listen(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  changed(event) {
    this.revision++
    for (const listener of this.listeners) listener(event)
  }

  // Turning the apps off stops the song and hands the dash back to the car.
  setEnabled(enabled) {
    if (this.enabled === enabled) return
    this.enabled = enabled
    if (!enabled) this.playing = false
    this.changed()
  }
  open(app) {
    if (app !== 'home' && !apps.some(item => item.id === app)) return
    if (this.app === app) return
    this.app = app
    this.changed()
  }
  select(index, playing = true) {
    if (!this.songs[index]) return
    this.index = index
    this.position = this.length = 0
    this.error = ''
    this.playing = playing
    this.changed('song')
  }
  skip(step) {
    const at = this.order.indexOf(this.index)
    const n = this.order.length
    this.select(this.order[(at + step + n) % n], this.playing)
  }
  setShuffle(active) {
    this.shuffle = active
    this.order = this.songs.map((song, i) => i)
    if (active) {
      for (let i = this.order.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[this.order[i], this.order[j]] = [this.order[j], this.order[i]]
      }
      // Keep the current song first so the others all play before it repeats.
      this.order.splice(this.order.indexOf(this.index), 1)
      this.order.unshift(this.index)
    }
    this.changed()
  }
  seek(fraction) {
    if (!Number.isFinite(fraction)) return
    this.position = Math.max(0, Math.min(1, fraction)) * this.duration
    this.changed('seek')
  }

  dispatch(action, value) {
    if (!this.enabled) return
    if (action === 'home') this.open('home')
    else if (action === 'open') this.open(value)
    else if (action === 'toggle') {
      this.playing = !this.playing
      // Pressing play again retries a song that failed to download.
      const retry = this.playing && this.error
      this.error = ''
      this.changed(retry ? 'song' : undefined)
    }
    else if (action === 'next') this.skip(1)
    else if (action === 'previous') {
      if (this.position > 3) this.seek(0)
      else this.skip(-1)
    }
    else if (action === 'shuffle') this.setShuffle(!this.shuffle)
    else if (action === 'song') this.select(value)
    else if (action === 'seek') this.seek(value)
  }

  // Reports from the audio element.
  progress(position, length) {
    this.position = position
    if (Number.isFinite(length) && length > 0) this.length = length
  }
  fail(message) {
    this.playing = false
    this.error = message
    this.changed()
  }
  setMuted(muted) {
    if (this.muted === muted) return
    this.muted = muted
    this.changed()
  }
}

// The stereo stays with the driver when they change cars.
export const carplay = new CarPlay()
