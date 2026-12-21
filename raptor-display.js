// Instruments and backlit switch markings for the untextured Raptor GLB.
import * as T from 'three'
import {tourCourse,driftCourse,navigationPath,trackInfo} from './tracks.js'

function panel(g,width,height,bounds){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  g.computeBoundingBox()
  const {min,max}=g.boundingBox
  const [left,top,w,h]=bounds??[max.x,max.y,max.x-min.x,max.y-min.y]
  for(let i=0;i<p.count;i++){
    uv.setXY(i,(left-p.getX(i))/w,1-(top-p.getY(i))/h)
  }
  g.setAttribute('uv',uv)
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  return {ctx,map}
}

export function wheelPrint(g){
  // The model has a separate oval and flat label faces on the spokes.
  const {ctx,map}=panel(g,896,384,[60,73,28,12])
  ctx.fillStyle='#20232a'
  ctx.fillRect(0,0,896,384)
  const blue=ctx.createLinearGradient(0,16,0,80)
  blue.addColorStop(0,'#2d609a')
  blue.addColorStop(1,'#071a42')
  ctx.fillStyle=blue
  ctx.fillRect(340,0,216,100)
  ctx.strokeStyle=ctx.fillStyle='#e1edff'
  ctx.lineWidth=3
  ctx.beginPath()
  ctx.ellipse(447,49,86,28,0,0,2*Math.PI)
  ctx.stroke()
  ctx.font='italic bold 42px Georgia, serif'
  ctx.fillText('Ford',447,51)
  // The directional arrows and volume keys already have their own outlines.
  ctx.fillRect(0,0,186,144)
  ctx.fillStyle='#20232a'
  ctx.fillRect(60,74,34,23)
  ctx.fillStyle='#e1edff'
  ctx.fillRect(655,0,241,62)
  ctx.fillRect(655,99,241,52)
  ctx.font='bold 14px Arial'
  for(const [x,y,text] of [
    [57.6,70.3,'OK'],[35.7,70.1,'◀'],[34.3,70.3,'♪'],[32.9,70.3,'▶'],
    [57.4,66.3,'+'],[55.7,66.3,'C'],[56.6,64.7,'–'],[55,64.8,'⏻'],
    [55.2,62.7,'ON'],[53.7,62.7,'OFF'],[36.4,66,'+'],[34.8,66,'–'],
    [38.4,62.6,'◀'],[36.7,62.6,'▶'],[46,66.2,'AIRBAG'],[46,65,'SRS']
  ])ctx.fillText(text,(60-x)*32,(73-y)*32)
  return new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide})
}

// Project one atlas in the original chassis frame. The raised icons and
// the buttons beneath them share UVs so the legends stay continuous.
export function switches(g){
  const {ctx,map}=panel(g,880,640,[22,78,44,32])
  ctx.fillStyle='#000'
  ctx.fillRect(0,0,880,640)
  function label(text,x,y,size=15,ink='#cbdeef'){
    ctx.font='bold '+size+'px Arial'
    ctx.fillStyle=ink
    ctx.fillText(text,(22-x)*20,(78-y)*20)
  }
  // Only the transmission markings lie flat along the tunnel.
  const {uv,position}=g.attributes
  for(let i=0;i<uv.count;i++){
    if(position.getY(i)<42)uv.setY(i,(position.getZ(i)-46)/32)
  }
  for(let i=0;i<5;i++)label('PRNDM'[i],13.1,73.6-i*1.35,17)
  label('T/C OFF',3.8,76.7,16)
  label('△',-2.7,76.8,23,'#ff4228')
  label('A',-5.3,76.7)
  label('4WD',18,59.8,15)
  label('12V',-16,59.7)
  label('110V',-20,59.7)
  label('VOL',7.9,60,19)
  label('TUNE',-8.1,60,17)
  label('AUTO',7.9,50.3,16)
  label('DUAL',-8.1,50.3,16)
  for(const x of [7.9,-8.1]){
    for(const [a,ink] of [[.78,'#49baff'],[1.52,'#ff432b']]){
      ctx.strokeStyle=ink
      ctx.lineWidth=5
      ctx.beginPath()
      ctx.arc((22-x)*20,554,24,a*Math.PI,(a+.70)*Math.PI)
      ctx.stroke()
    }
  }
  for(const [y,...keys] of [
    [61.1,'1','2','3'],[59.8,'◀◀','MEDIA','▶▶'],[58.3,'4','5','6'],
    [51.2,'MAX','VENT','REAR'],[49.9,'−','FAN','+'],[48.5,'A/C','OFF','SYNC']
  ])keys.forEach((text,i)=>label(text,3.15-i*3.25,y))
  return new T.MeshStandardMaterial({color:0x20242a,roughness:.48,emissive:0xffffff,
    emissiveMap:map,side:T.DoubleSide})
}

