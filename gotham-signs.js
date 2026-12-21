import {Batch,texture} from './scenery.js'
import {gotham} from './gotham-layout.js'
import {cable} from './city-route-art.js'
import {rampBracket} from './gotham-lamps.js'

const {highway,bay}=gotham
const {artery,bridges}=bay
const steel=0x6c7d8b,shadow=0x263540,ice=0xd0f6ff,amber=0xffb336
const sides=[-1,1]

// One retroreflective sheet for the whole freeway. Each blade has a
// padded border so adjacent lettering cannot bleed into the mip chain.
function sheet(b,max){
  const c=document.createElement('canvas').getContext('2d')
  const scale=max?1:.5
  c.canvas.width=2048*scale
  c.canvas.height=3072*scale
  c.scale(scale,scale)
  b.directions=new Batch('Gotham · exit signs',texture(c,8))
  const cells=new Map()
  return (top,title,number,closed=false,direction=0)=>{
    const key=[top,title,number,closed,direction].join('/')
    if(cells.has(key))return cells.get(key)
    const x=cells.size%4*512,y=Math.floor(cells.size/4)*192
    c.save()
    c.translate(x,y)
    c.fillStyle=closed?'#8f231a':'#005642'
    c.fillRect(0,0,512,192)
    c.lineWidth=4
    c.strokeStyle='#efffea'
    c.beginPath()
    c.roundRect(10,10,492,172,11)
    c.stroke()
    c.fillStyle='#eefff9'
    c.textBaseline='middle'
    c.font='700 32px Arial, sans-serif'
    c.fillText(top,29,47,number?276:352)
    if(number){
      c.fillStyle='#ffc535'
      c.fillRect(325,20,165,47)
      c.fillStyle='#142225'
      c.textAlign='center'
      c.fillText('EXIT '+number,407,46,152)
      c.textAlign='left'
    }
    c.fillStyle='#ffffff'
    c.font='bold 57px Arial, sans-serif'
    c.fillText(title,26,121,369)
    c.translate(448,119)
    if(number)c.rotate(Math.PI/4)
    if(direction)c.rotate(Math.PI/2*direction)
    if(closed==='wrong-way'){
      c.fillRect(-28,-6,56,12)
    }else if(closed){
      c.lineWidth=11
      c.beginPath()
      c.moveTo(21,35)
      c.lineTo(21,-8)
      c.arc(0,-8,21,0,-Math.PI,true)
      c.lineTo(-21,20)
      c.stroke()
      c.rotate(Math.PI)
      c.translate(21,-30)
    }
    const k=closed?.58:1
    c.scale(k,k)
    c.beginPath()
    c.moveTo(0,-40)
    c.lineTo(29,-1)
    c.lineTo(8,-10)
    c.lineTo(8,34)
    c.lineTo(-8,34)
    c.lineTo(-8,-10)
    c.lineTo(-29,-1)
    if(title!=='Yield'&&closed!=='wrong-way')c.fill()
    c.restore()
    const uv=[(x+5)/2048,1-(y+187)/3072,(x+507)/2048,1-(y+5)/3072]
    cells.set(key,uv)
    return uv
  }
}

