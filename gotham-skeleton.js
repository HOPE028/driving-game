import {Vector3,Quaternion,Matrix4} from './vendor/three.core.min.js'

// Bind each of the static source meshes in a 1.80 m frame, facing +Z.
// Measurements in centimetres: shoulder height and half-span, elbow and
// hand offsets, hip and ankle half-span, knee height, shoe centre and armpit.
const profiles=[
  ['middle-aged-man',145,21,27, -3,28,84, 4,11,14,48,-3,120],
  ['woman-in-casual-clothes',146,19,26,-4,30,84, 0,10,11,49,-2,125],
  ['man-in-winter-jacket',143,22,28,-4,29,82, 7,11,14,48,-2,110],
  ['realistic-young-black-woman',144,18,22,-5,25,80, 4,10,11,49,-2,121],
  ['young-man-in-white-t-shirt',145,21,27,-6,29,83, 1,11,13,48,-4,124],
  ['young-woman-in-white-t-shirt',146,18,23,-3,26,83, 4,10, 9,49,-3,122],
  ['man-with-afro',138,18,23,-5,25,77, 0,10,13,46,-4,117],
  ['realistic-young-indian-woman',145,18,23,-4,27,81, 2,10, 9,49,-4,112],
  ['man-in-denim-jacket',143,20,25,-5,25,84, 9,11,12,48,-3,109],
  ['athlete-in-tracksuit',144,21,26,-6,28,83, 5,11,15,48,-4,116],
  ['business-woman',141,17,34,-3,47,92,3,10,15,47,-4,123],
  ['man-in-t-shirt',142,20,36,-7,50,89,-4,11,16,48,-5,123]
]

export const bodySize=17
export const bodyPoints=()=>Array.from({length:bodySize},()=>new Vector3())
// Torso, head, and an upper arm, forearm, thigh, shin and shoe on each side.
const limbs=[[2,3],[3,4],[5,6],[6,7],[7,8],[9,10],[10,11],[12,13],[13,14],[14,15]]
export const fingers=2+limbs.length
export const boneCount=fingers+2

export const actors=profiles.map(([id,sy,sx,ex,ez,wx,wy,wz,hx,ax,ky,az,seam])=>{
  const bind=bodyPoints(),hip=ky+45
  bind[0].set(0,sy,az)
  bind[1].set(0,sy+19,az+3)
  bind[16].set(0,sy-18,az+13)
  for(const i of [2,9]){
    const s=i===2?1:-1
    bind[i].set(s*sx,sy,az)
    bind[i+1].set(s*ex,(sy+wy)*.5,ez)
    bind[i+2].set(s*wx,wy,wz)
    bind[i+3].set(s*hx,hip,az)
    bind[i+4].set(s*(hx+ax)*.5,ky,az+2)
    bind[i+5].set(s*ax,9,az)
    bind[i+6].set(s*ax,5,az+17)
  }
  for(const v of bind)v.multiplyScalar(.01)
  const lengths=bind.map((p,i)=>i?p.distanceTo(bind[i-1]):0)
  // The two close-up characters have individual fingers in an open
  // hand. The other meshes already hold their fingers curled.
  const detailed=wx>40
  const grip=detailed?[bind[4].clone().add(new Vector3(.018,-.044,.01)),
    bind[4].clone().add(new Vector3(.025,-.086,.005))]:null
  return {id,bind,lengths,seam:seam*.01,scale:id.includes('woman')?.978:1.035,detailed,grip}
})

// Shared by the visible geometry and the two contact points used when
// the handle is released. All heights are relative to the grip.
export const canopy={handle:.077,rim:.646,radius:.62,rise:.286}
export function heldPoint(out,hand,pose,scale,detailed){
  out.copy(hand)
  if(detailed){
    out.x+=scale*(.029*pose.dx-.043*pose.dz)
    out.z+=scale*(.029*pose.dz+.043*pose.dx)
    out.y+=.012*scale
  }
  return out
}

const tau=2*Math.PI
const clamp=t=>Math.min(1,Math.max(0,t))
const smooth=t=>t*t*(3-2*t)
const hipTarget=new Vector3()

export function headTurn(p,time){
  const idle=.22*Math.sin(time*.89+p.phase)+(p.role==='wait'?.32:0)
  if(!p.glance)return idle
  const {start,until,angle}=p.glance
  const weight=smooth(clamp((time-start)*4.6))*smooth(clamp((until-time)*2.4))
  return idle+(angle-idle)*weight
}

