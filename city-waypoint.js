import {districts,gothamDistricts,gothamLandmarks,scenicPath} from './city-starts.js'
import {city} from './city-layout.js'
import {circles,decks} from './city-routes.js'
import {planTrip} from './city-guide.js'
import {hikariLandmarks,scenicDrives,planDrive} from './city-drives.js'

const byId=id=>document.getElementById(id)
const distance=m=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m'
const symbols={Left:'↰',Right:'↱','U-turn':'↶',Exit:'↖',Ahead:'↑',Enter:'↻'}

function trace(points){
  const path=new Path2D()
  path.moveTo(points[0].x,points[0].z)
  for(let i=1;i<points.length;i++)path.lineTo(points[i].x,points[i].z)
  return path
}

// Bind a route to the current trip. The dashboard, rotating map and
// overview use the same line. No navigation state is saved to the garage.
export function waypoints(layout=city){
  const chart=byId('cityChart'),menu=byId('cityDestination'),clear=byId('cityClear')
  const remaining=byId('cityRemaining'),pin=byId('cityPin'),trail=byId('cityTrail')
  const cue=byId('cityCue'),action=byId('cityAction'),street=byId('cityStreet'),icon=byId('cityDirection')
  const future=byId('cityFuture'),stops=byId('cityStops'),stage=byId('cityStage')
  const locations=new Map(),drives=new Map()
  const empty=new Option('Destination or scenic drive','')
  const custom=new Option('On map','custom')
  custom.hidden=true
  menu.replaceChildren(empty,custom)
  function group(title,items,tours=false){
    const group=document.createElement('optgroup')
    group.label=title
    for(const item of items){
      const key=tours?'drive-'+drives.size:item.name
      if(tours)drives.set(key,item)
      else locations.set(key,item.spawn)
      group.append(new Option(item.name,key))
    }
    menu.append(group)
  }
  group('Scenic drives',scenicDrives(layout),true)
  group('Districts',layout.starts??(layout.highway?gothamDistricts:districts))
  const places=layout.county?layout.places.filter(p=>!p.freight):layout.places
  group('Landmarks',places??(layout.highway?gothamLandmarks:[
    ...hikariLandmarks,
    ...circles.filter(h=>!locations.has(h.name)).map(h=>({name:h.name,spawn:{x:h.x+h.radius,z:h.z}}))
  ]))
  if(layout.county)group('Freight piers and gates',layout.places.filter(p=>p.freight))
  if(!layout.highway)group('Connections',decks.filter(d=>!locations.has(d.name)).map(d=>({
    name:d.name,spawn:d.line[Math.floor(d.line.length*.5)]
  })))
  // A label is offset for readability. Route to the slip itself, with
  // its elevation, even when another road runs under the badge.
  const exits=new Map()
  if(layout.county){
    const choices=[],entries=[]
    const ramps=[...layout.network.ramps]
    // Keep each B approach beside its original number in both lists.
    ramps.sort((a,b)=>parseInt(a.number??a.entry,10)-parseInt(b.number??b.entry,10))
    for(const r of ramps){
      const spawn=r.sample(r.length*.5)
      if(r.entry){
        const name='Entrance '+r.entry+' · '+r.from.road.name+' → '+r.destination
        entries.push({name,spawn})
      }else{
        const name='Exit '+r.number+' · '+r.destination
        exits.set(String(r.number),name)
        choices.push({name,spawn})
      }
    }
    group('Expressway exits',choices)
    group('Expressway entrances',entries)
  }
  let plan,last,path,arrival,driver,clock,tail,onward,active
  function label(target,value){
    if(target.textContent!==value)target.textContent=value
  }
  function preview(next){
    if(tail===next)return
    tail=next
    onward=null
    stops.replaceChildren()
    if(!next?.lines.length){
      future.removeAttribute('d')
      return
    }
    // The overview shows the full trip. On the two driving maps a
    // single continuation makes a nearby turn beyond the stop visible.
    onward=trace(next.lines[0])
    future.setAttribute('d',scenicPath(next.lines))
    for(const {x,z} of next.stops){
      const dot=document.createElementNS(stops.namespaceURI,'circle')
      dot.setAttribute('cx',x)
      dot.setAttribute('cy',z)
      dot.setAttribute('r',30)
      stops.append(dot)
    }
  }
  function cancel(){
    plan=last=path=arrival=active=null
    cue.hidden=clear.hidden=stage.hidden=true
    preview(null)
    trail.removeAttribute('d')
    pin.setAttribute('visibility','hidden')
    label(remaining,'Or tap a road')
    menu.value=''
    custom.hidden=true
  }
  function select(point,name){
    cancel()
    if(drives.has(name))plan=planDrive(drives.get(name),layout)
    else if(point)plan=planTrip(point,name,layout)
    else return
    if(name)menu.value=name
    else{
      custom.textContent='Pin · '+plan.target.name
      custom.hidden=false
      menu.value='custom'
    }
    pin.setAttribute('visibility','visible')
    clear.hidden=false
    if(driver)update(driver,clock)
  }
  cancel()
  chart.onclick=e=>{
    const name=e.target.dataset.place??exits.get(e.target.closest('.countyExit')?.dataset.exit)
    if(locations.has(name))select(locations.get(name),name)
    else{
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(chart.getScreenCTM().inverse())
      select({x:p.x,z:p.y})
    }
  }
  menu.onchange=()=>{
    if(menu.value!=='custom')select(locations.get(menu.value),menu.value)
    menu.blur()
  }
  // A native select must keep its own arrows, letters and activation keys.
  menu.onkeydown=e=>{if(e.key!=='Escape')e.stopPropagation()}
  clear.onclick=cancel
  clear.onkeydown=e=>{
    if(e.key==='Enter'||e.code==='Space')e.stopPropagation()
  }
  function update(car,time){
    driver=car
    clock=time
    if(!plan)return
    if(arrival!=null){
      if(time<arrival||time-arrival>4)cancel()
      return
    }
    if(last&&(car.x-last.x)**2+(car.z-last.z)**2<2.25&&Math.cos(car.yaw-last.yaw)>.95)return
    last={x:car.x,z:car.z,yaw:car.yaw}
    const route=plan.route(car)
    cue.hidden=false
    if(active!==route.target){
      active=route.target
      pin.setAttribute('transform','translate('+active.x+' '+active.z+')')
    }
    preview(route.future)
    stage.hidden=!route.count||route.arrived
    street.hidden=false
    if(route.arrived){
      arrival=time
      path=null
      trail.removeAttribute('d')
      label(icon,'✓')
      label(action,'Arrived')
      label(street,route.target.name)
      label(remaining,'Arrived')
      return
    }
    path=trace(route.points)
    if(!byId('cityOverview').hidden)trail.setAttribute('d',scenicPath([route.points]))
    const step=route.cue
    label(icon,layout.bay&&step.action.startsWith('Exit ')?'↗':symbols[step.action]??'↻')
    label(action,step.action+' · '+distance(step.metres))
    label(street,step.street)
    if(route.count){
      street.hidden=step.street===active.name
      label(stage,route.number+' / '+route.count+' · '+active.name)
    }
    label(remaining,distance(route.total??route.length))
  }
  function draw(ctx,width=10){
    if(!path)return
    ctx.save()
    ctx.lineCap=ctx.lineJoin='round'
    if(onward){
      ctx.lineWidth=width*.7;ctx.strokeStyle='#95efe1';ctx.stroke(onward)
    }
    ctx.lineWidth=width*1.55;ctx.strokeStyle='#152733';ctx.stroke(path)
    ctx.lineWidth=width;ctx.strokeStyle='#c0ff65';ctx.stroke(path)
    ctx.beginPath()
    ctx.arc(plan.target.x,plan.target.z,width,0,Math.PI*2)
    ctx.fillStyle='#c0ff65';ctx.fill()
    ctx.lineWidth=width*.32;ctx.strokeStyle='#0b192b';ctx.stroke()
    ctx.restore()
  }
  // Restart Run returns to the original launch. Repair Nearby leaves
  // the itinerary and stop count alone and reroutes from the repair.
  function reset(){
    driver=last=null
    if(arrival!=null)cancel()
    else plan?.reset?.()
  }
  return {update,draw,reset,open(){last=null},dispose(){
    cancel()
    menu.onchange=menu.onkeydown=chart.onclick=clear.onclick=clear.onkeydown=null
  }}
}
