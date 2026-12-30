import { codeFrom } from './wheel-protocol.js'

// Read only the one-time code from a Wheel card. Never follow a scanned
// link, take a saved key from it, or send a frame off the phone.
export function scannedCode(value, page = location.href) {
  const route = url => url.origin + url.pathname.replace(/(?:\.html|\/)$/, '')
  let url
  try { url = new URL(value) } catch { return null }
  const code = codeFrom(url.search)
  if (!code || url.search !== '?join=' + code || url.hash || url.username || url.password) return null
  const wheel = route(url)
  return wheel === route(new URL(page)) || wheel === 'https://hope028.github.io/driving-game/steering' ||
    wheel === 'https://velocity-records.yaypasha.workers.dev/steering' ? code : null
}

async function detector() {
  if (window.BarcodeDetector) {
    try {
      const formats = await BarcodeDetector.getSupportedFormats?.()
      if (!formats || formats.includes('qr_code')) return new BarcodeDetector({ formats: ['qr_code'] })
    } catch { /* Use the local reader when QR detection is unavailable. */ }
  }
  return null
}

async function localReader() {
  const { readWheelQR } = await import('./wheel-qr.js')
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  canvas.width = canvas.height = 640
  return video => {
    const { videoWidth: w, videoHeight: h } = video, size = Math.min(w, h)
    context.drawImage(video, (w - size) / 2, (h - size) / 2, size, size, 0, 0, 640, 640)
    return readWheelQR(context.getImageData(0, 0, 640, 640))
  }
}

const el = id => document.getElementById(id)
const stop = stream => stream?.getTracks().forEach(track => track.stop())

export class WheelScanner {
  constructor(pair, typeCode) {
    this.pair = pair
    this.dialog = el('scanner')
    this.video = el('scanVideo')
    this.status = el('scanStatus')
    for (const button of document.querySelectorAll('[data-scan]')) button.onclick = () => this.open()
    el('typeCode').onclick = () => { this.close(); typeCode() }
    el('cancelScan').onclick = () => this.close()
    this.dialog.oncancel = () => this.close()
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.close() })
    window.addEventListener('pagehide', () => this.close())
  }
  get active() { return this.dialog.open }
  release() {
    this.session = null
    clearTimeout(this.timer)
    stop(this.video.srcObject)
    this.video.srcObject = null
    this.video.hidden = true
  }
  close() {
    if (!this.dialog.open) return
    this.release()
    this.dialog.close()
  }
  async open() {
    if (this.dialog.open) return
    this.dialog.showModal()
    const session = this.session = {}
    this.status.textContent = 'Opening camera…'
    const fail = error => {
      if (session !== this.session) return
      this.release()
      this.status.textContent = error?.name === 'NotAllowedError'
        ? 'Camera access is blocked. Allow camera access or enter the six digits from the game screen.'
        : 'Camera unavailable. Enter the six digits below the QR code on the game screen.'
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, audio: false,
      })
      // Permission can arrive after Cancel, or after a remembered game connects.
      if (session !== this.session) return stop(stream)
      this.video.srcObject = stream
      this.video.hidden = false
      stream.getVideoTracks()[0].onended = fail
      await this.video.play()
      let native = await detector(), read
      if (session !== this.session) return
      this.status.textContent = 'Point your camera at the QR code on the game screen.'
      const scan = async () => {
        if (session !== this.session) return
        let values = []
        if (native) {
          try { values = (await native.detect(this.video)).map(item => item.rawValue) }
          catch { native = null }
        }
        if (!native) {
          read ??= await localReader()
          if (session !== this.session) return
          const value = read(this.video)
          if (value) values.push(value)
        }
        if (session !== this.session) return
        for (const value of values) {
          const code = scannedCode(value)
          if (code) {
            this.close()
            this.pair(code)
            return
          }
          this.status.textContent = 'Use the Velocity Wheel QR code on the game screen.'
        }
        this.timer = setTimeout(() => scan().catch(fail), 150)
      }
      await scan()
    } catch (error) { fail(error) }
  }
}
