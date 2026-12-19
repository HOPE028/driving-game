// Makes the small copies of the cars that the phone's menu shows.
//
//   mkdir /tmp/pack && cd /tmp/pack && npm install @gltf-transform/cli three@0.184.0 playwright
//   npm start                                   (in this repository)
//   node model/phone-cars.mjs /tmp/pack [car ids]
//
// Each car is taken as the game finishes it, so the rigs and paint match.
// The inside, the panels that bend and the live mirrors stay behind. The
// files in models/ are only read. See CREDITS.md for the terms of each car.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { CARS } from '../cars.js'

const root = new URL('..', import.meta.url).pathname
const packages = resolve(process.argv[2]), wanted = process.argv.slice(3)
const require = createRequire(packages + '/package.json')
const load = async name => import(pathToFileURL(require.resolve(name)))
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright')
const { WebIO } = await load('@gltf-transform/core')
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions')
const { dedup, prune, quantize, reorder, simplify, textureCompress, weld } = await load('@gltf-transform/functions')
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await load('meshoptimizer')
const sharp = require('sharp')
const site = process.env.SITE ?? 'http://127.0.0.1:8085/'
const budget = 60000, textureSize = 512

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const page = await browser.newPage()
page.on('pageerror', error => console.error(error.message))
await page.route('**/__three/**', route => route.fulfill({
  contentType: 'text/javascript',
  body: readFileSync(packages + '/node_modules/three/examples/jsm/' + new URL(route.request().url()).pathname.split('/__three/')[1]),
}))
await page.goto(site)
await page.waitForFunction(() => document.body.dataset.mode === 'garage', null, { timeout: 90000 })

async function exported(id) {
  const base64 = await page.evaluate(async id => {
    const T = await import('three')
    const { CARS } = await import('./cars.js')
    const { loadVehicle } = await import('./vehicle-view.js')
    const { GLTFExporter } = await import('/__three/exporters/GLTFExporter.js')
    const spec = CARS.find(car => car.id === id)
    const view = await loadVehicle(spec, null, await (await fetch(spec.model)).arrayBuffer())
    view.root.updateMatrixWorld(true)
    const groups = new Map(), materials = new Map()
    function plain(m) {
      if (materials.has(m)) return materials.get(m)
      const p = new T.MeshPhysicalMaterial({ name: m.name, side: m.side })
      for (const key of ['color', 'emissive']) if (m[key]) p[key].copy(m[key])
      for (const key of ['roughness', 'metalness', 'opacity', 'transparent', 'alphaTest', 'emissiveIntensity', 'clearcoat', 'clearcoatRoughness'])
        if (m[key] !== undefined) p[key] = m[key]
      for (const key of ['map', 'normalMap', 'emissiveMap', 'metalnessMap', 'roughnessMap']) if (m[key]?.image) p[key] = m[key]
      if (m.normalScale) p.normalScale.copy(m.normalScale)
      if (m.name === 'Mirror') Object.assign(p, { metalness: .95, roughness: .12, map: null })
      // The inside stays behind, so the windows hide that it is gone.
      if (m.name === 'Glass') Object.assign(p, { opacity: 1, transparent: false })
      p.vertexColors = m.vertexColors
      // The F1's stripes lie over its paint, and its wing reads from both
      // sides. See supplied-f1.js. wheel-stage.js does the same.
      if (m.name === 'Paint' && spec.openWheel) p.userData.map = 'over'
      if (m.name === 'Wing' && spec.openWheel) p.userData.map = 'front'
      materials.set(m, p)
      return p
    }
    view.root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.geometry.attributes.position || /^(Interior_|Steer_)/.test(mesh.name)) return
      for (let o = mesh; o; o = o.parent) if (!o.visible) return
      const list = [mesh.material].flat()
      if (list.some(m => m.isShaderMaterial || m.blending === T.AdditiveBlending)) return
      const copies = mesh.isInstancedMesh ? mesh.count : 1
      for (let n = 0; n < copies; n++) {
        const matrix = mesh.matrixWorld.clone()
        if (mesh.isInstancedMesh) { const own = new T.Matrix4(); mesh.getMatrixAt(n, own); matrix.multiply(own) }
        const parts = mesh.geometry.groups.length && list.length > 1 ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }]
        for (const { start, count, materialIndex } of parts) {
          const g = mesh.geometry, from = g.index ? g.index.array : null, total = from ? from.length : g.attributes.position.count
          const material = plain(list[materialIndex]), end = Math.min(total, start + count)
          const out = groups.get(material) ?? { position: [], normal: [], uv: [], color: [] }
          groups.set(material, out)
          const v = new T.Vector3(), normals = new T.Matrix3().getNormalMatrix(matrix), flipped = matrix.determinant() < 0
          for (let i = start; i < end; i++) {
            const k = flipped ? i - i % 3 + [0, 2, 1][i % 3] : i, j = from ? from[k] : k
            v.fromBufferAttribute(g.attributes.position, j).applyMatrix4(matrix); out.position.push(v.x, v.y, v.z)
            v.fromBufferAttribute(g.attributes.normal, j).applyMatrix3(normals).normalize(); out.normal.push(v.x, v.y, v.z)
            if (g.attributes.uv) out.uv.push(g.attributes.uv.getX(j), g.attributes.uv.getY(j))
            else out.uv.push(0, 0)
            if (material.vertexColors) { const c = g.attributes.color; out.color.push(c.getX(j), c.getY(j), c.getZ(j)) }
          }
        }
      }
    })
    const scene = new T.Scene()
    for (const [material, data] of groups) {
      const g = new T.BufferGeometry()
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
        if (!data[name].length || name === 'uv' && !material.map && !material.normalMap && !material.emissiveMap && !material.roughnessMap) continue
        g.setAttribute(name, new T.Float32BufferAttribute(data[name], size))
      }
      const mesh = new T.Mesh(g, material)
      mesh.name = material.name
      scene.add(mesh)
    }
    const bytes = new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: 1024 }))
    view.dispose()
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }, id)
  return new Uint8Array(Buffer.from(base64, 'base64'))
}
const credit = file => {
  const bytes = readFileSync(file), size = bytes.readUInt32LE(12)
  return JSON.parse(bytes.subarray(20, 20 + size)).asset.extras
}
const triangles = doc => doc.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives())
  .reduce((sum, p) => sum + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0)

mkdirSync(root + 'models/phone', { recursive: true })
const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
for (const { id, model } of CARS) {
  if (wanted.length && !wanted.includes(id)) continue
  const doc = await io.readBinary(await exported(id)), before = triangles(doc)
  await doc.transform(dedup(), weld())
  const ratio = Math.min(1, budget / before)
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: .0012 }))
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [textureSize, textureSize], quality: 78 }),
    reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 13, quantizeNormal: 8, quantizeTexcoord: 11 }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  const source = credit(root + model)
  const changes = [source.changes, 'Phone copy: exterior only, simplified, textures resized to WebP and compressed with meshoptimizer.'].filter(Boolean).join(' ')
  Object.assign(doc.getRoot().getAsset(), { generator: 'Velocity phone cars', extras: { ...source, changes } })
  const bytes = await io.writeBinary(doc)
  writeFileSync(`${root}models/phone/${id}.glb`, bytes)
  console.log(id.padEnd(10), Math.round(before / 1000) + 'k to', Math.round(triangles(doc) / 1000) + 'k triangles,', Math.round(bytes.length / 1024), 'KB')
}
await browser.close()
