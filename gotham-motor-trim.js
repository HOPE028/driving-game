import {CanvasTexture,SRGBColorSpace} from 'three'

// Project the lettering and body seams in metres. The same atlas is
// sampled on all shells, so a cab keeps its identity as it drives away.
// Each row specifies waist, door sill, rear plate, front plate, and
// door seams measured from the model origin (+ toward the nose).
const fittings={
  'yellow-taxi':[.948,.31,.701,.444,[-1.03,-.087,.949]],
  'family-sedan':[.96,.276,.625,.46,[-1.024,-.1,.923]],
  'estate-car':[.971,.285,.701,.499,[-1.03,-.056,.903]],
  'suv':[1.066,.331,.796,.508,[-1.02,-.082,.92]],
  'delivery-van':[1.25,.368,.824,.599,[-1.888,.704,1.608]],
  'family-minivan':[1.12,.33,.8,.5,[-1.21,.012,1.098]]
}

export function motorTrim(spec){
  const {id,width}=spec
  const [waist,sill,plate,front,seams]=fittings[id]
  const taxi=id==='yellow-taxi',van=id==='delivery-van',sedan=id==='family-sedan'
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const g=canvas.getContext('2d')
  const sx=1024/6,sy=512/2.8
  const dark='#0f1420',rubber='#161921',alloy='#99a0a5',silver='#e2e7e6'
  const field=(x,y)=>g.setTransform(sx,0,0,sy,x,y)
  function box(x,y,w,h,color,opacity=1){
    g.globalAlpha=opacity
    g.fillStyle=color
    g.fillRect(x-w/2,-y-h/2,w,h)
  }
  function text(x,y,h,label,color,limit){
    g.globalAlpha=1
    g.textAlign='center'
    g.textBaseline='middle'
    g.font='900 64px Arial, sans-serif'
    g.fillStyle=color
    g.save()
    g.translate(x,-y)
    g.scale(h/64,h/64)
    g.fillText(label,0,0,64*limit/h)
    g.restore()
  }
  const handle=(x,y)=>{
    box(x,y,.188,.045,dark,.93)
    box(x,y+.012,.159,.017,alloy)
    box(x-.05,y,.016,.045,dark,.43)
  }
  function crease(x,y,w,h){
    box(x,y,w,h,dark,.64)
    box(x+.006,y+.008,w,h,silver,.37)
  }
  field(512,512)
  for(let i=0;i<seams.length;i++){
    const u=seams[i]
    const top=van&&i<2?2.24:waist
    crease(u,(top+sill)/2,.011,top-sill)
    if(i===2)break
    handle(u+.173,waist-.092)
  }
  crease((seams[0]+seams[2])/2,sill,seams[2]-seams[0],.016)
  crease(0,waist-.034,van?5.24:4.19,.011)
  box(0,sill+.064,2.08,.044,rubber,.41)
  if(taxi){
    text(.205,.53,.091,'GOTHAM CAB',dark,.47)
    box(-.536,.537,.433,.087,dark)
    text(-.536,.532,.077,'METERED',silver,.374)
  }
  if(van){
    box(-.62,1.809,3.3,.676,'#101a30',.95)
    box(-.62,1.48,3.3,.041,'#ecad45')
    text(-.62,1.903,.341,'GOTHAM',silver,2.5)
    text(-.62,1.63,.136,'P A R C E L   S E R V I C E','#ffc767',2.75)
    box(-1.12,.568,3.33,.112,rubber)
    box(-.59,1.33,2.6,.047,alloy)
  }

  // Rear hatch, bumper reflectors, boot plinth and plate surround.
  field(256,1024)
  const half=width/2,edge=half-.32
  if(van){
    for(const s of [-1,1]){
      const x=s*.426
      box(x,1.814,.766,.69,'#19283b')
      box(x,1.815,.72,.644,'#273345')
      text(x,1.847,.142,s<0?'GOTHAM':'PARCEL',silver,.628)
      box(x,1.684,.701,.028,'#f5ad3f')
    }
    crease(0,1.495,.019,1.96)
    handle(.16,1.19)
  }else{
    for(const s of [-1,1]){
      crease(s*edge,plate+.036,.011,.447)
      box(s*(half-.144),sill+.105,.143,.032,'#c32124')
    }
    crease(0,plate-.148,edge*2,.013)
    box(0,plate+.139,.879,.032,dark)
    box(0,plate+.151,.874,.012,silver)
    text(0,plate+.226,.061,'A  T  L  A  S',silver,.417)
    if(!sedan)box(0,sill+.046,1.59,.037,dark,.69)
  }
  if(taxi){
    text(-.487,.504,.072,'TAXI',rubber,.27)
    box(0,1.585,.852,.175,'#fff1ce')
    text(0,1.585,.157,'T A X I',dark,.72)
  }
  box(0,plate,.482,.199,dark)

  // Front valance, ribs and a chrome grille bar.
  field(768,1024)
  const grille=sedan?.66:van?1.02:.85
  for(let i=0;i<4;i++)box(0,front+.112+.04*i,grille,.012,alloy,.68)
  box(0,front+.129,grille,.025,silver)
  box(0,front+.14,.131,.066,alloy)
  box(0,front+.14,.102,.043,dark)
  box(0,front,.482,.199,dark)
  for(const s of [-1,1]){
    box(s*.652,front-.041,.19,.048,rubber)
    box(s*.652,front-.032,.14,.016,silver)
  }
  // Sixteen local registrations. The paint seed selects a consistent
  // one through a rear-view pass, a wet reflection and LOD changes.
  g.resetTransform()
  for(let n=0;n<16;n++){
    const x=512+n%4*128,y=512+Math.floor(n/4)*56
    g.fillStyle=taxi?'#ffbb39':'#e1e1d5'
    g.fillRect(x,y,128,56)
    g.fillStyle='#192945'
    g.fillRect(x,y,128,13)
    g.font='bold 10px Arial'
    g.fillStyle=silver
    g.fillText('G O T H A M',x+64,y+7)
    g.fillStyle='#0e1d34'
    g.font='bold 34px Arial'
    g.fillText((taxi?'T':van?'V':'G')+String.fromCharCode(65+n)+' '+(163+n*49),x+64,y+35,119)
  }
  if(sedan||id==='suv')patrolMarkings(g,sedan?'417':'608')
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return {map,fit:[plate,front,spec.length*.5,van?1:taxi?-1:0],tail:spec.lamps[1].slice(0,2)}
}

