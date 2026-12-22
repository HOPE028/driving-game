import {stopArt,transitCells} from './gotham-bus-art.js'
import {decalCount,fleetMarks} from './gotham-liveries.js'
import {Batch,texture} from './scenery.js'
import {clamp,closestStreet,offset,vacant} from './gotham-network.js'
import {directionRows,directionSheet} from './gotham-directions.js'
import {rod} from './gotham-spans.js'
import {bridgeDesign} from './gotham-bridges.js'
import {nameplates,typeRows} from './gotham-lettering.js'
import {landmarks,lakes} from './gotham-geography.js'

const sides=[-1,1]
const steel=0x687584,dark=0x263542,white=0xf5f1dc

// Keep the cantilever inside the same surveyed envelope as the board.
// One tapered post, two box chords and a Warren web share the road steel.
// The spacing is in metres so long crossings get extra bays.
function truss(b,f,y,foot,tip){
  const metal=b.metal,alloy=0x98a7b2
  const at=(x,h,z)=>f.at(x,y+h,z)
  const box=(x,h,z,w,H,d,c)=>f.box(x,y+h,z,w,H,d,c,metal)
  const dir=Math.sign(tip-foot),reach=Math.abs(tip-foot)
  const bays=Math.ceil(reach/1.48)
  const side=(i,h,r)=>at(foot+r*Math.cos(i*Math.PI/4),h,.1+r*Math.sin(i*Math.PI/4))
  // Galvanised shaft with a cast shoe, service hatch and two beam clamps.
  for(let i=0;i<8;i++){
    metal.quad(side(i,.3,.274),side(i+1,.3,.274),side(i+1,7.96,.191),side(i,7.96,.191),
      alloy,undefined,.66+.31*Math.sin(i*Math.PI/4))
  }
  // Tie outboard shoes back into the parapet, 62 cm in from the post.
  box(foot-Math.sign(foot)*.29,.212,.1,foot?1.29:.65,.492,.664,steel)
  box(foot,.49,.1,.62,.09,.62,alloy)
  box(foot,1.93,-.171,.23,.64,.064,dark)
  box(foot,7.98,.1,.43,.1,.43,alloy)
  for(const h of [6.08,7.63]){
    box(foot,h,.1,.55,.48,.59,steel)
    box((foot+tip)/2,h,.123,reach,.215,.36,alloy)
    for(const z of [-.062,.308])f.wall(metal,(foot+tip)/2,y+h,z,reach,.113,undefined,steel)
  }
  const joint=i=>at(foot+(tip-foot)*i/bays,i%2?7.63:6.08,.132)
  for(let i=0;i<bays;i++)rod(metal,joint(i),joint(i+1),.145,alloy)
  rod(metal,at(foot,5.53,.12),at(foot+dir*1.74,6.09,.12),.19,steel)
  box(tip,6.86,.116,.155,1.61,.24,steel)
}

// The driver sees projecting lamp housings and a lit lower rim. On
// the reverse side each panel is channelled and clamped to both chords.
function panelHardware(b,f,x,y,width){
  const {metal,lights}=b,aluminium=0xaab6be
  const bar=(u,h,z,w,H,d,c)=>f.box(x+u,y+h,z,w,H,d,c,metal)
  for(let i=-3;i<=3;i++)
    f.wall(metal,x,y+6.86+i*.368,-.146,width,.056,undefined,steel)
  for(const h of [5.49,8.23])bar(0,h,-.269,width+.12,.068,.304,aluminium)
  for(const k of sides){
    bar(k*width*.5,6.86,-.266,.067,2.72,.318,aluminium)
    const u=k*width*.248
    bar(u,6.86,-.094,.163,2.76,.159,steel)
    for(const h of [6.08,7.63])bar(u,h,.324,.238,.32,.07,steel)
    bar(u,8.288,-.35,.129,.125,.666,aluminium)
    bar(u,8.265,-.659,1.39,.173,.267,dark)
    const point=(s,h,z)=>f.at(x+u+s*.614,y+h,z)
    lights.quad(point(-1,8.17,-.551),point(1,8.17,-.551),
      point(1,8.166,-.775),point(-1,8.166,-.775),0xfff6da,undefined,1.61)
  }
}

