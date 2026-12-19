// Compare drawn vertices with an independent ray/plane intersection.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,BoxGeometry,MeshBasicMaterial,Vector3} from '../vendor/three.core.min.js'
import {createShadowGround} from '../shadow-ground.js'
import {sunShadow,contactShadow,rivalSunStrength} from '../vehicle-shadow.js'

function planeGround(height){
  const corners=[[-600,-600],[600,-600],[600,600],[-600,600]]
  return createShadowGround({road:{pos:corners.flatMap(([x,z])=>[x,height(x,z),z]),idx:[0,1,2,0,2,3]}})
}

function kerbAt(x){
  const slab=(l,r,h)=>({pos:[l,h,-10,r,h,-10,r,h,10,l,h,10],idx:[0,1,2,0,2,3]})
  return createShadowGround({road:slab(-10,25,0),paint:slab(x,25,.068)})
}

function rig(){
  const model=new Group(),root=new Group()
  const body=new Mesh(new BoxGeometry(1.8,1.2,4.4),new MeshBasicMaterial())
  body.name='Body_Paint'
  body.position.y=.7
  root.add(model);model.add(body)
  return {root,model,body}
}

function drawn(mesh){
  const g=mesh.geometry
  mesh.updateMatrixWorld()
  const p=new Vector3()
  return Array.from({length:g.drawRange.count},(_,i)=>p.fromBufferAttribute(g.attributes.position,
    (g.index?g.index.getX(i):i)+g.drawRange.start).applyMatrix4(mesh.matrixWorld).clone())
}

test('sun projection follows chassis pose, light elevation and sloped receivers below sea level',()=>{
  const view=rig(),sun=sunShadow(view)
  const car={x:-400,z:170,yaw:.83,suspension:{road:{baseY:-145,grade:.12,nx:1,nz:0}}}
  view.root.position.set(car.x,-145,car.z)
  view.root.rotation.set(.07,car.yaw,-.042,'YXZ')
  const normal=new Vector3(0,1,.12)
  const height=(x,z)=>-145-.12*(z-car.z)
  for(const elevation of [.85,.51,.75,.44,.185]){
    const light=new Vector3(-.75,elevation,-.55).normalize()
    const track={shadowGround:planeGround(height),sunDirection:light}
    sun.pose(car,track)
    const rendered=drawn(sun.mesh)
    assert.ok(rendered.length>0)
    for(const p of rendered)assert.ok(Math.abs(p.y-height(p.x,p.z)-.0008)<.0001)
    const real=[]
    const pos=view.body.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      const a=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(view.body.matrixWorld)
      const travel=(a.y-height(a.x,a.z))/normal.dot(light)
      real.push(a.addScaledVector(light,-travel))
    }
    const boundary=[],alpha=sun.mesh.geometry.attributes.color
    for(let i=0;i<rendered.length;i+=3)for(let j=0;j<3;j++){
      const a=i+j,b=i+(j+1)%3,va=alpha.getW(a),vb=alpha.getW(b)
      if((va<.5)!==(vb<.5))boundary.push(rendered[a].clone().lerp(rendered[b],(.5-va)/(vb-va)))
    }
    for(let i=0;i<24;i++){
      const d=new Vector3(Math.cos(i*Math.PI/12),0,Math.sin(i*Math.PI/12))
      const extent=pts=>Math.max(...pts.map(p=>p.dot(d)))
      assert.ok(Math.abs(extent(real)-extent(boundary))<.002,'projected edge at half opacity')
    }
    sun.pose(car,track)
    assert.deepEqual(drawn(sun.mesh),rendered)
  }
  sun.dispose()
})

test('body edits, cockpit visibility, rain and rival fade use the displayed pose',()=>{
  const view=rig(),sun=sunShadow(view),remote=sunShadow(view,{rigid:true})
  const track={sunDirection:new Vector3(-.75,.85,-.55).normalize(),shadowGround:planeGround(()=>0)}
  const car={x:0,z:0,suspension:{road:{}}}
  const maxX=()=>Math.max(...drawn(sun.mesh).map(p=>p.x))
  sun.pose(car,track)
  const before=maxX()
  view.body.visible=false
  const a=view.body.geometry.attributes.position
  for(let i=0;i<a.count;i++)if(a.getX(i)>0)a.setX(i,a.getX(i)-.25)
  a.needsUpdate=true
  sun.pose(car,track)
  assert.ok(Math.abs(before-maxX()-.25)<.02)
  remote.pose(car,track,view.root)
  assert.ok(Math.abs(before-Math.max(...drawn(remote.mesh).map(p=>p.x)))<.001)
  assert.equal(rivalSunStrength(27**2,false),1)
  assert.equal(rivalSunStrength(27**2,true),0)
  remote.pose(car,track,view.root,0)
  assert.equal(remote.mesh.visible,false)
  car.wetness=1;sun.pose(car,track)
  assert.equal(sun.mesh.visible,false)
  car.wetness=0;sun.pose(car,track)
  assert.equal(sun.mesh.visible,true)
  sun.dispose();remote.dispose()
})