export function screen(g){
  const {ctx,map}=panel(g,512,288)
  ctx.fillStyle='#0b1b30'
  ctx.fillRect(0,0,512,288)
  ctx.fillStyle='#e9f5ff'
  ctx.font='italic 900 84px Arial'
  ctx.fillText('RAPTOR',256,136)
  ctx.fillStyle='#ff5227'
  ctx.fillRect(87,181,338,5)
  return new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide})
}

// Heading-up navigation. Cache the route on course changes, then rotate
// it around the truck's position with the arrow pointing up the screen.
export function raptorDisplay(model){
  const map=model.getObjectByName('Interior_Screen').material.map
  const ctx=map.image.getContext('2d')
  const marker=new Path2D('M164 150L190 209L164 198L138 209Z')
  const blue=ctx.createLinearGradient(0,0,0,288)
  blue.addColorStop(0,'#183451')
  blue.addColorStop(1,'#0e1c32')
  let route,id,name,pad,next=0,lastSpeed
  return (car,track)=>{
    if(!track?.centerline?.length)return
    const now=performance.now()
    const speed=Math.round(car.speed*3.6)
    if(!route||track.id!==id){
      id=track.id
      pad=id===driftCourse.id?track.centerline[0]:null
      name=(track.roads?tourCourse(id).short:pad?driftCourse.short:trackInfo(id)?.short??'Circuit').toUpperCase()
      route=navigationPath(track)
    }else if(now<next&&Math.abs(lastSpeed-speed)<5)return
    lastSpeed=speed
    next=now+100
    ctx.fillStyle=blue
    ctx.fillRect(0,0,512,288)
    ctx.fillStyle='#223d58'
    for(let i=0;i<340;i+=44){
      ctx.fillRect(i,0,2,288)
      ctx.fillRect(0,i,340,2)
    }
    ctx.save()
    ctx.translate(164,186)
    ctx.rotate(car.yaw)
    ctx.scale(.58,.58)
    ctx.translate(-car.x,-car.z)
    ctx.lineJoin='round'
    ctx.strokeStyle='#2478bd'
    ctx.lineWidth=35
    ctx.stroke(route)
    ctx.strokeStyle='#90e0ff'
    ctx.lineWidth=17
    ctx.stroke(route)
    track.tour?.guide?.draw(ctx)
    if(pad){
      ctx.beginPath()
      ctx.arc(pad.x,pad.z,pad.halfWidth,0,2*Math.PI)
      ctx.fillStyle='#2478bd'
      ctx.fill()
      ctx.lineWidth=6
      ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle='#071323'
    ctx.lineWidth=9
    ctx.stroke(marker)
    ctx.fillStyle='#ff672a'
    ctx.fill(marker)
    ctx.fillStyle='#091322'
    ctx.fillRect(332,0,180,288)
    ctx.fillRect(0,232,332,56)
    ctx.fillStyle='#33668d'
    ctx.fillRect(332,0,2,288)
    ctx.fillStyle='#eef6ff'
    ctx.font='bold 32px Arial'
    ctx.fillText(name,165,263,300)
    ctx.font='italic 900 31px Arial'
    ctx.fillText('RAPTOR',422,42)
    ctx.fillStyle='#ff672a'
    ctx.fillRect(357,65,130,5)
    ctx.fillStyle='#f4fbff'
    ctx.font='bold 88px Arial'
    ctx.fillText(speed,422,151,152)
    ctx.fillStyle='#9ac8ea'
    ctx.font='bold 30px Arial'
    ctx.fillText('km/h',422,224)
    map.needsUpdate=true
  }
}
