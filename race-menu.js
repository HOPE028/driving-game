import {trackInfo,formatLength,quickRules} from './tracks.js'
import {layoutFor} from './layout.js'
import {outline,skyline} from './track-art.js'
import { CARS } from './cars.js'
import { finishes } from './vehicle-view.js'
import {defaultLaps,maxLaps,validLaps} from './session.js'
import { Lobby, driverLabel, inviteCode, inviteURL, roomServer } from './multiplayer.js'

const privateMarkup = `
  <h3>Private lobby</h3>
  <div class="small"><i class="flag"></i> <span id="lobbyTrack"></span><span id="lobbyRoute"></span></div>
  <div class="race-format"><span id="lobbyCount">2–3 drivers</span> <i></i> <span id="raceDistance"></span></div>
  <div id="lobbyActions" hidden>
    <button id="lobbyCar"><svg aria-hidden="true"><use href="#wheel"/></svg>Change car</button>
    <button id="lobbyChangeTrack"><svg aria-hidden="true"><use href="#checkered"/></svg>Change track</button>
    <button id="lobbySettings"><svg aria-hidden="true"><use href="#gear"/></svg>Settings</button>
  </div>
  <div class="race-grid">
    <div id="lobbyYou"><span>You</span><i></i><strong></strong></div>
    <div id="lobbyPaint" role="group" aria-label="Car paint" hidden><span>Paint</span></div>
    <div id="lobbyRival" hidden><span>Rival</span><i></i><strong></strong><button hidden>Remove</button></div>
    <div id="lobbyRival2" hidden><span>Rival</span><i></i><strong></strong><button hidden>Remove</button></div>
    <div id="lobbyWeather">
      <span>Weather</span><b></b>
      <select id="lobbyRain" aria-label="Weather" hidden>
        <option value="clear">Clear</option>
        <option value="rain">Rain</option>
      </select>
    </div>
    <div id="lapSetting">
      <span id="lapLabel">Race laps</span>
      <div id="lapPicker">
        <button type="button" id="lapMinus" aria-label="Decrease laps">−</button>
        <input type="number" inputmode="numeric" min="1" max="${maxLaps}" step="1" id="lobbyLaps" aria-labelledby="lapLabel">
        <button type="button" id="lapPlus" aria-label="Increase laps">+</button>
      </div>
      <strong id="guestLaps" aria-live="polite" hidden></strong>
    </div>
    <div>
      <span id="contactLabel">Vehicle contact</span>
      <select id="lobbyContact" aria-labelledby="contactLabel">
        <option value="off">No contact</option>
        <option value="on">Cars collide</option>
      </select>
      <strong id="guestContact" aria-live="polite" hidden></strong>
    </div>
    <div>
      <span id="crashLabel">Crash simulator</span>
      <select id="lobbyCrashSimulator" aria-labelledby="crashLabel">
        <option value="off">Off</option>
        <option value="on">On</option>
      </select>
      <strong id="guestCrashSimulator" aria-live="polite" hidden></strong>
    </div>
  </div>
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
`

const panelMarkup = `
  <h2>Multiplayer</h2>
  <div role="alert" id="lobbyError" hidden></div>
  <div class="lobby-modes">
    <div id="quickMatch">
      <div class="quick-course">
        <svg class="skyline" aria-hidden="true" viewBox="0 0 320 180" preserveAspectRatio="none">${skyline[quickRules.track]}</svg>
        <svg class="trackPreview" aria-hidden="true">
          <path/><path pathLength="100"/>
          <g class="startLine"><polyline/><polyline/></g>
        </svg>
        <span class="small"><i class="flag" data-track="${quickRules.track}"></i>${trackInfo(quickRules.track).name}</span>
      </div>
      <div class="quick-details">
        <h3>Quick match <span>${roomServer ? 'LAN' : 'Online'} 1v1</span></h3>
        <div class="race-format">${quickRules.laps} lap <i></i> Dry <i></i> No contact</div>
        <div class="race-grid">
          <div id="quickYou"><span>You</span><i></i><strong></strong></div>
          <div id="quickRival" hidden><span>Rival</span><i></i><strong></strong></div>
        </div>
        <p>${roomServer ? 'Race another driver on this LAN.' : 'Race another player anonymously.'} The countdown starts when both cars load.</p>
        <button class="primary" id="joinQueue">Join queue <svg aria-hidden="true"><use href="#go"/></svg></button>
      </div>
    </div>
    <div id="privateMatch">
      ${privateMarkup}
    </div>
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
  <div class="lobby-progress">
    <div id="lobbyStatus" role="status" tabindex="-1"></div>
    <span id="queueTime" role="timer" aria-label="Time in queue" hidden></span>
  </div>
  <button id="lobbyRetry" hidden>Retry loading</button>
  <button class="primary" id="lobbySubmit" hidden>Start race <svg><use href="#go"/></svg></button>
  <button id="lobbyEnd" hidden>End race for everyone</button>
  <div id="lobbyConfirm" hidden>
    <p role="alert"></p>
    <button>Cancel</button><button>Confirm</button>
  </div>
  <button id="lobbyReset" hidden>Leave lobby</button>
  <p id="lobbyNote"></p>
`

