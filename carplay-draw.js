// Drawings shared by the dash screen and the pop-up.
import {apps} from './carplay.js'
import {countyMini} from './gotham-atlas.js'
import {driftCourse,tourCourse,trackInfo,navigationPath} from './tracks.js'

export const palette={ground:'#141d31',raised:'#22304c',dock:'#0c1322',text:'#f4f7fd',muted:'#a3b3cf',play:'#35cf68',needle:'#ff5a3c',cold:'#59b6ff',good:'#43d67a',hot:'#ff9a3d',alert:'#ff4d4d'}
const font='system-ui, -apple-system, "Segoe UI", Arial, sans-serif'
const turn=2*Math.PI

export function glyph(c,path,cx,cy,size,color){
  c.save()
  c.translate(cx-size/2,cy-size/2)
  c.scale(size/24,size/24)
  c.fillStyle=color
  c.fill(new Path2D(path),'evenodd')
  c.restore()
}
export function rounded(c,x,y,w,h,r,fill){
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  c.fillStyle=fill
  c.fill()
}
function blend(c,x,y,w,h,[a,b]){
  const fill=c.createLinearGradient(x,y,x+w,y+h)
  fill.addColorStop(0,a)
  fill.addColorStop(1,b)
  return fill
}
export function text(c,value,x,y,size,color=palette.text,weight=600,align='center',max){
  c.font=weight+' '+size+'px '+font
  c.textAlign=align
  c.textBaseline='middle'
  c.fillStyle=color
  value=String(value)
  if(max&&c.measureText(value).width>max){
    while(value.length>2&&c.measureText(value+'…').width>max)value=value.slice(0,-1).trimEnd()
    value+='…'
  }
  c.fillText(value,x,y)
}
export function appIcon(c,app,cx,cy,size){
  rounded(c,cx-size/2,cy-size/2,size,size,size*.24,blend(c,cx-size/2,cy-size/2,size,size,app.colors))
  glyph(c,app.icon,cx,cy,size*.66,'#fff')
}
export function drawCover(c,song,x,y,size){
  c.save()
  c.beginPath();c.roundRect(x,y,size,size,size*.07);c.clip()
  c.fillStyle=blend(c,x,y,size,size,song.colors)
  c.fillRect(x,y,size,size)
  c.translate(x,y);c.scale(size/100,size/100)
  for(const [path,color] of song.art){c.fillStyle=color;c.fill(new Path2D(path),'evenodd')}
  c.restore()
}

export const gearLabel=car=>car.gear<0?'R':String(car.gear)
// The physics model grips best from 65 to 95 degrees.
export const tireColor=temp=>temp<65?palette.cold:temp<=95?palette.good:temp<=120?palette.hot:palette.alert
export const tireState=temp=>temp<65?'Cold':temp<=95?'Good grip':temp<=120?'Hot':'Overheating'

export const courseName=track=>tourCourse(track?.id)?.short??(track?.id===driftCourse.id?driftCourse.short:trackInfo(track?.id)?.short??'Circuit')

