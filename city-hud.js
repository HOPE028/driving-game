import {city,oldTown} from './city-layout.js'
import {laneMap} from './gotham-lane-map.js'
import {blockMap} from './gotham-block-map.js'
import {countyLand,countyRoads,countyLabels,countyMini} from './gotham-atlas.js'
import {baseMap,highways,roadMap} from './gotham-chart.js'
import {routeSurface} from './city-routes.js'
import {scenicPath,streetPath,boundsFor} from './city-starts.js'
import {navigationPath,tourCourse} from './tracks.js'
import {nextLight,yieldAhead} from './city-signals.js'

export {nextLight,yieldAhead}

// The overview uses world metres, with north along -Z. The base map is
// static, so only the driver's marker and optional route need refreshing.
function drawOverview(city){
  const routes=document.getElementById('cityRoutes'),labels=document.getElementById('cityLabels')
  const key=city.county?'county':city.id
  if(routes.dataset.city===key)return
  routes.replaceChildren()
  labels.replaceChildren()
  const chart=document.getElementById('cityChart')
  const title=tourCourse(city.id).name
  document.querySelector('.cityMapHeading strong').textContent=title
  chart.setAttribute('aria-label',title+(city.night?' and expressway':' mountains and coastal roads')+'. The red arrow shows your position and heading.')
  chart.setAttribute('viewBox',boundsFor(city).join(' '))
  chart.dataset.city=city.id
  chart.toggleAttribute('data-county',!!city.county)
  if(city.county){
    countyLand(document.getElementById('cityCoast'),city)
    countyRoads(routes,city,true)
    document.getElementById('cityGrid').setAttribute('d','')
    routes.dataset.city=key
    return
  }
  if(city.bay){
    baseMap(document.getElementById('cityCoast'),city)
    highways(routes,city)
    const exits=document.getElementById('cityExits')
    exits.replaceChildren()
    for(const ramp of city.bay.ramps){
      const {number,end}=ramp.from
      if(!number)continue
      const group=document.createElementNS(routes.namespaceURI,'g')
      group.setAttribute('transform','translate('+(end.x+end.nx*48)+' '+(end.z+end.nz*48)+')')
      const plate=document.createElementNS(routes.namespaceURI,'rect')
      for(const [key,value] of Object.entries({x:-31,y:-21,width:62,height:42,rx:8,fill:'#17655a',stroke:'#b8fff0','stroke-width':3})){
        plate.setAttribute(key,value)
      }
      const text=document.createElementNS(routes.namespaceURI,'text')
      text.setAttribute('fill','white')
      text.setAttribute('stroke','none')
      text.setAttribute('y',10)
      text.textContent=number
      group.append(plate,text)
      exits.append(group)
    }
  }
  const anchors=city.night?{
    'Gotham Expressway':[2060,-1502,'#ffcf72'],'Narrows Bridge':[927,-1535,'#9eeaff'],
    'River Drive':[751,513,'#80ede0'],'East End':[1327,-855],'Crosstown Expressway':[363,-467,'#ffcf72'],
    'Park South':[264,-704],'Times Square':[193,669,'#ffabbc'],
    'Broadway':[-357,-154,'#7df6df'],'Civic Center':[387,105],'East Tunnel':[1010,-96,'#c7d6ff'],
    'Aparo Expressway':[-1237,-486,'#ffcf72'],'Robinson Bridge':[-1710,103,'#9eeaff'],
    'Dixon Docks':[-936,1163,'#ffebb5'],'Kane Street':[-223,864,'#c7d6ff'],
    'Sprang Bridge':[123,2042,'#9eeaff'],'The Knot':[1512,530,'#89f8dc'],
    'Essen-Gordon Expressway':[1328,1470,'#ffcf72']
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
    'Times Square':city.nodes.filter(p=>p.name==='Seventh'&&p.z>=145),
    'Broadway':city.broadway
  }:{}
  document.getElementById('cityGrid').setAttribute('d',streetPath(city))
  for(const [name,[x,z,color='#eff5fd']] of Object.entries(anchors)){
    const lines=city.bay?(highlights[name]?[highlights[name]]:[]):
      name===oldTown.name?oldTown.lines:city.routes.filter(line=>line.name===name)
    if(lines.length){
      const path=document.createElementNS(routes.namespaceURI,'path')
      path.setAttribute('d',scenicPath(lines))
      path.setAttribute('stroke',color)
      routes.append(path)
    }
    const text=document.createElementNS(labels.namespaceURI,'text')
    text.setAttribute('x',x)
    text.setAttribute('y',z)
    text.setAttribute('fill',color)
    text.dataset.place=name
    text.textContent=name
    labels.append(text)
  }
  routes.dataset.city=city.id
}

// Scale the SVG viewBox itself so pin placement keeps using world metres.
// The controls and the wheel use the same limits, including at a bridge end.
export function mapWindow([x,z,width,height],zoom,cx,cz){
  const w=width/zoom,h=height/zoom
  return [Math.max(x,Math.min(x+width-w,cx-w/2)),
    Math.max(z,Math.min(z+height-h,cz-h/2)),w,h]
}

