import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Mesh,PerspectiveCamera,Plane,Scene,ShaderLib,Vector3,Vector4} from '../vendor/three.module.min.js'
import {mapLighting} from '../night-lighting.js'
import {Batch,randomSequence} from '../scenery.js'
import {circles} from '../city-routes.js'
import {landmarkFinish,pagoda,shrineGarden,torii} from '../city-landmarks.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {bindWeather,clipDeck}=await import('../wet-weather.js')
const {localSun}=await import('../city-daylight.js')
hook.deregister()

test('wet bridge reflections clip the underside while preserving projection on sloping decks',()=>{
  for(const yaw of [0,.8,2.3,-2.8])for(const grade of [-.118,0,.118]){
    const origin=new Vector3(2500,14,-4050)
    const normal=new Vector3(-grade*Math.sin(yaw),1,grade*Math.cos(yaw)).normalize()
    const tangent=new Vector3(Math.sin(yaw),grade,-Math.cos(yaw)).normalize()
    const deck=new Plane().setFromNormalAndCoplanarPoint(normal,origin)
    const camera=new PerspectiveCamera(64,16/9,.18,3400)
    camera.position.copy(origin).addScaledVector(normal,-2)
    camera.up.copy(normal).negate()
    camera.lookAt(camera.position.clone().add(tangent))
    camera.updateMatrixWorld(true)
    const point=origin.clone().addScaledVector(tangent,80)
    const lens=point.clone().addScaledVector(normal,10)
    const before=lens.clone().project(camera)
    const stored=deck.clone()
    clipDeck(camera,deck,new Vector4())
    const after=lens.clone().project(camera)
    assert.ok(deck.equals(stored))
    assert.equal(after.x,before.x)
    assert.equal(after.y,before.y)
    assert.ok(after.z>-1&&after.z<1)
    assert.ok(point.clone().addScaledVector(normal,-1.12).project(camera).z < -1)
    assert.ok(point.clone().addScaledVector(normal,.1).project(camera).z > -1)
    assert.ok(after.unproject(camera).distanceTo(lens)<1e-6)
  }
})

// Exercise real positions, texture coordinates and culling batches.
globalThis.document={createElement(){
  const canvas={getContext:()=>ctx}
  const ctx={canvas,scale(){},fillRect(){},createLinearGradient:()=>({addColorStop(){}})}
  return canvas
}}

function make(detailed){
  const b={metal:new Batch('trim'),accent:new Batch('lanterns'),lamps:[],detailed}
  landmarkFinish(b,detailed)
  assert.equal(b.shrines.mat.map.image.width,detailed?1024:512)
  return b
}

for(const max of [false,true]){
  const quality=max?'Max':'Performance'
  for(const [name,scale,angle,tiers] of [
    ['Kōyō Circle',1.18,0,5],['Maple Pass',.84,0,3],
    ['Minato Circle',1.61,1.2,0],['Cedar Circle',1.2,.32,0]
  ])test(quality+' · '+name+' landmarks fit behind the island wall',()=>{
    const b=make(max),frame=streets(b)
    const h=circles.find(c=>c.name===name)
    const origin=h.y+.23
    if(tiers)pagoda(b,frame,h.x,origin,h.z,scale)
    else torii(b,frame,h.x,origin,h.z,scale,angle)
    let high=-Infinity,quads=0
    for(const {pos,coords} of [b.metal,b.accent,b.shrines]){
      assert.ok(coords.every(v=>v>=0&&v<=1))
      quads+=pos.length/12
      for(let k=0;k<pos.length;k+=3){
        const x=pos[k]-h.x,y=pos[k+1]-origin,z=pos[k+2]-h.z
        assert.ok(Math.hypot(x,z)<h.inner-1)
        assert.ok(y>-.1)
        high=Math.max(high,y/scale)
      }
    }
    assert.ok(quads<(max?5500:4000))
    assert.ok(b.accent.pos.length>0)
    if(tiers){
      let windows=0
      const uv=b.shrines.coords
      for(let j=0;j<uv.length;j+=4)if(uv[j+1]>.5&&uv[j+3]<.75)windows++
      assert.equal(windows,4*tiers)
      assert.ok(high>tiers*5.45+8)
    }else{
      assert.equal(b.lamps.length,2)
      assert.ok(high>11.8)
    }
  })
}

