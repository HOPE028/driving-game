import {city,oldTown} from './city-layout.js'
import {baseMap,roadMap} from './gotham-chart.js'
import {inEastTunnel} from './gotham-expressway.js'
import {routeSurface} from './city-routes.js'
import {scenicPath,streetPath,boundsFor} from './city-starts.js'
import {navigationPath,tourCourse} from './tracks.js'
import {nextLight,yieldAhead} from './city-signals.js'

export {nextLight,yieldAhead}

// The overview uses world metres, with north along -Z. The base map is
// static, so only the driver's marker and optional route need refreshing.
function drawOverview(city){
  const routes=document.getElementById('cityRoutes'),labels=document.getElementById('cityLabels')
  if(routes.dataset.city===city.id)return
  routes.dataset.city=city.id
  routes.replaceChildren()
  labels.replaceChildren()
  const chart=document.getElementById('cityChart')
  const title=tourCourse(city.id).name
  document.querySelector('.cityMapHeading strong').textContent=title
  chart.setAttribute('aria-label',title+(city.night?' and expressway':' mountains and coastal roads')+'. The red arrow shows your position and heading.')
  chart.setAttribute('viewBox',boundsFor(city).join(' '))
  chart.dataset.city=city.id
  if(city.bay){
    baseMap(document.getElementById('cityCoast'),city)
    // Draw the whole network, including ramps with no separate label.
    for(const [lines,width,ink] of [[city.routes,38,'#081e2e'],[city.routes,19,'#88c3cd']]){
      const path=document.createElementNS(routes.namespaceURI,'path')
      path.setAttribute('d',scenicPath(lines))
      path.setAttribute('stroke-width',width)
      path.setAttribute('stroke',ink)
      routes.append(path)
    }
  }
  const anchors=city.night?{
    'Gotham Expressway':[2036,-1130,'#ffcf72'],'Narrows Bridge':[985,-1551,'#9eeaff'],
    'River Drive':[780,474,'#80ede0'],'East End':[1300,-843],'Crosstown Expressway':[510,-419,'#ffcf72'],
    'Park South':[323,-696],'Times Square':[218,688,'#ffabbc'],
    'Broadway':[-352,-198,'#7df6df'],'Civic Center':[449,97],'East Tunnel':[1010,-105,'#c7d6ff'],
    'Aparo Expressway':[-1237,-486,'#ffcf72'],'Robinson Bridge':[-1665,103,'#9eeaff'],
    'Dixon Docks':[-818,1266,'#ffebb5'],'Kane Street':[-212,813,'#c7d6ff'],
    'Sprang Bridge':[58,2042,'#9eeaff'],'The Knot':[1540,559,'#ffb69a'],
    'Essen-Gordon Expressway':[1330,1501,'#ffcf72']
  }:{
    'North Ramp':[265,-748],'East Ramp':[588,-156],
    [oldTown.name]:[0,-445,'#ffc38c'],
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
  const highlights=city.night?{
    'River Drive':city.nodes.filter(p=>p.name==='River Drive'),
    'East End':city.river.north.grid.map(row=>row[0]),
    'Crosstown Expressway':city.bay.artery.line.filter(p=>p.s<=city.bay.artery.crossLength),
    'Narrows Bridge':city.highway.line.filter(p=>p.z<-1429&&p.x>=425&&p.x<=1560),
    'East Tunnel':city.highway.line.filter(p=>inEastTunnel(p.x,p.z)),
    'Times Square':city.nodes.filter(p=>p.name==='Seventh'&&p.z>=145),
    'Broadway':city.broadway,
    'Aparo Expressway':city.bay.artery.line.filter(p=>city.bay.artery.nameAt(p.s)===city.bay.artery.name),
    'Essen-Gordon Expressway':city.bay.artery.line.filter(p=>city.bay.artery.nameAt(p.s)==='Essen-Gordon Expressway'),
    'Dixon Docks':city.bay.artery.line.filter(p=>p.s>city.bay.artery.crossLength+1860&&p.s<city.bay.artery.crossLength+2900),
    'Kane Street':city.bay.bridges[1].line.filter(p=>p.s<500)
  }:{}
  document.getElementById('cityGrid').setAttribute('d',streetPath(city))
  for(const [name,[x,z,color='#eff5fd']] of Object.entries(anchors)){
    const path=document.createElementNS(routes.namespaceURI,'path')
    const lines=name===oldTown.name?oldTown.lines:
      highlights[name]?[highlights[name]]:city.routes.filter(line=>line.name===name)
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

function cityOverview(guide,city){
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
      drawOverview(city)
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

export function cityHud(guide,layout=city){
  const canvas=document.getElementById('cityMap'),c=canvas.getContext('2d')
  canvas.setAttribute('aria-label',tourCourse(layout.id).name+' streets and nearby traffic')
  const trip=document.getElementById('trip'),signal=document.getElementById('nextSignal')
  const district=document.getElementById('cityDistrict'),overview=cityOverview(guide,layout)
  const mini=layout.bay?roadMap(layout):null,streets=mini?null:navigationPath(layout)
  const pointer=new Path2D('M0 -18 L13 13 L0 8 L-13 13 Z')
  const north=new Path2D('M0 -7 L5 5 L0 2 L-5 5 Z')
  const w=canvas.width,h=canvas.height
  const update=(car,traffic,metres)=>{
    const section=layout===city?routeSurface(car.x,car.z):null
    const road=section?.name??layout.district?.(car.x,car.z,car.suspension?.road?.index),place=road??tourCourse(layout.id).name
    if(district.textContent!==place){
      district.textContent=place
      district.classList.toggle('scenic',!!road)
    }
    overview(car)
    guide.update(car,traffic.time)
    const light=yieldAhead(car,layout,section)??nextLight(car,traffic.time,layout)
    const text=(metres/1000).toFixed(2)+' km'
    if(trip.textContent!==text)trip.textContent=text
    signal.hidden=!light
    if(light){
      const state=light.yield?'Yield':light.amber?'Amber':light.green?'Green':'Red'
      const info=state+' · '+(light.wait?light.wait+' s left':light.distance+' m')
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
    if(mini)mini(c,car)
    else{
      c.lineCap='square'
      c.strokeStyle='#b7c4d6'
      c.lineWidth=20
      c.stroke(streets)
      c.strokeStyle='#596c86'
      c.lineWidth=16
      c.stroke(streets)
    }
    guide.draw(c)
    if(light?.yield){
      c.save()
      c.translate(light.node.x,light.node.z)
      c.rotate(-car.yaw)
      c.beginPath()
      c.moveTo(-9,-7);c.lineTo(9,-7);c.lineTo(0,9);c.closePath()
      c.fillStyle='#fff';c.fill()
      c.strokeStyle='#e33344';c.lineWidth=3;c.stroke()
      c.restore()
    }else if(light){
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
