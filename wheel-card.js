// The pairing card on the computer. The QR code is drawn here, so the key
// inside it never goes to anyone else's server.
import { WheelGuide } from './wheel-guide.js'
import qrcode from './vendor/qrcode.mjs'
import { joinLink } from './wheel-protocol.js'
import { phonePage } from './phone-wheel.js'

export function qrPath(text) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const size = qr.getModuleCount()
  let d = ''
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
  return { d, size }
}

export class WheelCard {
  constructor(phone, root, lock) {
    this.phone = phone
    this.root = root
    this.lock = lock
    root.innerHTML = `
      <h2 id="phoneTitle">Add a steering wheel</h2>
      <div class="wcPair" data-wc="pair">
        <svg class="wcCode" role="img" aria-label="QR code that opens the steering wheel on your phone"><path/></svg>
        <div>
          <ol>
            <li>Scan this with your phone’s camera.</li>
            <li>Tap <b>Start with rotation</b> and allow motion.</li>
            <li>Turn it like a wheel.</li>
          </ol>
          <p>Can’t scan it? Type this code at <b data-wc="page"></b></p>
          <output data-wc="code" aria-label="Pairing code"></output>
        </div>
      </div>
      <div class="wcLive" data-wc="live" hidden>
        <img data-wc="wheel" class="wcWheel" src="wheel-rim.svg" alt="">
        <button id="editController">Wheel settings</button>
        <p><b>Phone connected</b><span data-wc="delay"></span></p>
        <p data-wc="slow" hidden>Your phone is connected through the internet, which adds delay. For a direct connection, use the same Wi-Fi and allow Local Network access for your browser on both devices. Velocity switches over by itself.</p>
      </div>
      <p class="wcStatus" data-wc="status" role="status"></p>
      <div class="wcActions">
        <button id="phoneDrive" class="primary">Drive</button>
        <button id="desktopWheel">Use desktop controls</button>
        <button id="forgetPhone">Forget phone</button>
      </div>`
    this.parts = Object.fromEntries([...root.querySelectorAll('[data-wc]')].map(node => [node.dataset.wc, node]))
    this.labels = document.querySelectorAll('[data-phone-label]')
    this.forgetButton = root.querySelector('#forgetPhone')
    this.driveButton = root.querySelector('#phoneDrive')
    this.parts.page.textContent = phonePage().replace('https://', '')
    this.start = document.getElementById('wheelStart')
    this.guide = new WheelGuide()
    this.wheel = document.getElementById('liveWheel')
    this.warning = document.getElementById('controllerWarning')
    this.start.oncancel = event => {
      event.preventDefault()
      if (phone.guide) document.getElementById('skipWheel').click()
    }
    document.getElementById('editController').onclick = () => phone.send({ type: 'setup', action: 'edit' })
    this.refresh()
  }
  launch() {
    this.start.showModal()
    this.phone.openCard()
    this.refresh()
  }
  dismiss() {
    if (!this.start.open) return
    this.start.close()
    if (!this.visible) this.phone.closeCard()
  }
  open() {
    this.visible = true
    this.phone.openCard()
    this.refresh()
  }
  close() {
    this.visible = false
    this.phone.closeCard()
  }
  warn(lost) {
    this.warning.hidden = document.getElementById('lostController').hidden = !lost
    document.getElementById('useDesktop').hidden = !lost && !this.phone.owned
  }
  refresh() {
    const { phone, parts, root } = this
    const { connected, paired, code } = phone
    const guiding = !!phone.guide
    if (guiding && !this.start.open) this.start.showModal()
    if (!guiding && phone.owned) this.dismiss()
    if (!guiding && this.guide.last && !connected) this.phone.openCard()
    this.guide.update(phone.guide)
    document.getElementById('skipWheel').hidden = guiding
    document.getElementById('wheelGuide').hidden = !guiding
    document.getElementById('controllerPair').hidden = guiding
    document.getElementById('pairCode').hidden = connected
    document.getElementById('pairReady').hidden = !connected
    document.getElementById('controllerStatus').textContent = connected ? 'Controller connected' : 'Controller not connected'
    document.getElementById('editController').hidden = !phone.owned || phone.arrows || document.body.dataset.mode !== 'garage'
    this.wheel.hidden = !phone.owned || phone.arrows
    if (phone.owned || this.wasDriving) this.warn(!connected)
    this.wasDriving = phone.owned
    document.getElementById('desktopWheel').hidden = !phone.owned
    const label = phone.owned ? 'Phone driving · F8 for desktop' : connected ? 'Phone connected' : 'Controller not connected · Connect'
    for (const node of this.labels) node.textContent = label
    document.getElementById('addWheel').classList.toggle('connected', connected)
    root.querySelector('h2').textContent = connected ? 'Your steering wheel' : paired ? 'Connect your phone' : 'Add a steering wheel'
    parts.pair.hidden = connected
    parts.live.hidden = !connected
    this.forgetButton.hidden = !paired
    this.driveButton.hidden = !phone.owned
    this.driveButton.textContent = document.body.dataset.mode === 'garage' ? 'Drive' : 'Keep driving'
    const svg = root.querySelector('.wcCode')
    svg.classList.toggle('waiting', !code)
    if (code && this.drawn !== code) {
      this.drawn = code
      const { d, size } = qrPath(joinLink(phonePage(), code))
      svg.setAttribute('viewBox', `-4 -4 ${size + 8} ${size + 8}`)
      svg.firstElementChild.setAttribute('d', d)
    }
    const digits = code ? code.slice(0, 3) + ' ' + code.slice(3) : '––– –––'
    if (this.start.open) {
      this.start.querySelector('.wcCode').replaceWith(svg.cloneNode(true))
      document.getElementById('startCode').textContent = code ? digits : 'Getting code…'
    }
    if (parts.code.textContent !== digits) parts.code.textContent = digits
    const status = connected ? ''
      : this.visible && !code ? 'Getting a code. This needs an internet connection.'
      : paired ? 'Open Velocity Wheel on your phone. It connects by itself.'
      : 'Everything your phone sends is encrypted.'
    if (parts.status.textContent !== status) parts.status.textContent = status
  }
  // Turn the drawing with the phone, so the driver sees it working.
  update(now) {
    if (!this.warning.hidden && this.phone.owned && now < this.phone.input.expires) this.warn(false)
    if (this.phone.guide) return this.guide.update(this.phone.guide)
    if (!this.wheel.hidden && document.body.dataset.mode === 'drive') {
      const turn = Math.round(this.phone.hands(now) * 180 / Math.PI)
      if (turn !== this.turn) {
        this.turn = turn
        this.wheel.style.transform = 'rotate(' + -turn + 'deg)'
      }
    }
    if (!this.visible || !this.phone.connected || now < (this.next ?? 0)) return
    this.next = now + 30
    const { phone, parts } = this, hands = phone.sample(now, this.lock())
    const angle = phone.input.packet?.s ? hands.steer * 30 : phone.input.packet?.a ?? 0
    parts.wheel.style.transform = `rotate(${(-angle).toFixed(1)}deg)`
    const delay = phone.quiet(now) > 1000 ? 'Waiting for your phone'
      : phone.delay === null ? 'Measuring delay' : Math.round(phone.delay) + ' ms delay'
    if (parts.delay.textContent !== delay) parts.delay.textContent = delay
    parts.slow.hidden = !phone.relayed
  }
}
