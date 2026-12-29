import {cab,lettering} from './gotham-liveries.js'
import {coachProfile,coachwork} from './gotham-bodywork.js'
import {shadeEdge} from './gotham-finish.js'

const colors=[0xe3e1d6,0x879bae,0x394858,0x254462,0x0c141e,0x752c26,0x0e2526,0x43333c,
  0xaec3ce,0x29262c,0x34454b,0x8b948d,0xcac0af,0x87322b,0x272528,0x496a68]
const sides=[-1,1]
const styles=[
  // half length, width, height, bonnet break, roof start/end and backlight
  [2.33,.92,1.44,-1.19,-.43,.78,1.62], // sedan
  [2.42,.98,1.96,-1.58,-1.1,2,2.25], // panel van
  [2.36,.98,1.74,-1.33,-.42,1.49,2.18], // tall crossover
  [2.22,.945,1.3,-1.03,-.28,.46,1.73], // fastback
  [1.97,.868,1.455,-1.24,-.29,1.19,1.785], // hatchback
  [2.38,.93,1.57,-1.25,-.55,1.52,2.11] // estate
]
const profiles=styles.map((style,type)=>{
  const [l]=style
  const r=type===2?.372:type===1?.366:type===4?.304:type===3?.326:.331
  return coachProfile(type,style,-l+(type===1?.741:.846),l-(type===5?.99:.79),r)
})

export const parkedStyles=styles.length
export const parkedType=seed=>(seed>>>17)%parkedStyles
export const parkedColor=seed=>cab(parkedType(seed),seed)?0xffb211:colors[(seed>>>9)%colors.length]

export function parkedSize(seed){
  const [length,width,height]=styles[parkedType(seed)]
  return [width*2,length*2,height]
}

export function parked(b,f,seed,near,template=false){
  const profile=profiles[parkedType(seed)]
  // Every preset instances the same six silhouettes. The street owns
  // the shadows, individual plates, lenses and any transparent glass.
  if(template||near){
    coachwork(b,f,profile,seed,near,template)
    if(!template)lettering(b,f,profile,seed)
    return
  }
  const {l,w,front,rear}=profile
  for(const s of sides){
    shadeEdge(b,f,0,0,2*w+.94,s*(l+.65),.057,.95)
    shadeEdge(b,f,0,s*(l-.61),2*w+.59,s*1.24,.058,.74)
    for(const z of [front,rear])for(const direction of sides){
      shadeEdge(b,f,s*(w-.107),z,.73,direction*.49,.046,.98)
    }
  }
}
