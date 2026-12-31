import * as T from 'three'
import {axles,coachModel,frame,panel,readCoach,swatches} from './gotham-coachbuilder.js'
import {roadCar} from './gotham-motors.js'
import {parkCoach} from './gotham-work-vans.js'
import {localVehicles} from './gotham-local.js'
import {tractor} from './gotham-trucks.js'

// Fittings for the two optional local models. Each vehicle has four
// copies in the source yard. We load one of each.
// The pack bakes the windows into the same texture as the body. These
// half-open spans are complete, disconnected panes on the verified
// source meshes. Mark them before simplification for both driving and parking.
const glazing={
  'street-coupe':[[125,131],[3196,3216],[3402,3414]],
  'trail-suv':[[4286,4363]],
  'cab-over':[[3935,3979],[11962,11974]]
}

async function pack(file){
  const {parts:nodes,parser}=await readCoach(await file.arrayBuffer())
  const vehicles=[
    ['street-coupe',3,3,3,3,4.925,1.905,1.237,1620,.52,11,14,[0,-.633,-7.493],
      [[.78,.308,1.537],[.78,.346,1.333]],[[.67,.516,2.41],[.63,.647,-2.435]],[1.01,.04,.414,.815]],
    ['trail-suv',16,4,14,2,4.875,1.895,1.847,2030,.71,16,14,[3.2353,-.6343,-7.46],
      [[.762,.441,1.54],[.762,.441,1.446]],[[.572,.885,2.207],[.758,.755,-2.253]],[1.43,.074,.431,1.146]],
    ['cab-over',31,3,23,null,6.635,2.56,3.89,7350,1.15,0,11,[7.1726,-.623,-8.31],
      [[1.064,.534,1.717],[.984,.534,2.177]],[[1.03,.784,3.262],[1.034,.642,-3.164]],[2.532,-2.116,.54,1.926]]
  ]
  const result=[]
  for(const [id,start,count,index,bay,l,w,h,mass,cg,street,road,origin,hubs,lamps,seat] of vehicles){
    const paint=[0xb2bec5,0xbfc4c6,0xfbfbf8,0x515d6b,0x385071,0x71281e].map(c=>new T.Color(c))
    const spec=roadCar([id,l,w,h,mass,cg,street,road,paint,lamps],hubs)
    spec.seat=seat
    if(bay===null)spec.voice='raptor'
    const hub=axles(spec)
    const sheet=await swatches(parser,index,1024,true)
    const fit=frame(...origin,-1,1,-1)
    const parts=nodes.slice(start,start+count).map(node=>{
      const fixed=node.parent.name.includes('body')||node.parent.name.includes('spare')
      return panel(node,fit,(sample,x,y,z,u,v)=>{
        sample.tint=sheet.at(u,v)
        if(!fixed||node.parent.name.includes('spare')){
          const axle=sample.hub
          if(!axle)return 13
          const distance=Math.hypot(y-axle[1],z-axle[2])
          if(distance>axle[1]*.72){
            sample.tint=0x19191e
            return 0
          }
          return 13
        }
        return 14
      },0,fixed?null:(x,y,z)=>hub[z<0?0:1][x<0?0:1])
    })
    const finish=parts[0].attributes.finish.array
    for(const [begin,end] of glazing[id])finish.fill(2,begin,end)
    const model=coachModel(spec,parts,sheet.map,42)
    if(bay!==null)parkCoach(model,bay)
    result.push(model)
  }
  return result
}

async function longNose(file){
  const {parts:nodes,parser}=await readCoach(await file.arrayBuffer())
  const sheet=await swatches(parser,0,2048,true)
  const rubber=await swatches(parser,29,512)
  const spec=tractor()
  spec.hubs=[[1.063,.548,3.402],[.997,.547,1.991],[.997,.547,3.401]]
  spec.trackWidth=2.06
  spec.lamps=[[1.056,1.226,4.045],[.919,.66,-4.15]]
  const hub=axles(spec)
  const fit=frame(.306,-.008,0).premultiply(new T.Matrix4().makeRotationY(-Math.PI/2))
  const parts=[]
  for(const node of nodes){
    const mat=node.material.name
    if(mat==='cat_ct680_mat'){
      parts.push(panel(node,fit,(sample,x,y,z,u,v)=>{
        sample.tint=sheet.at(u,v)
        return 12
      }))
    }else if(mat==='cat_ct680_glass_mat')parts.push(panel(node,fit,2,0x182636))
    else if(mat==='cat_ct680_wheel_mat'){
      const rim=node.parent.name.includes('rim')
      parts.push(panel(node,fit,(sample,x,y,z,u,v)=>{
        sample.tint=rim?0x9a9693:rubber.at(u,v)
        return rim?8:0
      },0,(x,y,z)=>hub[z<0?0:z<2.7?1:2][x<0?0:1]))
    }else if(mat==='cat_ct680_em_mat')parts.push(panel(node,fit,8,0xa69d97))
    else if(mat==='shaft_mat'||mat==='saddle_mat1')parts.push(panel(node,fit,0,0x333336))
  }
  return [coachModel(spec,parts,sheet.map,38)]
}

export async function garageModels(){
  const selected=await localVehicles()
  const result=[]
  // Decode one large source at a time. Neither the source nor decoded
  // textures are placed into storage or sent back to the game server.
  for(const [type,file] of selected){
    try{
      result.push(...await (type==='CT680'?longNose(file):pack(file)))
    }catch{
      console.warn('Optional vehicle could not be fitted',type)
    }
  }
  return result
}
