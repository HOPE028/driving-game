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

// Runtime conversions depend on the artist's original node layout. Check
// both the exact downloads and the public notices that travel with them.
for (const [id, author, title, hash, asset = 'model'] of [
  ['batmobile', 'Fr3akShow', 'Batman Begins Batarang',
    'de1ccf4ed4bae88414c981bb504215a78a0d7ea7e829629fd253b3764780ab2d', 'cabin'],
  ['batmobile', 'Ander Artola', 'The Batmobile from The Batman movie',
    'ece747489a870df8c5b20c423873fc53a62bba12089bc1f295a15e214a256aef'],
  ['sti', 'iammoney45', '2006 Subaru Impreza WRX STI',
    '8b251847b4c42cd16b12014a3a7425edc6bbf93853fb7b94afbb8f5dd59ea9f1'],
  ['raptor', 'Samantha Smith', 'Ford Raptor 2017',
    '8605acce81216b0c7b5af91fc83da4816eb6e42b42ad1de96ee0f9bedb5a3ce4'],
  ['f1', 'luis.adrian.villagrana', 'Formula 1 2022 Car',
    '3bc57199b9aeb0befb979de610167aec28069816011822eaa0d14b009762bba7'],
]) {
  test(id + ' ' + asset + ' retains its CC BY source and acknowledges the adaptation', () => {
    const spec = CARS.find(car => car.id === id)
    const file = readFileSync(new URL('../' + spec[asset], import.meta.url))
    assert.equal(createHash('sha256').update(file).digest('hex'), hash)
    const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
    const credit = gltf.asset.extras
    assert.equal(credit.title, title)
    assert.ok(credit.author.startsWith(author))
    assert.ok(credit.license.startsWith('CC-BY-4.0 '))
    assert.ok(gltf.buffers.every(buffer => !buffer.uri))
    for (const name of ['index.html', 'CREDITS.md']) {
      const notice = readFileSync(new URL('../' + name, import.meta.url), 'utf8')
      const paragraph = notice.split('\n').find(line => line.includes(credit.source))
      assert.ok(paragraph?.includes(author) && paragraph.includes(title))
      assert.ok(paragraph.includes('https://creativecommons.org/licenses/by/4.0/'))
    }
  })
}

test('Batmobile keeps its geometry and stays within the Max texture budget', () => {
  const spec = CARS.find(car => car.id === 'batmobile')
  const file = readFileSync(new URL('../' + spec.model, import.meta.url))
  assert.ok(file.length < 5 * 1024 * 1024)
  const end = 20 + file.readUInt32LE(12)
  const gltf = JSON.parse(file.toString('utf8', 20, end))
  const bin = file.subarray(end + 8)
  assert.equal(gltf.asset.extras.sourceSHA256, 'f10a2002afd615c0545b7309c7c1568366224392a6cb864b2f332fabcf1a7083')
  assert.equal(createHash('sha256').update(bin.subarray(0, gltf.bufferViews[4].byteOffset)).digest('hex'),
    '060e615fd865a680231fbc30de43f904fdcbc8e4872eb4625e728a210301e2a1')
  let pixels = 0
  assert.equal(gltf.images.length, 48)
  for (const image of gltf.images) {
    assert.equal(image.mimeType, 'image/jpeg')
    const {byteOffset, byteLength} = gltf.bufferViews[image.bufferView]
    const jpeg = bin.subarray(byteOffset, byteOffset + byteLength)
    // Baseline JPEG Start Of Frame encodes height and width as big-endian words.
    const frame = jpeg.indexOf(Buffer.from([0xff, 0xc0]))
    assert.ok(frame > 0)
    const side = jpeg.readUInt16BE(frame + 5)
    assert.ok([128, 256, 512].includes(side))
    assert.equal(jpeg.readUInt16BE(frame + 7), side)
    pixels += side * side
  }
  assert.ok(pixels * 4 * 4 / 3 < 40 * 1024 * 1024)
})
