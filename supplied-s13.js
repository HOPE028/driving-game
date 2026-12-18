// Nissan Silvia S13 [Updated] by Lexyc16 and myedsu. See CREDITS.md.
// The Sketchfab file batches parts by material, including all four wheels.
import * as T from 'three'
import {mirrorUV} from './optics.js'

const wheelParts = {
  brake_disc:'Disc', brake_disc1:'Caliper', wheel_bolt_FL:'Bolts',
  wheel_focus_FL:'Backing', wheel_rims_FL:'Rim', wheel_tire_FL:'Tire'
}

// Reindex whole triangles, preserving the original normals, UVs and tangents.
// Each wheel needs its own local vertex array for suspension and AI batching.
function split(g, classify) {
  const groups = new Map(), ix = g.index.array
  for (let i = 0; i < ix.length; i += 3) {
    const key = classify(ix[i], i / 3)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(ix[i], ix[i+1], ix[i+2])
  }
  const parts = {}
  for (const [key, indices] of groups) {
    const vertices = [...new Set(indices)]
    const lookup = new Map(vertices.map((v, i) => [v, i]))
    const part = new T.BufferGeometry().setIndex(indices.map(v => lookup.get(v)))
    for (const [name, attr] of Object.entries(g.attributes)) {
      const copy = new T.BufferAttribute(new Float32Array(vertices.length * attr.itemSize), attr.itemSize)
      vertices.forEach((v, i) => copy.copyAt(i, attr, v))
      part.setAttribute(name, copy)
    }
    parts[key] = part
  }
  return parts
}

function rigCabin(model, g, material) {
  // Three runs of triangles in the original focus_int. mesh form the rim
  // and spokes. Leave the adjacent column and its end cap on the dashboard.
  const {wheel, cabin} = split(g, (_, face) => {
    const rotates = (face >= 115 && face < 273) || (face >= 1663 && face < 2401) ||
      (face >= 2431 && face < 3169)
    return rotates ? 'wheel' : 'cabin'
  })
  const steering = new T.Mesh(wheel, material.clone())
  steering.name = 'Steer_Wheel'
  steering.material.color.set(0x222329)
  const interior = new T.Mesh(cabin, material)
  interior.name = 'Interior_Seats'
  material.color.set(0x36363c)
  model.userData.steering = [-.4201, .7556, .241, .347]
  model.add(interior, steering)
}

export function prepareS13(scene) {
  const model = new T.Group(), hubs = {}
  for (const corner of ['FL','FR','RL','RR']) {
    const hub = new T.Group(), wheel = new T.Group()
    hub.name = 'Hub' + corner
    wheel.name = 'Wheel' + corner
    hub.position.set(corner[1] === 'L' ? .7354 : -.7354, .3011, corner[0] === 'F' ? 1.23975 : -1.23975)
    hub.add(wheel)
    model.add(hub)
    hubs[corner] = {hub, wheel}
  }

  scene.updateMatrixWorld(true)
  scene.traverse(item => {
    if (!item.isMesh) return
    // Centre the axles on the origin and put the tread on the road.
    const g = item.geometry.applyMatrix4(item.matrixWorld).translate(.0011, .0007, .00375)
    const m = item.material
    if (m.color.getHex() === 0) m.color.set(0x17181c)
    if (m.transparent) {
      m.transmission = 0
      m.depthWrite = false
    }
    if (m.name === 'focus_int.') return rigCabin(model, g, m)
    const role = wheelParts[m.name]
    if (role) {
      const p = g.attributes.position
      const parts = split(g, i => (p.getZ(i) > 0 ? 'F' : 'R') + (p.getX(i) > 0 ? 'L' : 'R'))
      if (role === 'Tire') m.color.set(0x232428)
      if (role === 'Rim') m.roughness = .32
      for (const [corner, part] of Object.entries(parts)) {
        const {hub, wheel} = hubs[corner], {x,y,z} = hub.position
        const mesh = new T.Mesh(part.translate(-x,-y,-z), m)
        mesh.name = wheel.name + '_' + role
        const pivot = role === 'Caliper' ? hub : wheel
        pivot.add(mesh)
      }
      return
    }

    const mesh = new T.Mesh(g, m)
    switch (m.name) {
      case 'body_paint': m.name = 'Paint'; break
      case 'body_paint2': m.roughness = .32; break
      case 'body_win': m.name = 'Glass'; break
      case 'body_mirror':
        m.name = 'Mirror'
        mirrorUV(mesh, true, .854)
        break
      case 'Material.004':
        m.name = 'Tail'
        m.emissiveMap = m.map
        m.emissive.set(0xff483d)
        m.emissiveIntensity = .42
        m.opacity = .92
        break
      case 'headlight_front_glass_tex':
        m.name = 'Headlight'
        m.emissiveMap = m.map
        m.emissive.set(0x8da0b9)
        m.opacity = .55
        break
    }
    mesh.name = 'Body_' + m.name
    model.add(mesh)
  })
  return model
}
