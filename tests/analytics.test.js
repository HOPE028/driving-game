import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setupAnalytics } from '../analytics.js'
import { allowed, gamePage } from '../lobby-server.mjs'

const config = {posthogHost:'https://us.i.posthog.com', posthogToken:'phc_test'}
const tag = 'https://www.googletagmanager.com/gtag/js?id=G-ESY1LLC47K'
const sdk = 'https://us-assets.i.posthog.com/static/1.467.2/array.js'
const preference = 'velocity.analytics'
const disabled = 'ga-disable-G-ESY1LLC47K'

// Hold both remote scripts at append. Tests choose when the SDK finishes loading.
function page({settings = config, saved, suffix = '', blocked = false, account = false, fail,
    site = 'https://hope028.github.io/driving-game/', referrer = ''} = {}) {
  const scripts = [], elements = {}, store = new Map(), inits = [], captures = []
  if (saved) store.set(preference, saved)
  const document = {
    body:{dataset:{mode:'garage'}}, referrer,
    getElementById:id => elements[id] ??= {hidden:true},
    querySelector:s => account && s === 'meta[name="velocity-online"][content="enabled"]' ? {} : null,
    createElement:() => new EventTarget(),
    head:{append(script) {
      if (script.src === fail) throw new Error('Script blocked')
      scripts.push(script)
    }}
  }
  const win = Object.assign(new EventTarget(), {
    document, location:new URL(site + suffix),
    localStorage:{
      getItem:key => store.get(key) ?? null,
      setItem:(key, value) => store.set(key, value),
      removeItem:key => store.delete(key)
    }
  })
  if (blocked) Object.defineProperty(win, 'localStorage', {get() { throw new Error('Storage blocked') }})
  // Location exposes the full href but not URL's username/password fields.
  Object.defineProperties(win.location, {username:{value:undefined}, password:{value:undefined}})
  setupAnalytics(settings, win)
  const toggle = elements.visitToggle
  function choose(checked) {
    toggle.checked = checked
    toggle.onchange()
  }
  function emit(type, fields) {
    win.dispatchEvent(Object.assign(new Event(type), fields))
  }
  function play() {
    document.body.dataset.mode = 'drive'
    emit('velocity:play-start')
  }
  function load({out = false, brokenConsent = false} = {}) {
    win.posthog = {
      init(token, options) { inits.push(token); this.config = options; return this },
      onFeatureFlags(callback) { this.flags = callback; return () => { this.unsubscribed = true } },
      getFeatureFlag(key) { assert.equal(key, 'velocity-drive-label'); return 'test' },
      getActiveMatchingSurveys(callback) { this.surveys = callback },
      opt_out_capturing() { out = true },
      opt_in_capturing() { out = false },
      has_opted_out_capturing() {
        if (brokenConsent) throw Error('Cannot read SDK preference')
        return out
      },
      stopSessionRecording() { this.stopped = true },
      shutdown() { this.retired = true },
      set_config(options) { Object.assign(this.config, options) },
      capture(...args) { captures.push(args) }
    }
    const script = scripts.find(script => script.src === sdk)
    assert.match(script.integrity, /^sha384-[A-Za-z0-9+/]{64}$/)
    assert.equal(script.crossOrigin, 'anonymous')
    script.onload()
  }
  const urls = () => scripts.map(script => script.src).sort()
  return {win, elements, store, toggle, urls, inits, captures, choose, emit, play, load}
}

test('default visits load both providers and count only the first drive on this page', () => {
  const {toggle, urls, inits, captures, store, play, choose, win, load} = page()
  assert.equal(toggle.checked, true)
  assert.equal(store.has(preference), false)
  assert.deepEqual(urls(), [sdk, tag])
  load()
  assert.deepEqual(captures, [])
  play()
  play()
  assert.deepEqual(captures, [['game_started']])
  choose(false)
  assert.equal(store.get(preference), 'decline')
  assert.equal(win[disabled], true)
  assert.equal(win.posthog.has_opted_out_capturing(), true)
  assert.ok(win.posthog.stopped && win.posthog.config.disable_persistence)
  assert.equal(win.posthog.config.autocapture, false)
  assert.equal(win.posthog.config.before_send({event:'$pageview', properties:{}}), null)
  assert.equal(win.posthog.config.before_send({event:'$snapshot', properties:{$snapshot_data:[{}], $snapshot_bytes:2}}), null)
  const closed = win.posthog.config
  assert.equal(win.posthog.retired, true)
  choose(true)
  assert.equal(closed.fetch_options.signal.aborted, true)
  assert.equal(win.posthog.config.fetch_options.signal.aborted, false)
  assert.equal(win.posthog.config.capture_pageview, false)
  assert.equal(store.get(preference), 'allow')
  assert.equal(win[disabled], false)
  assert.equal(win.posthog.has_opted_out_capturing(), false)
  assert.equal(win.posthog.config.disable_persistence, false)
  assert.equal(win.posthog.config.disable_session_recording, false)
  assert.ok(win.posthog.config.autocapture)
  play()
  assert.deepEqual(captures, [['game_started']])
  assert.deepEqual(inits, [config.posthogToken, config.posthogToken])
  assert.deepEqual(urls(), [sdk, tag])
})

