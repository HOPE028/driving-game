import {city} from './city-layout.js'
import {routeName} from './city-routes.js'
import {scenicPath,streetPath} from './city-starts.js'
import {navigationPath} from './tracks.js'
import {signalised,signalPhase,stopLine} from './city-traffic.js'

const approaches=[...city.roads,...city.ramps]

// Only show the light for our actual approach. Looking along the axis at
// a T must never pick a light on the other side of a solid block.
export function nextLight(car,time){
  const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
  if(Math.max(Math.abs(sx),Math.abs(sz))<.85)return null
  const axis=Math.abs(sx)>Math.abs(sz)?'x':'z',across=axis==='x'?'z':'x'
  const forward=(axis==='x'?sx:sz)>0
  for(const {a,b} of approaches){
    if(a[axis]===b[axis]||Math.abs(car[across]-a[across])>city.halfWidth)continue
    if(car[axis]<a[axis]||car[axis]>b[axis])continue
    const node=forward?b:a
    const distance=Math.abs(car[axis]-node[axis])-stopLine-car.spec.length/2
    if(!signalised(node)||distance< -1||distance>125)return null
    const phase=signalPhase(node,axis,time)
    return {node,distance:Math.max(0,Math.round(distance)),green:phase!=='red',amber:phase==='amber'}
  }
  return null
}

// The overview uses world metres, with north along -Z. The base map is
// static, so only the driver's marker and optional route need refreshing.
function drawOverview(){
  const routes=document.getElementById('cityRoutes'),labels=document.getElementById('cityLabels')
  if(routes.childElementCount)return
  const anchors={
    'North Ramp':[265,-748],'East Ramp':[588,-156],
    'Kōyō Circle':[-252,-997],'Minato Circle':[1230,42],
    'Bay Expressway':[760,-1480,'#ffcf72'],'Shrine Coast':[725,-1040,'#69f2ff'],
    'Maple Pass':[-535,-1109,'#ff9d86'],'Harbour Road':[1340,247,'#82efcb'],
    'Harbour Drift Pier':[1150,590,'#82efcb'],
    'West Ramp':[-635,170],'South Ramp':[254,710],
    'Hinoki Pass':[-1194,-1270,'#ff9d86'],'Cedar Circle':[-998,-48,'#b8e69c'],
    'Inari Valley':[-1117,408,'#b8e69c'],'Inari Mill':[-1180,956,'#b8e69c'],
    'Nishi Expressway':[-1380,177,'#ffcf72'],'Hoshino Bridge':[-490,1209,'#ffc07a'],
    'Lantern Circle':[166,1008,'#82efcb'],'Fish Market':[702,1128,'#82efcb']
  }
  document.getElementById('cityGrid').setAttribute('d',streetPath())
  for(const [name,[x,z,color='#eff5fd']] of Object.entries(anchors)){
    const path=document.createElementNS(routes.namespaceURI,'path')
    const lines=city.routes.filter(line=>line.name===name)
    path.setAttribute('d',scenicPath(lines))
    path.setAttribute('stroke',color)
    routes.append(path)
    const text=document.createElementNS(labels.namespaceURI,'text')
    text.setAttribute('x',x)
    text.setAttribute('y',z)
    text.setAttribute('fill',color)
    text.dataset.place=name
    text.textContent=name
    labels.append(text)
  }
}

function cityOverview(guide){
  const button=document.getElementById('cityMapButton'),panel=document.getElementById('cityOverview')
  const close=document.getElementById('cityMapClose'),cursor=document.getElementById('cityCursor')
  let controls
  function dismiss(e){
    if(e.type==='keydown'){
      if(e.code!=='Escape')return
      e.stopPropagation()
      e.preventDefault()
      show(false,true)
    }else if(!button.contains(e.target)&&!panel.contains(e.target))show(false)
  }
  function show(open,keyboard){
    controls?.abort()
    if(open){
      drawOverview()
      guide.open()
      // Listen only while open. Escape closes the map before it can
      // trigger pause, and opening another HUD panel dismisses the map.
      controls=new AbortController()
      for(const event of ['keydown','pointerdown','focusin']){
        document.addEventListener(event,dismiss,{signal:controls.signal})
      }
    }
    panel.hidden=!open
    button.setAttribute('aria-expanded',String(open))
    if(keyboard)(open?close:button).focus({preventScroll:true})
    else button.blur()
  }
  button.onclick=e=>show(panel.hidden,!e.detail)
  close.onclick=e=>show(false,!e.detail)
  button.onkeydown=close.onkeydown=e=>{
    if(e.code==='Space'||e.code==='Enter'){
      e.stopPropagation()
      if(e.repeat)e.preventDefault()
    }else if(e.code.startsWith('Arrow')||/^Key[WASD]$/.test(e.code))e.target.blur()
  }
  show(false)
  const update=car=>{
    if(!panel.hidden)cursor.setAttribute('transform',`translate(${car.x} ${car.z}) rotate(${-car.yaw*180/Math.PI})`)
  }
  update.dispose=()=>{
    show(false)
    button.onkeydown=button.onclick=close.onkeydown=close.onclick=null
    guide.dispose()
  }
  return update
}

export function cityHud(guide){
  const canvas=document.getElementById('cityMap'),c=canvas.getContext('2d')
  const trip=document.getElementById('trip'),signal=document.getElementById('nextSignal')
  const district=document.getElementById('cityDistrict'),overview=cityOverview(guide)
  const streets=navigationPath(city)
  const pointer=new Path2D('M0 -18 L13 13 L0 8 L-13 13 Z')
  const north=new Path2D('M0 -7 L5 5 L0 2 L-5 5 Z')
  const w=canvas.width,h=canvas.height
  const update=(car,traffic,metres)=>{
    const road=routeName(car.x,car.z),place=road??'Hikari City'
    if(district.textContent!==place){
      district.textContent=place
      district.classList.toggle('scenic',!!road)
    }
    overview(car)
    guide.update(car,traffic.time)
    const light=nextLight(car,traffic.time)
    const text=(metres/1000).toFixed(2)+' km'
    if(trip.textContent!==text)trip.textContent=text
    signal.hidden=!light
    if(light){
      const state=light.amber?'Amber':light.green?'Green':'Red'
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
    guide.draw(c)
    if(light){
      c.beginPath()
      c.arc(light.node.x,light.node.z,9,0,Math.PI*2)
      c.strokeStyle='#132036';c.lineWidth=4;c.stroke()
      c.fillStyle=light.amber?'#ffc454':light.green?'#41ffbe':'#ff454c';c.fill()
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
  update.dispose=overview.dispose
  return update
}