// Both the animator and the contact solver use these same joints. Solve
// each knee from a world-locked heel during stance and lift the toe on
// the return. The stride phase comes from metres walked, not frame time.
export function animate(points,actor,p,pose,time,umbrella=false){
  const {bind,lengths}=actor
  const pace=pose.pace,phase=pose.stride*tau,beat=p.phase+time*1.9
  const step=Math.cos(phase)*pace,weight=Math.sin(phase)*pace
  const lean=.019*Math.sin(beat*.47)*(1-pace)+.029*weight
  const sway=.019*weight+.009*Math.sin(beat*.6)
  const warning=p.alarm??p.watch
  const scene=p.crime,attacker=scene?.offender===p
  const t=scene?time-scene.start:0
  const sprint=attacker&&scene.running?pace:0
  const ready=scene&&!scene.running?smooth(clamp((t-.21)*3)):0
  const guard=scene&&!attacker&&scene.kind==='hold-up'?smooth(clamp((t-.56)*2.3))*
    (1-smooth(clamp((t-2.95)*1.3))):0
  const strike=scene?.kind==='fight'?(attacker?1.034:1.871):-10
  const punch=ready*(1-smooth(clamp(Math.abs(t-strike)*4.3)))
  const flinch=scene?.kind==='fight'?1-smooth(clamp(Math.abs(t-(attacker?2:1.182))*3.2)):0
  const age=warning?time-warning.start:-1
  const recoil=age<0?0:smooth(clamp(age*5))*(1-smooth(clamp((age-.51)/1.26)))
  const duck=p.alarm?recoil:0
  const drop=.018+.056*step*step+.008*pace+.062*recoil+.154*duck+.042*ready+.069*flinch
  const breathe=.005*Math.sin(beat)
  const twist=.086*step+.039*Math.sin(beat*.59)-.45*punch+.27*flinch
  const upper=bind[0].y-drop+breathe
  const forward=bind[0].z+.036*pace-.068*recoil+.138*duck+.132*sprint+.093*punch-.149*flinch
  points[0].set(sway+lean,upper,forward)
  points[16].set(sway+lean,upper-.18,forward+.13)
  const phone=p.role==='phone'&&!umbrella&&!pose.moving
  const chat=p.role==='talk'&&!pose.moving
  const hail=p.role==='hail'&&!umbrella&&!pose.moving
  const nod=phone?.065:chat?.024+.018*Math.sin(beat*1.6):.012
  points[1].set(sway+lean+.013*Math.sin(beat*.55),upper+.187-nod*.27,forward+.026+nod)
  for(let i=2;i<16;i+=7){
    const s=i===2?1:-1
    const shoulder=points[i],elbow=points[i+1],hand=points[i+2]
    shoulder.set(sway+lean+bind[i].x,upper+s*.012*weight,forward-s*twist*.20)
    let swing=-.11-s*step*.35+.036*Math.sin(beat+s)
    let curl=.27+.14*pace,apart=.095
    if(sprint){
      swing=-.44-s*step*.66
      curl=1.37+.11*step
    }else if(guard){
      swing+=guard*1.68
      curl+=guard*1.21
      apart+=guard*.4
    }else if(ready&&scene.kind==='fight'){
      const extend=i===2?punch:0
      swing+=ready*.674+extend*.91
      curl+=ready*1.61-extend*1.68
      apart-=ready*.095
    }else if(ready&&attacker&&i===2&&scene.kind==='hold-up'){
      const kick=1-smooth(clamp(Math.abs(t-1.665)*8))
      swing+=ready*1.48+kick*.34
      curl+=kick*.124
      apart-=ready*.25
    }else if(ready&&scene.kind==='snatch'&&(attacker?i===2:i===9)){
      const reach=1-smooth(clamp(Math.abs(t-.99)*2.6))
      swing+=ready*(attacker?.35+.58*reach:.24+.18*reach)
      curl+=ready*(attacker?.28:.39)
      apart-=ready*.143
    }else if(i===2&&umbrella){
      swing=.38;curl=1.58;apart=-.095
    }else if(recoil){
      swing+=recoil*(.77+.12*s)+.51*duck
      curl+=recoil*(1.69-.14*s)+.53*duck
      apart+=.17*recoil
    }else if(i===2&&phone){
      swing=.44;curl=1.98;apart=-.14
    }else if(i===2&&hail){
      const signal=smooth(clamp((Math.cos(time*.95+p.phase)-.13)*2.7))
      swing+=signal*(2.36+.08*Math.sin(beat*2.4))
      curl+=signal*.23
      apart+=signal*.34
    }else if(chat){
      const gesture=smooth(clamp((Math.sin(beat*.86+s*1.7)+.17)*1.26))
      swing+=gesture*(.45+.14*Math.cos(beat*2.7))
      curl+=.32+gesture*.91
      apart+=gesture*.062
    }
    const a=lengths[i+1],b=lengths[i+2]
    elbow.set(shoulder.x+s*(.033+a*apart),shoulder.y-a*Math.cos(swing),shoulder.z+a*Math.sin(swing))
    const inward=ready&&scene.kind==='fight'?.12:i===2&&(phone||umbrella)?.092:chat?.042:.004+.111*duck
    hand.set(elbow.x-s*inward,elbow.y-b*Math.cos(swing+curl),elbow.z+b*Math.sin(swing+curl))

    const hip=points[i+3],knee=points[i+4],ankle=points[i+5],toe=points[i+6]
    const cycle=(pose.stride+(i===2?0:.5))%1
    const fly=clamp(cycle*2-1),arc=Math.sin(fly*Math.PI)
    const reach=(1.26+.28*sprint)/actor.scale*pace*(.25-cycle+smooth(fly))
    const lift=(.145+.143*sprint)*pace*arc*arc
    hip.set(bind[i+3].x+sway,bind[i+3].y-drop,bind[i+3].z+s*step*.018)
    hip.z+=sprint*.059
    ankle.copy(bind[i+5])
    ankle.x*=1-.2*pace
    ankle.z+=reach
    ankle.y+=lift
    hipTarget.subVectors(ankle,hip)
    const femur=lengths[i+4],shin=lengths[i+5]
    const distance=Math.min(femur+shin-.0001,hipTarget.length())
    const along=(femur*femur-shin*shin+distance*distance)/(2*distance)
    const bend=Math.sqrt(Math.max(0,femur*femur-along*along))
    hipTarget.normalize()
    knee.copy(hip).addScaledVector(hipTarget,along)
    knee.z-=hipTarget.y*bend
    knee.y+=hipTarget.z*bend
    toe.set(ankle.x,ankle.y-.04-lift*.48,ankle.z+.17-lift*.19)
  }
  const scale=actor.scale*p.height
  for(const v of points){
    const x=v.x*scale,z=v.z*scale
    v.set(pose.x+x*pose.dz+z*pose.dx,(pose.y??p.y??0)+v.y*scale,pose.z-x*pose.dx+z*pose.dz)
  }
  return points
}

