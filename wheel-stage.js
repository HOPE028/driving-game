// The garage light for one car at a time. Only wheel-car.js loads this, so
// Three.js stays off the phone until the menu opens.
import * as T from 'three'
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js'
import { MeshoptDecoder } from './vendor/utils/meshopt_decoder.module.js'
import { environment } from './reflections.js'

// Two of the F1's markings need more than a plain texture.
const prints = {
  over: 'vec4 print = texture2D(map, vMapUv); diffuseColor.rgb = mix(diffuseColor.rgb, print.rgb, print.a);',
  front: 'diffuseColor *= texture2D(map, vec2(gl_FrontFacing ? 1. - vMapUv.x : vMapUv.x, vMapUv.y));',
}

// Keep the upper and lower silhouette across the footprint. Projecting
// these few points during a drag avoids walking the mesh on every frame.
function silhouette(scene, box, size) {
  const cells = new Map(), v = new T.Vector3()
  scene.traverse(node => {
    const positions = node.geometry?.attributes.position
    if (!positions) return
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld)
      const x = Math.floor(12 * (v.x - box.min.x) / size.x)
      const z = Math.floor(24 * (v.z - box.min.z) / size.z)
      const key = z * 16 + x, pair = cells.get(key)
      if (!pair) cells.set(key, [v.clone(), v.clone()])
      else if (v.y < pair[0].y) pair[0].copy(v)
      else if (v.y > pair[1].y) pair[1].copy(v)
    }
  })
  return [...cells.values()].flat()
}

export class Stage {
  constructor() {
    this.renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.camera = new T.PerspectiveCamera(24, 1, .5, 60)
    this.scene = new T.Scene()
    this.scene.environment = environment(this.renderer, true)
    this.scene.environmentIntensity = .85
    this.scene.add(new T.HemisphereLight(0xf3f8ff, 0xa3b5d3, .5))
    for (const [x, y, z, color, strength] of [[-4, 6, 3, 0xf6f8ff, 1.9], [2, 3, -2, 0xd6eaff, 1.9], [5, 2, 4, 0xfcfaff, .8]]) {
      const light = new T.DirectionalLight(color, strength)
      light.position.set(x, y, z)
      this.scene.add(light)
    }
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d')
    canvas.width = canvas.height = 128
    const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [stop, alpha] of [[0, .95], [.55, .82], [.8, .35], [1, 0]]) fade.addColorStop(stop, `rgba(0,0,0,${alpha})`)
    pen.fillStyle = fade
    pen.fillRect(0, 0, 128, 128)
    this.shade = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false }))
    this.scene.add(this.shade)
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  }
  async load(id) {
    const { scene } = await this.loader.loadAsync('./models/phone/' + id + '.glb')
    const box = new T.Box3().setFromObject(scene)
    const size = box.getSize(new T.Vector3()), paint = [], owned = new Set()
    scene.traverse(({ geometry, material }) => {
      if (!geometry) return
      owned.add(geometry).add(material)
      for (const value of Object.values(material)) if (value?.isTexture) owned.add(value)
      if (material.name === 'Paint') paint.push(material)
      const how = prints[material.userData.map]
      if (how) {
        material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', how) }
        material.customProgramCacheKey = () => material.userData.map
      }
    })
    return {
      scene, size, paint, outline: silhouette(scene, box, size),
      dispose() {
        scene.removeFromParent()
        for (const item of owned) { item.dispose(); item.source?.data?.close?.() }
      },
    }
  }
  draw(model, { color, angle, rise, zoom, width, height }) {
    if (!width || !height) return
    const { renderer, camera, scene, shade } = this, { size } = model
    if (this.model !== model) {
      this.model?.scene.removeFromParent()
      this.model = model
      scene.add(model.scene)
      shade.scale.set(size.x * 1.32, 1, size.z * 1.14)
    }
    for (const material of model.paint) material.color.set(color)
    if (this.width !== width || this.height !== height) renderer.setSize(this.width = width, this.height = height, false)
    // Center the projected car, including the nearer end in a three-quarter
    // view. Apply pinch zoom after fitting so a deliberate close-up still works.
    const far = size.z * 1.65
    camera.aspect = width / height
    camera.clearViewOffset()
    camera.position.set(Math.sin(angle) * far * Math.cos(rise), size.y * .46 + far * Math.sin(rise), Math.cos(angle) * far * Math.cos(rise))
    camera.lookAt(0, size.y * .46, 0)
    camera.updateMatrixWorld()
    const bounds = new T.Box3(), v = new T.Vector3()
    for (const point of model.outline) bounds.expandByPoint(v.copy(point).project(camera))
    const { min, max } = bounds
    const scale = Math.max(max.x - min.x, max.y - min.y) * zoom / 1.77
    const x = (1 - scale) / 2 + (max.x + min.x) / 4
    const y = (1 - scale) / 2 - (max.y + min.y) / 4
    camera.setViewOffset(width, height, width * x, height * y, width * scale, height * scale)
    renderer.render(scene, camera)
  }
  dispose() {
    this.scene.environment.dispose()
    this.shade.material.map.dispose()
    this.shade.material.dispose()
    this.shade.geometry.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