// Keep the post clear of every lane and leave room above the faces.
// A neighbouring ramp can be climbing through the height of the truss.
function mount(network,road,yaw,station,lo,hi,paired){
  const width=road.width,wide=road.kind==='highway'
  const first=clamp(station,lo,hi)
  for(let step=0;step<=Math.ceil(Math.max(first-lo,hi-first)/4);step++){
    for(const dir of sides){
      if(!step&&dir>0)continue
      const s=first+step*4*dir
      if(s<lo||s>hi)continue
      const p=road.sample(s)
      const posts=wide?[road.halfAt(s,yaw)+.62,0,-road.halfAt(s,-yaw)-.62]:[width+.62,-width-.62]
      for(const foot of posts){
        if(!foot&&(p.y<3.8||s<54||s>road.length-54))continue
        const q=offset(p,foot*yaw)
        if(!vacant(network,q.x,q.z,.8,p.y,p.y+7.4,road))continue
        const low=wide?(paired?.45:2.4):-3.2,high=wide?(paired?13.15:12.1):3.2
        let clear=true
        for(let u=Math.min(foot,low);u<=Math.max(foot,high)+.25;u+=.8){
          const pos=offset(p,u*yaw)
          if(!vacant(network,pos.x,pos.z,.65,p.y+5.4,p.y+8.4,road)){
            clear=false
            break
          }
        }
        if(clear)return {p,road,yaw,foot}
      }
    }
  }
}

// Faces are ordered driver's left to right. Each distance is measured
// from the actual gantry along this carriageway, including around bends.
export function countySignPlan(layout){
  const {network}=layout,signs=[]
  for(const road of network.highways)for(const yaw of sides){
    const exits=road.exits.filter(r=>r.from.heading===yaw)
    const along=s=>yaw>0?s:road.length-s
    exits.sort((a,b)=>yaw*(a.from.p.s-b.from.p.s))
    let last=0
    for(const [i,exit] of exits.entries()){
      const at=along(exit.from.p.s),next=exits[i+1]
      // Never announce the next fork as the current one while the
      // previous exit can still be taken.
      const before=Math.max(last+Math.min(44,(at-last)*.42),at-302)
      const after=at-24
      const a=along(before),b=along(after)
      const site=mount(network,road,yaw,along(at-185),Math.min(a,b),Math.max(a,b),true)
      last=at
      if(!site)continue
      const here=along(site.p.s)
      const face=r=>({name:r.destination,number:r.number,metres:Math.round(along(r.from.p.s)-here)})
      const right={...face(exit),type:'exit',lanes:exit.lanes}
      let left
      if(next)left={...face(next),type:'next'}
      else{
        const closed=!!(road.closed&(yaw>0?2:1))
        const end=road.sample(along(road.length))
        const name=closed?'Road closed':closestStreet(network.streets,end).road.name
        left={type:closed?'closed':'local',name,metres:Math.round(road.length-here)}
        if(exit.from.local)left.lanes=2
      }
      signs.push({...site,faces:[left,right]})
    }
  }
  function single(road,s,yaw,face,lo=s,hi=s){
    const site=mount(network,road,yaw,s,lo,hi,false)
    if(site)signs.push({...site,faces:[face]})
  }
  for(const road of network.highways)for(const [l,r] of road.narrows){
    for(const dir of sides){
      const at=(dir>0?l:r)-dir*415
      single(road,at,dir,{type:'drop',name:'Merge left',metres:250})
    }
  }
  for(const ramp of network.ramps){
    if(ramp.number)continue
    single(ramp,34,1,{name:ramp.destination,type:'entry'},22,Math.min(162,ramp.length-28))
  }
  for(const road of network.streets)if(road.beach){
    if(road.length>64)single(road,19,1,{name:road.name,type:'beach'})
    single(road,road.length-Math.min(12,road.length*.15),1,
      {name:road.length>64?'Deep water ahead':road.name,type:'sand'})
  }
  for(const {road,p,sign} of layout.pavement.barricades){
    single(road,p.s-sign*90,sign,{name:'Road closed',type:'closed',metres:90})
  }
  for(const road of network.highways)for(const [start,end] of road.bridges){
    if(end-start<850)continue
    const {name,style}=bridgeDesign(road,start)
    const crossing=road.key==='eastern'?'GOTHAM PARKWAY':style==='fan'?'GOTHAM COUNTY':null
    for(const dir of sides){
      const s=dir>0?start:end
      single(road,s,dir,{name,type:'bridge',crossing},s-84,s+84)
    }
  }
  return signs
}

