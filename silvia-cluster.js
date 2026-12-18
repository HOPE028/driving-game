import {CanvasTexture,SRGBColorSpace} from 'three'

// Printed scales and the two recessed bezels are static. Only the needles,
// lamps and small seven-segment inserts change while the car is moving.
const width=848,height=320,left=195,right=width-left
const ivory='#fff4d6',red='#ff503a',amber='#ffae55'
const sweep=Math.PI*1.45,start=-(Math.PI+sweep)/2

function surface(){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const c=canvas.getContext('2d')
  c.textAlign='center';c.textBaseline='middle'
  return c
}

function label(c,text,x,y,size,color,maxWidth=width){
  c.fillStyle=color;c.font='bold '+size+'px Arial'
  c.fillText(text,x,y,maxWidth)
}

function disc(c,x,y,r,fill){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI)
  c.fillStyle=fill;c.fill()
}

function dial(c,x,redline){
  c.save();c.translate(x,height/2)
  const edge=c.createLinearGradient(-48,-150,48,150)
  for(const [p,color] of [[0,'#89929c'],[.18,'#393f46'],[.46,'#17191c'],[.8,'#333941'],[1,'#777b81']]){
    edge.addColorStop(p,color)
  }
  disc(c,0,0,152,edge)
  disc(c,0,0,148,'#030407')
  const enamel=c.createRadialGradient(0,18,20,0,5,145)
  enamel.addColorStop(0,'#252832');enamel.addColorStop(.72,'#161a20')
  enamel.addColorStop(1,'#06080a')
  disc(c,0,0,143,enamel)
  const tach=x===right,count=tach?45:52,major=tach?5:4
  c.strokeStyle='#50525a';c.lineWidth=1.5
  c.beginPath();c.arc(0,0,136,start,start+sweep);c.stroke()
  if(tach){
    c.strokeStyle='#ab1e19';c.lineWidth=18
    c.beginPath();c.arc(0,0,125,start+sweep*redline/9000,start+sweep);c.stroke()
  }
  for(let i=0;i<=count;i++){
    const a=start+sweep*i/count,large=i%major===0
    const ink=tach&&i*200>=redline?red:ivory
    c.save();c.rotate(a)
    c.fillStyle=ink
    if(large)c.fillRect(116,-2.3,19,4.6)
    else c.fillRect(126,-1,9,2)
    c.restore()
    if(large){
      label(c,i/major*(tach?1:20),98*Math.cos(a),98*Math.sin(a)+1,
        tach?27:23,ink,tach?30:28)
    }
  }
  label(c,tach?'×1000 r/min':'km/h',0,50,tach?17:20,'#d8dbd5',100)
  const sheen=c.createLinearGradient(0,-145,0,25)
  sheen.addColorStop(0,'#c0e4ff00')
  sheen.addColorStop(.5,'#c0e4ff10')
  sheen.addColorStop(1,'#c0e4ff08')
  c.fillStyle=sheen
  c.beginPath();c.arc(0,0,143,Math.PI-.38,2*Math.PI-.38)
  c.bezierCurveTo(65,-66,-95,-19,-133,53);c.fill()
  c.restore()
}

function face(spec){
  const c=surface()
  c.beginPath();c.roundRect(0,0,width,height,140)
  c.fillStyle='#080a0d';c.fill()
  c.lineWidth=5;c.strokeStyle='#333539';c.stroke()
  dial(c,left,spec.redline);dial(c,right,spec.redline)
  // Two independent VFD windows between the analog instruments.
  for(const [y,w] of [[115,128],[211,68]]){
    c.fillStyle='#292e32';c.fillRect(424-w/2,y-35,w,71)
    c.fillStyle='#030608';c.fillRect(426-w/2,y-34,w-4,67)
  }
  label(c,'km/h',424,164,17,'#abaea7')
  label(c,'GEAR',424,261,16,'#abaea7')
  return c.canvas
}

function needle(c,x,value){
  c.save();c.translate(x,height/2);c.rotate(start+sweep*Math.min(1,value))
  c.beginPath();c.moveTo(-27,-5);c.lineTo(133,-2);c.lineTo(133,2);c.lineTo(-27,5)
  c.shadowColor='#000';c.shadowBlur=5;c.shadowOffsetY=4
  c.fillStyle='#f83912';c.fill()
  c.shadowColor='#ff4319';c.shadowBlur=7;c.shadowOffsetY=0
  c.fillStyle='#ffb14d';c.fillRect(8,-1,124,2)
  c.restore()
  disc(c,x,162,19,'#050606')
  disc(c,x,159,16,'#65686c')
  disc(c,x,160,14,'#17191e')
}

// Segments are ordered clockwise from the top, with the middle bar last.
const segments=[63,6,91,79,102,109,125,7,127,111]
function digit(c,x,y,n,color){
  c.save();c.translate(x,y);c.transform(1,0,-.08,1,0,0)
  if(n==='R'||n==='N')label(c,n,0,1,49,color)
  else{
    const mask=segments[n]
    for(let i=0;i<7;i++){
      c.fillStyle=mask&(1<<i)?color:'#15201e'
      if(i%3===0)c.fillRect(-11,i===0?-24:i===3?18:-3,22,6)
      else c.fillRect(i<3?9:-15,i===1||i===5?-19:2,6,17)
    }
  }
  c.restore()
}

export function silviaCluster(spec){
  const c=surface(),base=face(spec),map=new CanvasTexture(c.canvas)
  map.colorSpace=SRGBColorSpace
  let next=0,gear,readout
  function update(car){
    const now=performance.now()
    if(now<next&&gear===car.gear)return
    gear=car.gear;next=now+32
    const speed=car.speed*3.6
    const key=[gear,Math.floor(speed*10),Math.floor(car.rpm),car.braking,car.absActive,car.tcActive].join()
    if(key===readout)return
    readout=key
    c.clearRect(0,0,width,height)
    c.drawImage(base,0,0)
    needle(c,left,speed/260)
    needle(c,right,car.rpm/9000)
    const kph=String(Math.round(speed)).padStart(3,' ')
    for(let i=0;i<3;i++)digit(c,387+i*37,115,kph[i],'#baffdd')
    digit(c,424,211,gear<0?'R':gear||'N',amber)
    for(let i=0;i<3;i++){
      const on=car.rpm>=spec.redline-1000+i*400
      disc(c,397+i*27,55,9,on?(i===2?red:amber):'#302623')
    }
    label(c,'BRAKE',367,282,18,car.braking?red:'#36252a')
    label(c,'ABS',437,282,18,car.absActive?amber:'#322c23')
    label(c,'T/C',487,282,18,car.tcActive?amber:'#322c23')
    map.needsUpdate=true
  }
  update({speed:0,rpm:spec.idleRpm,gear:1})
  next=0
  return {map,update}
}

export function slipMeter(){
  const canvas=document.createElement('canvas')
  canvas.width=192;canvas.height=96
  const c=canvas.getContext('2d'),map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  c.textAlign='center';c.textBaseline='middle'
  let last
  function update(car){
    const angle=car.drifting||car.forwardSpeed>4?Math.round(Math.abs(car.driftAngle)*180/Math.PI):0
    if(angle===last)return
    last=angle
    c.fillStyle='#13221f';c.fillRect(0,0,192,96)
    label(c,angle+'°',95,50,68,angle>=30?amber:'#abffcc',152)
    map.needsUpdate=true
  }
  update({})
  return {map,update}
}