for(const h of circles.slice(0,3))test(h.name+' keeps the paths open and the stone lanterns off the road',()=>{
  const b=make(true),trees=[]
  const angle=h.name==='Minato Circle'?1.2:0
  const scale=angle?1.61:h.name==='Kōyō Circle'?1.18:.84
  const grow=(x,y,z,height)=>trees.push([x-h.x,z-h.z,height])
  shrineGarden(b,streets(b),h,scale,angle,grow,randomSequence(501))
  assert.ok(trees.length>=8)
  for(const [x,z,height] of trees){
    const across=Math.abs(x*Math.cos(angle)+z*Math.sin(angle))
    assert.ok(across>height*.43+1.2)
    if(!angle)assert.ok(Math.abs(z)>height*.43+1.2)
    assert.ok(Math.hypot(x,z)<h.inner-1)
  }
  for(const {pos} of [b.metal,b.accent,b.shrines]){
    assert.ok(pos.length>0)
    for(let i=0;i<pos.length;i+=3){
      const d=Math.hypot(pos[i]-h.x,pos[i+2]-h.z)
      assert.ok(d<h.inner-.5)
    }
  }
})

test('paper streamers stay attached and share each fold along the hanging rope',()=>{
  const b=make(true)
  torii(b,streets(b),0,0,0,1,0)
  const {pos}=b.metal
  // Each streamer uses four folded quads. Opposing edges coincide, so
  // gaps cannot open up when viewed obliquely from the road.
  const start=pos.length-5*4*12
  for(let i=start;i<pos.length;i+=48){
    const x=pos[i],y=pos[i+1]
    assert.ok(Math.abs(y-(5.44+.065*x*x))<.12)
    for(let j=i;j<i+36;j+=12){
      assert.deepEqual(pos.slice(j+9,j+12),pos.slice(j+12,j+15))
      assert.deepEqual(pos.slice(j+6,j+9),pos.slice(j+15,j+18))
    }
  }
})

test('Performance windows stay in local tiles with the surrounding woodwork',()=>{
  const b=make(false),frame=streets(b)
  pagoda(b,frame,0,3.23,-900,1.18)
  pagoda(b,frame,-595,26.23,-970,.84)
  pagoda(b,frame,-1102,7,580,.72)
  const root=b.shrines.finish(new Scene(),true,175)
  assert.ok(root.children.length>=2)
  root.traverse(tile=>assert.ok(tile.geometry.boundingSphere.radius<50))
})

test('the lit paper screens share their texture and geometry with reflections and sun shadows',()=>{
  const b=make(true),scene=new Scene()
  for(const h of circles.filter(h=>h.name==='Kōyō Circle'||h.name==='Maple Pass'))
    pagoda(b,streets(b),h.x,h.y+.23,h.z,h.inner===20?1.18:.84)
  pagoda(b,streets(b),-1102,7,580,.72)
  const shrines=b.shrines.finish(scene,true,175)
  assert.ok(shrines.children.length)
  const meshes={shrines,trees:new Mesh(),props:new Mesh(),road:new Mesh(),rubber:new Mesh()}
  const weather=bindWeather(scene,meshes,null,true)
  const sun=localSun(meshes,{broken:[],moving:new Set()})
  const lights=mapLighting(meshes,[scene,weather.reflected])
  const image=weather.reflected.children.find(m=>m.geometry===shrines.geometry)
  assert.equal(image.material,shrines.material)
  const shader={...ShaderLib.basic,uniforms:{}}
  shrines.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/float paper=smoothstep/)
  assert.match(shader.fragmentShader,/streetShade\(sunPoint/)
  assert.doesNotMatch(shader.fragmentShader,/undefined|NaN/)
  for(const night of [true,false]){
    lights.set(night,night,[.5,.66,2])
    weather.setWet(night,night)
    assert.equal(shader.uniforms.night.value,night)
    assert.ok(shrines.material.color.equals(meshes.props.material.color))
  }
  let pass=false
  sun.render({capabilities:{maxTextureSize:512},getRenderTarget:()=>null,setRenderTarget(){},
    render(casters){pass=casters.children.some(m=>m.geometry===shrines.geometry)}
  },new PerspectiveCamera(),{},true,1)
  assert.ok(pass)
  sun.dispose()
  weather.dispose()
})