const headers={
  drop:'LANE ENDS',local:'CITY STREETS',closed:'TURN AROUND',entry:'ENTRANCE',beach:'BEACH ACCESS',
  sand:'SHALLOWS',bridge:'GOTHAM RIVER'
}
const range=m=>m<1000?m+' m':(m/1000).toFixed(1)+' km'

function describe({name,type,number,metres,crossing}){
  const title=number?(type==='exit'?'EXIT ':'NEXT EXIT ')+number:(crossing??headers[type])
  const words=name.split(' ')
  let lines=[name]
  if(name.length>11&&words.length>1){
    // Keep a compass suffix with the road name on the second line.
    let best=Infinity
    for(let i=1;i<words.length;i++){
      const a=words.slice(0,i).join(' '),b=words.slice(i).join(' ')
      if(Math.max(a.length,b.length)>=best)continue
      best=Math.max(a.length,b.length)
      lines=[a,b]
    }
  }
  return {title,lines,distance:metres?range(metres):''}
}

function paintFace(c,face){
  const {type,metres,lanes}=face
  const {title,lines,distance}=describe(face)
  const exit=type==='exit',closed=type==='closed',danger=type==='sand'||type==='drop'
  const green=exit||type==='next'||type==='local'||type==='entry'
  c.fillStyle=closed?'#7d3025':danger?'#925011':green?'#075344':'#123562'
  c.fillRect(0,0,256,112)
  c.lineWidth=2.5
  c.strokeStyle='#e8f7ec'
  c.strokeRect(4,4,248,104)
  c.fillStyle=exit?'#ffd059':closed?'#ffdb9b':'#d7f8ee'
  c.fillRect(10,10,metres?148:236,26)
  c.font='bold 20px Arial'
  c.textAlign='center'
  c.fillStyle='#102c30'
  c.fillText(title,metres?84:128,30,140)
  c.fillStyle='white'
  if(metres)c.fillText(distance,203,30,82)
  const double=lanes===2
  const centre=double?(exit?96:160):exit?111:145
  c.font='bold '+(lines.length>1?29:35)+'px Arial'
  for(const [i,line] of lines.entries())c.fillText(line,centre,lines.length>1?66+30*i:84,double?171:194)
  c.translate(exit?225:double?40:31,72)
  if(closed||type==='sand'){
    c.font='bold 39px Arial'
    c.fillText(closed?'↶':'!',0,12,36)
    return
  }
  if(double){c.translate(-17,0);c.scale(.68,.72)}
  for(let i=0;i<(double?2:1);i++){
    c.save()
    if(i)c.translate(38,0)
    if(exit)c.rotate(Math.PI/4)
    if(type==='drop')c.rotate(-Math.PI/4)
    c.fillStyle=exit?'#ffd059':'white'
    c.beginPath()
    c.moveTo(0,-22)
    c.lineTo(16,-4)
    c.lineTo(5,-4)
    c.lineTo(5,21)
    c.lineTo(-5,21)
    c.lineTo(-5,-4)
    c.lineTo(-16,-4)
    c.closePath()
    c.fill()
    c.restore()
  }
}