test('a saved decline suppresses both providers and re-enabling never backfills a drive', () => {
  const {toggle, urls, captures, choose, play, load} = page({saved:'decline'})
  assert.equal(toggle.checked, false)
  play()
  assert.deepEqual(urls(), [])
  choose(true)
  load()
  assert.deepEqual(captures, [])
  play()
  assert.deepEqual(captures, [['game_started']])
})

test('withdrawal during SDK loading cancels initialization and any pending drive', () => {
  const {inits, captures, choose, play, load, win} = page({saved:'allow'})
  play()
  choose(false)
  load()
  assert.equal(win[disabled], true)
  assert.deepEqual(inits, [])
  assert.deepEqual(captures, [])
  choose(true)
  assert.deepEqual(inits, [config.posthogToken])
  assert.deepEqual(captures, [])
})

test('a default visit cannot silently undo an existing PostHog opt-out', () => {
  const {win, load, choose, captures, play} = page()
  load({out:true})
  assert.equal(win.posthog.has_opted_out_capturing(), true)
  assert.equal(win.posthog.config.before_send({event:'$pageview'}), null)
  play()
  choose(false)
  choose(true)
  assert.equal(win.posthog.has_opted_out_capturing(), false)
  assert.deepEqual(captures, [])
  play()
  assert.deepEqual(captures, [['game_started']])
})

test('a failed consent read closes the filter, recorder and SDK persistence', () => {
  const {win, load, choose} = page()
  load({brokenConsent:true})
  assert.equal(win.posthog.stopped, true)
  assert.equal(win.posthog.config.disable_persistence, true)
  assert.equal(win.posthog.config.before_send({event:'$pageview'}), null)
  choose(false)
  assert.equal(win[disabled], true)
})

test('an invite consumed before the storage event sees the latest opt-out', () => {
  const {win, store, urls, emit} = page({suffix:'#race=012345'})
  store.set(preference, 'decline')
  win.location.hash = ''
  emit('velocity:invite-consumed')
  assert.deepEqual(urls(), [])
})

test('a private history entry blocks capture immediately and a later decline still expires GA cookies', () => {
  const {win, emit, load, choose} = page()
  load()
  win.location.href = 'https://hope028.github.io/account'
  assert.equal(win.posthog.config.before_send({event:'$pageview'}), null)
  emit('popstate')
  assert.equal(win.posthog.stopped, true)
  assert.equal(win[disabled], true)
  choose(false)
  assert.match(win.document.cookie, /Max-Age=0/)
})

test('a temporary fragment retires the old transport without overriding the saved choice', () => {
  const {win, store, emit, load, play, captures} = page()
  load()
  const old = win.posthog.config
  win.location.hash = '#private'
  emit('hashchange')
  assert.equal(old.fetch_options.signal.aborted, true)
  assert.equal(store.has(preference), false)
  assert.equal(win.posthog.has_opted_out_capturing(), false)
  win.location.hash = ''
  emit('hashchange')
  assert.equal(old.before_send({event:'$pageview'}), null)
  assert.equal(win.posthog.config.capture_pageview, false)
  play()
  assert.deepEqual(captures, [['game_started']])
})

test('an enabled drive before SDK readiness counts once, unless another tab has just declined', () => {
  for (const declined of [false, true]) {
    const {store, load, play, inits, captures} = page()
    play()
    if (declined) store.set(preference, 'decline')
    load()
    assert.equal(inits.length, declined ? 0 : 1)
    assert.deepEqual(captures, declined ? [] : [['game_started']])
  }
})

