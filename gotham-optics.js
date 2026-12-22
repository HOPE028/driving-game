import {hash} from './gotham-design.js'

// The two heads on a median share the same installation. Neighbouring
// groups use the same optics, with small changes from replacement bulbs.
const white=[0xffedda,0xfff2df,0xfff7e9,0xffedde]
const silver=[0xf5f9ff,0xe0edff,0xfbfaff,0xecf6ff]
const sodium=[0xffbe7c,0xffb77a,0xffcf92,0xffbb79]
const district=[0xffd49e,0xffe3ba,0xffcea0,0xffd9b0]
const maintenance=[0xb8d3fb,0xb4cdec,0xd1e0f7,0xb2c8df]

export function roadLamp(road,s,p){
  const deck=road.kind==='highway',ramp=road.kind==='ramp'
  const old=road.kind==='street',lane=road.service
  const section=hash(road.id,Math.floor(s/(deck?1040:480)))
  const key=hash(Math.round(p.x),Math.round(p.z))
  const classic=lane||old&&!ramp&&section%4!==1
  const tints=deck?section%4===1?silver:white:
    lane?maintenance:classic?section%4===2?sodium:district:ramp?white:silver
  const gain=(lane?.45:deck?.77:old?.68:.75)*(.88+.119*((key>>>13)%17)/16)
  const length=deck?5.65:3.4,height=deck?12.1:9.74
  // A narrower beam across the road keeps a pair of opposing luminaires
  // from adding together at full intensity along the central barrier.
  return {height,length,classic,color:tints[key%4],gain,
    half:deck?12.9:ramp?10.8:lane?7.3:old?10.6:14.2,
    reach:deck?28.3:lane?15.7:old?21.8:26.2,
    radius:deck?3.5:classic?3.16:2.88,
    intensity:(deck?1.24:classic?1.09:1.17)*(.91+.022*(key%5))}
}

// Normalised illumination from a shielded roadway lens. X points from
// the pole towards the far kerb. Two broad longitudinal lobes overlap
// at the foot of the lamp. Their shorter back throw cuts off smoothly.
export function roadBeam(x,z){
  const taper=Math.max(0,1-z*z)
  const a=(x-.112)*(x<.112?1.57:1.13)
  const shoulder=Math.max(0,1-a*a)
  return shoulder*shoulder*taper*taper*(.83+1.52*z*z)
}

// Store the dim shoulder in the alpha channel. Canvas additive blending
// then accumulates several weak pools without clipping the whole road.
export function beamTile(context,rgb,size){
  const image=context.createImageData(size,size)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=(j*size+i)*4
    const power=roadBeam(2*i/(size-1)-1,2*j/(size-1)-1)
    image.data[k]=rgb>>16
    image.data[k+1]=(rgb>>8)&255
    image.data[k+2]=rgb&255
    image.data[k+3]=Math.round(255*power)
  }
  context.putImageData(image,0,0)
}
