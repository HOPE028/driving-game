import {CanvasTexture,SRGBColorSpace} from 'three'
import {tourCourse,driftCourse,formatLength,trackInfo,mapStart,navigationPath} from './tracks.js'

// Both Corsa layouts sweep through 10,000 rpm. The SVJ has a notched
// segmented ribbon and ALA diagram, the LPI a continuous scale and boost bar.
const width=520,height=200,white='#f4f7ff',red='#ff3046',amber='#ff7136'
const sweep=Math.PI*.75,start=-(Math.PI+sweep)/2

function surface(w=width,h=height){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
  return ctx
}

function label(ctx,text,x,y,size,color=white,italic=true){
  ctx.font=(italic?'italic ':'')+'bold '+size+'px Arial'
  ctx.fillStyle=color;ctx.fillText(text,x,y)
}

function arc(ctx,x,y,r,a,b,color,weight){
  ctx.strokeStyle=color;ctx.lineWidth=weight
  ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.stroke()
}

// Bake the scales, grid and silhouettes once. The live texture only needs
// to composite this plate, the needle, readings and small telemetry meters.
function plate(hybrid){
  const ctx=surface()
  const glow=ctx.createRadialGradient(260,149,0,260,149,175)
  glow.addColorStop(0,hybrid?'#fff6ff':'#353e46')
  glow.addColorStop(.25,hybrid?'#211c27':'#111820')
  glow.addColorStop(1,'#06080d')
  ctx.fillStyle=glow;ctx.fillRect(0,0,width,height)
  ctx.strokeStyle=hybrid?'#3c3446':'#374049'
  ctx.beginPath()
  if(hybrid){
    for(let i=-4;i<=4;i++){
      ctx.moveTo(260,149);ctx.lineTo(260+43*i,0)
    }
  }else{
    for(let y=95;y<200;y+=27){
      for(let x=(y-95)%54?0:48;x<580;x+=96){
        ctx.moveTo(x-32,y);ctx.lineTo(x-16,y-13.5)
        ctx.lineTo(x+16,y-13.5);ctx.lineTo(x+32,y);ctx.lineTo(x+16,y+13.5)
      }
    }
  }
  ctx.stroke()
  // Keep the speed and rev readouts above the steering wheel hub.
  ctx.strokeStyle=hybrid?'#fff3ef':'#939fac';ctx.lineWidth=1.6
  ctx.stroke(new Path2D('M79 157H201L236 186H284L319 157H441'))
  label(ctx,'CORSA',hybrid?260:203,hybrid?172:92,14,hybrid?amber:red,false)
  label(ctx,'km/h',hybrid?386:336,hybrid?144:170,14)
  label(ctx,'RPM',hybrid?134:184,hybrid?144:170,14)
  if(hybrid)label(ctx,'×1000',204,92,13,'#c6cdd7')
  ctx.save()
  ctx.translate(260,0);ctx.scale(.82,1);ctx.translate(-260,0)
  ctx.fillStyle=hybrid?'#090911':'#cdd5e0'
  ctx.fill(new Path2D('M222 150L230 146L243 143L253 138H266L282 141H296L294 149L289 151Q285 140 279 151H245Q240 140 235 151Z'))
  if(!hybrid){
    ctx.fillRect(281,135,16,3);ctx.fillRect(287,137,3,6)
    for(const x of [240,284])arc(ctx,x,149,4,0,Math.PI*2,'#757d89',2)
  }
  ctx.restore()
  if(hybrid){
    label(ctx,'48V',114,173,17,'#ffb38c')
    label(ctx,'HYBRID',162,173,13)
    label(ctx,'E-BOOST',394,171,12,'#ffb38c')
  }else{
    label(ctx,'ALA',260,128,11)
  }
  ctx.translate(260,190)
  if(hybrid){
    for(let i=0;i<=100;i++){
      const a=start+sweep*i/100
      const major=i%5===0
      arc(ctx,0,0,major?177:180,a-.006,a+.006,i>85?amber:white,major?12:6)
    }
    arc(ctx,0,0,149,start,start+sweep,white,2)
  }else{
    arc(ctx,0,0,183,start,start+sweep,'#ffdb48',3)
    for(let i=0;i<20;i++){
      const a=start+sweep*i/20
      arc(ctx,0,0,169,a+.009,a+sweep/20-.009,i<14?'#495461':'#bc102c',18)
    }
  }
  for(let i=0;i<=10;i++){
    const a=start+sweep*i/10,r=hybrid?159:143
    if(!hybrid){
      ctx.save();ctx.rotate(a)
      ctx.strokeStyle=i<7?'#ffdb48':red;ctx.lineWidth=2
      ctx.stroke(new Path2D('M153 -18L154 -12L158 -8V8L154 12L153 18'))
      ctx.restore()
    }
    const color=hybrid?(i<9?white:amber):(i<7?white:red)
    label(ctx,i,r*Math.cos(a),r*Math.sin(a),18,color,!hybrid)
  }
  return ctx.canvas
}

