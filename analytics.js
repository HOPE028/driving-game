// The game never imports or waits for the Google tag.
const id = 'G-ESY1LLC47K'
const disabled = 'ga-disable-' + id
const preference = 'velocity.analytics'
const choice = document.getElementById('visitChoice')
const toggle = document.getElementById('visitToggle')
let started = false

function start() {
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
  // One standard page view. Invites can still be in the URL at startup,
  // and the live document title changes when the player picks a circuit.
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
  const allowed = value === 'allow'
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
document.getElementById('visitPrivacy').hidden = false
window.addEventListener('storage', e => {
  if (e.key === preference || e.key === null) restore()
})
window.addEventListener('pageshow', e => { if (e.persisted) restore() })
restore()
