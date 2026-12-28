import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Mesh,Scene,ShaderLib,Texture,Vector3} from '../vendor/three.module.min.js'
import {mapLighting} from '../night-lighting.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {atmosphere}=await import('../effects.js')
const {rainRoof}=await import('../gotham-rain.js')
hook.deregister()

test('the mountain tunnel shelters the city car from rain and restores the outside lighting',()=>{
  const scene=new Scene(),weather=atmosphere(scene,'city',new Texture())
  const sun=scene.children.find(c=>c.isDirectionalLight)
  const rain=scene.children.find(c=>c.isLineSegments)
  for(const night of [false,true]){
    weather.set(true,night)
    const outside=sun.intensity
    weather.step(.05,0,1)
    assert.equal(sun.intensity,0)
    assert.equal(rain.visible,false)
    weather.step(.05,0,.5)
    assert.equal(sun.intensity,outside*.5)
    weather.step(.05,0,0)
    assert.equal(sun.intensity,outside)
    assert.equal(rain.visible,true)
  }
  weather.dispose()
})

test('the sky and scenery share the active light direction, rain and night tint', () => {
  const scene = new Scene()
  const weather = atmosphere(scene, 'bahrain', new Texture())
  const road = new Mesh(), rocks = new Mesh()
  const lighting = mapLighting({road, rock: rocks}, [road, rocks])
  function bindings(mesh) {
    const shader = {...ShaderLib.basic, uniforms: {}}
    mesh.material.onBeforeCompile(shader)
    return shader.uniforms
  }
  const asphalt = bindings(road), cliff = bindings(rocks)
  assert.equal(asphalt.airTint, cliff.airTint)
  assert.equal(asphalt.airLight, cliff.airLight)
  const sky = scene.getObjectByName('Sky').material.uniforms
  for (const night of [false, true, false]) for (const wet of [true, false]) {
    weather.set(wet, night)
    lighting.set(night, false, [0, 0, 0], weather.light, wet)
    const direction = (night ? sky.moonDir : sky.sunDir).value
    assert.deepEqual(asphalt.airLight.value.toArray(), [...direction.toArray(), +wet])
    const expected = weather.light.color.clone().multiplyScalar(night ? .115 : 1)
    assert.ok(cliff.airTint.value.equals(expected))
  }
  weather.dispose()
})

// The only canvas upload is a tile of random pixels.
globalThis.document={createElement:()=>({getContext:()=>({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(){}
})})}

for(const photo of [null,new Texture()]){
  test((photo?'Photographic':'Procedural')+' sky restores daylight after clear and rainy nights',()=>{
    const scene=new Scene(),weather=atmosphere(scene,'monaco',photo)
    const light=scene.children.find(child=>child.isDirectionalLight)
    const hemi=scene.children.find(child=>child.isHemisphereLight)
    const rain=scene.children.find(child=>child.isLineSegments)
    const glints=scene.getObjectByName('Reflected sunlight')
    const reflection=scene.getObjectByName('Sky').clone()
    const {night,haze}=reflection.material.uniforms
    const lighting=()=>[light.color.getHex(),light.intensity,...light.position.toArray(),
      hemi.color.getHex(),hemi.groundColor.getHex(),hemi.intensity,scene.environmentIntensity,
      scene.fog.color.getHex(),scene.fog.density,scene.userData.sunStrength,glints.visible,rain.visible]
    for(const wet of [false,true]){
      weather.set(wet)
      const day=lighting(),ambient=scene.environmentIntensity
      weather.set(wet,true)
      const outside=lighting()
      assert.equal(night.value,true)
      assert.ok(haze.value.equals(scene.fog.color))
      assert.ok(scene.environmentIntensity<ambient)
      assert.equal(scene.userData.sunStrength,0)
      assert.equal(glints.visible,false)
      assert.equal(rain.visible,wet)
      weather.step(.1,1600)
      assert.equal(light.intensity,0)
      assert.equal(rain.visible,false)
      weather.step(.1,1820)
      assert.deepEqual(lighting(),outside)
      weather.set(wet)
      assert.equal(night.value,false)
      assert.deepEqual(lighting(),day)
      assert.equal(glints.visible,!wet)
    }
    weather.dispose()
    assert.equal(scene.children.length,0)
  })
}

test('county rain follows the moving lens, ignores the mirror and shares the local lamp maps',()=>{
  const scene=new Scene(),map=new Texture()
  map.userData.elevated=new Texture()
  const roof=rainRoof({segments:{around:()=>[]}},map)
  const weather=atmosphere(scene,'gotham',null,roof)
  const rain=scene.children.find(child=>child.isLineSegments)
  const {uniforms,defines}=rain.material
  assert.equal(defines.RAIN_TRAILS,1)
  assert.equal(uniforms.pools.value,map)
  assert.equal(uniforms.upperPools.value,map.userData.elevated)
  assert.equal(uniforms.rainCeiling,roof.uniforms.rainCeiling)
  const velocity=uniforms.velocity.value
  const lens=(x,target=null)=>{
    weather.step(.1,0)
    rain.onBeforeRender({getRenderTarget:()=>target},scene,{position:new Vector3(x,1,0)})
  }
  weather.set(true,true)
  lens(4)
  lens(8,{isCityView:true})
  assert.ok(Math.abs(velocity.x-40)<.01)
  lens(600,{})
  assert.ok(Math.abs(velocity.x-40)<.01)
  lens(450)
  assert.equal(velocity.length(),0)
  weather.set(false,true)
  assert.ok(!rain.visible)
  weather.dispose()
  roof.dispose()
  assert.equal(scene.children.length,0)
})
