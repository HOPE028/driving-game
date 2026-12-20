import { avatars, driverName, loginName, nameHelp, validAvatar } from './driver-profile.js'
import { garageCars } from './cars.js'
import { tracks, trackInfo } from './tracks.js'
import { switches, rules } from './lap-conditions.js'
import { lapTime, stepSize } from './session.js'
import { OnlineLaps, request } from './online-laps.js'

const el = id => document.getElementById(id)
const guestKey = 'velocity.guestDriver'
const enabled = !!document.querySelector('meta[name="velocity-online"][content="enabled"]') &&
  (location.protocol === 'https:' || location.hostname === '127.0.0.1')

const pages = !enabled && location.origin === 'https://hope028.github.io' &&
  ['/driving-game/', '/driving-game/index.html'].includes(location.pathname)
const offline = pages ? '' : 'Online accounts and boards aren’t enabled on this host.'

function guestProfile() {
  try {
    const data = JSON.parse(localStorage.getItem(guestKey))
    const name = driverName(data?.name)
    if (name && validAvatar(data.avatar)) return {name, avatar:data.avatar}
  } catch {}
  return {}
}

function boardControls() {
  for (const {id,name} of tracks) el('boardTrack').add(new Option(name, id))
  for (const {id,name} of garageCars) el('boardCar').add(new Option(name, id))
  const controls = {track:el('boardTrack'), car:el('boardCar')}
  for (const [key, [title, off, on]] of Object.entries(switches)) {
    const label = document.createElement('label'), select = document.createElement('select')
    select.setAttribute('aria-label', title)
    select.add(new Option(off, 'false'))
    select.add(new Option(on, 'true'))
    label.append(title, select)
    el('boardFilters').append(label)
    controls[key] = select
  }
  return controls
}

const time = ticks => lapTime(ticks * stepSize)

function showBoard({own, rows, name}) {
  el('myTimes').hidden = !own
  if (own) el('myTimes').textContent = 'Personal best  ' + time(own.personal) +
    (own.ranked ? '   ·   Clean best  ' + time(own.ranked) + '  (#' + own.place + ')' : '   ·   No clean lap yet')
  el('worldTable').hidden = !rows.length
  const tbody = el('worldTable').tBodies[0]
  tbody.replaceChildren()
  for (const result of rows) {
    const tr = tbody.insertRow()
    tr.classList.toggle('mine', result.name === name)
    tr.insertCell().textContent = result.place
    tr.insertCell().textContent = avatars[result.avatar] + ' ' + (driverName(result.name) ?? 'Driver')
    tr.insertCell().textContent = time(result.ticks)
    tr.insertCell().textContent = result.place === 1 ? 'Best' :
      '+' + ((result.ticks - rows[0].ticks) * stepSize).toFixed(3)
  }
  el('boardNotice').textContent = rows.length ? 'Top ' + rows.length + ' for these conditions' :
    'No clean laps yet for these conditions.'
}

