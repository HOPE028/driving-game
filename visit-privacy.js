// The garage is public. Account, pairing, lobby and timing surfaces can
// contain player identities, invite links, QR codes and private form data.
const privateElements = [
  '.ph-no-capture', '[data-private]', 'form', 'input', 'select', 'textarea',
  '[contenteditable]', 'output', 'iframe', 'canvas', 'script', 'video', 'img',
  '#driverButton', '#profilePanel', '#worldPanel', '#worldStatus', '#timesPanel',
  '#wheelStart', '#phonePanel', '#lobbyPanel', '#settingsPanel', '#hud', '#replay',
  '#rivals', '#result', '#notice', '#pausePanel', '#controlsPanel', '#soundMixer'
]
const buttons = ['drive', 'drift', 'city', 'aiRace', 'multiplayer', 'cars', 'nextCar', 'prevCar',
  'chooseTrack', 'chooseDetail', 'weather', 'addWheel']
const garageControls = buttons.map(id => '#garage button#' + id)
const site = 'https://hope028.github.io/driving-game/'
const events = new Set(['$pageview', '$pageleave', '$autocapture', '$rageclick', '$snapshot',
  '$$heatmap', '$exception', '$web_vitals', '$feature_flag_called', 'game_started',
  'rating_shown', 'rating_sent', 'rating_dismissed'])
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const errorTypes = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError',
  'URIError', 'AggregateError', 'DOMException', 'WebAssembly.RuntimeError'])
const surveyEvents = {rating_shown:'survey shown', rating_sent:'survey sent', rating_dismissed:'survey dismissed'}
const isId = value => typeof value === 'string' && uuid.test(value)

// The SDK's heatmap buffer includes mouse movements and clicks outside the
// autocapture selectors. Only release a click we independently saw on a
// public control. Ignore the SDK's URL keys and all other point attributes.
export function garageHeatmap(browser) {
  const clicks = []
  function remember(e) {
    if (!e.isTrusted || !e.detail || !e.target.closest?.(garageControls.join(',')) ||
        e.target.closest(privateElements.join(','))) return
    if (clicks.length === 64) clicks.shift()
    clicks.push({x:e.clientX, y:e.clientY})
  }
  return {
    start() { browser.addEventListener('click', remember, true) },
    stop() {
      browser.removeEventListener('click', remember, true)
      clicks.length = 0
    },
    filter(data) {
      const approved = []
      for (const batch of Object.values(data || {})) {
        if (!Array.isArray(batch)) continue
        for (const point of batch) {
          if (point?.type !== 'click') continue
          const i = clicks.findIndex(c => c.x === point.x && c.y === point.y)
          if (i !== -1) approved.push({...clicks.splice(i, 1)[0], type:'click', target_fixed:point.target_fixed === true})
        }
      }
      clicks.length = 0
      return approved.length ? {[site]:approved} : null
    }
  }
}

function ratingProperties(input, properties, event) {
  if (!isId(input.surveyId)) return false
  properties.$survey_id = input.surveyId
  if (Number.isSafeInteger(input.iteration)) properties.$survey_iteration = input.iteration
  if (event === 'rating_sent') {
    if (!isId(input.questionId) || !isId(input.submissionId) ||
        !Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) return false
    properties.$survey_submission_id = input.submissionId
    properties.$survey_completed = true
    properties['$survey_response_' + input.questionId] = String(input.rating)
  }
  return true
}

