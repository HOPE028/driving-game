import { boardKey, lapSetup, rules } from './lap-conditions.js'

// No identifiers in the URL, credential cache in JS, cross-origin redirects
// or offline retry queue that could publish a lap under a different account.
export async function request(action, body = {}) {
  let result, response
  try {
    response = await fetch('/api/velocity/' + action, {
      method: 'POST', credentials:'same-origin', mode:'same-origin', redirect:'error',
      referrerPolicy:'strict-origin', cache:'no-store',
      headers: {'Content-Type':'application/json','X-Velocity':'1'},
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

// Only an actual solo line crossing starts a submission. The game never
// awaits networking and retains the existing local ghost/record pipeline.
export class OnlineLaps {
  constructor(getName, getLine, report, send = request) {
    Object.assign(this, {getName, getLine, report, send})
  }

  attach(trial) {
    this.reset()
    trial.onLapStart = () => this.begin(trial)
    trial.onLapFinish = () => this.finish(trial)
  }

  reset() {
    this.run = null
  }

  begin(trial) {
    this.reset()
    const expectedName = this.getName()
    if (!expectedName || trial.duel || trial.drift || trial.touring) return
    const setup = lapSetup(trial, this.getLine())
    if (!boardKey(setup)) return
    const run = this.run = {expectedName, setup, crashSimulator:!!trial.car.parts}
    run.start = this.send('start', {expectedName, setup, rules}).catch(error => {
      run.failed = true
      this.report(run, 'Local only · ' + error.message, error.status)
      return null
    })
  }

  // Called also on paused edits. A switch back cannot restore eligibility.
  check(trial) {
    const run = this.run
    if (!run || run.changed) return
    const setup = lapSetup(trial, this.getLine())
    if (boardKey(run.setup) !== boardKey(setup) || run.expectedName !== this.getName() ||
        run.crashSimulator !== !!trial.car.parts)
      run.changed = true
  }

  async finish(trial) {
    this.check(trial)
    const run = this.run
    this.reset()
    if (!run || trial.invalid || trial.duel || trial.drift || trial.touring) return
    if (run.changed) return this.report(run, 'Local only · Driver or setup changed')
    // Capture before the simulation resets state for the next lap.
    const {ticks, worldInvalidReason} = trial
    const start = await run.start
    if (!start || run.expectedName !== this.getName()) return
    try {
      const clean = worldInvalidReason === null
      await this.send('finish', {setup:run.setup, rules, id:start.id, ticks, valid:true, clean})
      this.report(run, clean ? 'World lap saved' : 'Personal only · ' + worldInvalidReason)
    } catch (error) {
      this.report(run, 'Sync failed · ' + error.message, error.status)
    }
  }
}
