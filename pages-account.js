// Only the public game uses this bridge. Keep the password fields and the
// authenticated fetches together on the service origin, away from analytics.
const service = 'https://velocity-records.yaypasha.workers.dev'
const unavailable = 'Account service unavailable. Check your connection and retry.'

export function pagesAccount({busy, notice, signedIn}) {
  const frame = document.createElement('iframe')
  frame.id = 'accountFrame'
  frame.title = 'Driver account'
  frame.referrerPolicy = 'no-referrer'
  frame.hidden = true
  const loading = document.createElement('p')
  loading.textContent = 'Loading account form…'
  loading.hidden = true
  document.getElementById('accountForm').replaceWith(loading, frame)
  let connected = false, pending, ready
  let mode = '', disabled = false
  const heights = new Map()

  function show(next, locked) {
    mode = next
    disabled = locked
    loading.hidden = connected || !mode || !disabled
    // Restore each tab at its measured height before revealing it. Reusing
    // the shorter login frame briefly puts the signup button out of bounds.
    if (heights.has(mode)) frame.height = heights.get(mode)
    frame.hidden = !connected || !mode
    if (connected) frame.contentWindow.postMessage({mode, disabled, height:innerHeight}, service)
  }
  window.addEventListener('resize', () => { if (mode) show(mode, disabled) })
  window.addEventListener('message', event => {
    if (event.origin !== service || event.source !== frame.contentWindow) return
    const {type, value} = event.data ?? {}
    switch (type) {
      case 'ready':
        connected = true
        show(mode, disabled)
        ready?.()
        break
      case 'size':
        if (value.height > 0 && value.height < 2000) {
          heights.set(value.access, Math.ceil(value.height))
          if (mode === value.access) frame.height = heights.get(mode)
        }
        break
      case 'busy': busy(value); break
      case 'notice': notice(value); break
      case 'signedIn': signedIn(value); break
      case 'dismiss':
        if (mode) document.getElementById('dismiss').click()
        break
    }
  })

  function connect() {
    if (connected) return
    if (!pending) pending = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pending = null
        reject(Error(unavailable))
      }, 8000)
      ready = () => { clearTimeout(timeout); resolve() }
      frame.src = service + '/account'
    })
    return pending
  }

  async function send(action, body = {}) {
    await connect()
    return new Promise((resolve, reject) => {
      // One reply port per request so concurrent laps and board refreshes
      // cannot consume one another's results.
      const {port1, port2} = new MessageChannel()
      const timeout = setTimeout(() => {
        port1.close()
        reject(Error(unavailable))
      }, 11000)
      port1.onmessage = ({data}) => {
        clearTimeout(timeout)
        port1.close()
        if (data.error) reject(Object.assign(Error(data.error), {status:data.status}))
        else resolve(data.result)
      }
      frame.contentWindow.postMessage({action, body}, service, [port2])
    })
  }
  return {show, send}
}
