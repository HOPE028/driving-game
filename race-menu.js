import { CARS } from './cars.js'
import { finishes } from './vehicle-view.js'
import { Lobby, inviteCode, inviteURL, roomServer } from './multiplayer.js'

const panelMarkup = `
  <div class="small"><i class="flag"></i> Tsukuba Circuit</div>
  <h2>Multiplayer</h2>
  <div class="race-format">Two drivers <i></i> One lap <i></i> No contact</div>
  <div class="race-grid">
    <div id="lobbyYou"><span>You</span><i></i><strong></strong></div>
    <div id="lobbyRival" hidden><span>Rival</span><i></i><strong></strong></div>
    <div id="lobbyWeather"><span>Weather</span><b></b></div>
  </div>
  <div role="alert" id="lobbyError" hidden></div>
  <div id="lobbySetup">
    <button class="primary" id="lobbyHost">Create lobby <svg><use href="#go"/></svg></button>
    <form autocomplete="off">
      <label for="lobbyInput">Or join a friend</label>
      <div class="join-row">
        <input id="lobbyInput" type="text" inputmode="numeric" placeholder="6-digit code" aria-label="Six-digit lobby code"
          maxlength="6" pattern="[0-9]{6}" autocomplete="off" spellcheck="false" required>
        <button id="lobbyJoin" type="submit" disabled>Join</button>
      </div>
    </form>
  </div>
  <div id="lobbyShare" hidden>
    <label for="lobbyOutput">Lobby code</label>
    <input id="lobbyOutput" readonly spellcheck="false">
    <div class="invite-actions">
      <button id="lobbyCopyCode">Copy code</button>
      <button id="lobbyCopy">Copy link</button>
      <button id="lobbyShareLink" hidden>Share</button>
    </div>
    <small role="status"></small>
    <input id="lobbyLink" aria-label="Invitation link" readonly hidden>
  </div>
  <div id="lobbyStatus" role="status"></div>
  <button class="primary" id="lobbySubmit" hidden>Start race <svg><use href="#go"/></svg></button>
  <button id="lobbyReset" hidden>Leave lobby</button>
  <p id="lobbyNote"></p>
`

export class RaceMenu {
  constructor(events) {
    this.events = events
    this.menu = document.getElementById('menu')
    const panel = this.panel = document.createElement('section')
    panel.id = 'lobbyPanel'
    panel.hidden = true
    panel.innerHTML = panelMarkup
    this.menu.append(panel)
    const get = selector => panel.querySelector(selector)
    this.status = get('#lobbyStatus')
    this.setup = get('#lobbySetup')
    this.share = get('#lobbyShare')
    this.input = get('#lobbyInput')
    this.output = get('#lobbyOutput')
    this.link = get('#lobbyLink')
    this.submit = get('#lobbySubmit')
    this.reset = get('#lobbyReset')
    this.error = get('#lobbyError')
    this.note = get('#lobbyNote')
    this.join = get('#lobbyJoin')
    get('#lobbyHost').onclick = () => this.enter(true)
    get('form').onsubmit = e => {
      e.preventDefault()
      if (this.input.validity.valid) this.enter(false, this.input.value)
    }
    this.input.oninput = () => {
      this.input.value = this.input.value.replace(/\D/g,'')
      this.join.disabled = !inviteCode(this.input.value)
      this.error.hidden = true
    }
    // Accept a whole invite in the numeric field without truncating its URL.
    this.input.onpaste = e => {
      const text = e.clipboardData.getData('text').trim()
      const code = inviteCode(text)
      if (!code && /^\d{1,5}$/.test(text)) return
      e.preventDefault()
      this.input.value = code
      this.input.oninput()
      if (!code) this.report('Enter a six-digit code or paste an invite link.')
    }
    this.output.onclick = () => this.output.select()
    get('#lobbyCopyCode').onclick = () => this.copy(this.output)
    get('#lobbyCopy').onclick = () => this.copy(this.link)
    const share = get('#lobbyShareLink')
    share.hidden = !navigator.share
    share.onclick = async () => {
      try { await navigator.share({title:'APEX · Tsukuba Circuit',url:this.link.value}) }
      catch (err) { if (err.name !== 'AbortError') this.copy(this.link) }
    }
    this.submit.onclick = () => {
      if (this.lobby.start()) this.setStep('pending','Synchronizing the start…')
    }
    this.reset.onclick = () => {
      this.lobby.close()
      this.prepare()
    }
    this.menu.addEventListener('close', () => {
      if (!this.menu.open && this.visible) this.close()
    })
    this.lobby = new Lobby({
      onStatus: (phase, message) => this.update(phase, message),
      onPeer: async info => {
        if (!CARS.some(car => car.id === info.car) || !finishes[info.paint])
          throw Error('Unknown car or paint.')
        this.driver('lobbyRival',info)
        this.weather(info.rain)
        await events.onPeer(info)
      },
      onStart: deadline => {
        this.visible = false
        this.racing = true
        events.onStart(deadline)
      },
      onState: state => events.onState(state)
    })
  }

