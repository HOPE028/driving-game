import { driverName, loginName, nameHelp } from './driver-profile.js'

// The password form and all API calls run on the account service origin.
export async function request(action, body = {}, headers = {}) {
  let result, response
  try {
    response = await fetch('/api/velocity/' + action, {
      method: 'POST', mode:'same-origin', redirect:'error',
      credentials:headers['X-Velocity-Session'] === 'temporary' ? 'omit' : 'same-origin',
      referrerPolicy:'strict-origin', cache:'no-store',
      headers: {'Content-Type':'application/json','X-Velocity':'1', ...headers},
      signal:AbortSignal.timeout(10000), body:JSON.stringify(body)
    })
    result = await response.json()
  } catch {
    throw Error('Service unavailable. Check your connection and retry.')
  }
  if (!response.ok) {
    const error = Error(result.error || 'Request failed.')
    error.status = response.status
    throw error
  }
  return result
}

// Used in the dedicated game and in the isolated form embedded on Pages.
export function accountForm(send, {busy, notice, signedIn}) {
  const form = document.getElementById('accountForm')
  const username = document.getElementById('loginName')
  const password = document.getElementById('loginPassword')
  const submit = document.getElementById('accountSubmit')
  let mode = ''

  form.onsubmit = async event => {
    event.preventDefault()
    if (!mode || submit.disabled) return
    const name = (mode === 'register' ? driverName : loginName)(username.value)
    const secret = password.value
    if (!name) return notice(nameHelp)
    if ([...secret].length < 15 || [...secret].length > 128)
      return notice('Use a password with 15–128 characters.')
    password.value = ''
    submit.disabled = true
    busy(true)
    notice('Please wait…')
    try {
      const result = await send(mode, {name, password:secret})
      const data = await send('session')
      if (!data.name || data.name !== result.name)
        throw Error('Could not restore sign-in. Check that cookies are enabled.')
      username.value = ''
      signedIn(data)
    } catch (error) {
      notice(error.message)
    } finally {
      submit.disabled = false
      busy(false)
    }
  }

  return function show(next, disabled) {
    if (mode !== next) password.value = ''
    mode = next
    form.hidden = !mode
    submit.disabled = disabled
    const register = mode === 'register'
    document.getElementById('registerHelp').hidden = !register
    password.autocomplete = register ? 'new-password' : 'current-password'
    submit.textContent = register ? 'Create account' : 'Sign in'
  }
}