// Both advance information and the exit marker come from the simulation
// port, including the fork on the narrow upper connector at the Knot.
export function directions(b,max){
  const tile=sheet(b,max)
  function gantry(deck,s,dir,through,exit){
    const q=deck.sample(s),p=b.frame(q.x,q.z,q.nx*dir,q.nz*dir)
    const w=deck.halfAt?.(s,dir)??deck.width
    const narrow=deck.width===4
    const span=narrow?4.3:w+.26,l=narrow?-span:s<80||deck.length-s<80||deck===bridges[0]?-span:0
    const boards=[tile(...through)]
    if(exit)boards.push(tile(...exit))
    const width=Math.min(8.5,((span-l)+(boards.length>1?2:.5))/boards.length-.22)
    const h=width*.36
    const steelwork=(x,y,d,a,t,g,tint=steel)=>p.box(x,q.y+y,d,a,t,g,tint,b.metal)
    for(const u of [l,span]){
      steelwork(u,3.57,0,.25,7.15,.31)
      steelwork(u,1.04,0,.42,.41,.5,shadow)
      steelwork(u,5.44,0,.34,.21,.4)
    }
    for(const y of [6.15,7.31])steelwork((span+l)*.5,y,0,span-l+.6,.14,.2)
    if(max){
      const n=Math.ceil((span-l)/1.25)
      const joint=i=>p.at(l+(span-l)*i/n,q.y+(i%2?6.15:7.31),0)
      for(let i=0;i<n;i++)cable(b.metal,joint(i),joint(i+1),.1,steel)
    }
    for(const [i,uv] of boards.entries()){
      const u=(l<0&&!narrow?span*.5:(l+span)/2)+(i-(boards.length-1)/2)*(width+.19)
      const y=5.77+h/2
      steelwork(u,y,-.23,width+.1,h+.11,.21,shadow)
      p.wall(b.directions,u,q.y+y,-.346,width,h,uv,0xffffff,1.26)
      for(const k of sides){
        const x=u+k*width*.29
        steelwork(x,y,.16,.102,h+.12,.18)
        steelwork(x,y-h/2-.07,-.62,.107,.135,1.34)
        p.box(x,q.y+y-h/2,-1.19,.8,.098,.27,ice,b.lights)
        if(max)b.halo(p.at(x,q.y+y-h/2,-1.24),1.58,ice,.34)
      }
    }
    b.spill(p.at((l+span)/2,0,-4),12,ice,.58)
  }
  const blade=(road,dir,s)=>{
    if(road===highway)return ['GOTHAM  •  '+(dir>0?'EAST':'NORTH'),dir>0?'East End':'Narrows Br']
    if(road===bridges[1])return ['KANE ST','Sprang Br']
    if(road===artery){
      if(s<artery.crossLength)return ['CROSSTOWN',dir>0?'West Side':'East End']
      const east=artery.nameAt(s)!==artery.name
      return [east?'ESSEN-GORDON':'APARO EXPWY',
        dir>0?(east?'East End':'Port Adams'):(s<artery.crossLength+2400?'West Side':'Dixon Docks')]
    }
    return ['NORTH','Gotham Heights']
  }
  for(const road of [highway,...bay.roads])for(const port of road.ports){
    const {side,exit,s,station,name,number}=port
    const q=road.sample(s),p=b.frame(q.x,q.z,q.nx*side,q.nz*side)
    if(exit){
      const at=station-28*side
      gantry(road,at,side,blade(road,side,s),['KEEP RIGHT',name,number])
      // The gantry carries the directions. At the split, keep the
      // marker within the divider so a tall vehicle clears either side.
      p.box(road.width,q.y+.54,0,.46,1.08,.58,shadow,b.metal)
      for(const h of [.32,.61,.90])p.box(road.width,q.y+h,-.31,.42,.15,.08,amber,b.lights)
      b.halo(p.at(road.width,q.y+.9,-.4),2,amber,.59)
    }
  }
  for(const [s,dir,title,sub] of [
    [66,1,'GOTHAM EXPWY','Narrows Br'],[245,-1,'SEVENTH AVE','Park South'],
    [860,1,'NARROWS BR','East End'],[2540,-1,'GOTHAM EXPWY','Narrows Br'],
    [3510,1,'EAST END','Midtown'],[4300,1,'52ND ST','East Tunnel'],
    [4947,-1,'GOTHAM EXPWY','The Knot']
  ])gantry(highway,s,dir,[title,sub])
  for(const [s,dir,title,sub] of [
    [63,1,'APARO EXPWY','Dixon Docks'],[332,-1,'CROSSTOWN','Midtown'],
    [1560,1,'APARO SOUTH','Dixon Docks'],[1410,-1,'APARO NORTH','West Side'],
    [2370,1,'WATERFRONT','Port Adams'],[2650,-1,'QUAY • SLOW','Dixon Docks'],
    [4340,1,'ESSEN-GORDON','The Knot'],[5130,-1,'ESSEN-GORDON','Port Adams'],
    [6290,1,'48TH ST','Midtown'],[6890,-1,'ESSEN-GORDON','East End']
  ])gantry(artery,artery.crossLength+s,dir,[title,sub])
  gantry(artery,88,1,['CROSSTOWN','West Side'])
  gantry(artery,236,-1,['NEXT SIGNAL','Foundry Sq'])
  for(const ramp of bay.ramps){
    const {access}=ramp
    if(!access)continue
    const {at,end,side,exit}=access
    if(exit){
      const p=b.frame(end.x,end.z,0,-side)
      const width=ramp.halfAt(ramp.length-4)-.2
      p.strip(b.paint,0,-1.6,2*width,.36,.012,0xffffff)
      rampBracket(b,p.at(0,6.5,-4),gotham.river.centre)
      p.box(0,5.79,-4,3.86,1.5,.16,shadow,b.metal)
      p.wall(b.directions,0,5.79,-4.1,3.78,1.4,tile('CROSS TRAFFIC','Yield'),0xffffff,1.4)
      const back=b.frame(end.x,end.z,0,side)
      back.wall(b.directions,0,5.79,3.9,3.78,1.4,tile('ONE WAY','No entry',null,'wrong-way'),0xffffff,1.35)
      continue
    }
    // Drivers heading south turn right for the westbound ramp. The
    // northbound side sees the eastbound sign along the opposite curb.
    const p=b.frame(end.x,at.z,-side,0)
    const board=heading=>tile(heading,side>0?'West Side':'East End',null,false,1)
    p.box(.74,1.94,-55,.16,4.1,.16,steel,b.metal)
    p.wall(b.directions,.74,3.64,-55.11,4.5,1.73,board('RIGHT IN 50 m'),0xffffff,1.39)
    b.spill(p.at(.74,0,-55),11,ice,.55)
    // Keep the last direction panel above the turn. The driver can
    // use the full width of the corner, even with the rear swinging out.
    rampBracket(b,p.at(.25,6.81,-2),gotham.river.centre)
    p.box(.25,5.94,-2,4.59,1.82,.16,shadow,b.metal)
    p.wall(b.directions,.25,5.94,-2.11,4.5,1.73,board('CROSSTOWN'),0xffffff,1.39)
    b.spill(p.at(.25,0,-2),11,ice,.55)
  }
  for(const deck of bridges){
    gantry(deck,deck.length-248,1,['BRIDGE CLOSED','Turn around',null,true])
    const q=deck.line.at(-1),p=b.frame(q.x,q.z,q.nx,q.nz)
    const y=q.y
    for(let i=-8;i<=8;i++){
      const x=i*.9
      p.box(x,y+.56,0,.91,1.22,.52,i%2?0xf7f5e0:0xc63522,b.metal)
      p.box(x,y+1.2,0,.91,.14,.55,i%2?0xd63b22:0xfffaf0,b.lights)
      if(i%3===0){
        p.box(x,y+1.5,0,.25,.38,.23,amber,b.lights)
        b.halo(p.at(x,y+1.57,-.18),3.3,amber,1.09)
      }
    }
    for(const k of sides)p.box(k*2.55,y+2,0,.18,2.6,.23,steel,b.metal)
    p.wall(b.directions,0,y+3.17,-.18,7.2,2.71,tile('WORK ZONE','Road closed',null,true))
    b.spill(p.at(0,0,-3),14,amber,.93)
  }
}
