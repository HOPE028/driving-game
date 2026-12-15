import * as T from 'three'
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js'

// Object numbers in the supplied GLB, in order of tire, lip, spokes, lugs, decal.
const assemblies = [
  ['FL', 69, 60, 62, 64, 58],
  ['FR', 95, 88, 84, 90, 86],
  ['RL', 82, 75, 71, 77, 73],
  ['RR', 108, 101, 97, 103, 99],
]

// The supplied wheels have no brakes. Batch the disc, bell and drilled
// markings into one rolling mesh per corner, with the caliper on the hub.
function rotor(radius) {
  const parts = []
  function add(g, tint) {
    const c = new T.Color(tint), count = g.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, c.r, c.g, c.b)
    parts.push(g.setAttribute('color', colors))
  }
  add(new T.CylinderGeometry(radius, radius, .028, 48).rotateX(Math.PI / 2), 0x878587)
  add(new T.CircleGeometry(.102, 40).translate(0, 0, .0145), 0x36373c)
  const hole = new T.CircleGeometry(.004, 6)
  for (let i = 0; i < 14; i++) for (let j = 0; j < 4; j++) {
    const a = i * Math.PI / 7 + j * .058, r = radius - .015 - j * .02
    add(hole.clone().translate(r * Math.cos(a), r * Math.sin(a), .015), 0x141419)
  }
  return mergeGeometries(parts)
}

function caliper(radius, span) {
  const shape = new T.Shape()
  shape.absarc(0, 0, radius + .018, -span, span)
  shape.absarc(0, 0, radius - .06, span, -span, true)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth: .06, bevelSize: .006, bevelThickness: .006, bevelSegments: 2, curveSegments: 5
  }).translate(0, 0, -.03)
}

export function fitWheels(model, meshes) {
  const ceramic = new T.MeshStandardMaterial({vertexColors: true, metalness: .58, roughness: .42})
  const gold = new T.MeshStandardMaterial({color: 0xffb31c, metalness: .26, roughness: .31})
  const brakes = {}
  for (const [corner, ...ids] of assemblies) {
    const front = corner[0] === 'F', side = corner[1] === 'L' ? 1 : -1
    const hub = new T.Group(), wheel = new T.Group()
    hub.name = 'Hub' + corner
    wheel.name = 'Wheel' + corner
    hub.position.set(side * .8, .354, front ? 1.39 : -1.39)
    model.add(hub)
    hub.add(wheel)

    // The source tires and alloys have slightly different centers. Use the
    // complete lip for the spin axis (the asymmetric spokes are off-center).
    const [tire, lip, rim, lugs, decal] = ids.map(id => meshes.get(id))
    tire.geometry.computeBoundingBox()
    lip.geometry.computeBoundingBox()
    const tread = tire.geometry.boundingBox.getCenter(new T.Vector3())
    const axis = lip.geometry.boundingBox.getCenter(new T.Vector3())
    const width = tire.geometry.boundingBox.getSize(new T.Vector3()).x
    for (const [role, part] of Object.entries({tire, lip, rim, lugs, decal})) {
      const center = part === tire ? tread : axis
      part.name = wheel.name + '_' + role
      // Match the modeled 255/285 mm section widths and loaded tire radius.
      part.geometry.translate(-tread.x, -center.y, -center.z)
        .scale((front ? .255 : .285) / width, .974, .974)
      wheel.add(part)
    }
    // Untextured surfaces in the export are pure black. Retain the supplied
    // sidewall normals and transparent rim artwork with a satin alloy finish.
    tire.material.color.set(0x242528)
    tire.material.roughness = .76
    rim.material.color.set(0x393b40)
    rim.material.metalness = .76
    rim.material.roughness = .26
    lip.material = rim.material
    lugs.material = rim.material.clone()
    lugs.material.color.set(0xb3b7bd)
    decal.material.forceSinglePass = true

    const radius = front ? .205 : .195
    const [disc, pad] = brakes[corner[0]] ??= [rotor(radius), caliper(radius, front ? .55 : .48)]
    const rotorMesh = new T.Mesh(disc, ceramic), fixed = new T.Mesh(pad, gold)
    rotorMesh.name = wheel.name + '_Disc'
    rotorMesh.rotation.y = side * Math.PI / 2
    rotorMesh.position.x = .015 * side
    wheel.add(rotorMesh)
    fixed.name = wheel.name + '_Caliper'
    fixed.rotation.y = (front ? 1 : -1) * Math.PI / 2
    fixed.position.x = .034 * side
    hub.add(fixed)
  }
}