  driver(id, info) {
    const row = this.panel.querySelector('#'+id)
    row.querySelector('strong').textContent = CARS.find(car => car.id === info.car).name
    row.querySelector('i').style.background = finishes[info.paint][1]
    row.hidden = false
  }

  weather(rain) {
    const text = this.panel.querySelector('#lobbyWeather b')
    text.textContent = rain == null ? 'Chosen by host' : rain ? 'Rain' : 'Clear'
  }

  open(info) {
    this.visible = true
    this.info = info
    this.driver('lobbyYou',info)
    this.prepare()
    this.events.openPanel('lobby')
    // A link opens directly into the room with the last selected car.
    // Consume the fragment once so a refresh won't rejoin a stale session.
    if (location.hash.startsWith('#race=')) {
      const code = inviteCode()
      history.replaceState(history.state,'',location.pathname+location.search)
      if (code) this.enter(false,code)
      else this.report('This invitation is invalid. Ask for a new six-digit code.')
    }
  }

  close() {
    this.visible = false
    this.lobby.close()
    this.racing = false
    this.input.value = this.output.value = this.link.value = ''
  }

  prepare() {
    this.weather(this.info.rain)
    this.panel.querySelector('#lobbyRival').hidden = true
    this.input.value = ''
    this.join.disabled = true
    this.setStep('setup','')
  }

  setStep(step, message) {
    this.error.hidden = true
    this.status.textContent = message
    this.status.dataset.phase = step
    this.setup.hidden = step !== 'setup'
    this.reset.hidden = !this.setup.hidden
    this.share.hidden = step !== 'invite'
    this.share.querySelector('small').textContent = ''
    this.link.hidden = true
    if (this.share.hidden) this.output.value = this.link.value = ''
    this.submit.hidden = step !== 'ready' || !this.lobby.host
    this.note.hidden = step !== 'setup' && step !== 'invite'
    this.note.textContent = roomServer ? 'Use the same LAN server as your friend.'
      : step === 'invite' ? 'Share privately. The code expires in 5 minutes.'
      : 'The host chooses the weather. Join only friends you trust.'
  }

  report(message) {
    this.error.textContent = message
    this.error.hidden = false
  }

  async copy(field) {
    const feedback = this.share.querySelector('small')
    const value = field.value
    try {
      await navigator.clipboard.writeText(value)
      feedback.textContent = field === this.link ? 'Link copied' : 'Code copied'
    } catch {
      if (field.value !== value || this.share.hidden) return
      field.hidden = false
      field.focus()
      field.select()
      feedback.textContent = 'Selected. Use your device’s Copy command.'
    }
  }

  async enter(host, input) {
    if (!this.visible || this.setup.hidden) return
    if (!host) this.weather(null)
    try {
      if (!host) return await this.lobby.join(input,this.info)
      const code = await this.lobby.create(this.info)
      if (!code || !this.visible || this.lobby.connected || this.lobby.peer) return
      this.output.value = code
      this.link.value = inviteURL(code)
      this.setStep('invite','Waiting for a friend…')
    } catch { /* Lobby.update already reported the failure. */ }
  }

  update(phase,message) {
    if (phase === 'connecting' || phase === 'waiting') this.setStep('pending',message)
    if (phase === 'connected') this.setStep('ready',message)
    if (phase === 'closed' || phase === 'error' || phase === 'disconnected') {
      if (this.racing && phase !== 'closed') {
        this.racing = false
        this.events.onLeave(message)
      } else if (!this.racing) this.events.onCancel?.()
      if (phase !== 'closed' && this.visible) {
        this.prepare()
        this.report(message)
      }
    }
  }
}