export function clusterTexture(spec){
  const hybrid=spec.id==='countach',accent=hybrid?amber:red
  const ctx=surface(),base=plate(hybrid)
  const map=new CanvasTexture(ctx.canvas)
  map.colorSpace=SRGBColorSpace
  let next=0,gear
  function update(car){
    const now=performance.now()
    if(now<next&&gear===car.gear)return
    gear=car.gear;next=now+33
    ctx.drawImage(base,0,0)
    const end=start+sweep*car.rpm/10000
    const warning=car.rpm>spec.redline*.95
    if(hybrid)arc(ctx,260,190,172,start,end,warning?red:white,6)
    else for(let i=0;i<20;i++){
      const a=start+sweep*i/20
      if(a+.009>=end)break
      arc(ctx,260,190,169,a+.009,Math.min(end,a+sweep/20-.009),warning?red:white,17)
    }
    arc(ctx,260,190,173,end-.016,end+.016,warning?white:accent,26)
    ctx.font='italic bold 72px Arial'
    ctx.strokeStyle=accent;ctx.lineWidth=6
    const digit=gear<0?'R':gear>0?gear:'N'
    ctx.strokeText(digit,260,92)
    ctx.fillStyle=warning?accent:'#150e13';ctx.fillText(digit,260,92)
    label(ctx,car.manual?'M':'A',311,92,23,accent)
    label(ctx,Math.round(car.speed*3.6),334,136,41)
    label(ctx,Math.round(car.rpm/10)*10,186,136,28)
    if(hybrid){
      const boost=Math.round(16*(car.motorForce??0)*car.speed/(1000*spec.motor.powerKw))
      for(let i=0;i<16;i++){
        ctx.fillStyle=i<boost?amber:'#5b5260'
        ctx.fillRect(314+3*i,166,2,10)
      }
    }else{
      const open=Math.round((car.aeroOpen??0)*6)
      for(const x of [222,293]){
        for(let i=0;i<6;i++){
          ctx.fillStyle=i<open?'#72edff':'#556373'
          ctx.fillRect(x,146-i*4,5,2.5)
        }
      }
    }
    // Use simulated pedal inputs in place of unmodelled fluid levels.
    for(const side of [-1,1]){
      const left=side<0,x=260+side*202
      const active=left?car.absActive:car.tcActive
      const level=Math.round(((left?car.brake:car.throttle)??0)*(hybrid?24:10))
      const color=active?'#ffbe22':left?red:white
      const caption=active?(left?'ABS':'TC'):(left?'BRK':'GAS')
      label(ctx,caption,x,hybrid?114:88,14,active?color:white)
      if(hybrid){
        for(let i=0;i<24;i++){
          const a=2.2+i*.21
          arc(ctx,x,114,29,a,a+.16,i<level?color:'#545b69',7)
        }
      }else{
        for(let i=0;i<10;i++){
          ctx.fillStyle=i<level?color:'#545b69'
          ctx.fillRect(x+side*i*1.6-10,151-i*6,20,4)
        }
      }
    }
    map.needsUpdate=true
  }
  return {map,update}
}