function mapControls(panel,city,driver,signal){
  const chart=panel.querySelector('#cityChart'),fit=panel.querySelector('#cityFit')
  const plus=panel.querySelector('#cityZoomIn'),minus=panel.querySelector('#cityZoomOut')
  const bounds=boundsFor(city),maximum=city.county?26:5
  const blocks=city.county?blockMap(panel.querySelector('.countyBlocks'),city,signal):null
  const lanes=city.county?laneMap(chart,city.network,signal):null
  let box=bounds,zoom=1,drag,moved=false,follow=true
  function annotate(){
    if(!city.county)return
    const width=chart.clientWidth||920
    chart.style.setProperty('--county-symbol',box[2]/width*.17)
    chart.style.setProperty('--county-unit',box[2]/width+'px')
    lanes(box,width)
    blocks(box,width)
    countyLabels(panel.querySelector('#cityLabels'),panel.querySelector('#cityExits'),city,box,width)
  }
  if(city.county)window.addEventListener('resize',annotate,{signal})
  function frame(x,z){
    box=mapWindow(bounds,zoom,x,z)
    chart.setAttribute('viewBox',box.join(' '))
    chart.style.setProperty('--map-scale',zoom)
    chart.toggleAttribute('data-zoomed',zoom>1)
    chart.toggleAttribute('data-exits',city.bay&&zoom>=2.5)
    if(!drag)annotate()
    else lanes?.(box,chart.clientWidth||920)
    minus.disabled=zoom===1
    plus.disabled=zoom===maximum
  }
  function scale(next,anchor){
    const factor=zoom/next
    let x=box[0]+box[2]/2,z=box[1]+box[3]/2
    // Near the county edge the first window clamps far inland. Keep
    // the car as the button anchor until the player picks a new focus.
    if(anchor){
      follow=false
      x=anchor.x+(x-anchor.x)*factor
      z=anchor.y+(z-anchor.y)*factor
    }else if(follow&&driver()){
      x=driver().x;z=driver().z
    }
    zoom=next
    if(zoom===1)follow=true
    frame(x,z)
  }
  const change=steps=>Math.max(1,Math.min(maximum,zoom*1.6**steps))
  plus.addEventListener('click',()=>scale(change(1)),{signal})
  minus.addEventListener('click',()=>scale(change(-1)),{signal})
  fit.addEventListener('click',()=>scale(1),{signal})
  for(const button of [plus,minus,fit])button.addEventListener('keydown',e=>{
    if(e.code==='Enter'||e.code==='Space')e.stopPropagation()
  },{signal})
  chart.addEventListener('wheel',e=>{
    e.preventDefault()
    const at=new DOMPoint(e.clientX,e.clientY).matrixTransform(chart.getScreenCTM().inverse())
    scale(change(-Math.sign(e.deltaY)),at)
  },{signal,passive:false})
  chart.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return
    moved=false
    if(zoom===1)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,box,unit:1/chart.getScreenCTM().a}
    e.target.setPointerCapture(e.pointerId)
  },{signal})
  chart.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!moved&&Math.hypot(dx,dy)<5)return
    moved=true
    follow=false
    const [x,z,w,h]=drag.box
    frame(x+w/2-dx*drag.unit,z+h/2-dy*drag.unit)
  },{signal})
  // Keep the captured label in the DOM until its drag ends.
  chart.addEventListener('lostpointercapture',()=>{
    drag=null
    if(moved)annotate()
  },{signal})
  // A completed drag must never replace an active trip with a stray pin.
  chart.addEventListener('click',e=>{
    if(moved)e.stopImmediatePropagation()
    moved=false
  },{signal,capture:true})
  scale(1)
}

function cityOverview(guide,city){
  const button=document.getElementById('cityMapButton'),panel=document.getElementById('cityOverview')
  const close=document.getElementById('cityMapClose'),cursor=document.getElementById('cityCursor')
  let controls,driver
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
    panel.hidden=!open
    if(open){
      drawOverview(city)
      guide.open()
      // Listen only while open. Escape closes the map before it can
      // trigger pause, and opening another HUD panel dismisses the map.
      controls=new AbortController()
      mapControls(panel,city,()=>driver,controls.signal)
      for(const event of ['keydown','pointerdown','focusin']){
        document.addEventListener(event,dismiss,{signal:controls.signal})
      }
    }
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
    driver=car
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
  const mini=layout.county?countyMini(layout,layout.pavement.courtyards.blocks):layout.bay?roadMap(layout):null,streets=mini?null:navigationPath(layout)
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
    const patch=layout.county?car.suspension?.road:null
    const coast=patch?.deepIn
    signal.hidden=!coast&&!light
    if(coast){
      const info=(patch.shallow?'Shallows':'Sand')+' · Deep water in '+coast+' m'
      if(signal.textContent!==info){
        signal.dataset.light=coast<=5?'Red':patch.shallow?'Amber':'Beach'
        signal.textContent=info
      }
    }else if(light){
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
    if(mini){
      const zoom=1/(1+Math.min(.65,Math.max(0,(car.speed??0)-14)*.014))
      c.scale(zoom,zoom)
    }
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
    if(light?.yield&&light.node){
      c.save()
      c.translate(light.node.x,light.node.z)
      c.rotate(-car.yaw)
      c.beginPath()
      c.moveTo(-9,-7);c.lineTo(9,-7);c.lineTo(0,9);c.closePath()
      c.fillStyle='#fff';c.fill()
      c.strokeStyle='#e33344';c.lineWidth=3;c.stroke()
      c.restore()
    }else if(light?.node){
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
      if(other.spec?.service){
        c.fillStyle=other.response==='fire'?'#ee392c':'#1885e7'
        c.fillRect(-4.5,-6,9,12)
        c.fillStyle='#fff'
        c.fillRect(-1,-4,2,8)
        c.fillRect(-3,-1,6,2)
      }else if(other.response==='police'){
        c.fillStyle='#fc4664';c.fillRect(-4,-5,4,10)
        c.fillStyle='#53bfff';c.fillRect(0,-5,4,10)
      }else{
        if(other.response)c.fillStyle='#ffb538'
        c.fillRect(-2,-4,4,8)
      }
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
