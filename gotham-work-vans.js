import * as T from 'three'
import {coachModel,frame,panel,readCoach,swatches} from './gotham-coachbuilder.js'
import {roadCar} from './gotham-motors.js'
import {parkedSize} from './gotham-parked.js'

const trade=[0xeae9e2,0x3b526e,0xe0ded8,0x93372d,0x326167,0xbbb8ab,0xced5d4]
const amber=[0xea861c,0xb2311d,0xe08508,0xf3b11f,0xefdcc4]

// The supplied pack is a whole yard of vehicles in one scene. Use the
// separate body and its own axles, never the other vehicles or trailers.
// The last field is the corresponding short parking-bay silhouette.
const vans=[
  ['van003','panel-van',2320,16,14,trade,1],
  ['van004','bank-van',3340,6,4,[0xaaaead,0xf1f1e6],1],
  ['van025','shuttle',2740,13,14,trade],
  ['van021','flatbed',3260,7,13,trade],
  ['van014','courier-truck',4160,5,12,trade],
  ['van013','recovery-truck',4780,0,9,amber]
]

// The moving fleet, parked fleet and collision solver all use the same
// wheelbase and silhouette. Bake only two static distances per model.
export function parkCoach(model,type){
  const {spec,levels}=model
  const size=parkedSize(type<<17)
  const bodies=[levels[1],levels[2]].map(g=>{
    const fixed=new T.BufferGeometry()
    const flags=new Uint8Array(g.attributes.finish.array)
    const color=g.attributes.color.clone()
    for(let i=0;i<flags.length;i++){
      if(flags[i]===14){
        const value=Math.min(color.getX(i),color.getY(i),color.getZ(i))
        if(value>.34)flags[i]=1
      }
      switch(flags[i]){
        case 1:color.setXYZ(i,1,1,1);break
        case 2:color.setXYZ(i,.01,.021,.04);break
        case 8:flags[i]=3;break
        default:flags[i]=0
      }
    }
    fixed.setIndex(g.index.clone())
    fixed.setAttribute('color',color)
    fixed.setAttribute('position',g.attributes.position.clone())
    fixed.setAttribute('normal',g.attributes.normal.clone())
    fixed.setAttribute('bodyPaint',new T.BufferAttribute(flags,1))
    fixed.scale(size[0]/spec.width,size[2]/spec.height,size[1]/spec.length)
    fixed.translate(0,.054,0)
    return fixed
  })
  model.parking={type,bodies,palette:spec.palette}
  return model
}

export function workVans(nodes,sheet){
  const bounds=node=>new T.Box3().setFromObject(node,true)
  return vans.map(([name,id,mass,street,highway,paint,bay])=>{
    const index=nodes.findIndex(node=>node.parent.name===name)
    if(index<0)throw Error('Missing coachwork for '+id)
    const body=nodes[index],wheels=[]
    for(let i=index+1;nodes[i]?.parent.name.startsWith('w');i++)wheels.push(nodes[i])
    const box=bounds(body),centre=box.getCenter(new T.Vector3())
    const floor=Math.min(...wheels.map(node=>bounds(node).min.y))
    const fit=frame(centre.x,floor,centre.z,-1,1,-1)
    const length=box.max.z-box.min.z,height=box.max.y-floor,half=length*.5
    const hubs=[],parts=[]
    for(const wheel of wheels){
      const bb=bounds(wheel),p=bb.getCenter(new T.Vector3()).applyMatrix4(fit)
      const pivot=[p.x,p.y,p.z,p.z<0?1:-1]
      if(p.x>0)hubs.push([p.x,p.y,p.z])
      parts.push(panel(wheel,fit,(sample,x,y,z,u,v)=>{
        const untinted=sheet.at(u,v)
        sample.tint=untinted||0x17191f
        return untinted?8:0
      },0,pivot))
    }
    hubs.sort((a,b)=>a[2]-b[2])
    hubs[0][2]*=-1
    const lamps=[[.842,.876,half-.107],[.964,1.039,-half+.037]]
    const spec=roadCar([id,length,2.113,height,mass,Math.min(1.06,height*.37),street,highway,
      paint.map(c=>new T.Color(c)),lamps],hubs)
    spec.voice='raptor'
    spec.seat=[1.749,-half+1.49,.45,1.294]
    const bank=id==='bank-van',tow=id==='recovery-truck'
    parts.push(panel(body,fit,(sample,x,y,z,u,v)=>{
      const rgb=sheet.at(u,v)
      sample.tint=rgb||0x161a20
      if(rgb===0x363636||rgb===0x313131&&y>1.51){
        sample.tint=0x233249
        return 2
      }
      if(rgb===0x801600&&z>half-.46)return 4
      if(rgb===0xfffffd&&z<-half+.33)return 3
      if(rgb===0xffffff||rgb===0x6d6d6d)return 8
      if(rgb===0xff8f1f&&y<1.14&&Math.abs(z)>half-.26)return 6
      if(tow?rgb===0xff8f1f:bank?rgb===0xa8a8a8:rgb===0xefefef||rgb===0xe9e9e9||rgb===0xe4e4e4)return 1
      return 0
    }))
    const model=coachModel(spec,parts,sheet.map)
    return bay==null?model:parkCoach(model,bay)
  })
}

export async function loadVans(){
  const {parts,parser}=await readCoach('utility-vans')
  return workVans(parts,await swatches(parser,0,512,true))
}