test('a saved allow waits for the invite to clear and checks the latest choice', () => {
  for (const withdraw of [false, true]) {
    const {win, urls, emit, choose} = page({saved:'allow', suffix:'#race=012345'})
    assert.deepEqual(urls(), [])
    if (withdraw) choose(false)
    win.location.hash = ''
    emit('velocity:invite-consumed')
    assert.deepEqual(urls(), withdraw ? [] : [sdk, tag])
  }
})

test('unsafe queries and arbitrary fragments suppress both providers', () => {
  for (const suffix of ['?v=lobby1&name=private', '?token=private', '?v=frames3&username=private', '#private']) {
    const {urls, play, emit} = page({saved:'allow', suffix})
    emit('velocity:invite-consumed')
    play()
    assert.deepEqual(urls(), [])
  }
})

test('the README Play link works without accepting extra parameters or bypassing a decline', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const site = readme.match(/\[Play [^\]]*\]\((https:\/\/hope028\.github\.io\/driving-game\/[^)]*)\)/)?.[1]
  assert.ok(site, 'Missing public Play link')
  const visit = page({site, saved:'allow'})
  assert.deepEqual(visit.urls(), [sdk, tag])
  visit.load()
  const options = visit.win.posthog.config
  assert.equal(options.capture_pageview, true)
  const view = options.before_send({event:'$pageview', properties:{$current_url:site}})
  assert.equal(view.properties.$current_url, 'https://hope028.github.io/driving-game/')
  assert.deepEqual(page({site, saved:'decline'}).urls(), [])
  for (const suffix of ['&name=private', '#private', '&v=ipad1']) {
    assert.deepEqual(page({site, suffix, saved:'allow'}).urls(), [])
  }
})

test('LAN and account builds exclude the public analytics loader and its configuration', () => {
  for (const meta of ['<meta name="apex-lobby">', '<meta name="velocity-online" content="enabled">']) {
    const html = gamePage(meta)
    assert.ok(html.includes(meta) && html.includes('id="gameModule"'))
    assert.ok(!/analytics\.js|setupAnalytics|posthogToken|phc_/.test(html))
  }
  for (const file of ['analytics.js', 'visit-privacy.js', 'visit-features.js']) {
    assert.equal(allowed.has(file), false)
  }
})

test('only the two public routes can load tags, with no incoming credentials or private referrer', () => {
  for (const site of ['http://localhost:8085/', 'https://account.example.invalid/driving-game/',
    'https://hope028.github.io/driving-game/steering.html', 'https://hope028.github.io/api/velocity/profile',
    'https://private@hope028.github.io/driving-game/']) {
    assert.deepEqual(page({site}).urls(), [])
  }
  assert.deepEqual(page({referrer:'https://example.invalid/profile?token=private'}).urls(), [])
  assert.deepEqual(page({account:true}).urls(), [])
  for (const suffix of ['index.html', '?v=lobby1', '?v=frames3']) {
    assert.deepEqual(page({suffix}).urls(), [sdk, tag])
  }
})

test('page and click events keep only public fields and SDK IDs, with no user properties', () => {
  const {win,load} = page()
  load()
  const options = win.posthog.config
  const uuid = '019a0000-0000-7000-8000-000000000001'
  const input = {
    distinct_id:uuid, $session_id:uuid, $device_id:'private', $referrer:'private',
    $current_url:'https://private.invalid/?password=private#race=012345',
    $initial_current_url:'private', $title:'private', username:'private', $set:{name:'private'},
    $input_value:'private', $event_type:'click', $elements:[
      {tag_name:'button', attr__id:'drive', attr__title:'private', $el_text:'private'},
      {tag_name:'div', attr__class:'private'}
    ]
  }
  for (const event of ['$pageview', '$pageleave', 'game_started', '$autocapture']) {
    const result = options.before_send({event, properties:input, $set_once:{login:'private'}})
    assert.equal(result.properties.distinct_id, uuid)
    assert.equal(result.properties.$current_url, 'https://hope028.github.io/driving-game/')
    assert.equal(result.properties.$process_person_profile, false)
    assert.equal(result.properties.$geoip_disable, true)
    assert.doesNotMatch(JSON.stringify(result), /private|012345|password|username|login/)
  }
  for (const event of ['$identify', '$exception', 'private']) {
    assert.equal(options.before_send({event, properties:input}), null)
  }
  assert.equal(options.before_send({event:'$autocapture', properties:{...input,$event_type:'submit'}}), null)
  assert.equal(options.before_send({event:'$autocapture', properties:{
    ...input, $elements:[{tag_name:'button',attr__id:'driverButton'}]
  }}), null)
  const replay = options.before_send({event:'$snapshot', properties:{
    ...input, $snapshot_data:[{type:3}], $snapshot_bytes:10
  }})
  assert.deepEqual(replay.properties.$snapshot_data, [{type:3}])
  assert.doesNotMatch(JSON.stringify(replay), /private|012345/)
  const fields = win.dataLayer.find(args => args[0] === 'config')[2]
  assert.equal(fields.page_referrer, '')
  assert.equal(fields.allow_google_signals, false)
  assert.equal(fields.page_location, 'https://hope028.github.io/driving-game/')
})

