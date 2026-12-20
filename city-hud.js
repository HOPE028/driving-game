import {city} from './city-layout.js'
import {navigationPath} from './tracks.js'
import {signalised,green,stopLine} from './city-traffic.js'

// Only show the light for our actual approach. Looking along the axis at
// a T must never pick a light on the other side of a solid block.
export function nextLight(car,time){
  const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
  if(Math.max(Math.abs(sx),Math.abs(sz))<.85)return null
  const axis=Math.abs(sx)>Math.abs(sz)?'x':'z',across=axis==='x'?'z':'x'
  const forward=(axis==='x'?sx:sz)>0
  for(const {a,b} of city.roads){
    if(a[axis]===b[axis]||Math.abs(car[across]-a[across])>city.halfWidth)continue
    if(car[axis]<a[axis]||car[axis]>b[axis])continue
    const node=forward?b:a
    const distance=Math.abs(car[axis]-node[axis])-stopLine-car.spec.length/2
    if(!signalised(node)||distance< -1||distance>125)return null
    return {node,distance:Math.max(0,Math.round(distance)),green:green(node,axis,time)}
  }
  return null
}

export function cityHud(){
  const canvas=document.getElementById('cityMap'),c=canvas.getContext('2d')
  const trip=document.getElementById('trip'),signal=document.getElementById('nextSignal')
  const streets=navigationPath(city)
  const pointer=new Path2D('M0 -18 L13 13 L0 8 L-13 13 Z')
  const north=new Path2D('M0 -7 L5 5 L0 2 L-5 5 Z')
  const w=canvas.width,h=canvas.height
  return (car,traffic,metres)=>{
    const light=nextLight(car,traffic.time)
    const text=(metres/1000).toFixed(2)+' km'
    if(trip.textContent!==text)trip.textContent=text
    signal.hidden=!light
    if(light){
      const state=light.green?'Green':'Red'
      const info=state+' · '+light.distance+' m'
      if(signal.textContent!==info){
        signal.dataset.light=state
        signal.textContent=info
      }
    }
    c.clearRect(0,0,w,h)
    c.save()
    c.translate(w/2,h*.67)
    c.save()
    c.rotate(car.yaw)
    c.translate(-car.x,-car.z)
    c.lineCap='square'
    c.strokeStyle='#b7c4d6'
    c.lineWidth=20
    c.stroke(streets)
    c.strokeStyle='#596c86'
    c.lineWidth=16
    c.stroke(streets)
    if(light){
      c.beginPath()
      c.arc(light.node.x,light.node.z,9,0,Math.PI*2)
      c.strokeStyle='#132036';c.lineWidth=4;c.stroke()
      c.fillStyle=light.green?'#41ffbe':'#ff454c';c.fill()
    }
    c.fillStyle='#eff5fd'
    for(const other of traffic.cars){
      if(Math.abs(other.x-car.x)>300||Math.abs(other.z-car.z)>300)continue
      c.save()
      c.translate(other.x,other.z)
      c.rotate(-other.yaw)
      c.fillRect(-2,-4,4,8)
      c.restore()
    }
    c.restore()
    c.fillStyle='#ff3344';c.strokeStyle='#fff';c.lineJoin='round';c.lineWidth=4
    c.stroke(pointer);c.fill(pointer)
    c.restore()
    c.save()
    c.translate(w-32,32)
    c.beginPath();c.arc(0,0,22,0,Math.PI*2)
    c.fillStyle='#0a1324';c.fill()
    c.fillStyle='#fff';c.font='bold 21px Arial';c.textAlign='center'
    c.fillText('N',0,7)
    c.rotate(car.yaw)
    c.translate(0,-19)
    c.fillStyle='#ff535d';c.fill(north)
    c.restore()
  }
}
