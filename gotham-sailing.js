import * as T from 'three'
import {Batch} from './scenery.js'
import {streets} from './city-scenery.js'
import {workshop} from './gotham-masonry.js'
import {ferry} from './gotham-marina.js'
import {freighter} from './gotham-freighters.js'
import {sailingPose,shippingLanes} from './gotham-shipping.js'

// Reuse the harbour's actual two-deck ferry and container carrier.
// Keep navigation lights and lit interiors out of the night tint.
function hull(cargo,city){
  const body=new Batch('Gotham · ship plating')
  const windows=new Batch('Gotham · passenger deck',city.posters.mat.map)
  const lights=new Batch('Gotham · running lights')
  const boxes=cargo&&city.cargo&&new Batch('Gotham · cargo deck',city.cargo.mat.map)
  if(boxes)boxes.panels=city.cargo.panels
  const b={props:body,metal:body,relief:body,lights,posters:windows,cargo:boxes,halo(){},spill(){}}
  b.frame=streets(b)
  if(cargo){
    freighter(b,null,{x:-43,z:0,nx:1,nz:0,seed:9,bays:4,length:86,paint:0x265b79},false)
  }else{
    ferry(workshop(b,{x:0,z:0,rx:1,rz:0,width:43,depth:10.6},'detail',true))
  }
  const group=new T.Group()
  group.name=cargo?'Gotham · coastal freighter':'Gotham · river ferry'
  body.mat.color.setRGB(.169,.211,.31)
  if(boxes)boxes.mat.color.setRGB(.33,.34,.4)
  lights.mat.color.setRGB(2.33,2.09,1.73)
  for(const batch of [body,lights,cargo?boxes:windows]){
    if(batch)batch.finish(group).matrixWorldAutoUpdate=true
  }
  return group
}

export function marineTraffic(root,b,water){
  const cargo=hull(true,b),ferry=hull(false,b)
  const fleet=shippingLanes.map(lane=>{
    const ship=(lane.cargo?cargo:ferry).clone()
    ship.visible=false
    root.add(ship)
    const range=lane.straight+lane.radius+1510
    return {lane,ship,range:range*range,pose:{}}
  })
  const {vesselA,vesselB}=water.material[0].uniforms
  const wakes=[vesselA.value,vesselB.value]
  const visible=[]
  return {
    reflect(frustum,add){
      for(const {ship} of visible){
        for(const part of ship.children)if(frustum.intersectsObject(part))add(part)
      }
    },
    update(time,x,z,wet){
      visible.length=0
      for(const boat of fleet){
        const {lane,ship,range,pose}=boat
        ship.visible=false
        if((lane.x-x)**2+(lane.z-z)**2>range)continue
        sailingPose(lane,time,pose)
        boat.distance=(x-pose.x)**2+(z-pose.z)**2
        if(boat.distance>1510**2)continue
        visible.push(boat)
        ship.visible=true
        const phase=pose.x*.248+pose.z*.186-time*1.744
        const rise=(wet?1.34:1)*(lane.cargo?.043:.105)
        const heave=rise*(Math.sin(phase)+.41*Math.sin(phase*.57+1.39))
        ship.position.set(pose.x,heave,pose.z)
        ship.rotation.set(.107*rise*Math.sin(phase*.78)-pose.bank*(lane.cargo?.008:.037),
          -Math.atan2(pose.dz,pose.dx),.068*rise*Math.cos(phase),'YXZ')
        ship.updateMatrixWorld(true)
      }
      visible.sort((a,b)=>a.distance-b.distance)
      for(let i=0;i<wakes.length;i++){
        const boat=visible[i]
        if(!boat||boat.distance>470**2){wakes[i].set(0,0,0,0);continue}
        const {pose,lane}=boat
        const half=lane.cargo?43:21.5
        wakes[i].set(pose.x,pose.z,pose.dx*half,pose.dz*half)
      }
    }
  }
}
