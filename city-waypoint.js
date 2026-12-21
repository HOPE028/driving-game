import {districts,gothamDistricts,gothamLandmarks,scenicPath} from './city-starts.js'
import {city} from './city-layout.js'
import {circles,decks} from './city-routes.js'
import {planTrip} from './city-guide.js'

const byId=id=>document.getElementById(id)
const distance=m=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m'
const symbols={Left:'↰',Right:'↱','U-turn':'↶',Exit:'↖',Ahead:'↑',Enter:'↻'}

// Bind a route to the current trip. The dashboard, rotating map and
// overview use the same line. No navigation state is saved to the garage.
export function waypoints(layout=city){
  const chart=byId('cityChart'),menu=byId('cityDestination'),clear=byId('cityClear')
  const remaining=byId('cityRemaining'),pin=byId('cityPin'),trail=byId('cityTrail')
  const cue=byId('cityCue'),action=byId('cityAction'),street=byId('cityStreet'),icon=byId('cityDirection')
  const locations=new Map()
  const empty=new Option('Choose destination','')
  const custom=new Option('On map','custom')
  custom.hidden=true
  menu.replaceChildren(empty,custom)
  function group(title,items){
    const group=document.createElement('optgroup')
    group.label=title
    for(const {name,spawn} of items){
      locations.set(name,spawn)
      group.append(new Option(name,name))
    }
    menu.append(group)
  }
  group('Districts',layout.highway?gothamDistricts:districts)
  group('Landmarks',layout.highway?gothamLandmarks:[
    {name:'Hikari Tower',spawn:{x:0,z:-296}},
    {name:'Minato Bridge',spawn:{x:750,z:-1422}},
    {name:'Hinoki Tunnel',spawn:{x:-844,z:-146}},
    ...circles.filter(h=>!locations.has(h.name)).map(h=>({name:h.name,spawn:{x:h.x+h.radius,z:h.z}}))
  ])
  if(!layout.highway)group('Connections',decks.filter(d=>!locations.has(d.name)).map(d=>({
    name:d.name,spawn:d.line[Math.floor(d.line.length*.5)]
  })))
  let plan,last,path,arrival,driver,clock
  function label(target,value){
    if(target.textContent!==value)target.textContent=value
  }
  function cancel(){
    plan=last=path=arrival=null
    cue.hidden=clear.hidden=true
    trail.removeAttribute('d')
    pin.setAttribute('visibility','hidden')
    label(remaining,'Or tap a road')
    menu.value=''
    custom.hidden=true
  }
  function select(point,name){
    cancel()
    if(!point)return
    plan=planTrip(point,name,layout)
    const {target}=plan
    if(name)menu.value=name
    else{
      custom.textContent='Pin · '+target.name
      custom.hidden=false
      menu.value='custom'
    }
    pin.setAttribute('visibility','visible')
    pin.setAttribute('transform','translate('+target.x+' '+target.z+')')
    clear.hidden=false
    if(driver)update(driver,clock)
  }
  cancel()
  chart.onclick=e=>{
    const name=e.target.dataset.place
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
    path=new Path2D()
    path.moveTo(route.points[0].x,route.points[0].z)
    for(let i=1;i<route.points.length;i++)path.lineTo(route.points[i].x,route.points[i].z)
    if(!byId('cityOverview').hidden)trail.setAttribute('d',scenicPath([route.points]))
    const step=route.cue
    label(icon,layout.bay&&step.action.startsWith('Exit ')?'↗':symbols[step.action]??'↻')
    label(action,step.action+' · '+distance(step.metres))
    label(street,step.street)
    label(remaining,distance(route.length))
  }
  function draw(ctx,width=10){
    if(!path)return
    ctx.save()
    ctx.lineCap=ctx.lineJoin='round'
    ctx.lineWidth=width*1.55;ctx.strokeStyle='#152733';ctx.stroke(path)
    ctx.lineWidth=width;ctx.strokeStyle='#c0ff65';ctx.stroke(path)
    ctx.beginPath()
    ctx.arc(plan.target.x,plan.target.z,width,0,Math.PI*2)
    ctx.fillStyle='#c0ff65';ctx.fill()
    ctx.lineWidth=width*.32;ctx.strokeStyle='#0b192b';ctx.stroke()
    ctx.restore()
  }
  return {update,draw,open(){last=null},dispose(){
    cancel()
    menu.onchange=menu.onkeydown=chart.onclick=clear.onclick=clear.onkeydown=null
  }}
}
