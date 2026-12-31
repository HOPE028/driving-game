// Load the supplied Sketchfab asset directly. See CREDITS.md for the artist,
// reported source and unresolved rights. Match the coordinate system and
// material names used by the offline Blender adaptation in model/prepare.py.
import * as T from 'three'
import {fitWheels} from './supplied-wheels.js'

const shell = {
  10:'Carbon', 14:'Windows', 18:'Exterior', 22:'Paint',
  50:'Mirrors', 52:'Roof', 54:'Red', 56:'Badge'
}
const steering = new Set([20, 38, 40, 42])

// The multiplayer loader can recognize hidden cockpit parts before decoding
// their textures. Wheel assemblies use the remaining IDs from 58 onwards.
export function r35Part(id) {
  if (!Number.isInteger(id) || id >= 58) return ''
  return shell[id] ? 'Body_' + shell[id] : (steering.has(id) ? 'Steer_' : 'Interior_') + id
}

// Window transparency changes in the cockpit. The lamp covers must keep
// the same finish from either camera, so give them a separate material.
function splitGlass(mesh) {
  const g = mesh.geometry, points = g.attributes.position
  const windows = [], lenses = []
  const indices = g.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i+1], c = indices[i+2]
    const y = (points.getY(a) + points.getY(b) + points.getY(c)) / 3
    const z = (points.getZ(a) + points.getZ(b) + points.getZ(c)) / 3
    const target = y < .96 || Math.abs(z) > 1.86 ? lenses : windows
    target.push(a, b, c)
  }
  const covers = new T.Mesh(g.clone().setIndex(lenses), mesh.material.clone())
  covers.name = 'Body_Lenses'
  covers.material.name = 'LampCover'
  g.setIndex(windows)
  return covers
}

function brakeLights(model) {
  const lamp = new T.MeshStandardMaterial({color:0xb50005,emissive:0xff0203})
  lamp.name = 'Tail'
  const add = (geometry, material=lamp) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'Body_LED'
    model.add(mesh)
  }
  for (const side of [-1, 1]) {
    for (const [x, y, z, r, tilt] of [[.687,.87,-2.133,.081,.403],[.48,.849,-2.213,.059,.317]]) {
      add(new T.TorusGeometry(r, .0075, 8, 48).rotateY(-side * tilt).translate(x * side, y, z))
    }
  }
  // Only the four rings double as running lights.
  const stop = lamp.clone()
  stop.name = 'Brake'
  add(new T.BoxGeometry(.309,.011,.006).translate(0,1.02,-2.279), stop)
}

export function prepareR35(scene) {
  const model = new T.Group(), meshes = new Map()
  // Put the axle midpoint at the origin, +Z forward, with the road at y=0.
  const base = new T.Matrix4().makeTranslation(0,.11,.6).multiply(new T.Matrix4().makeRotationY(Math.PI))
  scene.updateMatrixWorld(true)
  scene.traverse(item => {
    if (!item.isMesh) return
    const id = Number(item.name.split('_')[1])
    const g = item.geometry
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(base, item.matrixWorld))
    for (const key of ['uv1','uv2','uv3']) g.deleteAttribute(key)
    meshes.set(id, new T.Mesh(g, item.material))
  })
  for (const [id, mesh] of meshes) {
    if (id >= 58) continue
    mesh.name = r35Part(id)
    if (id === 14) model.add(splitGlass(mesh))
    if (id === 22) mesh.material.name = 'Paint'
    model.add(mesh)
  }
  brakeLights(model)
  fitWheels(model, meshes)
  return model
}
