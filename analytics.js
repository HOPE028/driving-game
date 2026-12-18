// The game never imports or waits for the Google tag.
const id = 'G-ESY1LLC47K'
const disabled = 'ga-disable-' + id
const preference = 'velocity.analytics'
const choice = document.getElementById('visitChoice')
const toggle = document.getElementById('visitToggle')
let started = false
let allowed = false

function start() {
  // A returning player can have saved consent before the car or lobby is
  // ready. Wait until the game has consumed the invitation from the URL.
  if (!allowed || started || location.hash.startsWith('#race=')) return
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

function apply(value) {
  allowed = value === 'allow'
  choice.hidden = allowed || value === 'decline'
  toggle.textContent = allowed ? 'Turn off Google Analytics' : 'Allow Google Analytics'
  toggle.onclick = () => choose(allowed ? 'decline' : 'allow')
  if (started) window[disabled] = !allowed
  else if (allowed) start()
}

function choose(value) {
  try {
    // A full store must not keep an old grant if the longer value won't fit.
    if (value === 'decline') localStorage.removeItem(preference)
    localStorage.setItem(preference, value)
  } catch { /* This page only. */ }
  apply(value)
}

function restore() {
  let value
  try { value = localStorage.getItem(preference) } catch { /* No stored consent. */ }
  apply(value)
}

document.getElementById('visitAllow').onclick = () => choose('allow')
document.getElementById('visitDecline').onclick = () => choose('decline')
choice.addEventListener('keydown', event => {
  if (event.code === 'Space') event.stopPropagation()
})
document.getElementById('visitPrivacy').hidden = false
window.addEventListener('velocity:invite-consumed', start)
window.addEventListener('storage', e => {
  if (e.key === preference || e.key === null) restore()
})
window.addEventListener('pageshow', e => { if (e.persisted) restore() })
restore()
