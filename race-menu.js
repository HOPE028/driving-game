import { CARS } from './cars.js'
import { finishes } from './vehicle-view.js'
import { Lobby, inviteCode, inviteURL, roomServer } from './multiplayer.js'

const panelMarkup = `
  <div class="small"><i class="flag"></i> Tsukuba Circuit</div>
  <h2>Multiplayer</h2>
  <div class="race-format">Two drivers <i></i> One lap <i></i> No contact</div>
  <div class="race-tabs" role="group" aria-label="Choose lobby action">
    <button id="lobbyHost">Host</button><button id="lobbyJoin">Join</button>
  </div>
  <div class="race-grid">
    <div id="lobbyYou"><span>You</span><i></i><strong></strong></div>
    <div id="lobbyRival" hidden><span>Rival</span><i></i><strong></strong></div>
    <div id="lobbyWeather"><span>Weather</span><b></b></div>
  </div>
  <form autocomplete="off">
    <div id="lobbyStatus" role="status"></div>
    <div id="lobbyShare" hidden>
      <label for="lobbyOutput"></label>
      <div>
        <input id="lobbyOutput" readonly spellcheck="false">
        <button type="button" id="lobbyCopy">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H3v13h2"/></svg>
          <span>Copy</span>
        </button>
      </div>
      <small role="status"></small>
    </div>
    <div id="lobbyPaste" hidden>
      <label for="lobbyInput"></label>
      <input id="lobbyInput" maxlength="25000" autocomplete="off" spellcheck="false" autocapitalize="none" required>
    </div>
    <div role="alert" id="lobbyError" hidden></div>
    <button class="primary" type="submit" id="lobbySubmit"><span></span><svg><use href="#go"/></svg></button>
    <button type="button" id="lobbyReset" hidden>Leave lobby</button>
    <p id="lobbyNote"></p>
  </form>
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
    this.tabs = get('.race-tabs')
    this.hostTab = get('#lobbyHost')
    this.joinTab = get('#lobbyJoin')
    this.status = get('#lobbyStatus')
    this.share = get('#lobbyShare')
    this.paste = get('#lobbyPaste')
    this.input = get('#lobbyInput')
    this.output = get('#lobbyOutput')
    this.submit = get('#lobbySubmit')
    this.reset = get('#lobbyReset')
    this.error = get('#lobbyError')
    this.note = get('#lobbyNote')
    this.pendingInvite = inviteCode()
    this.invited = !!this.pendingInvite
    this.hostTab.onclick = () => this.choose(true)
    this.joinTab.onclick = () => this.choose(false)
    this.output.onclick = () => this.output.select()
    this.input.oninput = () => { this.error.hidden = true }
    get('#lobbyCopy').onclick = () => this.copy()
    get('form').onsubmit = e => { e.preventDefault(); this.proceed() }
    this.reset.onclick = () => {
      this.lobby.close()
      this.choose(this.host)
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
    this.choose(!this.invited)
    this.events.openPanel('lobby')
  }

  close() {
    this.visible = false
    this.lobby.close()
    this.racing = false
    this.input.value = this.output.value = ''
  }

  choose(host) {
    this.host = host
    this.weather(host ? this.info.rain : null)
    this.panel.querySelector('#lobbyRival').hidden = true
    this.hostTab.setAttribute('aria-pressed', host)
    this.joinTab.setAttribute('aria-pressed', !host)
    this.setStep('setup', host
      ? roomServer ? 'Create an eight-character room code for the second driver on this network.'
        : 'Send a private invite to one driver, then paste their reply here to connect.'
      : roomServer ? 'Enter the code from the driver hosting on this network.'
        : 'Use the host’s invitation to generate a reply. Send your reply back to the host.')
    this.input.value = host ? '' : this.pendingInvite
  }

  setStep(step, message, output = '') {
    this.step = step
    this.error.hidden = true
    this.status.textContent = message
    this.status.dataset.phase = step
    this.tabs.hidden = step !== 'setup'
    this.reset.hidden = step === 'setup'
    this.share.hidden = !output
    this.output.value = output
    this.share.querySelector('small').textContent = ''
    this.share.querySelector('label').textContent = roomServer ? 'Room code'
      : this.host ? '1. Send this invitation' : 'Send this reply to the host'
    this.paste.hidden = !(step === 'setup' && !this.host || step === 'invite' && !roomServer)
    this.input.disabled = this.paste.hidden
    this.input.value = ''
    this.input.placeholder = roomServer ? '8 characters' : this.host ? 'Paste the guest’s reply' : 'Paste invite or link'
    this.paste.querySelector('label').textContent = roomServer ? 'Room code'
      : this.host ? '2. Paste the reply from your guest' : 'Invitation'
    const action = step === 'setup' ? this.host ? 'Create lobby' : 'Join lobby'
      : step === 'invite' && !roomServer ? 'Connect'
      : step === 'ready' && this.host ? 'Start race' : ''
    this.submit.querySelector('span').textContent = action
    this.submit.hidden = this.submit.disabled = !action
    this.note.hidden = step === 'ready'
    this.note.textContent = roomServer ? 'LAN only. Share the code with a driver on this trusted network.'
      : 'Direct WebRTC · Uses Cloudflare STUN. Invites and replies can contain IP addresses. Share privately.'
    this.panel.classList.toggle('lan-room',roomServer)
  }

  async copy() {
    const feedback = this.share.querySelector('small')
    try {
      await navigator.clipboard.writeText(this.output.value)
      feedback.textContent = 'Copied'
    } catch {
      this.output.focus()
      this.output.select()
      feedback.textContent = 'Text selected. Use your device’s Copy command.'
    }
  }

  async proceed() {
    if (this.submit.disabled) return
    const input = this.input.value.trim()
    if (this.step === 'ready') {
      if (this.lobby.start()) this.setStep('pending','Synchronizing the start…')
      return
    }
    this.submit.disabled = true
    this.error.hidden = true
    if (this.step === 'invite') {
      try { await this.lobby.accept(input) } catch (error) {
        this.error.textContent = error.message
        this.error.hidden = false
        this.submit.disabled = false
      }
      return
    }
    let code
    try {
      code = await (this.host ? this.lobby.create(this.info) : this.lobby.join(input, this.info))
    } catch { return } // The transport already reported an actionable status.
    if (!code || !this.visible || this.lobby.connected) return
    if (this.host) {
      const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
      this.setStep('invite',roomServer ? 'Waiting for the second driver…' : 'Keep this window open while your guest joins.',
        roomServer || local ? code : inviteURL(code))
    } else {
      this.setStep('reply','Waiting for the host to accept your reply…',code)
    }
  }

  update(phase,message) {
    if (phase === 'connecting') this.setStep('pending',message)
    if (phase === 'connected') {
      this.pendingInvite = ''
      this.invited = false
      if (inviteCode()) history.replaceState(history.state,'',location.pathname+location.search)
      this.setStep('ready',message)
    }
    if (phase === 'closed' || phase === 'error' || phase === 'disconnected') {
      if (this.racing && phase !== 'closed') {
        this.racing = false
        this.events.onLeave(message)
      } else if (!this.racing) this.events.onCancel?.()
      if (phase !== 'closed' && this.visible) {
        this.choose(this.host)
        this.error.textContent = message
        this.error.hidden = false
      }
    }
  }
}
