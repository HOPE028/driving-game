import {garageHeatmap, posthogOptions} from './visit-privacy.js?v=insights1'
import {startFeatures} from './visit-features.js?v=insights1'

const id = 'G-ESY1LLC47K'
const disabled = 'ga-disable-' + id
const preference = 'velocity.analytics'
const sdk = 'https://us-assets.i.posthog.com/static/1.467.2/array.js'

function startGoogle(browser) {
  const {document} = browser
  browser.dataLayer = browser.dataLayer || []
  function gtag() { browser.dataLayer.push(arguments) }
  browser.gtag = gtag
  gtag('consent', 'default', {
    analytics_storage: 'granted', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  })
  gtag('js', new Date())
  gtag('config', id, {
    page_location: 'https://hope028.github.io/driving-game/',
    page_title: 'Velocity – Race to Win',
    page_referrer: '',
    ignore_referrer: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: 'none',
    cookie_path: '/driving-game/',
    cookie_prefix: 'velocity',
    cookie_expires: 0
  })
  const script = document.createElement('script')
  script.async = true
  script.referrerPolicy = 'no-referrer'
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
  document.head.append(script)
}

// Neither provider is a dependency of game startup. Only the public game
// imports this module. Never read configuration from a URL or a game profile.
export function setupAnalytics({posthogHost, posthogToken}, browser = window) {
  const {document, location} = browser
  if (document.querySelector('meta[name="velocity-online"][content="enabled"]') ||
      location.origin !== 'https://hope028.github.io' ||
      !['/driving-game/', '/driving-game/index.html'].includes(location.pathname)) return
  const toggle = document.getElementById('visitToggle')
  const configured = posthogHost === 'https://us.i.posthog.com' &&
    typeof posthogToken === 'string' && /^phc_[A-Za-z0-9_-]+$/.test(posthogToken)
  let enabled = true, googleStarted = false, unsaved = false
  let requested = false, sdkReady = false, client, active = false
  let pendingPlay = document.body.dataset.mode === 'drive', counted = false
  const heatmap = garageHeatmap(browser)
  let stopFeatures

  // The SDK has channels besides ordinary events (including replay metadata).
  // Only allow the exact public Play and invite versions. Wait for race-menu
  // to remove the entire fragment and skip arbitrary parameters or userinfo.
  function allowed() {
    return enabled && !location.hash && !location.username && !location.password &&
      ['', '?v=ipad1', '?v=lobby1', '?v=frames3'].includes(location.search) &&
      (!document.referrer || /^https?:\/\/[^/?#@]+\/?$/.test(document.referrer))
  }

  function play() {
    if (!configured || counted || !allowed()) return
    if (!active) { pendingPlay = true; return }
    counted = true
    try { client.capture('game_started') } catch { /* Blocked analytics. */ }
  }

  function syncPosthog() {
    if (!configured) return
    if (!allowed()) {
      pendingPlay = false
      if (!active) return
      active = false
      // Close the event filter first, including during a recorder flush.
      heatmap.stop()
      try { stopFeatures?.() } catch { /* Continue opting out. */ }
      try { client.stopSessionRecording() } catch { /* Recorder unavailable. */ }
      try { client.opt_out_capturing() } catch { /* Storage unavailable. */ }
      client.set_config({
        disable_persistence:true, autocapture:false, advanced_disable_flags:true,
        advanced_disable_feature_flags:true, disable_surveys:true, disable_session_recording:true,
        capture_heatmaps:false, rageclick:false, capture_performance:false, capture_exceptions:false
      })
      return
    }
    if (active) return
    if (!sdkReady) {
      if (requested || browser.posthog || document.querySelector('script[src*=".i.posthog.com/"]')) return
      requested = true
      const script = document.createElement('script')
      script.async = true
      script.crossOrigin = 'anonymous'
      script.referrerPolicy = 'no-referrer'
      script.src = sdk
      // Don't queue init or events in a third-party stub. A slow response
      // must consult the latest choice before the SDK can touch storage.
      script.onload = () => { sdkReady = true; restore() }
      document.head.append(script)
      return
    }
    const capturing = () => active && allowed()
    const options = posthogOptions(posthogHost, posthogToken, capturing, heatmap)
    active = true
    if (!client) client = browser.posthog.init(posthogToken, options)
    else client.set_config(options)
    if (client.has_opted_out_capturing()) client.opt_in_capturing({captureEventName:false})
    heatmap.start()
    stopFeatures = startFeatures(client, document, capturing)
    if (pendingPlay) play()
  }

  function apply() {
    toggle.checked = enabled
    const on = allowed()
    if (googleStarted) {
      const withdrawing = !enabled && !browser[disabled]
      browser[disabled] = !on
      if (withdrawing) {
        try {
          for (const name of ['velocity_ga', 'velocity_ga_' + id.slice(2)]) {
            document.cookie = name + '=; Max-Age=0; Path=/driving-game/'
          }
        } catch { /* Cookies blocked. */ }
      }
    }
    else if (on && !browser[disabled] && !browser.gtag &&
        !document.querySelector('script[src*="googletagmanager.com/"]')) {
      googleStarted = true
      try { startGoogle(browser) } catch { /* PostHog can still run. */ }
    }
    try { syncPosthog() } catch { active = false }
  }

  toggle.onchange = () => {
    enabled = toggle.checked
    try {
      browser.localStorage.setItem(preference, enabled ? 'allow' : 'decline')
      unsaved = false
    } catch { unsaved = true }
    apply()
  }

  function restore() {
    // No preference means on. Preserve the old prompt and settings choices.
    if (!unsaved) {
      try { enabled = browser.localStorage.getItem(preference) !== 'decline' } catch { /* This page only. */ }
    }
    apply()
  }

  document.getElementById('visitPosthog').hidden = !configured
  document.getElementById('visitPrivacy').hidden = false
  browser.addEventListener('velocity:play-start', play)
  browser.addEventListener('velocity:invite-consumed', apply)
  browser.addEventListener('hashchange', apply)
  browser.addEventListener('storage', e => {
    if (e.key === preference || e.key === null) {
      unsaved = false
      restore()
    }
  })
  browser.addEventListener('pageshow', e => { if (e.persisted) restore() })
  restore()
}