test('replay and autocapture exclude the login, multiplayer, phone and private data surfaces', () => {
  const {win,load} = page()
  load()
  const options = win.posthog.config
  const {autocapture, session_recording:replay} = options
  assert.equal(options.api_host, config.posthogHost)
  assert.equal(options.person_profiles, 'never')
  assert.ok(options.mask_all_text && options.mask_all_element_attributes)
  assert.deepEqual(autocapture.dom_event_allowlist, ['click'])
  assert.deepEqual(autocapture.element_allowlist, ['button'])
  assert.ok(autocapture.css_selector_allowlist.includes('#garage button#drive'))
  assert.equal(autocapture.capture_copied_text, false)
  for (const selector of ['.ph-no-capture', '[data-private]', 'form', 'input', 'select', 'textarea',
    '[contenteditable]', '#driverButton', '#profilePanel', '#worldPanel', '#worldStatus',
    '#lobbyPanel', '#wheelStart', '#phonePanel', '#hud', '#settingsPanel',
    '#pausePanel', '#controlsPanel', '#soundMixer']) {
    assert.ok(replay.blockSelector.split(',').includes(selector))
    assert.ok(autocapture.css_selector_ignorelist.includes(selector))
  }
  assert.ok(replay.maskAllInputs && replay.maskAllElementAttributes)
  assert.equal(replay.maskTextSelector, '*')
  assert.equal(replay.maskCapturedNetworkRequestFn({name:'/api/velocity/login', body:'private'}), null)
  for (const flag of [replay.recordBody, replay.recordHeaders, replay.captureCanvas.recordCanvas,
    options.enable_recording_console_log, options.capture_performance.network_timing,
    options.capture_performance.web_vitals_attribution, options.capture_exceptions.capture_console_errors,
    options.save_referrer, options.save_campaign_params]) assert.equal(flag, false)
})

test('experiment exposures are limited to public flag variants and stop on withdrawal', () => {
  const {win, elements, load, choose} = page()
  load()
  const client = win.posthog, {flags,config} = client
  assert.equal(config.advanced_disable_feature_flags, false)
  flags(['velocity-drive-label'])
  assert.equal(elements.driveLabel.textContent, 'Start')
  const exposure = (key, variant) => config.before_send({event:'$feature_flag_called', properties:{
    $feature_flag:key, $feature_flag_response:variant, $feature_flag_payload:'private', $set:{login:'private'}
  }})
  const result = exposure('velocity-drive-label','test')
  assert.equal(result.properties['$feature/velocity-drive-label'], 'test')
  assert.doesNotMatch(JSON.stringify(result), /private/)
  assert.equal(exposure('login','test'), null)
  assert.equal(exposure('velocity-drive-label','private'), null)
  choose(false)
  assert.ok(client.unsubscribed)
  assert.ok(config.advanced_disable_flags && config.disable_surveys)
  assert.equal(config.capture_heatmaps, false)
  assert.equal(config.capture_exceptions, false)
  assert.equal(config.capture_performance, false)
  assert.equal(exposure('velocity-drive-label','test'), null)
  choose(true)
  flags(['velocity-drive-label'])
  assert.equal(elements.driveLabel.textContent, 'Drive')
  client.flags(['velocity-drive-label'])
  assert.equal(elements.driveLabel.textContent, 'Start')
})