// One 3x4 affine transform per bone. A single row of a floating point
// texture contains every transform for a person, including a fallen one.
const right=new Vector3(),up=new Vector3(),forward=new Vector3()
const axis=new Vector3(),goal=new Vector3(),root=new Quaternion(),q=new Quaternion()
const frame=new Matrix4()
function store(out,index,base,point,rotation,scale){
  const e=frame.makeRotationFromQuaternion(rotation).elements
  for(let i=0;i<3;i++){
    const a=e[i]*scale,b=e[i+4]*scale,c=e[i+8]*scale
    out[index++]=a
    out[index++]=b
    out[index++]=c
    out[index++]=point.getComponent(i)-base.x*a-base.y*b-base.z*c
  }
}
const knuckle=new Vector3(),fold=new Quaternion(),across=new Vector3(0,0,1)
export function boneRows(out,row,{bind,grip},points,scale,look=0,holding=false){
  let index=row*boneCount*12
  right.subVectors(points[2],points[9]).normalize()
  up.addVectors(points[5],points[12]).multiplyScalar(-.5).add(points[0])
  forward.crossVectors(right,up).normalize()
  up.crossVectors(forward,right)
  root.setFromRotationMatrix(frame.makeBasis(right,up,forward))
  store(out,index,bind[0],points[0],root,scale)
  function bone(i,j){
    axis.subVectors(bind[j],bind[i]).normalize().applyQuaternion(root)
    goal.subVectors(points[j],points[i]).normalize()
    q.setFromUnitVectors(axis,goal).multiply(root)
    if(i===0&&look)q.premultiply(rootTurn.setFromAxisAngle(up,look))
    store(out,index+=12,bind[i],points[i],q,scale)
    if(i===3&&grip){
      // Keep the fingers in the forearm frame until the hand closes.
      // Compose both bends at their pivots to wrap around the handle.
      knuckle.copy(points[i])
      for(let k=0;k<grip.length;k++){
        const pivot=grip[k]
        knuckle.addScaledVector(axis.subVectors(pivot,grip[k-1]??bind[i]).applyQuaternion(q),scale)
        if(holding)q.multiply(fold.setFromAxisAngle(across,k?-1.12:-.96))
        store(out,(row*boneCount+fingers+k)*12,pivot,knuckle,q,scale)
      }
    }
  }
  bone(0,1)
  for(const [i,j] of limbs)bone(i,j)
}
const rootTurn=new Quaternion()
