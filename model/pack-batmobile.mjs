// node model/pack-batmobile.mjs /path/to/the_batmobile_from_the_batman_movie.glb
// Requires ffmpeg on PATH. Keep the four geometry views and the GLB header
// length intact so the phone can still read its geometry-only byte range.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const source = readFileSync(process.argv[2])
const hash = createHash('sha256').update(source).digest('hex')
if (hash !== 'f10a2002afd615c0545b7309c7c1568366224392a6cb864b2f332fabcf1a7083')
  throw Error('Unexpected source model')
const headerSize = source.readUInt32LE(12)
const gltf = JSON.parse(source.toString('utf8', 20, 20 + headerSize))
const start = 28 + headerSize
const geometry = source.subarray(start, start + gltf.bufferViews[4].byteOffset)
const chunks = [geometry]
let length = geometry.length
for (const image of gltf.images) {
  const view = gltf.bufferViews[image.bufferView]
  // Keep fine details on the hood, bodywork, tires and exposed engine.
  const large = /^(Chasis|Capo|Backside|Ruedas|Motor|JaulaMotor)/.test(view.name)
  const size = view.name.includes('emissive') ? 128 : large ? 512 : 256
  const offset = start + view.byteOffset
  // Full chroma resolution matters for normals and packed material channels.
  const data = execFileSync('ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-vf', 'scale=' + size + ':-1:flags=lanczos',
    '-pix_fmt', 'yuvj444p', '-q:v', '2', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1',
  ], { input: source.subarray(offset, offset + view.byteLength) })
  image.mimeType = 'image/jpeg'
  view.name = view.name.replace('.png', '.jpg')
  view.byteOffset = length
  view.byteLength = data.length
  const pad = Buffer.alloc((4 - data.length % 4) % 4)
  chunks.push(data, pad)
  length += data.length + pad.length
}
gltf.asset.extras.sourceSHA256 = hash
gltf.asset.extras.changes = 'Velocity reduced texture dimensions and encoded JPEG maps. Original geometry retained.'
gltf.buffers[0].byteLength = length
const json = Buffer.from(JSON.stringify(gltf))
if (json.length > headerSize) throw Error('Phone geometry prefix would change')
const header = Buffer.from(source.subarray(0, start))
header.fill(32, 20, 20 + headerSize)
json.copy(header, 20)
header.writeUInt32LE(start + length, 8)
header.writeUInt32LE(length, start - 8)
writeFileSync(new URL('../models/batmobile-gt.glb', import.meta.url), Buffer.concat([header, ...chunks]))