// Heading-up course map over a 50 m grid, so the ground visibly moves.
const routes=new WeakMap()
export function drawMap(c,{x,y,w,h},car,track,{label=true,low=.64}={}){
  c.save()
  c.beginPath();c.rect(x,y,w,h);c.clip()
  c.fillStyle='#1a2740'
  c.fillRect(x,y,w,h)
  if(car&&track?.centerline?.length){
    let route=routes.get(track)
    if(!route){
      route=track.county?countyMini(track):navigationPath(track)
      routes.set(track,route)
    }
    const pad=track.id===driftCourse.id?track.centerline[0]:null
    const cx=x+w/2,cy=y+h*low,zoom=Math.min(w,h)/300
    c.save()
    c.translate(cx,cy)
    c.scale(zoom,zoom)
    c.rotate(car.yaw)
    c.translate(-car.x,-car.z)
    const reach=Math.hypot(w,h)/zoom,step=50
    c.beginPath()
    for(let gx=Math.ceil((car.x-reach)/step)*step;gx<car.x+reach;gx+=step){c.moveTo(gx,car.z-reach);c.lineTo(gx,car.z+reach)}
    for(let gz=Math.ceil((car.z-reach)/step)*step;gz<car.z+reach;gz+=step){c.moveTo(car.x-reach,gz);c.lineTo(car.x+reach,gz)}
    c.strokeStyle='#26375a';c.lineWidth=2;c.stroke()
    c.lineJoin='round'
    if(pad){
      c.beginPath();c.arc(pad.x,pad.z,pad.halfWidth,0,turn)
      c.fillStyle='#52678f';c.fill();c.strokeStyle='#e6eefc';c.lineWidth=4;c.stroke()
    }else if(track.county){
      route(c,car)
      track.tour?.guide?.draw(c)
    }else if(track.roads){
      c.lineCap='square'
      c.strokeStyle='#99b2d6';c.lineWidth=21;c.stroke(route)
      c.strokeStyle='#496d9e';c.lineWidth=16;c.stroke(route)
      track.tour?.guide?.draw(c)
    }else{
      c.strokeStyle='#0c1424';c.lineWidth=30;c.stroke(route)
      c.strokeStyle='#e6eefc';c.lineWidth=21;c.stroke(route)
      c.strokeStyle='#3d8bff';c.lineWidth=14;c.stroke(route)
      const [p,q]=track.centerline,run=Math.hypot(q.x-p.x,q.z-p.z)||1
      const nx=-(q.z-p.z)/run*17,nz=(q.x-p.x)/run*17
      c.beginPath();c.moveTo(p.x-nx,p.z-nz);c.lineTo(p.x+nx,p.z+nz)
      c.strokeStyle=palette.needle;c.lineWidth=7;c.stroke()
    }
    c.restore()
    const puck=Math.max(13,Math.min(w,h)*.075)
    c.beginPath();c.arc(cx,cy,puck,0,turn);c.fillStyle='#fff';c.fill()
    glyph(c,apps.find(app=>app.id==='maps').icon,cx,cy-puck*.08,puck*1.4,palette.needle)
    if(label){
      const size=Math.max(22,h*.1)
      c.font='700 '+size+'px '+font
      const name=courseName(track),tw=c.measureText(name).width
      rounded(c,x+w*.04,y+h*.05,tw+size*1.2,size*1.7,size*.45,'#0c1322e6')
      text(c,name,x+w*.04+size*.6,y+h*.05+size*.88,size,palette.text,700,'left')
    }
  }
  c.restore()
}