test('API rating survey uses fixed choices, excludes text and ignores late callbacks', () => {
  const {win,load,elements,choose,captures} = page()
  load()
  const {surveys,config} = win.posthog
  assert.equal(config.disable_surveys, false)
  assert.equal(config.disable_surveys_automatic_display, true)
  const survey = elements.visitSurvey
  const buttons = Array.from({length:6}, () => ({textContent:'private'}))
  survey.querySelectorAll = () => buttons
  const question = {id:crypto.randomUUID(),type:'rating',scale:5,question:'How would you rate Velocity?'}
  const match = {type:'api',id:crypto.randomUUID(),questions:[question],current_iteration:1}
  surveys([{...match, type:'popover'}, {...match,questions:[{...question,type:'open'}]}])
  assert.ok(survey.hidden)
  surveys([match])
  assert.equal(survey.hidden, false)
  survey.open = true
  survey.ontoggle()
  survey.onclick({target:buttons[3]})
  survey.onclick({target:buttons[2]})
  const events = captures.map(([event,properties]) => config.before_send({event,properties}))
  assert.deepEqual(events.map(e => e.event), ['survey shown','survey sent'])
  assert.equal(events[1].properties['$survey_response_' + question.id], '4')
  assert.equal(events[1].properties.$survey_completed, true)
  assert.doesNotMatch(JSON.stringify(events), /private|How would/)
  assert.equal(config.before_send({event:'rating_sent',properties:{...captures[1][1],rating:'private'}}), null)
  assert.equal(config.before_send({event:'survey sent',properties:{$survey_response:'private'}}), null)
  choose(false)
  choose(true)
  surveys([match])
  assert.ok(survey.hidden)
})

test('exception classes and numeric Web Vitals exclude stacks, messages, selectors and resource URLs', () => {
  const {win,load} = page()
  load()
  const config = win.posthog.config
  assert.ok(config.capture_performance.web_vitals)
  assert.ok(config.capture_exceptions.capture_unhandled_rejections)
  for (const type of ['TypeError','private']) {
    const result = config.before_send({event:'$exception',properties:{
      $exception_list:[{type,value:'private',stacktrace:{frames:[{filename:'private'}]}}],
      $exception_message:'private', $exception_source:'private'
    }})
    assert.equal(result.properties.$exception_list[0].type, type === 'private' ? 'Error' : type)
    assert.doesNotMatch(JSON.stringify(result), /private|stacktrace/)
  }
  const vitals = config.before_send({event:'$web_vitals',properties:{
    $web_vitals_FCP_value:101.5, $web_vitals_INP_value:'private', $web_vitals_LCP_event:{element:'private'}
  }})
  assert.equal(vitals.properties.$web_vitals_FCP_value, 101.5)
  assert.doesNotMatch(JSON.stringify(vitals), /private/)
  assert.equal(config.before_send({event:'$$heatmap', properties:{$heatmap_data:{
    'https://private.invalid/':[{type:'click',x:1,y:2}]
  }}}), null)
})

test('a decline in another tab applies on storage events and back-forward cache restores', () => {
  for (const [type, fields] of [['storage', {key:preference}], ['pageshow', {persisted:true}]]) {
    const {store, win, toggle, emit, play, load, captures} = page()
    load()
    store.set(preference, 'decline')
    emit(type, fields)
    assert.equal(toggle.checked, false)
    assert.equal(win[disabled], true)
    assert.equal(win.posthog.has_opted_out_capturing(), true)
    play()
    assert.deepEqual(captures, [])
  }
})

test('missing or invalid PostHog configuration leaves GA4 independent', () => {
  for (const settings of [
    {}, {posthogToken:config.posthogToken}, {posthogHost:config.posthogHost}, {...config, posthogToken:''},
    {...config, posthogToken:'phx_private'}, {...config, posthogHost:'http://us.i.posthog.com'},
    {...config, posthogHost:'https://us.i.posthog.com.example.invalid'}
  ]) {
    const {urls, play, elements} = page({settings})
    play()
    assert.equal(elements.visitPosthog.hidden, true)
    assert.deepEqual(urls(), [tag])
  }
})

test('blocked storage preserves an in-page withdrawal', () => {
  const {urls, toggle, captures, choose, emit, play, load} = page({blocked:true})
  assert.deepEqual(urls(), [sdk, tag])
  load()
  choose(false)
  emit('pageshow', {persisted:true})
  play()
  assert.equal(toggle.checked, false)
  assert.deepEqual(captures, [])
})

test('blocking either script leaves the other provider usable', () => {
  const ph = page({fail:tag})
  ph.load()
  ph.play()
  assert.deepEqual(ph.captures, [['game_started']])
  const ga = page({fail:sdk})
  assert.deepEqual(ga.urls(), [tag])
  ga.choose(false)
  assert.equal(ga.win[disabled], true)
})