// The strip above the roof UVs is free on the two patrol models.
// Project from each side independently to keep lettering readable.
function patrolMarkings(g,unit){
  g.save()
  g.globalAlpha=1
  g.textAlign='center'
  g.textBaseline='middle'
  const navy='#0c2038',gold='#ebbc62',paper='#f4f5ee'
  g.fillStyle=paper
  g.fillRect(8,6,632,146)
  g.fillStyle=navy
  g.fillRect(8,9,632,24)
  g.fillRect(8,120,632,27)
  g.fillStyle=gold
  for(const y of [35,114])g.fillRect(8,y,632,4)
  g.fillStyle=paper
  g.font='bold 18px Arial'
  g.fillText('G O T H A M   C I T Y    •    P O L I C E   D E P A R T M E N T',326,22)
  g.fillText('SPECIAL OPERATIONS',318,135)
  g.fillText('911',54,135)
  g.fillText(unit,590,135)
  g.font='italic 1000 86px Arial'
  g.fillStyle=navy
  g.fillText('P O L I C E',337,82,398)
  g.font='bold 26px Arial'
  g.fillText(unit,585,80)
  g.beginPath()
  g.moveTo(55,50);g.lineTo(86,42);g.lineTo(117,50)
  g.bezierCurveTo(118,85,114,96,86,111)
  g.bezierCurveTo(58,96,54,85,55,50)
  g.fill()
  g.lineWidth=4
  g.strokeStyle=gold
  g.stroke()
  g.fillStyle=gold
  g.font='bold 17px Arial'
  g.fillText('GCPD',86,61)
  g.font='bold 33px Arial'
  g.fillText('★',86,87)
  g.fillStyle=paper
  g.font='bold 54px Arial'
  g.fillText('P O L I C E',837,73,306)
  g.restore()
}
