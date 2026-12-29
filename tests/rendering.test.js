import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, LinearMipmapLinearFilter, PerspectiveCamera, RepeatWrapping, Vector3} from '../vendor/three.core.min.js'
import {shutter} from '../motion-blur.js'
import {erosionMap, erosionPixels} from '../erosion.js'
import {harbourGrid} from '../wave-light.js'

function drive() {
  const camera = new PerspectiveCamera(57, 16/9, .1, 1200)
  const root = new Group()
  root.position.set(-1630, 4, 3165)
  root.rotation.y = .45
  camera.position.copy(root.position).add(new Vector3(0, 2, 7))
  const car = {speed: 36, spec: {width: 1.92, height: 1.37, length: 4.7}}
  const shot = {enabled: true, dt: 1/60, ride: {}, root, car}
  const {update, reset, uniforms} = shutter()
  function advance(level) {
    update(camera, shot, level)
    return uniforms.exposure.value.x
  }
  return {camera, shot, advance, reset, uniforms}
}

test('exposure follows distance travelled over the same shutter time at 30, 60 and 120 Hz', () => {
  for (const fps of [30, 60, 120]) {
    const {camera, shot, advance, uniforms} = drive()
    shot.dt = 1/fps
    assert.equal(advance(), 0)
    const previous = camera.position.clone()
    camera.position.z -= shot.car.speed * shot.dt
    const duration = advance() * shot.dt
    assert.ok(Math.abs(duration - 1/160) < 1e-10)
    const point = new Vector3(1, -2, -8)
    const clip = point.clone().applyMatrix4(uniforms.toPrevious.value)
    const world = point.clone().add(camera.position)
    const expected = world.clone().sub(previous).applyMatrix4(camera.projectionMatrix)
    assert.ok(clip.distanceTo(expected) < 1e-10)
    const local = point.applyMatrix4(uniforms.toVehicle.value)
    assert.ok(local.distanceTo(shot.root.worldToLocal(world)) < 1e-10)
    shot.strong = true
    assert.ok(advance() * shot.dt > duration)
    assert.ok(uniforms.exposure.value.x <= 1)
    const pairs = uniforms.exposure.value.z
    advance(2)
    assert.ok(uniforms.exposure.value.z < pairs)
  }
})

test('slow driving, a paused clock, camera cuts, recovery and a disabled pass leave a sharp frame', () => {
  const {camera, shot, advance, reset} = drive()
  advance()
  assert.ok(advance() > 0)
  shot.car.speed = 2
  assert.equal(advance(), 0)
  shot.car.speed = 58
  for (const dt of [0, -.01, .25, NaN]) {
    shot.dt = dt
    assert.equal(advance(), 0)
  }
  shot.dt = 1/60
  for (const cut of [
    () => { camera.rotation.y += Math.PI },
    () => { camera.position.x += 20 },
    () => { camera.fov += 9 },
    () => { camera.aspect += .1 },
    () => { shot.ride = {} },
    reset
  ]) {
    assert.ok(advance() > 0)
    cut()
    assert.equal(advance(), 0)
  }
  shot.enabled = false
  assert.equal(advance(), 0)
  shot.enabled = true
  assert.equal(advance(), 0)
  assert.ok(advance() > 0)
})

test('Gotham keeps a short exposure in traffic and uses five samples on Performance', () => {
  for (const fps of [30, 60, 90]) {
    const {advance, shot, uniforms} = drive()
    shot.gotham = true
    shot.dt = 1/fps
    shot.car.speed = 0
    assert.equal(advance(), 0)
    shot.car.speed = 3
    assert.equal(advance(), 0)
    shot.car.speed = 8
    const town = advance() * shot.dt
    shot.car.speed = 12
    assert.ok(town > 0 && town < 1/125)
    assert.ok(Math.abs(advance() * shot.dt - 1/125) < 1e-9)
    shot.car.speed = 35
    assert.ok(Math.abs(advance() * shot.dt - 1/160) < 1e-9)
    shot.lightweight = true
    assert.ok(advance() > 0)
    assert.equal(uniforms.exposure.value.z, 2)
    shot.enabled = false
    assert.equal(advance(), 0)
  }
})

