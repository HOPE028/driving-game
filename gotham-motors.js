import * as T from 'three'
import {streetLoader} from './gotham-models.js'
import {exterior,packedFleet} from './city-fleet-detail.js'
import {shell} from './vehicle-shell.js'
import {motorFinish} from './gotham-motor-finish.js'
import {motorTrim} from './gotham-motor-trim.js'

// Dimensions and hub centres are in the source vehicle's metre frame.
// Body widths omit the mirrors. Mass, inertia and engine gearing are
// simulation estimates. The new traffic never enters the player's garage.
const paint=(...colors)=>colors.map(c=>new T.Color(c))
const privateCars=paint(0x393c46,0xe6e8ef,0x365168,0x871e21,0xc1b7a4,0x192735,0x406463,
  0xa8bac8,0xf0eee6,0x244b82,0x5b5252,0x7a9691,0x19171c,0xc4c6cc,0xece0cc,0x313c50)
const cabs=paint(0xffba08,0xffc116,0xf9a504,0xffb800)
const vans=paint(0xecece8,0x355891,0xe7e5e2,0x752832,0xf1eee8,0xabb5bd)

// +Z toward the nose. Each lens position is [half spacing, height, lengthwise].
const vehicles=[
  ['yellow-taxi',5.05,1.87,1.66,1740,.56,65,14,cabs,[[.702,.69,2.487],[.756,.872,-2.485]]],
  ['suv',4.65,1.88,1.7,1830,.66,59,64,privateCars,[[.706,.933,2.266],[.737,1.09,-2.24]]],
  ['estate-car',4.70,1.85,1.5,1620,.55,48,53,privateCars,[[.718,.723,2.28],[.742,.93,-2.265]]],
  ['delivery-van',5.95,2.02,2.55,2630,.91,36,30,vans,[[.77,.93,2.864],[.923,1.22,-2.935]]],
  ['family-minivan',5.13,1.99,1.73,2090,.68,36,29,privateCars,[[.677,.91,2.528],[.90,1.12,-2.456]]],
  ['family-sedan',4.91,1.84,1.45,1540,.52,64,49,privateCars,[[.716,.76,2.367],[.73,.952,-2.394]]]
]

function surface(name){
  if(name==='paint')return 1
  if(name==='glass'||name==='backlight'||name==='glass_privacy')return 2
  if(name==='light_front'||name==='lens_clear')return 3
  if(name==='light_rear')return 4
  if(name==='lamp_red'||name==='lens_red'||name==='lamp_red_inner')return 5
  if(name==='lamp_amber')return 6
  if(name==='sign_glow'||name==='sign_shell')return 7
  if(name==='mirror_glass'||name.startsWith('chrome')||name==='rim_machined')return 8
  return 0
}

// The pivots can sit above an arbitrary number of mesh and trim nodes.
// Preserve the exact pivots, including the off-centre axle midpoint on
// the van. The caliper turns with the front hub but never spins.
function wheel(node,hubs){
  for(let n=node;n;n=n.parent){
    const match=/^(wheel|caliper)_([FR])([LR])$/.exec(n.name)
    if(!match)continue
    const front=match[2]==='F'
    const [x,y,z]=hubs[front?0:1]
    return [match[3]==='L'?-x:x,y,front?-z:z,(front?1:-1)*(match[1]==='wheel'?1:.5)]
  }
}

export const motorModels=vehicles.map(row=>row[0])

export function roadCar([id,length,width,height,massKg,cgHeight,streetWeight,highwayWeight,palette,lamps],hubs){
  const utility=id==='delivery-van'
  return {id,length,width,height,cgHeight,massKg,streetWeight,highwayWeight,palette,lamps,hubs,
    yawInertia:massKg*(width*width+length*length)*.074,steeringLock:.55,
    wheelRadius:hubs[0][1],trackWidth:hubs[0][0]+hubs[1][0],wheelbase:hubs[0][2]+hubs[1][2],
    voice:utility?'raptor':id==='estate-car'||id==='yellow-taxi'?'s13':'sti',
    gearRatios:[3.84,2.28,1.52,1.14,.89,.69],finalDrive:utility?3.3:3.74,
    idleRpm:740,redline:utility?4800:6500}
}

export function motor(id,scene){
  scene.rotation.y=Math.PI
  scene.updateMatrixWorld(true)
  const hubs=['wheel_FL','wheel_RL'].map(name=>scene.getObjectByName(name).getWorldPosition(new T.Vector3()).toArray().map(Math.abs))
  const spec=roadCar(vehicles.find(row=>row[0]===id),hubs)
  const parts=[]
  scene.traverse(node=>{
    if(!node.isMesh)return
    const name=node.material.name.replace(/_body$/,'')
    // The closed, tinted exterior needs neither the dashboard and
    // upholstery nor transmissive lens covers over the lit inserts.
    if(/^(interior|leather|screen|headliner|seat|seat_fabric|belt|belt_webbing|fabric|dash_soft|carpet|wheel_leather|lens|projector)$/.test(name))return
    const part=exterior(node)
    const a=part.mesh.geometry.attributes,hub=wheel(node,hubs)
    if(hub){
      a.wheelHub=new T.BufferAttribute(new Float32Array(4*a.position.count),4)
      for(let i=0;i<a.position.count;i++)a.wheelHub.setXYZW(i,...hub)
    }
    part.finish=surface(name)
    if(id==='family-minivan'){
      // The low-detail hatch glass intersects the crown of the tailgate.
      // Seat the pane and wiper just outside it in the packed copies.
      if(node.name==='tailgate_glass_rear')part.finish=2
      if(node.name==='tailgate_glass_rear'||node.parent.name==='tailgate_rear_wiper'){
        for(let i=0;i<a.position.count;i++)a.position.setZ(i,a.position.getZ(i)+.014)
      }
      if(name==='lamp_housing')part.finish=9
    }
    parts.push(part)
  })
  const distant=parts.filter(p=>!/^(brake_disc|caliper|panel_gap|reflector)/.test(p.mesh.material.name))
  const build=(resolution,source=parts)=>{
    const geometry=shell(source,resolution,false,true)
    geometry.clearGroups()
    return geometry
  }
  const near=build(0),middle=build(17),far=build(6,distant)
  let trim
  return {spec,packed(parent,count,lighting,layer){
    const material=motorFinish(lighting,layer,trim??=motorTrim(spec),spec)
    const label=layer==='mirror'?'wet reflection':layer==='near'?'city traffic':layer==='middle'?'passing traffic':'distant traffic'
    const body=layer==='near'?near:layer==='middle'?middle:far
    return packedFleet(parent,body,spec,count,material,label)
  }}
}

export async function loadMotors(){
  const loader=streetLoader()
  const results=await Promise.allSettled(motorModels.map(async id=>{
    const {scene}=await loader.loadAsync('./models/gotham/'+id+'.glb')
    return motor(id,scene)
  }))
  const models=[]
  for(const result of results){
    if(result.status==='fulfilled')models.push(result.value)
    else console.warn('Gotham traffic car could not load',result.reason)
  }
  return models
}
