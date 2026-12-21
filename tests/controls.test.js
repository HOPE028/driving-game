import test from 'node:test'
import assert from 'node:assert/strict'
import { Hardware } from '../controls.js'

function fixture(t, standard = true) {
  const pad = {
    id: standard ? 'Example controller' : 'Example racing wheel', index: 1, connected: true,
    mapping: standard ? 'standard' : '', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ value: 0 })),
  }
  const store = new Map()
  const localStorage = { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) }
  const devices = [null, pad]
  const navigator = { getGamepads: () => devices }
  for (const [key, value] of Object.entries({ navigator, localStorage })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const actions = []
  const hw = new Hardware(null, action => actions.push(action))
  hw.poll()
  return { pad, hw, actions, devices }
}

test('gamepad steering, triggers, handbrake and edge-triggered actions', t => {
  const { pad, hw, actions, devices } = fixture(t)
  assert.equal(hw.name, pad.id)
  pad.axes[0] = -.04
  assert.equal(hw.poll().steer, 0)
  pad.axes[0] = -1
  pad.buttons[7].value = 1
  pad.buttons[2].value = 1
  assert.deepEqual(hw.poll(), { steer: 1, throttle: 1, brake: 0, handbrake: 1, lookBehind: false })
  pad.axes[0] = 1
  pad.buttons[7].value = 0
  pad.buttons[6].value = .5
  pad.buttons[2].value = 0
  pad.buttons[1].value = 1
  const input = hw.poll()
  assert.equal(input.steer, -1)
  assert.equal(input.handbrake, 1)
  assert.ok(input.brake > .45 && input.brake <= .5)
  for (const index of [0, 9, 3, 5, 4, 8, 8]) {
    pad.buttons[index].value = 1
    hw.poll()
    hw.poll()
    pad.buttons[index].value = 0
    hw.poll()
  }
  assert.deepEqual(actions, ['start', 'pause', 'camera', 'up', 'down', 'reset', 'reset'])
  devices[1] = null
  assert.deepEqual(hw.poll(), { steer: 0, throttle: 0, brake: 0, handbrake: 0, lookBehind: false })
  assert.equal(hw.name, '')
  devices[1] = pad
  assert.equal(hw.poll().steer, -1)
  assert.equal(hw.name, pad.id)
})

test('R3 looks behind while held without interrupting driving or toggling the camera', t => {
  const { pad, hw, actions } = fixture(t)
  pad.buttons[7].value = 1
  pad.buttons[11].value = 1
  assert.equal(hw.poll().lookBehind, true)
  assert.deepEqual(hw.poll(), { steer: 0, throttle: 1, brake: 0, handbrake: 0, lookBehind: true })
  pad.buttons[11].value = 0
  assert.equal(hw.poll().lookBehind, false)
  pad.buttons[11].value = 1
  assert.equal(hw.poll().lookBehind, true)
  pad.connected = false
  assert.equal(hw.poll().lookBehind, false)
  assert.deepEqual(actions, [])
})

test('D-pad up holds city cruise and keeps a custom binding or a cleared slot', t => {
  const { pad, hw, devices } = fixture(t)
  const { cruise, ...older } = hw.mapping
  pad.buttons[12].value = 1
  assert.equal(hw.poll().cruise, true)
  pad.buttons[12].value = 0
  assert.ok(!hw.poll().cruise)
  for (const saved of [older, { ...older, up: cruise }, { ...older, cruise: [] }]) {
    localStorage.setItem('apex.controls.v1.' + hw.profile, JSON.stringify(saved))
    hw.select(pad, devices)
    pad.buttons[12].value = 1
    assert.equal(!!hw.poll().cruise, saved === older)
  }
})

test('L3 holds the horn beside gas and rear view, without stealing a saved L3 assignment', t => {
  const { pad, hw, devices, actions } = fixture(t)
  const { horn, ...older } = hw.mapping
  pad.buttons[10].value = pad.buttons[11].value = pad.buttons[7].value = 1
  assert.deepEqual(hw.poll(), { steer: 0, throttle: 1, brake: 0, handbrake: 0, lookBehind: true, horn: true })
  pad.buttons[10].value = 0
  assert.ok(!hw.poll().horn)
  for (const taken of [false, true]) {
    if (taken) older.up = horn
    localStorage.setItem('apex.controls.v1.' + hw.profile, JSON.stringify(older))
    hw.select(pad, devices)
    pad.buttons[10].value = 1
    assert.equal(!!hw.poll().horn, !taken)
  }
  assert.deepEqual(actions, ['up'])
})