// Rebuild the event instead of trying to enumerate every place that a URL,
// user property, DOM string, campaign parameter or referrer might appear.
function filterEvent(data, token, heatmap) {
  if (!events.has(data.event)) return null
  const input = data.properties || {}
  const properties = {token, $geoip_disable:true, $process_person_profile:false}
  for (const key of ['distinct_id', '$device_id', '$session_id', '$window_id', '$pageview_id']) {
    if (isId(input[key])) properties[key] = input[key]
  }
  if (data.event === '$snapshot') {
    // Replay is a separate rrweb stream. Its privacy controls must be applied
    // at recording time, before the SDK encodes the snapshot chunks.
    if (!Array.isArray(input.$snapshot_data) || !Number.isFinite(input.$snapshot_bytes)) return null
    properties.$snapshot_data = input.$snapshot_data
    properties.$snapshot_bytes = input.$snapshot_bytes
    properties.$snapshot_host = 'hope028.github.io'
  } else if (data.event === '$$heatmap') {
    properties.$heatmap_data = heatmap.filter(input.$heatmap_data)
    if (!properties.$heatmap_data) return null
  } else {
    properties.$current_url = site
    properties.$pathname = '/driving-game/'
    properties.$title = 'Velocity – Race to Win'
    for (const key of ['$viewport_width', '$viewport_height', '$screen_width', '$screen_height', '$prev_pageview_duration']) {
      if (Number.isFinite(input[key])) properties[key] = input[key]
    }
    if (data.event === '$exception') {
      const error = input.$exception_list?.[0]
      if (!error) return null
      const type = errorTypes.has(error.type) ? error.type : 'Error'
      properties.$exception_list = [{type, value:'Unhandled browser error'}]
    } else if (data.event === '$web_vitals') {
      for (const metric of ['CLS', 'FCP', 'INP', 'LCP']) {
        const key = '$web_vitals_' + metric + '_value'
        if (Number.isFinite(input[key]) && input[key] >= 0) properties[key] = input[key]
      }
    } else if (data.event === '$feature_flag_called') {
      const key = input.$feature_flag, variant = input.$feature_flag_response
      if (typeof key !== 'string' || !/^velocity-[a-z0-9-]{1,48}$/.test(key)) return null
      if (typeof variant !== 'boolean' && !['control', 'test', 'variant-a', 'variant-b'].includes(variant)) return null
      properties.$feature_flag = key
      properties.$feature_flag_response = variant
      properties['$feature/' + key] = variant
      if (isId(input.$feature_flag_request_id)) properties.$feature_flag_request_id = input.$feature_flag_request_id
    } else if (surveyEvents[data.event]) {
      if (!ratingProperties(input, properties, data.event)) return null
    } else if (data.event === '$autocapture' || data.event === '$rageclick') {
      if (!['click','rageclick'].includes(input.$event_type) || !Array.isArray(input.$elements)) return null
      const button = input.$elements.find(el => el.tag_name === 'button')
      if (!button || (button.attr__id && !buttons.includes(button.attr__id))) return null
      const element = {tag_name:'button'}
      if (buttons.includes(button.attr__id)) element.attr__id = button.attr__id
      if (Number.isInteger(button.nth_child)) element.nth_child = button.nth_child
      properties.$event_type = input.$event_type
      properties.$elements = [element]
    }
  }
  const event = {event:surveyEvents[data.event] || data.event, properties}
  if (data.timestamp instanceof Date) event.timestamp = data.timestamp
  if (isId(data.uuid)) event.uuid = data.uuid
  return event
}

export function posthogOptions(host, token, allowed, heatmap) {
  return {
    api_host: host,
    strict_script_versioning: true,
    require_subresource_integrity: true,
    persistence: 'localStorage',
    disable_persistence: false,
    cross_subdomain_cookie: false,
    person_profiles: 'never',
    save_campaign_params: false,
    save_referrer: false,
    disable_capture_url_hashes: true,
    mask_personal_data_properties: true,
    get_current_url: () => site,
    capture_pageview: true,
    capture_pageleave: true,
    request_batching: false,
    before_send: data => allowed() ? filterEvent(data, token, heatmap) : null,

    autocapture: {
      dom_event_allowlist: ['click'],
      element_allowlist: ['button'],
      css_selector_allowlist: garageControls,
      css_selector_ignorelist: [...privateElements, '.ph-no-autocapture', '[data-ph-no-autocapture]'],
      capture_copied_text: false,
      capture_value_css_selector_allowlist: []
    },
    mask_all_text: true,
    mask_all_element_attributes: true,
    rageclick: {css_selector_ignorelist:[...privateElements, '.ph-no-rageclick'], ignore_text_selection:true},
    capture_dead_clicks: false,
    capture_heatmaps: true,

    // Allow the project to enable masked DOM replay. Never record WebGL,
    // the clipboard, console or network bodies (including /api/velocity/).
    disable_session_recording: false,
    enable_recording_console_log: false,
    session_recording: {
      blockClass: 'ph-no-capture',
      blockSelector: privateElements.join(','),
      maskAllInputs: true,
      maskTextSelector: '*',
      maskAllElementAttributes: true,
      captureCanvas: {recordCanvas:false},
      captureJsonLd: false,
      recordCrossOriginIframes: false,
      recordHeaders: false,
      recordBody: false,
      maskCapturedNetworkRequestFn: () => null
    },
    capture_performance: {web_vitals:true, web_vitals_attribution:false, network_timing:false},
    capture_exceptions: {
      capture_unhandled_errors:true, capture_unhandled_rejections:true, capture_console_errors:false
    },
    opt_in_site_apps: false,
    disable_surveys: false,
    disable_surveys_automatic_display: true,
    disable_web_experiments: true,
    disable_conversations: true,
    advanced_disable_flags: false,
    advanced_disable_feature_flags: false
  }
}
