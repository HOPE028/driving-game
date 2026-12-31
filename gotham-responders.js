import * as T from 'three'
import {axles,coachModel,frame,panel,readCoach,swatches} from './gotham-coachbuilder.js'
import {roadCar} from './gotham-motors.js'
import {heavyVehicles} from './gotham-trucks.js'
import {separateWheels} from './city-wheels.js'

// The grille guards, bumpers and rear steps extend beyond the lamps.
// Offsets are measured at the lens, independently of the collision box.
function inserts(parts,spec,w,h,angle=0){
  for(const [i,[x,y,z]] of spec.lamps.entries())for(const side of [-1,1]){
    const shape=new T.BoxGeometry(w,i?h*1.42:h,.025)
    shape.rotateY((i?1:-1)*angle*side)
    shape.translate(x*side,y,-z)
    parts.push(panel(new T.Mesh(shape),new T.Matrix4(),i?4:3,i?0xb91a15:0xf4faff))
    shape.dispose()
  }
}

const surface=sheet=>(sample,x,y,z,u,v)=>{
  sample.tint=sheet.at(u,v)
  return sample.hub?13:12
}

export function interceptor(nodes,body,wheel){
  const spec=roadCar(['patrol-sedan',5.43,1.88,1.565,1860,.58,0,0,null,
    [[.59,.655,2.385],[.695,.801,-2.511]]],[[.757,.322,1.58],[.757,.322,1.329]])
  spec.patrol=true
  const fit=frame(-.428,.0224,-.083,-.81,.81,-.81)
  const hub=axles(spec)
  const parts=[]
  for(const node of nodes){
    const name=node.material.name
    if(name==='body')parts.push(panel(node,fit,surface(body)))
    if(name==='glass')parts.push(panel(node,fit,2,0x1b2736))
    if(name==='roof_light_bar')parts.push(panel(node,fit,0,0x242b38))
    if(name!=='wheel'&&name!=='brake')continue
    const axle=hub[node.parent.name.includes('Ft')?0:1][node.parent.name.endsWith('L')?0:1]
    if(name==='brake'){
      const caliper=axle.slice()
      caliper[3]*=.5
      parts.push(panel(node,fit,8,0x687078,caliper))
    }else{
      parts.push(panel(node,fit,(sample,x,y,z,u,v)=>{
        sample.tint=wheel.at(u,v)
        return Math.hypot(y-axle[1],z-axle[2])<.194?8:0
      },0,axle))
    }
  }
  inserts(parts,spec,.194,.064,.423)
  return coachModel(spec,parts,body.map,56)
}

function service(id,length,width,height,hubs,lamps){
  const base=heavyVehicles.find(s=>s.id===id)
  const [[x,wheelRadius,front],[rearX,,rear]]=hubs
  return {...base,length,width,height,hubs,lamps,coach:true,wheelRadius,
    yawInertia:base.massKg*(length*length+width*width)*.084,
    wheelbase:front+rear,trackWidth:x+rearX,palette:base.colors.map(c=>new T.Color(c))}
}

export function medic(nodes,body){
  const spec=service('ambulance',7.02,2.34,2.82,[[.922,.376,2.784],[1.036,.38,1.544]],
    [[.722,1.018,3.467],[1.022,.742,-3.223]])
  const fit=frame(-.015,-.002,0,-.96,1.06,-1.042)
  const hub=axles(spec)
  const parts=[]
  for(const node of nodes){
    if(node.material.name==='Material_243'){
      parts.push(panel(node,fit,0,0x191c21))
      continue
    }
    if(node.material.name!=='Material_84')continue
    const g=panel(node,fit,surface(body),0,(x,y,z)=>{
      const axle=hub[z>0?1:0][x>0?1:0]
      return Math.abs(x-axle[0])<.24&&(y-axle[1])**2+(z-axle[2])**2<.394**2?axle:null
    })
    separateWheels(g.index.array,g.attributes.wheelHub)
    parts.push(g)
  }
  inserts(parts,spec,.267,.092,.094)
  return coachModel(spec,parts,body.map)
}

export function engine(nodes,body,front,rear){
  const spec=service('fire-engine',8.8,2.43,2.86,[[1.067,.538,2.275],[1.024,.538,2.453]],
    [[.749,1.121,4.027],[1.079,.853,-3.998]])
  const fit=frame(.008,-2.993,0,.12,.132,.114)
  const hub=axles(spec)
  const parts=[]
  for(const node of nodes){
    const name=node.material.name
    if(name==='bomberbase')parts.push(panel(node,fit,surface(body)))
    else{
      const rim=name==='bombruedafron'?front:name==='bomruedaback'?rear:null
      const face=rim?(sample,x,y,z,u,v)=>{
        const rimFace=Math.hypot(y-.538,Math.abs(z)-(z<0?2.275:2.453))<.34
        sample.tint=rimFace?0xa1a7aa:rim.at(u,v)
        return rimFace?8:0
      }:0
      const wheel=panel(node,fit,face,0x22232a,(x,y,z)=>hub[z>0?1:0][x>0?1:0])
      // The wheel mesh is shared between the short and long sides of
      // this scale model. Keep the rolling circumference circular.
      const p=wheel.attributes.position
      for(let i=0;i<p.count;i++){
        const z=wheel.attributes.wheelHub.getZ(i)
        p.setZ(i,z+(p.getZ(i)-z)*1.116)
      }
      parts.push(wheel)
    }
  }
  for(const [index,pair] of hub.entries())for(const [x,y,z] of pair){
    const sign=Math.sign(x)
    for(const [offset,radius,depth,tint] of [[0,.306,.028,0x636771],[.02,.26,.046,0xbec2c5],[.072,.132,.062,0x696874]]){
      const cap=new T.CylinderGeometry(radius,radius,depth,16).rotateZ(Math.PI/2)
      cap.translate(sign*((index?1.21:1.25)+offset),y,z)
      parts.push(panel(new T.Mesh(cap),new T.Matrix4(),8,tint,[x,y,z,index?-1:1]))
      cap.dispose()
    }
  }
  inserts(parts,spec,.302,.082)
  return coachModel(spec,parts,body.map)
}

export async function responder(id){
  const {parts,parser}=await readCoach(id)
  const body=await swatches(parser,0,2048,true)
  if(id==='patrol-sedan')return interceptor(parts,body,await swatches(parser,7,512))
  if(id==='ambulance')return medic(parts,body)
  return engine(parts,body,await swatches(parser,4,384),await swatches(parser,6,384))
}
