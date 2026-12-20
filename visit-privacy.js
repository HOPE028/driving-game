// The garage is public. Account, pairing, lobby and timing surfaces can
// contain player identities, invite links, QR codes and private form data.
const privateElements = [
  '.ph-no-capture', '[data-private]', 'form', 'input', 'select', 'textarea',
  '[contenteditable]', 'output', 'iframe', 'canvas', 'script', 'video', 'img',
  '#driverButton', '#profilePanel', '#worldPanel', '#worldStatus', '#timesPanel',
  '#wheelStart', '#phonePanel', '#lobbyPanel', '#settingsPanel', '#hud', '#replay',
  '#rivals', '#result', '#notice'
]
const buttons = ['drive', 'drift', 'aiRace', 'multiplayer', 'cars', 'nextCar', 'prevCar',
  'chooseTrack', 'chooseDetail', 'weather', 'addWheel']
const site = 'https://hope028.github.io/driving-game/'
const events = new Set(['$pageview', '$pageleave', '$autocapture', '$snapshot', 'game_started'])
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Rebuild the event instead of trying to enumerate every place that a URL,
// user property, DOM string, campaign parameter or referrer might appear.
function filterEvent(data, token) {
  if (!events.has(data.event)) return null
  const input = data.properties
  const properties = {token, $geoip_disable:true, $process_person_profile:false}
  for (const key of ['distinct_id', '$device_id', '$session_id', '$window_id', '$pageview_id']) {
    if (typeof input[key] === 'string' && uuid.test(input[key])) properties[key] = input[key]
  }
  if (data.event === '$snapshot') {
    // Replay is a separate rrweb stream. Its privacy controls must be applied
    // at recording time, before the SDK encodes the snapshot chunks.
    if (!Array.isArray(input.$snapshot_data) || !Number.isFinite(input.$snapshot_bytes)) return null
    properties.$snapshot_data = input.$snapshot_data
    properties.$snapshot_bytes = input.$snapshot_bytes
    properties.$snapshot_host = 'hope028.github.io'
  } else {
    properties.$current_url = site
    properties.$pathname = '/driving-game/'
    properties.$title = 'Velocity – Race to Win'
    for (const key of ['$viewport_width', '$viewport_height', '$screen_width', '$screen_height', '$prev_pageview_duration']) {
      if (Number.isFinite(input[key])) properties[key] = input[key]
    }
    if (data.event === '$autocapture') {
      if (input.$event_type !== 'click' || !Array.isArray(input.$elements)) return null
      const button = input.$elements.find(el => el.tag_name === 'button')
      if (!button || (button.attr__id && !buttons.includes(button.attr__id))) return null
      const element = {tag_name:'button'}
      if (buttons.includes(button.attr__id)) element.attr__id = button.attr__id
      if (Number.isInteger(button.nth_child)) element.nth_child = button.nth_child
      properties.$event_type = 'click'
      properties.$elements = [element]
    }
  }
  const event = {event:data.event, properties}
  if (data.timestamp instanceof Date) event.timestamp = data.timestamp
  if (typeof data.uuid === 'string' && uuid.test(data.uuid)) event.uuid = data.uuid
  return event
}

export function posthogOptions(host, token, allowed) {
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
    before_send: data => allowed() ? filterEvent(data, token) : null,

    autocapture: {
      dom_event_allowlist: ['click'],
      element_allowlist: ['button'],
      css_selector_allowlist: buttons.map(id => '#garage button#' + id),
      css_selector_ignorelist: [...privateElements, '.ph-no-autocapture', '[data-ph-no-autocapture]'],
      capture_copied_text: false,
      capture_value_css_selector_allowlist: []
    },
    mask_all_text: true,
    mask_all_element_attributes: true,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,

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
    capture_performance: false,
    capture_exceptions: false,
    opt_in_site_apps: false,
    disable_surveys: true,
    disable_web_experiments: true,
    disable_conversations: true,
    advanced_disable_flags: false,
    advanced_disable_feature_flags: true
  }
}