test('Gotham Recovery limits streaks to one sample pair and restores the full exposure on exit', () => {
  for (const lightweight of [false, true]) {
    const {advance, shot, uniforms} = drive()
    shot.gotham = true
    shot.lightweight = lightweight
    const exposure = uniforms.exposure.value
    assert.equal(advance(3), 0)
    const normal = advance(3), limit = exposure.y
    assert.ok(normal > 0)
    assert.equal(exposure.z, 2)
    assert.equal(advance(4), normal)
    assert.equal(exposure.z, 1)
    const recovery = exposure.y
    assert.ok(recovery > 0 && recovery < limit)
    shot.strong = true
    assert.ok(advance(4) > normal)
    assert.ok(exposure.y > recovery && exposure.y < limit)
    assert.equal(exposure.z, 1)
    shot.strong = false
    assert.equal(advance(0), normal)
    assert.equal(exposure.y, limit)
    assert.equal(exposure.z, lightweight ? 2 : 3)
    shot.ride = {}
    assert.equal(advance(4), 0, 'A respawn still clears the exposure')
    shot.enabled = false
    assert.equal(advance(4), 0)
  }
})

test('a steered front wheel blurs about its axle while a locked rear wheel stays still', () => {
  const {shot, camera, advance, uniforms} = drive()
  const {axles, hubs} = uniforms
  shot.car.spec.frontWheelRadius = .324
  shot.car.spec.wheelRadius = .35
  shot.wheels = Array.from({length: 4}, () => {
    const hub = new Group(), rim = new Group()
    shot.root.add(hub)
    hub.add(rim)
    return {hub, rim}
  })
  const front = shot.wheels[0]
  front.hub.position.set(.85, .32, -1.3)
  front.hub.rotation.y = .21
  advance()
  front.rim.rotation.x = .76
  const fraction = advance()
  const centre = front.hub.getWorldPosition(new Vector3()).applyMatrix4(camera.matrixWorldInverse)
  assert.ok(centre.distanceTo(new Vector3().copy(hubs.value[0])) < 1e-9)
  assert.equal(hubs.value[0].w, .324)
  assert.ok(Math.abs(axles.value[0].x - Math.cos(.45+.21)) < 1e-10)
  assert.equal(axles.value[0].w, .76*fraction)
  assert.equal(axles.value[2].w, 0)
  front.rim.rotation.x += .8
  advance(2)
  assert.equal(axles.value[0].w, 0)
  front.hub.visible = false
  front.rim.rotation.x += .8
  advance()
  assert.equal(axles.value[0].w, 0)
})

test('erosion is repeatable, drains into low ground and preserves slope across both texture boundaries', () => {
  const map = erosionMap()
  const {width, height, data} = map.image
  assert.deepEqual(data, erosionPixels())
  assert.equal(map.wrapS, RepeatWrapping)
  assert.equal(map.wrapT, RepeatWrapping)
  assert.equal(map.generateMipmaps, true)
  assert.equal(map.minFilter, LinearMipmapLinearFilter)
  let low = 0, channels = 0, high = 0, uplands = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i+2] > 140) { low += data[i+3]; channels++ }
    if (data[i+2] < 40) { high += data[i+3]; uplands++ }
  }
  assert.ok(channels > width*height*.01 && uplands > channels)
  assert.ok(low/channels + 10 < high/uplands)
  for (const [axis, step, stride, span] of [[0, 1, width, width], [1, width, 1, height]]) {
    let checked = 0
    for (let j = 0; j < data.length/4/span; j++) {
      const i = j*stride
      const fall = data[4*(i + step*(span-1))+3] - data[4*(i + step)+3]
      if (Math.abs(fall) <= 2) continue
      assert.equal(Math.sign(data[4*i+axis] - 127.5), Math.sign(fall))
      checked++
    }
    assert.ok(checked > span/4)
  }
  const next = erosionMap()
  assert.notEqual(map, next)
  assert.equal(next.image.data, data)
  map.dispose()
  assert.equal(next.image.data, data)
  next.dispose()
})

test('harbour grids cover the far plane with most of the detail close to the driver', () => {
  const pitches = []
  for (const detailed of [false, true]) {
    const mesh = harbourGrid(detailed)
    const p = mesh.attributes.position
    const rows = Math.sqrt(p.count)
    const centre = (p.count - 1)/2
    assert.equal(Math.hypot(p.getX(centre), p.getY(centre)), 0)
    assert.ok(p.getX(rows-1) >= 1800 && p.getY(0) >= 1800)
    const pitch = p.getX(centre+1)
    assert.equal(pitch, p.getY(centre-rows))
    assert.ok(pitch > 0 && pitch < 1.5)
    for (let x = 1; x < rows; x++) assert.ok(p.getX(x) > p.getX(x-1))
    pitches.push(pitch)
    mesh.dispose()
  }
  assert.ok(pitches[1] < pitches[0])
})