// Pack both halves of a decision board and single entrance boards in
// one texture. No extra materials or per-frame text rendering.
export function countySigns(b,layout,max){
  const signs=countySignPlan(layout)
  const cols=16,w=max?256:160,h=w*7/16
  const inscriptionsCount=landmarks.length+lakes.length
  const labels=b.ultra?typeRows:Math.ceil(inscriptionsCount/(cols*1.5))
  // A bridge read in the other direction, and several ramps feeding
  // the same road, can use the same pixels. Include every field so
  // different distances, arrow counts or exit tabs never get merged.
  const panels=new Map()
  if(!b.ultra)for(const {faces} of signs)for(const face of faces){
    const key=JSON.stringify(face)
    if(!panels.has(key))panels.set(key,panels.size)
    face.panel=panels.get(key)
  }
  const fleet=b.ultra?directionRows*cols:panels.size
  const transit=fleet+(b.ultra?decalCount:0)
  const rows=Math.ceil((transit+transitCells)/cols)+labels+1
  const canvas=document.createElement('canvas')
  canvas.width=w*cols;canvas.height=h*rows
  const c=canvas.getContext('2d')
  b.boards=new Batch('Gotham · overhead signs',texture(c,4))
  const sheet=b.ultra?directionSheet(b,c,h,signs,describe):null
  // Use the existing amber exit tab again at the physical split.
  const tabs=new Map()
  b.exitMarker=(frame,y,number)=>{
    if(sheet)for(const side of sides){
      frame.box(side*.654,y+1.48,0,.078,.83,.086,steel,b.metal)
      frame.box(side*.654,y+1.147,0,.182,.083,.206,dark,b.metal)
    }else frame.box(0,y+1.43,0,.1,.71,.12,steel,b.metal)
    frame.box(0,y+1.95,0,2.06,.49,.14,dark,b.metal)
    if(sheet)sheet.tab(frame,y+1.95,number)
    else frame.wall(b.boards,0,y+1.95,-.08,1.98,.42,tabs.get(number),white,1.2)
  }
  let count=0
  for(const {p,road,yaw,foot,faces} of signs){
    const frame=b.frame(p.x,p.z,p.nx*yaw,p.nz*yaw)
    const pair=faces.length===2,mid=faces[0].lanes===2?8.5:road.kind==='highway'?6.82:0
    const size=pair?6.15:6.1
    const tip=mid+(foot>mid?-1:1)*(pair?6.29:size/2)
    if(b.ultra)truss(b,frame,p.y,foot,tip)
    else{
      frame.box(foot,p.y+3.53,0,.36,7.07,.37,steel,b.metal)
      frame.box((foot+tip)*.5,p.y+6.88,0,Math.abs(foot-tip),.39,.42,steel,b.metal)
    }
    for(const [i,face] of faces.entries()){
      const u=mid+(pair?(i-.5)*6.42:0)
      if(sheet){
        frame.wall(b.metal,u,p.y+6.86,-.16,size+.05,2.75,undefined,dark)
        sheet.panel(frame,u,p.y+6.86,size,face)
        panelHardware(b,frame,u,p.y,size)
        continue
      }
      frame.box(u,p.y+6.86,-.28,size+.09,2.78,.24,dark,b.metal)
      const x=face.panel%cols,y=Math.floor(face.panel/cols)
      if(face.panel===count){
        count++
        c.save()
        c.translate(x*w,y*h)
        c.scale(w/256,h/112)
        paintFace(c,face)
        if(face.type==='exit')tabs.set(face.number,
          [(x+11/256)/cols,1-(y+35/112)/rows,(x+157/256)/cols,1-(y+11/112)/rows])
        c.restore()
      }
      frame.wall(b.boards,u,p.y+6.86,-.41,size,2.69,
        [(x+.005)/cols,1-(y+.987)/rows,(x+.995)/cols,1-(y+.013)/rows],0xffffff,1.28)
      frame.box(u,p.y+8.25,-.453,size*.68,.065,.14,white,b.lights)
    }
  }
  if(b.ultra)nameplates(b,c,canvas.height-(labels+1)*h,h)
  else{
    // Fit entrance inscriptions above the street letters of the same sheet.
    // Only the nearby detail mesh references these texels.
    const height=h/3,base=labels+1,inscriptions=new Map()
    c.fillStyle='#122030'
    c.fillRect(0,canvas.height-base*h,canvas.width,labels*h)
    c.textBaseline='middle'
    c.textAlign='center'
    c.font='bold '+height*.76+'px Georgia,serif'
    c.fillStyle='#ffdda4'
    for(const [i,site] of [...landmarks,...lakes].entries()){
      const x=i%(cols/2)*2,y=Math.floor(2*i/cols)
      c.fillText(site.name.toUpperCase(),(x+1)*w,canvas.height-base*h+(y+.55)*height,w*1.84)
      inscriptions.set(site,[(x+.008)/cols,(base-(y+.97)/3)/rows,(x+1.992)/cols,(base-(y+.03)/3)/rows])
    }
    b.caption=(f,site,y,d,width)=>f.wall(b.boards,0,y,d,width,width/12,
      inscriptions.get(site),0xffffff,1.43)
  }
  if(b.ultra){
    b.fleetMarks=fleetMarks(c,fleet,cols,rows,w,h)
    avenueLetters(b,c,rows)
    b.stopName=b.harborName
  }else streetLetters(b,c,rows)
  b.stopArt=stopArt(c,layout.network,transit,cols,rows,w,h)
  b.boards.mat.map.needsUpdate=true
}

