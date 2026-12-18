import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {CARS} from '../cars.js'

test('Silvia loads the credited Sketchfab source used for the runtime steering split', () => {
  const spec = CARS.find(car => car.id === 's13')
  assert.equal(spec.rig, 'sketchfab-s13')
  const file = readFileSync(new URL('../' + spec.model, import.meta.url))
  // The cabin's triangle order is specific to this export.
  assert.equal(createHash('sha256').update(file).digest('hex'),
    'dfaeb3f181b5542832ea95e660f4ddc7c20f21aea086623b213e88b6f6b7eca9')
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
  const {author, license, source} = gltf.asset.extras
  assert.ok(author.startsWith('Lexyc16'))
  assert.ok(license.startsWith('CC-BY-NC-4.0'))
  assert.ok(gltf.images.every(image => image.bufferView != null && !image.uri))
  for (const name of ['index.html', 'CREDITS.md']) {
    const notice = readFileSync(new URL('../' + name, import.meta.url), 'utf8')
    assert.ok(notice.includes(source) && notice.includes('myedsu'))
  }
})

const notices = {
  laferrari: ['vecarz', 'CC-BY-NC-SA-4.0', /XENVOR/],
  countach: ['Lexyc16', 'CC-BY-NC-4.0', /Lexyc16/],
  aventador: ['BlackCube', 'CC-BY-4.0', /SDC PERFORMANCE.*CC BY-NC.*Ultramirage10/],
  gt3rs: ['Ddiaz Design', 'CC-BY-NC-SA-4.0', /CSR2.*GM25/],
}

// Exercise the exact files selected in the garage, without the original
// downloads, WebGL, or a network connection.
for (const [id, [author, license, sources]] of Object.entries(notices)) {
  test(id + ' ships an attributed, self-contained model with a working rig', () => {
    const spec = CARS.find(car => car.id === id)
    assert.equal(spec.rig, 'fleet')
    const file = readFileSync(new URL('../' + spec.model, import.meta.url))
    assert.equal(file.toString('ascii', 0, 4), 'glTF')
    assert.equal(file.readUInt32LE(4), 2)
    assert.equal(file.readUInt32LE(8), file.length)
    const end = 20 + file.readUInt32LE(12)
    const gltf = JSON.parse(file.toString('utf8', 20, end))
    const credit = gltf.asset.extras
    assert.ok(credit.author.startsWith(author))
    assert.ok(credit.license.startsWith(license))
    assert.ok(credit.source.startsWith('https://sketchfab.com/3d-models/'))
    assert.match(credit.upstream, sources)
    assert.ok(credit.changes)
    assert.equal(gltf.buffers.length, 1)
    assert.equal(gltf.buffers[0].byteLength, file.length - end - 8)
    assert.ok(!gltf.buffers[0].uri && gltf.images.every(image => !image.uri))
    const nodes = new Map(gltf.nodes.map(node => [node.name, node]))
    assert.ok(nodes.has('Body_Paint') && nodes.has('Body_Tail'))
    assert.ok(gltf.nodes.some(node => node.name.startsWith('Steer_')))
    assert.equal(gltf.scenes[gltf.scene].extras.steering.length, 4)
    for (const corner of ['FL', 'FR', 'RL', 'RR']) {
      const hub = nodes.get('Hub' + corner)
      const wheel = nodes.get('Wheel' + corner)
      assert.ok(hub.children.some(child => gltf.nodes[child] === wheel))
      assert.ok(wheel.children.some(child => gltf.nodes[child].mesh != null))
      const [x, y, z] = hub.translation
      assert.ok(corner[1] === 'L' ? x > 0 : x < 0)
      assert.ok(corner[0] === 'F' ? z > 0 : z < 0)
      assert.ok(Math.abs(2 * Math.abs(z) - spec.wheelbase) < .05 * spec.wheelbase)
      assert.ok(Math.abs(y - (z > 0 ? spec.frontWheelRadius : spec.wheelRadius)) < .04)
    }
  })
}
