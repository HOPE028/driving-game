import { accountForm, request } from './account.js?v=accounts3'

const game = 'https://hope028.github.io'
const post = (type, value) => parent.postMessage({type, value}, game)

// A browser may block all embedded storage. Probe before registration so
// the first session works even there, without saving a token in JS storage.
function acceptsCookies() {
  const flags = '; Path=/; Secure; SameSite=None; Partitioned'
  const probe = '__Host-velocity-check=1'
  try {
    document.cookie = probe + '; Max-Age=10' + flags
    const accepted = document.cookie.split(';').some(c => c.trim() === probe)
    document.cookie = probe + '; Max-Age=0' + flags
    return accepted
  } catch { return false }
}

function start() {
  const session = acceptsCookies() ? 'embedded' : 'temporary'
  let token
  async function send(action, body) {
    const headers = {'X-Velocity-Session':session}
    if (token) headers.Authorization = 'Bearer ' + token
    const result = await request(action, body, headers)
    if (action === 'login' || action === 'register') {
      token = result.token
      return {name:result.name}
    }
    if (action === 'logout') token = undefined
    return result
  }

  const show = accountForm(send, {
    busy: value => post('busy', value),
    notice: value => post('notice', value),
    signedIn: value => post('signedIn', value)
  })
  let access = ''
  new ResizeObserver(() => {
    if (access) post('size', {access, height:document.body.getBoundingClientRect().height})
  }).observe(document.body)
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      post('dismiss')
    }
  })
  window.addEventListener('message', async event => {
    if (event.origin !== game || event.source !== parent) return
    const {mode, disabled, height, action, body} = event.data ?? {}
    if (['', 'login', 'register'].includes(mode)) {
      access = mode
      const size = height <= 550 ? 42 : Math.max(56, Math.min(94, height * .078))
      document.documentElement.style.setProperty('--submit-height', size + 'px')
      show(mode, disabled)
      return
    }
    // Only the form inside this frame can register or log in.
    const [reply] = event.ports
    if (!reply || !['session','profile','logout','board','start','finish'].includes(action)) return
    try {
      reply.postMessage({result:await send(action, body)})
    } catch (error) {
      reply.postMessage({error:error.message, status:error.status})
    } finally {
      reply.close()
    }
  })
  post('ready')
}

if (parent !== window && parent === top) start()