test('older standard profiles gain R3 only when it is free', t => {
  const { pad, hw, actions, devices } = fixture(t)
  const { lookBehind, ...older } = hw.mapping
  pad.buttons[11].value = 1
  for (const taken of [false, true]) {
    if (taken) older.camera = lookBehind
    localStorage.setItem('apex.controls.v1.' + hw.profile, JSON.stringify(older))
    hw.select(pad, devices)
    assert.equal(hw.poll().lookBehind, !taken)
  }
  assert.deepEqual(actions, ['camera'])
})

test('a wheel can bind look behind without firing the previous command or triggering during setup', t => {
  const { pad, hw, actions } = fixture(t, false)
  pad.buttons[11].value = 1
  assert.equal(hw.poll().lookBehind, false)
  pad.buttons[11].value = 0
  for (const key of ['camera', 'lookBehind']) {
    hw.bind(key)
    pad.buttons[3].value = 1
    assert.equal(hw.poll().lookBehind, false)
    pad.buttons[3].value = 0
    hw.poll()
  }
  const saved = new Hardware(null, action => actions.push(action))
  pad.buttons[3].value = 1
  assert.equal(saved.poll().lookBehind, true)
  pad.buttons[3].value = 0
  assert.equal(saved.poll().lookBehind, false)
  assert.deepEqual(actions, [])
})

test('blocked or unavailable Gamepad API falls back to neutral input', t => {
  const { hw } = fixture(t)
  navigator.getGamepads = () => { throw new Error('denied') }
  assert.deepEqual(hw.poll(), { steer: 0, throttle: 0, brake: 0, handbrake: 0, lookBehind: false })
  assert.equal(hw.name, '')
  delete navigator.getGamepads
  const absent = new Hardware(null, () => {})
  assert.deepEqual(absent.poll(), { steer: 0, throttle: 0, brake: 0, handbrake: 0, lookBehind: false })
})

test('wheel calibration saves inverted steering and a shared pedal axis', t => {
  const { pad, hw } = fixture(t, false)
  pad.axes[2] = .08
  hw.bind('steer')
  for (const value of [.4, .94, .15, -.87, .08]) {
    pad.axes[2] = value
    hw.poll()
  }
  assert.equal(hw.poll().steer, 0)
  for (const [key, end] of [['throttle', -.83], ['brake', .96]]) {
    hw.bind(key)
    pad.axes[3] = end
    hw.poll()
    pad.axes[3] = 0
    hw.poll()
  }
  const saved = new Hardware(null, () => {})
  pad.axes[2] = -.87
  pad.axes[3] = -.83
  assert.deepEqual(saved.poll(), { steer: -1, throttle: 1, brake: 0, handbrake: 0, lookBehind: false })
  pad.axes[2] = .94
  pad.axes[3] = .96
  assert.deepEqual(saved.poll(), { steer: 1, throttle: 0, brake: 1, handbrake: 0, lookBehind: false })
})

test('direct F1 steering follows the calibrated device and resets with its bindings', t => {
  const { pad, hw, devices } = fixture(t, false)
  assert.equal(hw.poll().directWheel, undefined)
  hw.setDirectWheel(true)
  hw.bind('steer')
  for (const value of [.8, -.9, 0]) {
    pad.axes[2] = value
    assert.equal(hw.poll().directWheel, undefined)
  }
  pad.axes[2] = .8 * .51 // Half travel after the wheel's 2% dead zone.
  const saved = new Hardware(null, () => {})
  const input = saved.poll()
  assert.equal(input.directWheel, true)
  assert.ok(Math.abs(input.steer - .5) < 1e-10)

  devices[1] = { ...pad, id: 'Other wheel' }
  assert.equal(saved.poll().directWheel, undefined)
  devices[1] = pad
  assert.equal(saved.poll().directWheel, true)
  saved.setDirectWheel(false)
  assert.equal(new Hardware(null, () => {}).poll().directWheel, undefined)
  saved.setDirectWheel(true)
  saved.restoreDefaults()
  assert.equal(new Hardware(null, () => {}).poll().directWheel, undefined)
  assert.equal(saved.poll().steer, 0)
})

test('standalone pedals resting at +1 stay neutral and rebinding avoids duplicate commands', t => {
  const { pad, hw, actions } = fixture(t)
  pad.axes[3] = 1
  hw.bind('throttle')
  pad.axes[3] = -1
  hw.poll()
  pad.axes[3] = 1
  hw.poll()
  assert.equal(hw.poll().throttle, 0)
  pad.axes[3] = 0
  assert.ok(Math.abs(hw.poll().throttle - .5) < .02)
  hw.bind('up')
  pad.buttons[0].value = 1
  hw.poll()
  pad.buttons[0].value = 0
  hw.poll()
  assert.deepEqual(actions, [])
  pad.buttons[0].value = 1
  hw.poll()
  assert.deepEqual(actions, ['up'])
})