export class RaceMenu {
  constructor(events) {
    this.events = events
    this.menu = document.getElementById('menu')
    const panel = this.panel = document.createElement('section')
    panel.id = 'lobbyPanel'
    panel.classList.add('ph-no-capture')
    panel.hidden = true
    panel.innerHTML = panelMarkup
    this.menu.append(panel)
    const get = selector => panel.querySelector(selector)
    this.status = get('#lobbyStatus')
    this.quick = get('#quickMatch')
    this.queueTime = get('#queueTime')
    this.queueButton = get('#joinQueue')
    this.queueButton.onclick = () => this.findMatch()
    this.setup = get('#lobbySetup')
    this.share = get('#lobbyShare')
    this.input = get('#lobbyInput')
    this.output = get('#lobbyOutput')
    this.link = get('#lobbyLink')
    this.submit = get('#lobbySubmit')
    this.end = get('#lobbyEnd')
    this.confirm = get('#lobbyConfirm')
    const endRace = document.getElementById('endRace')
    endRace.onclick = this.end.onclick = e => this.ask(e.currentTarget,
      'End the race and bring everyone back to the lobby?', () => this.lobby.endRace())
    get('#lobbyConfirm button').onclick = () => this.cancel()
    this.reset = get('#lobbyReset')
    this.error = get('#lobbyError')
    this.note = get('#lobbyNote')
    this.join = get('#lobbyJoin')
    this.picker = get('#lapPicker')
    this.laps = get('#lobbyLaps')
    this.minus = get('#lapMinus')
    this.plus = get('#lapPlus')
    this.guestLaps = get('#guestLaps')
    this.contact = get('#lobbyContact')
    this.guestContact = get('#guestContact')
    this.crash = get('#lobbyCrashSimulator')
    this.guestCrash = get('#guestCrashSimulator')
    this.distance = get('#raceDistance')
    this.actions = get('#lobbyActions')
    this.car = get('#lobbyCar')
    this.track = get('#lobbyChangeTrack')
    this.car.onclick = () => document.getElementById('cars').click()
    this.track.onclick = () => events.openPanel('tracks')
    get('#lobbySettings').onclick = () => events.openPanel('settings')
    this.rain = get('#lobbyRain')
    this.rain.onchange = () => this.lobby.setRain(this.rain.value==='rain')
    this.retry = get('#lobbyRetry')
    this.retry.onclick = () => this.lobby.retryLoad()
    this.paint = get('#lobbyPaint')
    this.swatches = finishes.map(([name,color],paint) => {
      const button = document.createElement('button')
      button.title = button.ariaLabel = name
      button.style.setProperty('--paint',color)
      button.onclick = () => this.lobby.setCar(this.lobby.selection.car,paint)
      this.paint.append(button)
      return button
    })
    this.minus.onclick = () => this.chooseLaps(this.info.laps - 1)
    this.plus.onclick = () => this.chooseLaps(this.info.laps + 1)
    this.laps.onfocus = () => this.laps.select()
    this.laps.oninput = () => {
      const n = this.laps.valueAsNumber
      if (validLaps(n)) this.chooseLaps(n)
    }
    this.laps.onblur = () => {
      const n = this.laps.valueAsNumber
      this.chooseLaps(Number.isInteger(n) ? Math.min(maxLaps,Math.max(1,n)) : this.info.laps)
    }
    this.laps.onkeydown = e => { if (e.key==='Enter') this.laps.blur() }
    this.contact.onchange = () => {
      this.chooseContact(this.contact.value === 'on')
    }
    this.crash.onchange = () => this.chooseCrashSimulator(this.crash.value === 'on')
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
      try { await navigator.share({title:document.title,url:this.link.value}) }
      catch (err) { if (err.name !== 'AbortError') this.copy(this.link) }
    }
    this.submit.onclick = () => {
      if (this.lobby.start()) this.setStep('pending','Synchronizing the start…')
    }
    const leave = () => {
      const quick = this.lobby.quick
      this.lobby.close()
      this.prepare()
      if (quick) this.queueButton.focus()
    }
    this.reset.onclick = () => {
      if (!this.lobby.quick && this.lobby.host && this.lobby.players.size>1) {
        this.ask(this.reset,'Leaving as host closes this lobby for everyone. Leave lobby?',leave)
      } else leave()
    }
    this.menu.addEventListener('close', () => {
      if (!this.menu.open && this.visible) this.close()
    })
    this.lobby = new Lobby({
      onTrack: events.onTrack,
      onCar: events.onCar,
      onStatus: (phase, message) => this.update(phase, message),
      onInvitation: () => this.showInvite(this.status.dataset.phase),
      validCar: info => CARS.some(car => car.id === info.car) && !!finishes[info.paint],
      onPeer: (info,seat) => events.onPeer(info,seat),
      onRemove: seat => events.onRemove(seat),
      onWithdraw: seat => events.onWithdraw(seat),
      onReturn: () => {
        this.racing = false
        this.visible = true
        events.onReturn()
        events.openPanel('lobby')
      },
      onStart: (deadline,laps) => {
        this.stopClock()
        this.output.value = this.link.value = ''
        this.visible = false
        this.racing = true
        events.onStart(deadline,laps)
      },
      onState: (state,seat) => events.onState(state,seat)
    })
  }

  ask(button,message,action) {
    this.asked = button
    button.after(this.confirm)
    this.confirm.querySelector('p').textContent = message
    this.confirm.querySelector('button:last-child').onclick = () => {
      this.cancel()
      action()
    }
    this.confirm.hidden = false
    this.confirm.querySelector('button').focus()
  }

  cancel() {
    this.confirm.hidden = true
    this.asked?.focus()
    this.asked = null
  }

  driver(id, info, label) {
    const row = this.panel.querySelector('#'+id)
    const profile = driverLabel(info)
    row.querySelector('span').textContent = profile ? label+'\n'+profile : label
    row.querySelector('strong').textContent = CARS.find(car => car.id === info.car)?.name ?? 'Unknown car'
    row.querySelector('i').style.background = finishes[info.paint]?.[1] ?? 'transparent'
    row.hidden = false
  }

  weather(rain) {
    const text = this.panel.querySelector('#lobbyWeather b')
    text.textContent = rain == null ? 'Chosen by host' : rain ? 'Rain' : 'Clear'
  }

  open(info) {
    if (!this.courseDrawn) {
      outline(this.quick.querySelector('.trackPreview'),layoutFor(quickRules.track))
      this.courseDrawn = true
    }
    this.visible = true
    this.info = {...info, laps:defaultLaps, contact:false, crashSimulator:false}
    this.prepare()
    this.events.openPanel('lobby')
    // A link opens directly into the room with the last selected car.
    // Consume the fragment once so a refresh won't rejoin a stale session.
    if (location.hash.startsWith('#race=')) {
      const code = inviteCode()
      history.replaceState(history.state,'',location.pathname+location.search)
      window.dispatchEvent(new Event('velocity:invite-consumed'))
      if (code) this.enter(false,code)
      else this.report('This invitation is invalid. Ask for a new six-digit code.')
    }
  }

  close() {
    this.stopClock()
    this.visible = false
    this.lobby.close()
    this.racing = false
    this.code = this.input.value = this.output.value = this.link.value = ''
  }

  prepare() {
    this.stopClock()
    this.code = ''
    this.weather(this.info.rain)
    this.input.value = ''
    this.join.disabled = true
    this.setStep('setup','')
  }

  findMatch() {
    if (!this.visible || this.setup.hidden) return
    const start = performance.now()
    this.queueTime.hidden = false
    this.queueTime.textContent = '0:00'
    this.clock = setInterval(() => {
      const seconds = Math.floor((performance.now()-start)/1000)
      this.queueTime.textContent = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    },1000)
    this.lobby.findMatch(this.info).catch(error=>{
      // Connection errors go through update(). A validation failure can
      // happen before a link is opened or any status is published.
      if (this.visible && !this.setup.hidden && this.error.hidden) {
        this.stopClock()
        this.report(error.message)
      }
    })
    this.menu.scrollTop = 0
    this.reset.focus({preventScroll:true})
  }

  stopClock() {
    clearInterval(this.clock)
    this.queueTime.hidden = true
  }

  chooseLaps(n) {
    if (this.picker.hidden || !this.visible) return
    const setup = !this.setup.hidden
    if (n !== this.info.laps && (setup || this.lobby.setLaps(n))) this.info.laps = n
    this.showRules(setup)
  }

  chooseContact(enabled) {
    if (this.contact.hidden || !this.visible) return
    const setup = !this.setup.hidden
    if (setup || this.lobby.setContact(enabled)) this.info.contact = enabled
    this.showRules(setup)
  }

  chooseCrashSimulator(enabled) {
    if (this.crash.hidden || !this.visible || typeof enabled !== 'boolean') return
    const setup = !this.setup.hidden
    if (setup || this.lobby.setCrashSimulator(enabled)) this.info.crashSimulator = enabled
    this.showRules(setup)
  }

  // What the phone's menu shows while this panel is open.
  get state() {
    if (!this.visible) return null
    const {lobby} = this, setup = !this.setup.hidden
    const {track,laps,contact,crashSimulator} = setup ? this.info : lobby
    return {
      quick:!setup && lobby.quick ? 1 : undefined,
      setup:+setup, host:+!!lobby.host, code:this.share.hidden ? '' : this.code, text:this.status.textContent,
      error:this.error.hidden ? '' : this.error.textContent,
      edit:+!this.picker.hidden, start:+!this.submit.hidden, me:lobby.seat ?? 0,
      editCar:+!!lobby.canEditCar, editRules:+!!lobby.canEditTrack,
      track:track ?? null, laps:laps ?? null, contact:contact ?? null,
      crashSimulator:crashSimulator ?? null,
      rain:setup ? this.info.rain : lobby.quick ? quickRules.rain : lobby.players.get(0)?.rain ?? null,
      drivers:setup ? [] : [...lobby.players].sort(([a],[b])=>a-b).map(([seat,{car,paint}]) => [seat,car,paint])
    }
  }

  showRules(setup) {
    const {track,laps,contact,crashSimulator} = setup ? this.info : this.lobby
    const {canEditCar,canEditRules,canEditTrack,players,seat,host,inRace} = this.lobby
    const assigned = !setup && players.has(seat)
    const editable = setup || canEditRules
    this.actions.hidden = !assigned
    this.car.hidden = !canEditCar
    this.track.hidden = !host || inRace
    this.track.disabled = !canEditTrack
    this.track.title = !canEditTrack && canEditRules ? 'All drivers need the latest game to change tracks' : ''
    this.paint.hidden = !canEditCar
    if (assigned) {
      this.swatches.forEach((b,i)=>b.setAttribute('aria-pressed',players.get(seat).paint===i))
      this.rain.value = players.get(0).rain ? 'rain' : 'clear'
    }
    this.rain.hidden = !canEditRules
    this.panel.querySelector('#lobbyWeather b').hidden = !!canEditRules
    this.picker.hidden = !editable
    this.guestLaps.hidden = editable
    this.contact.hidden = !editable
    this.guestContact.hidden = editable
    this.contact.value = contact ? 'on' : 'off'
    this.crash.hidden = !editable
    this.guestCrash.hidden = editable
    this.crash.value = crashSimulator ? 'on' : 'off'
    if (editable) {
      if (this.laps.value !== String(laps)) this.laps.value = laps
      this.minus.disabled = laps <= 1
      this.plus.disabled = laps >= maxLaps
    } else {
      this.guestLaps.textContent = laps ? String(laps) : 'Chosen by host'
      this.guestContact.textContent = contact == null ? 'Chosen by host' : this.contact.selectedOptions[0].label
      this.guestCrash.textContent = crashSimulator == null ? 'Chosen by host' : this.crash.selectedOptions[0].label
    }
    this.distance.textContent = track && laps ? formatLength(layoutFor(track).length * laps) : 'Joining…'
  }

  showDrivers(setup) {
    const {players,seat} = this.lobby
    const assigned = !setup && players.has(seat)
    const others = assigned ? [...players.keys()].filter(n=>n!==seat).sort((a,b)=>a-b) : []
    const circuit=trackInfo(assigned ? this.lobby.track : this.info.track)
    this.panel.querySelector('#lobbyTrack').textContent=circuit.name
    this.panel.querySelector('#privateMatch .flag').dataset.track=circuit.id
    this.panel.querySelector('#lobbyCount').textContent = assigned ? players.size+' / 3 drivers' : '2–3 drivers'
    this.driver('lobbyYou',assigned ? players.get(seat) : this.info,assigned ? 'D'+(seat+1)+' · You' : 'You')
    for (const [i,id] of ['lobbyRival','lobbyRival2'].entries()) {
      const n = others[i]
      if (n===undefined) this.panel.querySelector('#'+id).hidden = true
      else {
        const {inRace,returned,host,pending} = this.lobby
        const driver = 'D'+(n+1)
        const state = inRace ? (returned.has(n) ? ' · Lobby' : ' · On track') : n===0 ? ' · Host' : ''
        this.driver(id,players.get(n),driver+state)
        const remove = this.panel.querySelector('#'+id+' button')
        remove.hidden = !host || !!pending || inRace
        remove.setAttribute('aria-label','Remove '+driver+' from lobby')
        remove.onclick = () => this.ask(this.panel.querySelector('#privateMatch .race-grid'),
          'Remove '+driver+' from this lobby?', () => this.lobby.kick(n))
      }
    }
    if (assigned) this.weather(players.get(0).rain)
  }

  setStep(step, message) {
    const setup = step==='setup', quick = !setup && this.lobby.quick
    this.panel.classList.toggle('choosing',setup)
    this.panel.classList.toggle('queued',quick)
    this.quick.hidden = !setup && !quick
    this.queueButton.hidden = !setup
    this.panel.querySelector('#privateMatch').hidden = quick
    if (setup || quick) {
      this.driver('quickYou',quick ? this.lobby.info : {...this.info,name:''},'You')
      const rival = quick && this.lobby.players.get(this.lobby.host ? 1 : 0)
      if (rival) this.driver('quickRival',rival,'Rival')
      else this.panel.querySelector('#quickRival').hidden = true
      if (quick && step!=='searching') this.stopClock()
    }
    this.confirm.hidden = true
    if (!quick) this.showDrivers(setup)
    this.showRules(setup)
    this.error.hidden = true
    this.status.textContent = message
    this.status.dataset.phase = step
    this.retry.hidden = !this.lobby.loadFailed || step==='setup'
    this.panel.querySelector('#lobbyRoute').textContent = step==='ready'
      ? (roomServer ? 'LAN' : this.lobby.link.mode) : ''
    this.setup.hidden = !setup
    this.reset.hidden = !this.setup.hidden
    this.reset.textContent = quick ? (step==='searching' ? 'Cancel search' : 'Leave match') : 'Leave lobby'
    this.end.hidden = step !== 'racing' || !this.lobby.host
    this.submit.hidden = step !== 'ready' || !this.lobby.host
    this.showInvite(step)
  }

  showInvite(step) {
    const {host,players,pending,inRace,inviting} = this.lobby
    const open = this.code && host && players.size<3 && !pending && !inRace && step!=='setup'
    const shareable = open && inviting
    this.share.hidden = !shareable
    this.panel.classList.toggle('can-invite',!!shareable)
    this.share.querySelector('small').textContent = ''
    this.link.hidden = true
    this.output.value = shareable ? this.code : ''
    this.link.value = shareable ? inviteURL(this.code) : ''
    this.note.hidden = step !== 'setup' && step !== 'invite' && !(open && !inviting) && step !== 'racing'
    this.note.textContent = open && !inviting ? 'Invites unavailable. Connected drivers can still race.'
      : step === 'racing' ? 'Your seat is saved. Change cars and race options when everyone is back.'
      : roomServer ? 'Use the same LAN server as your friend.'
      : step === 'invite' ? 'Share this code with up to two friends. It expires after 5 minutes without guests.'
      : 'Private lobbies share your driver profile. Only join friends you trust.'
  }

  report(message) {
    this.error.textContent = message
    this.error.hidden = false
    this.error.scrollIntoView({block:'nearest'})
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
      if (!code || !this.visible) return
      this.code = code
      this.setStep('invite','Waiting for friends…')
    } catch { /* Lobby.update already reported the failure. */ }
  }

  update(phase,message) {
    if (phase === 'searching') this.setStep('searching',message)
    if (phase === 'connecting') this.setStep('pending',message)
    if (phase === 'waiting') this.setStep(this.lobby.host?'invite':'pending',message)
    if (phase === 'connected') this.setStep('ready',message)
    if (phase === 'racing') this.setStep('racing',message)
    if (phase === 'closed' || phase === 'error' || phase === 'disconnected') {
      if (this.racing && phase !== 'closed') {
        this.racing = false
        this.events.onLeave(message)
      } else if (!this.racing) this.events.onCancel?.()
      if (phase !== 'closed' && this.visible) {
        this.prepare()
        this.report(message)
        if (this.panel.hidden) this.events.openPanel('lobby')
      }
    }
  }
}
