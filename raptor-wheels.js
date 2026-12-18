import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'

// Wheel coordinates are axial X, radial YZ. Profiles run from inboard to
// outboard on the left, returning along the inside of the barrel.
const turn=2*Math.PI, radius=.436
function lathe(profile) {
  const points=profile.map(([x,r])=>new T.Vector2(r,x))
  return new T.LatheGeometry(points,40).rotateZ(-Math.PI/2)
}
function cylinder(x,r,depth,segments=32) {
  return new T.CylinderGeometry(r,r,depth,segments).rotateZ(-Math.PI/2).translate(x,0,0)
}

// 315/70 R17. Alternate the shoulder blocks and stagger the two center
// rows. Wrap each tread face onto the rolling circle so the tire stays
// round as it spins, even at the leading edge of a block.
function allTerrain() {
  const side=[[.108,.210],[.13,.232],[.153,.298],[.1575,.34],
    [.152,.386],[.138,.415],[.125,.421]]
  const casing=lathe([...side.map(([x,r])=>[-x,r]),...side.reverse()])
  const parts=[]
  // Build two tread pitches once, then repeat them around the casing.
  for(const a of [0,turn/40])for(const sign of [-1,1]){
    for(const shoulder of [false,true]){
      const width=shoulder ? .068 : .058
      const block=new T.BoxGeometry(width,.026,.049)
      const p=block.attributes.position
      for(let j=0;j<p.count;j++){
        const x=p.getX(j), r=radius-.013+p.getY(j)
        const skew=x*sign*(shoulder ? -.22 : .38)
        const angle=a+(p.getZ(j)+skew+(shoulder ? .024 : 0))/radius
        p.setXYZ(j,x+sign*(shoulder ? .101 : .033),r*Math.cos(angle),r*Math.sin(angle))
      }
      block.computeVertexNormals()
      parts.push(block)
    }
    if(a===0)parts.push(new T.BoxGeometry(.014,.05,.039)
      .rotateZ(sign*.32).translate(sign*.142,.397,.024))
  }
  const tread=mergeGeometries(parts)
  const strips=Array.from({length:20},(_,i)=>tread.clone().rotateX(i*turn/20))
  return mergeGeometries([casing,...strips])
}

// Satin split spokes, exposed six-lug center and machined beadlock ring.
function alloy() {
  const dark=[lathe([[-.11,.216],[.11,.216],[.11,.194],[-.11,.194],[-.11,.216]]),
    cylinder(.073,.08,.084),cylinder(.119,.033,.012)]
  const bright=[lathe([[.107,.216],[.115,.218],[.119,.212],[.119,.194],[.114,.190],[.106,.194]])]
  for(let i=0;i<6;i++){
    const a=i*turn/6
    bright.push(cylinder(.12,.011,.014,6).translate(0,.0675,0).rotateX(a))
    for(const sign of [-1,1])dark.push(new T.BoxGeometry(.029,.152,.021)
      .rotateZ(-.055).rotateX(sign*.3).translate(.097,.128,sign*.03).rotateX(a))
  }
  for(let i=0;i<24;i++)dark.push(cylinder(.12,.005,.005,6)
    .translate(0,.204,0).rotateX(i*turn/24))
  return [mergeGeometries(dark),mergeGeometries(bright)]
}

export function raptorWheels(model,spec) {
  const [rim,ring]=alloy()
  const tire=allTerrain()
  const rubber=new T.MeshStandardMaterial({color:0x252629,roughness:.85})
  const graphite=new T.MeshStandardMaterial({color:0x3b3d42,metalness:.67,roughness:.34})
  const silver=new T.MeshStandardMaterial({color:0xbfc2c6,metalness:.77,roughness:.3})
  const steel=new T.MeshStandardMaterial({color:0x75767a,metalness:.54,roughness:.46})
  // AIView batches direct children in hub space. Bake the right-hand
  // mirror into the geometry and share each side across both axles.
  const rightRim=rim.clone().rotateY(Math.PI),rightRing=ring.clone().rotateY(Math.PI)
  for(const corner of ['FL','FR','RL','RR']){
    const left=corner[1]==='L',side=left?1:-1,front=corner[0]==='F'
    const hub=new T.Group(),wheel=new T.Group()
    hub.name='Hub'+corner
    wheel.name='Wheel'+corner
    hub.position.set(side*spec.trackWidth/2,radius,(front?1:-1)*spec.wheelbase/2)
    model.add(hub)
    hub.add(wheel)
    const rotor=front ? .174 : .17
    const caliper=new T.BoxGeometry(.07,.126,.049).translate(.026*side,0,(front?-1:1)*(rotor-.02))
    for(const [role,g,m] of [
      ['Tire',tire,rubber],['Rim',left?rim:rightRim,graphite],['Ring',left?ring:rightRing,silver],
      ['Disc',cylinder(.023*side,rotor,.028),steel],['Caliper',caliper,graphite],
    ]){
      const mesh=new T.Mesh(g,m)
      mesh.name=wheel.name+'_'+role
      // Calipers follow steering and suspension without spinning.
      if(role==='Caliper')hub.add(mesh)
      else wheel.add(mesh)
    }
  }
}
