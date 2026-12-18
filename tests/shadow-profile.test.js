import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,Group,Mesh,Vector3,BoxGeometry} from '../vendor/three.core.min.js'
import {CARS} from '../cars.js'
import {createShadowProfile} from '../shadow-profile.js'

// Fleet exports bake exterior positions into chassis space. Read just those
// attributes from the shipped GLBs without decoding materials or textures.
function exterior(spec){
  const data=readFileSync(new URL('../'+spec.model,import.meta.url))
  const bin=28+data.readUInt32LE(12)
  const gltf=JSON.parse(data.subarray(20,bin-8))
  const model=new Group()
  for(const node of gltf.nodes){
    if(!node.name.startsWith('Body_'))continue
    for(const primitive of gltf.meshes[node.mesh].primitives){
      const a=gltf.accessors[primitive.attributes.POSITION],v=gltf.bufferViews[a.bufferView]
      assert.equal(a.componentType,5126)
      assert.equal(v.byteStride??12,12)
      const offset=data.byteOffset+bin+(v.byteOffset??0)+(a.byteOffset??0)
      const xyz=new Float32Array(data.buffer,offset,a.count*3)
      const part=new Mesh(new BufferGeometry().setAttribute('position',new BufferAttribute(xyz,3)))
      part.name=node.name
      model.add(part)
    }
  }
  return model
}

for(const spec of CARS.filter(c=>c.rig==='fleet')){
  test(spec.id+' shadow follows the imported body at high and low sun angles',()=>{
    const model=exterior(spec),profile=createShadowProfile({model})
    assert.ok(profile.length>0&&profile.length+16<=100)
    const samples=profile.map(({mesh,index})=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,index))
    // Compare the projected edges to a sweep of every exterior vertex,
    // including headings between the support directions.
    for(const angle of [0,.31,1.22,Math.PI/2,2.93,4.05,5.31]){
      for(const slope of [-.75/.85,0,.75/.85,.75/.44,.75/.185]){
        const d=new Vector3(Math.cos(angle),slope,Math.sin(angle))
        let actual=-Infinity
        for(const part of model.children){
          const p=part.geometry.attributes.position.array
          for(let j=0;j<p.length;j+=3)actual=Math.max(actual,p[j]*d.x+p[j+1]*d.y+p[j+2]*d.z)
        }
        const edge=Math.max(...samples.map(p=>p.dot(d)))
        assert.ok(actual-edge<.12,`missed ${actual-edge} m at ${angle} rad and slope ${slope}`)
      }
    }
  })
}

test('wheel profile follows hidden hubs and ignores rotating rims, backing discs and trim',()=>{
  const model=new Group(),hub=new Group(),wheel=new Group()
  hub.name='HubFR';hub.position.set(-.74,.3,1.24)
  wheel.name='WheelFR'
  wheel.add(new Mesh(new BoxGeometry(.001,.6,.6)),new Mesh(new BoxGeometry(.2,.6,.6)))
  hub.visible=false
  hub.add(wheel)
  const trim=new Mesh(new BoxGeometry(15,15,15))
  trim.name='Interior_Trim'
  model.add(hub,trim)
  const samples=createShadowProfile({model})
  assert.equal(samples.length,4)
  assert.ok(samples.every(p=>p.mesh===hub))
  const world=()=>samples.map(({mesh,point})=>mesh.localToWorld(point.clone()))
  const first=world()
  assert.ok(Math.abs(Math.min(...first.map(p=>p.y)))<1e-6)
  assert.ok(Math.abs(Math.min(...first.map(p=>p.x))+.84)<1e-6)
  wheel.rotation.x=1.2
  assert.deepEqual(world(),first)
  hub.position.y+=.05
  assert.equal(createShadowProfile({model}),samples)
  assert.ok(world().every((p,i)=>Math.abs(p.y-first[i].y-.05)<1e-6))
})
