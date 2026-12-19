// The game never imports or waits for the Google tag.
const id = 'G-ESY1LLC47K'
const disabled = 'ga-disable-' + id
const preference = 'velocity.analytics'
const toggle = document.getElementById('visitToggle')
let started = false
let enabled = true

function start() {
  // Wait until the game has removed any invitation from the URL.
  if (!enabled || started || location.hash.startsWith('#race=')) return
  if (window[disabled] || window.gtag ||
      document.querySelector('script[src*="googletagmanager.com/"]')) return
  started = true
  window.dataLayer = window.dataLayer || []
  function gtag() { window.dataLayer.push(arguments) }
  window.gtag = gtag
  gtag('consent', 'default', {
    analytics_storage: 'granted', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  })
  gtag('js', new Date())
  // Use a fixed location and title even when the player changes circuits.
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

function apply() {
  toggle.checked = enabled
  if (started) window[disabled] = !enabled
  else if (enabled) start()
}

toggle.onchange = () => {
  enabled = toggle.checked
  try {
    localStorage.setItem(preference, enabled ? 'allow' : 'decline')
  } catch { /* This page only. */ }
  apply()
}

function restore() {
  // Honor declines saved by the old garage prompt as well as the switch.
  try { enabled = localStorage.getItem(preference) !== 'decline' } catch { /* Keep this page's choice. */ }
  apply()
}

document.getElementById('visitPrivacy').hidden = false
window.addEventListener('velocity:invite-consumed', start)
window.addEventListener('storage', e => {
  if (e.key === preference || e.key === null) restore()
})
window.addEventListener('pageshow', e => { if (e.persisted) restore() })
restore()