// Reserve one strip on the existing sign sheet for all the lettering
// in the county. Only approaches in the close detail pass need names.
function streetLetters(b,c,rows){
  const alphabet=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.'
  const cell=c.canvas.width/48,h=c.canvas.height/rows
  c.fillStyle='#0e533e'
  c.fillRect(0,c.canvas.height-h,c.canvas.width,h)
  c.font='bold '+h*.64+'px Arial'
  c.fillStyle='#fbfff7'
  c.textAlign='center'
  c.textBaseline='middle'
  const letters=new Map()
  for(let i=0;i<alphabet.length;i++){
    c.fillText(alphabet[i],(i+.5)*cell,c.canvas.height-h*.47,cell*.86)
    letters.set(alphabet[i],[(i+.026)/48,.052/rows,(i+.974)/48,.948/rows])
  }
  b.stopName=(f,u,y,v,w,h,name,gain)=>{
    const step=w/name.length
    for(const [i,ch] of [...name.toUpperCase()].entries()){
      f.wall(b.boards,u-w/2+step*(i+.5),y,v,step,h,letters.get(ch)??letters.get('-'),white,gain)
    }
  }
  b.streetName=(f,d,mid,street)=>{
    const name=street.toUpperCase(),width=Math.min(3.12,name.length*.224+.35)
    const step=width/(name.length+1)
    f.box(mid,6.04,d,width+.12,.79,.14,0x194034,b.hardware)
    f.wall(b.hardware,mid,6.04,d-.082,width+.065,.694,undefined,0xc3d9c7)
    // One continuous row of adjacent glyphs, with a half space at each end.
    for(const side of sides)f.wall(b.boards,mid+side*(width/2-step/4),6.04,d-.116,
      step/2,.62,letters.get(' '),0xffffff,1.18)
    for(let i=0;i<name.length;i++){
      f.wall(b.boards,mid+step*(i-(name.length-1)/2),6.04,d-.116,step,.62,
        letters.get(name[i])??letters.get('-'),0xffffff,1.18)
    }
    for(const dx of [-.28,.28])f.box(mid+width*dx,6.48,d,.065,.27,.095,steel,b.hardware)
  }
}

