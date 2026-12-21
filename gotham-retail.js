import {Batch,texture} from './scenery.js'
import {businesses} from './gotham-design.js'

const cloth=[0x5b2335,0x153d44,0x593626,0x1b263c,0x29233c,0x134137,0x34364a,0x323132]
const neon=[0xffbfa1,0xffdf94,0x9ae5ff,0xff8477,0xb4ffe1,0xf8d3ff,0xffe8cc,0xffefb4]
const hex=n=>'#'+n.toString(16).padStart(6,'0')
export const signTint=id=>neon[(id*5+(id>>4))%8]
export const awning=id=>cloth[(id+(id>>3))%8]
export function interior(lot){
  if(lot.brand==null)return 'lobby'
  return ['diner','lobby','studio','market','florist','vinyl','diner','studio',
    'market','theatre','books','diner','market','diner','market','lobby'][lot.brand%16]
}
export function recess(b,lot){
  if(!b.ultra||lot.use==='freight'||lot.use==='yard')return .76
  return Math.min(3.82,lot.depth*.33)
}
export function fascia(id){
  const u=(id%8)/8,v=1-((id>>3)+1)/32
  return [u+.001,v+.001,u+.124,v+.03025]
}

// Lettering shares one mipmapped sheet, including in the wet-road pass.
// The shop's name, light colour and canopy all use the same address.
export function marquees(max){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  const scale=max?1:.5
  canvas.width=2048*scale
  canvas.height=1280*scale
  c.scale(scale,scale)
  c.textBaseline='middle'
  c.textAlign='center'
  for(const [id,name] of businesses.entries()){
    c.save()
    c.translate((id%8)*256,(id>>3)*40)
    c.fillStyle=hex(awning(id))
    c.fillRect(0,0,256,40)
    const ink=hex(signTint(id)),style=(id*7+(id>>4))%4
    c.fillStyle=ink
    if(style===0||style===2){
      c.fillRect(5,4,246,1)
      c.fillRect(5,35,246,1)
    }else for(const a of [8,244])for(let y=9;y<36;y+=7)c.fillRect(a,y,3,3)
    c.font=['bold 21px Georgia','italic bold 24px Georgia','bold 19px monospace','900 22px Arial'][style]
    c.shadowColor=ink
    c.shadowBlur=4*scale
    c.fillText(style===1?name:name.toUpperCase(),128,21,209)
    c.restore()
  }
  return new Batch('Gotham · shop lettering',texture(c,4))
}