// Gauges sweep three quarters of a circle, opening at the bottom.
const from=.75*Math.PI,sweep=1.5*Math.PI
const part=x=>from+sweep*Math.max(0,Math.min(1,x))
function arc(c,x,y,r,a,b,width,color){
  c.beginPath();c.arc(x,y,r,part(a),part(b))
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
// A small dial with colored zones, each [end, color] from 0 to 1.
export function drawDial(c,x,y,r,{value,label,name,zones,color}){
  c.save()
  c.lineCap='butt'
  let start=0
  for(const [end,zone] of zones){
    arc(c,x,y,r*.93,start,end-.012,r*.1,zone)
    start=end
  }
  arc(c,x,y,r*.74,0,1,r*.2,'#2a3958')
  c.lineCap='round'
  if(value>.005)arc(c,x,y,r*.74,.02,Math.max(.03,Math.min(.98,value)),r*.14,color)
  text(c,label,x,y+r*.02,r*.46,palette.text,700)
  text(c,name,x,y+r*.8,r*.34,palette.muted,600)
  c.restore()
}
const tireZones=[[45/140,palette.cold],[75/140,palette.good],[100/140,palette.hot],[1,palette.alert]]
export const tireDial=(c,x,y,r,name,temp)=>drawDial(c,x,y,r,{
  value:(temp-20)/140,label:Math.round(temp)+'°',name,zones:tireZones,color:tireColor(temp)})
export function damageDial(c,x,y,r,damage=0){
  drawDial(c,x,y,r,{value:damage,label:Math.round(damage*100)+'%',name:'Damage',
    zones:[[.3,palette.good],[.6,palette.hot],[1,palette.alert]],
    color:damage<.3?palette.good:damage<.6?palette.hot:palette.alert})
}

// Rev counter with this car's own redline. The gear sits in the middle.
export function drawTach(c,x,y,r,car){
  const {redline}=car.spec,max=Math.ceil(redline/1000+.3)*1000,major=max/1000
  c.save()
  const face=c.createRadialGradient(x,y,r*.1,x,y,r)
  face.addColorStop(0,'#24324f');face.addColorStop(.8,'#111a2d');face.addColorStop(1,'#0b1220')
  c.beginPath();c.arc(x,y,r,0,turn);c.fillStyle=face;c.fill()
  c.lineWidth=r*.025;c.strokeStyle='#3b4d74';c.stroke()
  c.lineCap='butt'
  arc(c,x,y,r*.9,redline*.89/max,1,r*.07,palette.alert)
  for(let i=0;i<=major*2;i++){
    const a=part(i/major/2),whole=i%2===0,inner=r*(whole?.8:.86)
    c.beginPath();c.moveTo(x+Math.cos(a)*inner,y+Math.sin(a)*inner);c.lineTo(x+Math.cos(a)*r*.935,y+Math.sin(a)*r*.935)
    c.strokeStyle=palette.text;c.lineWidth=r*(whole?.028:.014);c.stroke()
    if(whole&&i/2%(major>10?2:1)===0)text(c,i/2,x+Math.cos(a)*r*.66,y+Math.sin(a)*r*.66,r*.15,i*500>=redline*.89?'#ff8a80':palette.text,600)
  }
  const a=part(car.rpm/max)
  c.beginPath()
  c.moveTo(x+Math.cos(a-1.57)*r*.05,y+Math.sin(a-1.57)*r*.05)
  c.lineTo(x+Math.cos(a)*r*.89,y+Math.sin(a)*r*.89)
  c.lineTo(x+Math.cos(a+1.57)*r*.05,y+Math.sin(a+1.57)*r*.05)
  c.fillStyle=palette.needle;c.fill()
  c.beginPath();c.arc(x,y,r*.35,0,turn);c.fillStyle='#0b1220';c.fill()
  c.lineWidth=r*.02;c.strokeStyle='#3b4d74';c.stroke()
  text(c,gearLabel(car),x,y+r*.02,r*.46,car.rpm>redline*.89?'#ff8a80':palette.text,700)
  text(c,Math.round(Math.abs(car.speed)*3.6),x,y+r*.59,r*.23,palette.text,700)
  text(c,'km/h',x,y+r*.78,r*.12,palette.muted,600)
  c.restore()
}

// The car from above, nose up, in its own paint. The tires take on their
// temperature, the front pair steers and the brake lights work.
const coupe={
  body:'M0-50C11-50 17-47 18.5-39C20-31 19.5-26 19-18C18.6-10 18.6 0 19 10C19.5 17 20.5 24 20 34C19.7 42 18 48 14 49Q0 51-14 49C-18 48-19.7 42-20 34C-20.5 24-19.5 17-19 10C-18.6 0-18.6-10-19-18C-19.5-26-20-31-18.5-39C-17-47-11-50 0-50z',
  glass:'M-15-13Q0-21 15-13L12.5-1Q0-6-12.5-1zM-12 19Q0 22 12 19L14 31Q0 35-14 31zM-16.5-9L-13.8 1V17L-16.5 23zM16.5-9L13.8 1V17L16.5 23z',
  creases:'M-9-46L-11.5-19M9-46L11.5-19M-13 40Q0 43 13 40'
}
const truck={
  body:'M0-50C12-50 17-49 18-43L19.5-30V44Q19.5 49.5 15 49.5H-15Q-19.5 49.5-19.5 44V-30L-18-43C-17-49-12-50 0-50z',
  glass:'M-15.5-18Q0-23 15.5-18L13.5-8Q0-11-13.5-8zM-13 12H13V15.5H-13zM-17-13L-14.5-6V9L-17 12zM17-13L14.5-6V9L17 12z',
  creases:'M-8-47L-10-22M8-47L10-22',
  bed:'M-15.5 19H15.5V46H-15.5z'
}
// An open-wheel car: wings, narrow nose, sidepods and halo.
const openWheel={
  body:'M-2-48H2L3.5-30L5.5-18L6-8C10-6 13-2 13 4L12 18L6 32L5 46H-5L-6 32L-12 18L-13 4C-13-2-10-6-6-8L-5.5-18L-3.5-30z',
  wings:'M-18-50Q0-53 18-50V-45.5Q0-48-18-45.5zM-13.5 43H13.5V50H-13.5z',
  glass:'M-3.6-9Q0-12 3.6-9L4 2Q0 5-4 2z',
  creases:'M-8 4L-5 30M8 4L5 30M0 8V42'
}
export function drawCar(c,cx,cy,height,car,paint='#d7dbe2'){
  const {spec}=car,shape=spec.openWheel?openWheel:spec.id==='raptor'?truck:coupe
  const unit=100/spec.length,wide=spec.width*unit/40
  c.save()
  c.translate(cx,cy)
  c.scale(height/104,height/104)
  if(shape.wings){c.fillStyle='#3a4560';c.fill(new Path2D(shape.wings))}
  for(const [end,temp] of [[-1,car.frontTemp],[1,car.rearTemp]])for(const side of [-1,1]){
    c.save()
    c.translate(side*(shape.wings?spec.trackWidth*unit/2:18.6*wide),end*spec.wheelbase*unit/2-1)
    if(end<0)c.rotate((car.steering||0)*-1)
    c.shadowColor=tireColor(temp);c.shadowBlur=height*.05
    rounded(c,-3.6,-8,7.2,16,2.4,tireColor(temp))
    c.restore()
  }
  c.scale(wide,1)
  const body=new Path2D(shape.body)
  c.fillStyle=paint;c.fill(body)
  const shade=c.createLinearGradient(-20,0,20,0)
  for(const [at,color] of [[0,'#0007'],[.22,'#0000'],[.42,'#fff3'],[.62,'#0000'],[1,'#0008']])shade.addColorStop(at,color)
  c.fillStyle=shade;c.fill(body)
  c.strokeStyle='#ffffff66';c.lineWidth=.6;c.stroke(body)
  c.strokeStyle='#0005';c.lineWidth=.7;c.stroke(new Path2D(shape.creases))
  if(shape.bed){c.fillStyle='#10151f';c.fill(new Path2D(shape.bed))}
  c.fillStyle='#0d1420';c.fill(new Path2D(shape.glass))
  if(car.brake>.05){c.shadowColor='#ff2b2b';c.shadowBlur=height*.06}
  const tail=car.brake>.05?'#ff3b3b':'#8f1d1d'
  if(shape.wings){
    c.fillStyle=tail;c.fillRect(-1.6,47,3.2,3)
    c.shadowBlur=0
    c.strokeStyle='#0d1420';c.lineWidth=1.3;c.stroke(new Path2D('M0-13V-8M-5 3Q-6-8 0-8Q6-8 5 3'))
  }else{
    c.fillStyle=tail;c.fill(new Path2D('M-17 45.5H-8V48H-15.5zM17 45.5H8V48H15.5z'))
    c.shadowBlur=0
    c.fillStyle='#fffbe6';c.fill(new Path2D('M-16-43L-9-47.5L-10-44L-16-39zM16-43L9-47.5L10-44L16-39z'))
  }
  c.restore()
}

// Both axles at a glance, with the car between them when it fits.
export function drawTires(c,{x,y,w,h},car,paint){
  if(w<h){
    const r=Math.min(w*.36,h*.22)
    tireDial(c,x+w/2,y+h*.27,r,'Front',car.frontTemp)
    tireDial(c,x+w/2,y+h*.75,r,'Rear',car.rearTemp)
    return
  }
  const r=Math.min(h*.4,w*.16)
  tireDial(c,x+w*.19,y+h*.5,r,'Front',car.frontTemp)
  drawCar(c,x+w/2,y+h/2,Math.min(h*.9,w*.58),car,paint)
  tireDial(c,x+w*.81,y+h*.5,r,'Rear',car.rearTemp)
}

// Rev counter, car and dials, arranged to suit the space.
export function drawCarPage(c,{x,y,w,h},car,paint){
  if(w<h){
    const r=Math.min(w*.4,h*.27)
    drawTach(c,x+w/2,y+r*1.12,r,car)
    const rest=h-r*2.3,mid=y+h-rest/2
    drawCar(c,x+w*.5,mid,rest*.9,car,paint)
    const d=Math.min(w*.16,rest*.3)
    tireDial(c,x+w*.18,mid,d,'Front',car.frontTemp)
    tireDial(c,x+w*.82,mid,d,'Rear',car.rearTemp)
    return
  }
  if(w/h>1.85){
    const r=h*.46,d=Math.min(h*.36,(w-2.3*r)/4.6)
    drawTach(c,x+r*1.12,y+h/2,r,car)
    const rest=x+r*2.25,room=w-r*2.25
    tireDial(c,rest+room*.27,y+h/2,d,'Front',car.frontTemp)
    tireDial(c,rest+room*.75,y+h/2,d,'Rear',car.rearTemp)
    return
  }
  const r=Math.min(h*.46,w*.255),d=Math.min(h*.152,w*.1)
  drawTach(c,x+r*1.1,y+h/2,r,car)
  const high=Math.min(h*.94,w*.56)
  drawCar(c,x+w*.665,y+h/2,high,car,paint)
  const column=x+w-d*1.2
  tireDial(c,column,y+h*.17,d,'Front',car.frontTemp)
  tireDial(c,column,y+h*.5,d,'Rear',car.rearTemp)
  damageDial(c,column,y+h*.83,d,car.damage)
}