export function driverRecords(currentSetup, drivingLine) {
  let guest = guestProfile(), player = null, panel = '', access = 'login', avatar = 0
  let busy = false, sessionError = '', query = 0, lastSync = '', holdUntil = 0
  const controls = boardControls()
  if (pages) {
    for (const link of document.querySelectorAll('.onlineRoute')) link.hidden = false
    for (const selector of ['#boardFilters','.boardActions','#worldRules','#boardNotice'])
      document.querySelector(selector).hidden = true
  }
  const tabs = [...document.querySelectorAll('[data-access]')]
  const pictures = avatars.map((image, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = image
    button.onclick = () => choosePicture(i)
    el('driverPictures').append(button)
    return button
  })

  function choosePicture(id) {
    avatar = id
    pictures.forEach((b, i) => b.setAttribute('aria-pressed', i === id))
  }

  function updateHeader() {
    const {name, avatar} = player ?? guest
    el('driverLabel').textContent = name || (enabled || pages ? 'Sign in' : 'Profile')
    el('driverIcon').textContent = avatars[avatar ?? 0]
    el('driverButton').title = (name ? name + ' · ' : '') + (player ? 'Driver profile' : 'Guest profile')
    el('worldProfile').textContent = player?.name ?? (enabled ? 'Sign in' : 'Driver profile')
  }

  function showProfile(message = '') {
    updateHeader()
    if (panel !== 'profile') return
    const edit = !!player || !enabled || access === 'guest'
    const register = access === 'register'
    el('profileHeading').textContent = player?.name ?? (edit ? 'Guest driver' : register ? 'Create account' : 'Sign in')
    el('driverForm').hidden = !edit
    el('accountForm').hidden = edit
    el('accountTabs').hidden = !!player || !enabled
    el('signOut').hidden = !player
    el('registerHelp').hidden = !register
    el('loginPassword').autocomplete = register ? 'new-password' : 'current-password'
    el('accountSubmit').textContent = register ? 'Create account' : 'Sign in'
    tabs.forEach(b => b.setAttribute('aria-pressed', b.dataset.access === access))
    el('accountStats').hidden = !player?.stats
    if (player?.stats) {
      const {laps, clean, tracks, cars} = player.stats
      el('totalLaps').textContent = laps
      el('cleanLaps').textContent = clean
      el('totalTracks').textContent = tracks
      el('totalCars').textContent = cars
    }
    el('profileName').value = (player ?? guest).name ?? ''
    choosePicture((player ?? guest).avatar ?? 0)
    el('nameHint').textContent = nameHelp
    el('identityHint').textContent = (player ?
      'This is also your sign-in name. Changes appear on past records and in your next lobby. Stats count synced solo laps.' :
      'Guest names are saved on this device and shared with your lobby. Clear the field to race by seat number. Guest laps stay local.') + ' Lobby names and pictures are shared even on invite links and aren’t verified.'
    el('profileNotice').textContent = message || sessionError || (enabled ? '' : offline)
    el('retryProfile').hidden = !sessionError
  }

  function setBusy(value) {
    busy = value
    for (const b of el('profilePanel').querySelectorAll('form button, [data-access], #retryProfile'))
      b.disabled = value
  }

  function changePlayer(next) {
    if (player?.name !== next?.name) {
      lastSync = ''
      el('syncNotice').textContent = ''
      if (laps.run) laps.run.changed = true
    }
    player = next
    sessionError = ''
    updateHeader()
  }

  async function restore() {
    if (!enabled || busy) return
    setBusy(true)
    try {
      const data = await request('session')
      changePlayer(data.name ? data : null)
    } catch (error) {
      sessionError = error.message
    } finally {
      setBusy(false)
      showProfile()
    }
  }

  async function submit(action, body) {
    if (busy) return
    setBusy(true)
    el('profileNotice').textContent = 'Please wait…'
    try {
      const result = await request(action, body)
      if (action === 'logout') {
        changePlayer(null)
        access = 'login'
        el('loginName').value = ''
        showProfile('Signed out.')
      } else if (action === 'profile') {
        changePlayer({...player, ...result})
        showProfile('Profile saved.')
      } else {
        const data = await request('session')
        if (!data.name || data.name !== result.name) throw Error('Could not restore sign-in. Check that cookies are enabled.')
        changePlayer(data)
        el('loginName').value = ''
        showProfile()
      }
    } catch (error) {
      if (action === 'profile' && error.status === 401) {
        changePlayer(null)
        showProfile()
      }
      el('profileNotice').textContent = error.message
    } finally {
      setBusy(false)
    }
  }

  for (const tab of tabs) tab.onclick = () => {
    access = tab.dataset.access
    el('loginPassword').value = ''
    showProfile()
  }
  el('retryProfile').onclick = restore
  el('signOut').onclick = () => submit('logout', {})
  el('accountForm').onsubmit = event => {
    event.preventDefault()
    if (!enabled || busy) return
    const name = (access === 'register' ? driverName : loginName)(el('loginName').value)
    const password = el('loginPassword').value
    if (!name) return el('profileNotice').textContent = nameHelp
    if ([...password].length < 15 || [...password].length > 128)
      return el('profileNotice').textContent = 'Use a password with 15–128 characters.'
    el('loginPassword').value = ''
    submit(access, {name, password})
  }
  el('driverForm').onsubmit = event => {
    event.preventDefault()
    if (busy) return
    const input = el('profileName').value
    const name = driverName(input)
    if (!name && (input.trim() || player)) return el('profileNotice').textContent = nameHelp
    if (player) return submit('profile', {name, avatar, expectedName:player.name})
    guest = name ? {name,avatar} : {}
    try {
      localStorage.setItem(guestKey, JSON.stringify(guest))
      showProfile('Guest profile saved.')
    } catch { showProfile('Using this guest profile until you reload.') }
  }

  async function refresh() {
    const revision = ++query
    const setup = {car:controls.car.value, track:controls.track.value}
    for (const key of Object.keys(switches)) setup[key] = controls[key].value === 'true'
    const surface = trackInfo(setup.track).surface
    el('worldRules').textContent = (surface === 'asphalt' ?
      'All four wheels on tarmac. Avoid kerbs, grass and sand.' :
      'Keep all four wheels inside the ' + surface + ' road, including over jumps.') +
      ' Avoid walls, vehicles and obstacles. Keep the same settings from start to finish.'
    el('worldTable').hidden = el('myTimes').hidden = true
    el('boardNotice').textContent = enabled ? 'Loading times…' : offline
    el('refreshWorld').disabled = !enabled
    if (!enabled) return
    try {
      const data = await request('board', {rules, setup})
      if (revision !== query) return
      if (data.name !== (player?.name ?? null)) restore()
      showBoard(data)
    } catch (error) {
      if (revision === query) el('boardNotice').textContent = error.message
    }
  }

  el('refreshWorld').onclick = el('boardFilters').onchange = refresh
  el('useSetup').onclick = useSetup
  function useSetup() {
    for (const [key,value] of Object.entries(currentSetup())) controls[key].value = String(value)
    refresh()
  }

  const laps = new OnlineLaps(() => player?.name, drivingLine, (run, message, status) => {
    if (player?.name !== run.expectedName) return
    if (status === 401) {
      changePlayer(null)
      showProfile('Session changed. Sign in again.')
    }
    lastSync = message
    holdUntil = performance.now() + 5000
    el('syncNotice').textContent = 'Last sync · ' + message
    if (panel === 'world') refresh()
    if (panel === 'profile') restore()
  })

  updateHeader()
  restore()
  return {
    laps,
    enabled,
    multiplayer() {
      const {name,avatar} = player ?? guest
      return driverName(name) && validAvatar(avatar) ? {name,avatar} : {}
    },
    panel(id) {
      panel = id
      query++
      el('loginPassword').value = ''
      if (id === 'profile') {
        access = 'login'
        showProfile()
        restore()
      }
      if (id === 'world') useSetup()
    },
    hud(trial) {
      const status = el('worldStatus'), run = laps.run
      const reason = trial.invalidReason ?? trial.worldInvalidReason
      let text = ''
      if (!trial.duel && !trial.touring && trial.approachTicks === null) {
        if (trial.invalidReason && trial.invalidReason !== 'Wrong way') text = 'Lap skipped · ' + reason
        else if (reason) text = 'World skipped · ' + reason
        else if (run?.changed) text = 'Local only · Setup changed'
        else if (lastSync && performance.now() < holdUntil) text = lastSync
        else if (run?.failed) text = 'Local only · Offline'
        else if (run) text = 'World eligible'
        else if (player) text = 'Online from next lap'
      }
      if (status.textContent !== text) {
        status.textContent = text
        status.hidden = !text
        status.classList.toggle('eligible', text === 'World eligible')
      }
    }
  }
}
