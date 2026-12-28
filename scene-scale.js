import * as T from 'three'
import {frameSampling, frameVertex, motionBlur, shutter} from './motion-blur.js'

// Detailed maps already have a resolve pass. On ordinary scenes the
// presentation quad also integrates camera motion when depth is available.
export function sceneScaler() {
  const motion = shutter()
  const uniforms = {
    ...motion.uniforms,
    pixel: {value: new T.Vector2()}, lens: {value: new T.Vector4()},
    still: {value: null}, depthMap: {value: null}
  }
  const resolve = new T.ShaderMaterial({
    uniforms, vertexShader: frameVertex,
    fragmentShader: frameSampling + motionBlur + `
      void main() {
        vec3 color = texture2D(still, screenUV).rgb;
        if (exposure.x > 0.) {
          float blend;
          color = exposeFrame(color, metres(screenUV), blend);
        }
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false, depthWrite: false, toneMapped: false
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), resolve)
  quad.frustumCulled = false
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let target
  function release() {
    target?.dispose()
    target = null
    motion.reset()
    uniforms.still.value = uniforms.depthMap.value = null
  }
  return {
    release,
    draw(renderer, scene, camera, scatter, quality, shot) {
      const {width, height} = quality ?? renderer.domElement
      const depth = !!shot?.enabled
      if (target && !!target.depthTexture !== depth) release()
      if (!target) {
        // Keep colour-only MSAA resolve for Performance, reduced motion
        // and drivers who turn motion blur off.
        target = new T.WebGLRenderTarget(width, height, {
          depthTexture: depth ? new T.DepthTexture(width, height) : null,
          resolveDepthBuffer: depth, colorSpace: T.SRGBColorSpace,
          samples: Math.min(4, renderer.capabilities.maxSamples)
        })
        target.isCityView = true
        uniforms.still.value = target.texture
        uniforms.depthMap.value = target.depthTexture
      } else target.setSize(width, height)
      motion.update(camera, shot, quality?.level)
      const p = camera.projectionMatrix.elements
      uniforms.lens.value.set(1/p[0], 1/p[5], p[10], p[14])
      uniforms.pixel.value.set(1/width, 1/height)
      try {
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
      } finally { renderer.setRenderTarget(null) }
      renderer.render(quad, lens)
      scatter(renderer, camera, target)
    }
  }
}
