import {hash} from './gotham-design.js'

// From the pavement you can read the names. From the viaduct the emblems,
// palettes and line weights still separate one long works from the next.
export const tenants=[
  'BASIN  TOOL & DIE','HOLT  •  MARINE','Union Cold Stores','SEAWAY LOGISTICS',
  'IRONCLAD BRAKE CO.','WATERLINE ELECTRIC','Atlas Ship Supply','NORTHSTAR CARTAGE',
  'WHEELER & SONS','DIESEL WORKS','Salt Wharf Packing','PILOT  •  TRANSFER',
  'BARGE & TACKLE','ORBIT  TRANSIT','West Dock Bindery','CROSS TOWN COURIER',
  'KEEL  MACHINE CO.','BOXCAR EXPRESS','Morrison Seafood','GOTHAM WAREHOUSING',
  'RIVER  FOUNDRY','COASTAL RADIATOR','Harbor Ice Co.','EARLY BIRD FREIGHT',
  'G. C.  ELECTROPLATE','NIGHTSHIFT MOTORS','Blackwater Press','EASTERN DISTRIBUTION',
  'CAST  IRON  No. 9','LIGHTHOUSE DIESEL','Hudson & Reed Paper','MERCHANTS  •  STORAGE'
]
const notices=['DISPATCH','RECEIVING','PARTS & SERVICE','OUTBOUND','EMPLOYEES ONLY',
  'DRIVERS  •  CHECK IN','KEEP  CLEAR','FIRE EXIT']
const logoY=32,noticeY=36,numberY=37,steelY=38
export const printRows=42

// Only Plus allocates the additional ten strips in the single-channel
// lettering sheet. No separate material, power-of-two padding or RGBA copy.
function cell(i,row,n=8,h=1,pad=4){
  return [i/n+pad/4096,(row+.046)/printRows,(i+1)/n-pad/4096,(row+h-.046)/printRows]
}
export const companyMark=i=>cell(i%8,logoY+(i>>3))
export const placard=i=>cell(i,noticeY)
export const doorPlate=i=>cell(i%32,numberY,32,1,3)
export const stencilled=i=>i%4===0||i%4===3
export const steelRoll=i=>cell(i,steelY,8,4,5)

function letter(c,i,y,text,limit,face){
  c.font=face
  c.fillStyle='#fff'
  c.fillText(text,i,y,limit)
}

function enamel(c,number){
  const style=number%4
  const rule=style===2?'#999':'#555'
  c.strokeStyle=rule
  c.lineWidth=1.6
  c.strokeRect(9,6,494,68)
  if(style===2){
    c.strokeRect(13,10,486,60)
    letter(c,256,41,tenants[number],440,'bold 43px Georgia')
    return
  }
  c.save()
  c.translate(46,40)
  c.fillStyle='#fff'
  c.strokeStyle='#fff'
  if(style===0){
    for(let k=0;k<8;k++){
      c.fillRect(-4,14,8,10)
      c.rotate(Math.PI/4)
    }
    c.lineWidth=8
    c.beginPath()
    c.arc(0,0,14,0,2*Math.PI)
    c.stroke()
  }else if(style===1){
    c.beginPath()
    c.moveTo(-22,0)
    c.lineTo(0,-23)
    c.lineTo(22,0)
    c.lineTo(0,23)
    c.closePath()
    c.fill()
    c.fillStyle='#252525'
    c.fillRect(-8,-8,16,16)
  }else{
    c.transform(1,0,-.42,1,0,0)
    for(const x of [-19,-5,9])c.fillRect(x,-18,10,36)
  }
  c.restore()
  letter(c,281,42,tenants[number],409,style===3?'italic 900 42px Arial':style===1?'bold 39px monospace':'900 39px Arial')
}

function shutter(c,i){
  const pitch=[10,16,20,14,10,12,16,18][i]
  const light=c.createRadialGradient(243,0,12,220,83,324)
  light.addColorStop(0,'#c0c0c0')
  light.addColorStop(.52,'#737373')
  light.addColorStop(1,'#353535')
  c.fillStyle=light
  c.fillRect(0,0,512,320)
  for(let j=0;j<320;j+=pitch){
    const level=hash(j+55,i)
    c.fillStyle='rgba(7,7,7,'+(.13+.16*(level%3))+')'
    c.fillRect(2,j,508,pitch*.28)
    c.fillStyle='rgba(218,218,218,.3)'
    c.fillRect(2,j+pitch*.35,508,1.37)
    if(i%3===2)for(const x of [43,252,461]){
      c.fillStyle='#272727'
      c.fillRect(x,j+pitch*.63,5,3)
    }
  }
  for(let j=0;j<270;j++){
    const v=hash(i,j)
    c.fillStyle=j%4?'rgba(0,0,0,.093)':'rgba(255,255,255,.07)'
    c.fillRect(v%511,j%2?319:(v>>9)&255,1+(v>>>17)%6,-((v>>>23)%65))
  }
  if(stencilled(i)){
    c.globalAlpha=.53
    letter(c,256,243,i===0?'NO  PARKING':i===7?'FREIGHT':'KEEP  CLEAR',336,'900 33px monospace')
    c.globalAlpha=1
  }
  if(i===1||i===5){
    for(const k of [16,420])for(let j=0;j<5;j++){
      c.fillStyle='rgba(230,230,230,.49)'
      c.fillRect(k,236-j*13,76-j*8,6)
    }
  }
  for(const x of [3,500]){
    c.fillStyle='#242424'
    c.fillRect(x,0,9,320)
  }
}

export function paintYards(c,row){
  for(let i=0;i<(row===numberY?32:8);i++){
    c.save()
    c.translate((row===numberY?128:512)*i,0)
    if(row>=steelY)shutter(c,i)
    else{
      c.fillStyle='#090909'
      c.fillRect(0,0,row===numberY?128:512,80)
      if(row===numberY){
        c.strokeStyle='#aaaaaa'
        c.lineWidth=2
        c.strokeRect(6,6,116,68)
        letter(c,64,43,String(i+1).padStart(2,'0'),97,'900 65px Arial')
      }else if(row===noticeY){
        c.fillStyle='#888888'
        for(const y of [7,69])c.fillRect(10,y,492,4)
        letter(c,256,42,notices[i],449,'bold 42px monospace')
      }else enamel(c,(row-logoY)*8+i)
    }
    c.restore()
  }
}