// Share one measured alphabet across both sides of every mast. A full
// image per street would require hundreds of panels. Keep the same
// single strip on the existing sheet as the basic capital letters.
function avenueLetters(b,c,rows){
  const alphabet=' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-.'
  const cell=c.canvas.width/alphabet.length,h=c.canvas.height/rows
  const floor=c.canvas.height-h
  c.fillStyle='#07533f'
  c.fillRect(0,floor,c.canvas.width,h)
  c.font='bold '+h*.62+'px "Helvetica Neue",Arial,sans-serif'
  c.textAlign='center'
  c.textBaseline='alphabetic'
  c.fillStyle='#f5fff6'
  const letters=new Map()
  for(let i=0;i<alphabet.length;i++){
    const ch=alphabet[i],mid=(i+.5)*cell
    const size=c.measureText(ch)?.width??h*.35
    const step=Math.min(cell*.975,size+h*.044)
    c.fillText(ch,mid,floor+.707*h,step-h*.038)
    letters.set(ch,{step,uv:[(mid-step/2)/c.canvas.width,.053/rows,(mid+step/2)/c.canvas.width,.947/rows]})
  }
  // Compact berth plates and ship nameboards reuse the measured
  // letters, including their bearings, on the same sign texture.
  b.harborName=(f,u,y,v,w,h,text,gain=1.21)=>{
    const glyphs=[...' '+text+' '].map(ch=>letters.get(ch)??letters.get('-'))
    const scale=w/glyphs.reduce((n,g)=>n+g.step,0)
    let t=u-w/2
    for(const g of glyphs){
      const advance=g.step*scale
      f.wall(b.boards,t+advance/2,y,v,advance,h,g.uv,white,gain)
      t+=advance
    }
  }
  const plans=new Map()
  b.streetName=(f,d,mid,street)=>{
    if(!plans.has(street)){
      const glyphs=[...street].map(ch=>letters.get(ch)??letters.get('-'))
      const length=glyphs.reduce((sum,g)=>sum+g.step,0)
      const w=Math.min(2.82,length*.0058)
      plans.set(street,{glyphs,w,scale:w/length})
    }
    const {glyphs,w,scale}=plans.get(street)
    const plate=w+.29,y=6.037
    f.box(mid,y,d,plate+.096,.751,.148,0x274340,b.hardware)
    // Build the reverse face in its reader's local coordinates. Reversing
    // the sequence alone mirrors every character.
    for(const sign of sides){
      const [x,,z]=f.at(mid,0,d)
      const [X,,Z]=f.at(mid+sign,0,d)
      const face=b.frame(x,z,X-x,Z-z)
      face.wall(b.hardware,0,y,-.104,plate+.049,.718,undefined,0xe3e8cc)
      const gain=sign>0?1.36:.89
      for(const side of sides){
        face.wall(b.boards,side*(w+.145)/2,y,-.134,.145,.662,letters.get(' ').uv,white,gain)
        face.wall(b.hardware,side*(w+.141)/2,y,-.157,.035,.035,undefined,steel)
      }
      let t=-w/2
      for(const g of glyphs){
        const advance=g.step*scale
        face.wall(b.boards,t+advance/2,y,-.134,advance,.662,g.uv,white,gain)
        t+=advance
      }
    }
    for(const side of sides){
      const u=mid+plate*.297*side
      f.box(u,6.476,d,.079,.29,.127,steel,b.hardware)
      f.box(u,6.59,d,.128,.198,.192,0x929999,b.hardware)
      f.box(u,6.59,d-.105,.051,.06,.028,dark,b.hardware)
    }
  }
}