test('contact patch drapes before any tire touches a kerb and clears on return to asphalt',()=>{
  const spec={width:1.9,length:4.8}
  const mesh=contactShadow(spec,[],new MeshBasicMaterial())
  const track={shadowGround:kerbAt(4.45)}
  const car={x:4,z:0,yaw:.38},ride={kerbLoad:0,road:{}}
  for(const x of [4,0]){
    car.x=x
    mesh.pose(car,ride,track)
    mesh.updateMatrixWorld()
    const vertices=mesh.geometry.attributes.position,p=new Vector3()
    let raised=0
    for(let i=0;i<vertices.count;i++){
      p.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld)
      assert.ok(Math.abs(p.y-(p.x>4.45?.068:0)-.01)<.00001)
      if(p.y>.02)raised++
    }
    assert.equal(raised>0,x===4)
  }
})

test('moving across level pavement does not re-upload unchanged shadow vertices',()=>{
  const mesh=contactShadow({width:1.9,length:4.8},[],new MeshBasicMaterial())
  const track={shadowGround:kerbAt(10)},ride={road:{}}
  const vertices=mesh.geometry.attributes.position
  const move=x=>mesh.pose({x,z:2,yaw:x/19},ride,track)
  const initial=vertices.version
  move(3);move(5)
  assert.equal(vertices.version,initial)
  assert.equal(mesh.position.x,5)
  move(10)
  assert.equal(vertices.version,initial+1)
  move(16);move(18)
  assert.equal(vertices.version,initial+2)
  move(0)
  assert.equal(vertices.version,initial+3)
  assert.ok(vertices.array.every((v,i)=>i%3!==2||v===0))
})

test('garage and track contact texture centres coincide with the measured axle positions',t=>{
  const ellipses=[]
  const context={beginPath(){},fill(){},roundRect(){},ellipse(x,y){ellipses.push([x,y])}}
  const canvas={getContext:()=>context}
  const previous=globalThis.document
  globalThis.document={createElement:()=>canvas}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const spec={width:2.099,length:4.87}
  const centers=[{across:.872,along:1.410},{across:-.872,along:1.410},
    {across:.863,along:-1.409},{across:-.863,along:-1.409}]
  const patch=contactShadow(spec,centers)
  const {width,height}=patch.geometry.parameters
  assert.equal(ellipses.length,4)
  for(let i=0;i<centers.length;i++){
    const [x,y]=ellipses[i]
    assert.ok(Math.abs((x/canvas.width-.5)*width-centers[i].across)<1e-6)
    assert.ok(Math.abs((.5-y/canvas.height)*height-centers[i].along)<1e-6)
  }
  assert.equal(patch.material.depthWrite,false)
  assert.equal(patch.material.polygonOffset,true)
})

test('a rival shadow inherits mirror visibility while its cast stays in world light coordinates',()=>{
  const view=rig(),free=sunShadow(view,{rigid:true})
  const anchor=contactShadow({width:1.8,length:4.4},[],new MeshBasicMaterial())
  const attached=sunShadow(view,{rigid:true,anchor})
  const car={x:5,z:-17,yaw:1.1,suspension:{road:{baseY:-43}}}
  view.root.position.set(car.x,-43,car.z)
  view.root.rotation.y=car.yaw
  const track={shadowGround:planeGround(()=>-43),sunDirection:new Vector3(-.75,.44,-.55).normalize()}
  anchor.pose(car,car.suspension,track)
  attached.pose(car,track);free.pose(car,track)
  const direct=drawn(free.mesh)
  for(const [i,p] of drawn(attached.mesh).entries())assert.ok(p.distanceTo(direct[i])<1e-8)
  assert.equal(attached.mesh.parent,anchor)
  anchor.visible=false
  const visible=[]
  anchor.traverseVisible(m=>visible.push(m))
  assert.ok(!visible.includes(attached.mesh))
  attached.dispose();free.dispose()
})

test('a cast stays on both faces of a narrow bevel between old drape samples',()=>{
  const road={pos:[],idx:[]}
  const section=[[-6,0],[-.27,0],[-.24,.068],[-.19,.068],[-.15,0],[6,0]]
  const height=x=>{
    for(let i=1;i<section.length;i++){
      const [l,b]=section[i-1],[r,t]=section[i]
      if(x<=r)return b+(t-b)*(x-l)/(r-l)
    }
    return 0
  }
  for(let i=1;i<section.length;i++){
    const [l,b]=section[i-1],[r,t]=section[i],j=road.pos.length/3
    road.pos.push(l,b,-8,r,t,-8,r,t,8,l,b,8)
    road.idx.push(j,j+1,j+2,j,j+2,j+3)
  }
  const view=rig(),sun=sunShadow(view),car={x:0,z:0,suspension:{road:{}}}
  const track={shadowGround:createShadowGround({road}),sunDirection:new Vector3(-.75,.44,-.55).normalize()}
  sun.pose(car,track)
  const pts=drawn(sun.mesh)
  let crown=0
  for(let i=0;i<pts.length;i+=3){
    const middle=pts[i].clone().add(pts[i+1]).add(pts[i+2]).divideScalar(3)
    assert.ok(Math.abs(middle.y-height(middle.x)-.0008)<.0001,'crossed a receiver triangle')
    if(middle.x>-.24&&middle.x<-.19)crown++
  }
  assert.ok(crown>0,'missing crown')
  sun.dispose()
})