// Match the HUD map's axes (-Z right, +X down). Bake the selected circuit
// into a bitmap so the car never keeps the previous scenery alive.
export function navigationTexture(spec){
  const portrait=spec.id==='countach'
  const w=portrait?260:320,h=portrait?342:104
  const ctx=surface(w,h),base=surface(w,h)
  const map=new CanvasTexture(ctx.canvas)
  map.colorSpace=SRGBColorSpace
  const arrow=new Path2D('M14 0L-10 -10L-5 0L-10 10Z')
  let id,next=0,scale,ox,oy
  function route(track){
    id=track.id
    const info=track.roads?tourCourse(id):id===driftCourse.id?driftCourse:trackInfo(id)
    const points=track.routes?[...track.nodes,...track.routes.flat()]:track.centerline
    const xs=points.map(p=>-p.z),ys=points.map(p=>p.x)
    // Leave room for the full width of the drift pad and its driver marker.
    const pad=id===driftCourse.id?track.centerline[0].halfWidth:0
    const left=Math.min(...xs),top=Math.min(...ys)-pad
    const dx=Math.max(...xs)-left,dy=Math.max(...ys)-top
    scale=Math.min((portrait?212:128)/dx,(portrait?170:70)/dy)
    ox=(portrait?130:85)-dx*scale/2-left*scale
    oy=(portrait?112:52)-dy*scale/2-top*scale
    const path=navigationPath(track,p=>[ox-p.z*scale,oy+p.x*scale])

    base.fillStyle='#06111d';base.fillRect(0,0,w,h)
    base.fillStyle='#142a3d'
    for(let x=0;x<w;x+=22)base.fillRect(x,0,1,h)
    for(let y=0;y<h;y+=22)base.fillRect(0,y,w,1)
    base.strokeStyle='#125370';base.lineWidth=track.roads?4:portrait?13:8;base.stroke(path)
    base.strokeStyle='#92e8ff';base.lineWidth=track.roads?1.6:portrait?6:4;base.stroke(path)
    if(pad){
      base.beginPath();base.arc(ox,oy,pad*scale,0,Math.PI*2)
      base.fillStyle='#125370';base.fill();base.lineWidth=2;base.stroke()
    }else{
      const line=new Path2D()
      for(const [x,y] of mapStart(track,(portrait?14:8)/scale))line.lineTo(ox+x*scale,oy+y*scale)
      base.strokeStyle='#091220';base.lineWidth=portrait?8:6;base.stroke(line)
      base.strokeStyle='#ffca57';base.lineWidth=portrait?4:3;base.stroke(line)
    }
    base.fillStyle='#060b13'
    if(portrait)base.fillRect(0,220,w,h-220)
    else base.fillRect(170,0,w-170,h)
    const x=portrait?130:242
    label(base,info.short.toUpperCase(),x,portrait?256:39,portrait?26:21)
    label(base,track.roads?info.layout:formatLength(track.length),x,portrait?294:70,portrait?21:17,'#8cc4dc',false)
  }
  function update(car,track){
    if(!track)return
    const now=performance.now()
    if(id!==track.id)route(track)
    else if(now<next)return
    next=now+165
    ctx.drawImage(base.canvas,0,0)
    if(track.tour?.guide){
      ctx.save()
      ctx.translate(ox,oy)
      ctx.rotate(Math.PI/2)
      ctx.scale(scale,scale)
      track.tour.guide.draw(ctx,2.5/scale)
      ctx.restore()
    }
    ctx.save()
    ctx.translate(ox-car.z*scale,oy+car.x*scale)
    ctx.rotate(-car.yaw)
    if(portrait)ctx.scale(1.35,1.35)
    ctx.strokeStyle='#071222';ctx.lineWidth=6;ctx.stroke(arrow)
    ctx.strokeStyle=white;ctx.lineWidth=2;ctx.stroke(arrow)
    ctx.fillStyle='#ff8421';ctx.fill(arrow)
    ctx.restore()
    map.needsUpdate=true
  }
  return {map,update}
}
