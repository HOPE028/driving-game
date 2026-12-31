import * as T from 'three'
import {panel,coachShell,readCoach} from './gotham-coachbuilder.js'
import {tank} from './gotham-tanker.js'
import {heavyVehicles} from './gotham-trucks.js'

// Undo the tractor articulation and the steering lock independently.
// Source X points towards the trailer. The in-game truck has a shorter,
// rigid frame so it can turn and make contact in the traffic simulation.
function alignment(x,y,z,angle,sx,sy,sz,dx,dy,dz){
  const s=Math.sin(angle),c=Math.cos(angle)
  return new T.Matrix4().set(
    s*sx,0,-c*sx,dx,
    0,sy,0,dy,
    c*sz,0,s*sz,dz,
    0,0,0,1
  ).multiply(new T.Matrix4().makeTranslation(-x,-y,-z))
}

function vessel(node){
  const {width,radius,front,rear,height}=tank
  const g=panel(node,alignment(0,56.87,-3.753,0,width/27.925,radius/27.925,1,0,height,0),8,0xbac3cb)
  const p=g.attributes.position
  // Retain the source domed ends. The barrel between them must meet
  // the cut lines of the two caps and four pairs of fractured plates.
  for(let i=0;i<p.count;i++){
    const u=p.getZ(i)
    p.setZ(i,u< -107.9?front+.0247*(u+107.9):u>78.4?rear+.0199*(u-78.4):
      front+(rear-front)*(u+107.9)/186.3)
  }
  g.computeVertexNormals()
  return coachShell([g],0)
}

const skins={
  'Material_023':[1,0xffffff],
  'Material_016':[2,0x142131],
  'Material_014':[3,0xb9ccdf],
  'Material_013':[3,0xd2d4d2],
  'Material_035':[8,0xa0a6ac],
  'Material_009':[0,0x202328],
  'Material_026':[0,0x171d21],
  'Material.015':[11,0xc97b20],
  'Material.014':[11,0xe9bc62],
  actroslq_metal:[0,0x363837],
  eurotruck_chrome:[8,0x97a5a9],
  eurotruck_glass:[2,0x27374d]
}

export function carrier(nodes){
  const spec=heavyVehicles.find(s=>s.freight==='tanker')
  const cab=[],wheels=[]
  const pose=alignment(-148.45,2.56,-8.4,.175,.0486,.0435,.045,0,.026,-spec.hubs[0][2])
  for(const [i,node] of nodes.entries()){
    if(i<18||i>=21&&i<53||i>=355)continue
    // Remove the old nationality, company plaques and baked markings.
    // Source roof and door glass get live reflections in the street.
    if(i===353||i===354||i===351||i===352||i>=60&&i<72)continue
    const center=new T.Box3().setFromObject(node,true).getCenter(new T.Vector3())
    if(center.x> -128)continue
    const [code,tint]=skins[node.material.name]??[0,0x1b1c20]
    cab.push(panel(node,pose,code,tint))
  }
  const assemblies=[
    [[60,62,61],[66,68,67]],
    [[39,40,41],[45,46,47]],
    [[35,38],[42,43,44]]
  ]
  for(const [i,axle] of assemblies.entries())for(const [side,parts] of axle.entries()){
    const [x,r,d]=spec.hubs[i]
    const pivot=[side?x:-x,r,i?d:-d,i?-1:1]
    const center=new T.Box3().setFromObject(nodes[parts[0]],true).getCenter(new T.Vector3())
    // Rear dual tires share a bearing. Seat the outer sidewall at the
    // edge of the mudguard while the inner tire faces the differential.
    const fit=alignment(center.x,center.y,center.z,i?0:40*Math.PI/180,
      .049,r/10.39,r/10.39,pivot[0]*(i?.843:1),r,pivot[2])
    for(const [j,index] of parts.entries())
      wheels.push(panel(nodes[index],fit,j===1?8:0,[0x1c1d21,0x9eaaaf,0x323638][j],pivot))
  }
  const shells=[6,14,34].map(grid=>coachShell(cab,grid))
  const tires=[6,12,23].map(grid=>coachShell(wheels,grid))
  const barrel=vessel(nodes.find(n=>n.parent.name==='Cylinder_706'))
  return {shells,tires,barrel}
}

export async function loadCarrier(){
  return carrier((await readCoach('gas-carrier')).parts)
}
