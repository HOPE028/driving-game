// All dimensions are in metres, +Z south. The waterfront, connections,
// lane guidance and solid parapets use the same surveyed road stations.
import {roadLine,deckRails,deckSurface} from './city-deck.js'
import {roadSample} from './gotham-expressway.js'

const pt=(x,z)=>({x,z})
const offset=(p,u)=>({x:p.x+p.nx*u,z:p.z+p.nz*u,y:p.y})
const along=(p,k)=>pt(p.x+p.nz*k,p.z-p.nx*k)
const clamp=t=>Math.min(1,Math.max(0,t))
const smooth=t=>t*t*(3-2*t)
const near=(deck,x,z)=>deck.line.reduce((a,b)=>
  (b.x-x)**2+(b.z-z)**2<(a.x-x)**2+(a.z-z)**2?b:a)

function street(name,width,line,level=0){
  const length=line.at(-1).s
  const route=Object.assign([...line],{name,halfWidth:width,level})
  return {name,line,length,width,level,route,ports:[],sample:s=>roadSample(line,s)}
}

// The outside wall diverges out over the acceleration lane. Its next
// segment starts back at the nose of the fork. Keep the two edges at
// this station distinct so there is never a rail across the slip road.
function shoulders(deck){
  deck.halfAt=(s,side,other=s)=>{
    for(const p of deck.ports){
      if(p.side!==side||s<p.lo||s>p.hi||other<p.lo||other>p.hi)continue
      return deck.width+8*smooth(clamp(1-Math.abs(s-p.s)/(p.hi-p.lo)))
    }
    return deck.baseWidth?.(s)??deck.width
  }
}

// A port connects one direction of the main road to a one-way ramp.
// Use real samples for each end of a taper so stripes, rails and tires
// all agree to the centimetre, including on the curved approaches.
function port(deck,x,z,side,exit,number,taper=18){
  const p=near(deck,x,z),i=deck.line.indexOf(p)
  const other=deck.line[i+side*(exit?-taper:taper)]
  const q=offset(p,side*(deck.width+4))
  const end={...q,nx:p.nx*side,nz:p.nz*side,grade:p.grade*side}
  const gate={side,exit,number,s:p.s,end,station:other.s,
    lo:Math.min(p.s,other.s),hi:Math.max(p.s,other.s)}
  deck.ports.push(gate)
  // The third lane handles local exits. Travel along it before peeling
  // off, and blend in from the shoulder when the incline ends.
  const laneOffset=deck.width===4?0:deck.crossLength&&p.s<deck.crossLength?10:2
  gate.laneOffset=laneOffset
  gate.at=offset(other,laneOffset*side)
  const lane=deck.line.filter(q=>q.s>=gate.lo&&q.s<=gate.hi)
  gate.path=lane.map(q=>{
    const f=(q.s-other.s)/(p.s-other.s)
    return offset(q,side*(laneOffset+(deck.width+4-laneOffset)*smooth(f)))
  })
  if(side<0)gate.path.reverse()
  return gate
}

// Enter each ramp with the same longitudinal grade as the road it
// branches off. Blend into the independent bridge profile over 85 m.
function slip(name,from,to,curves,profile=[],level=0){
  const a=from.end,b=to.end
  const line=roadLine(a,curves,[[0,a.y],...profile,[1,b.y]])
  const length=line.at(-1).s
  for(const p of line){
    const first=p.s<length/2,d=first?p.s:p.s-length
    const t=Math.abs(d)/85
    if(t>=1)continue
    const grade=(first?a:b).grade
    p.y+=grade*d*(1-t)**2
    p.grade+=grade*(1-t)*(1-3*t)
    p.curvatureY+=grade*Math.sign(d)*(6*t-4)/85
  }
  const deck=street(name,4,line,level)
  deck.from=from
  deck.to=to
  from.name=name
  return deck
}

function lanes(add,deck,a,b,end=deck.length){
  const {line,name,ports}=deck
  for(const side of [-1,1]){
    // Continue in the inner lane across the junction at either end.
    // Only the turnaround at a closed span merges at the centre.
    function endpoint(at){
      const p=at===a?line[0]:at===b&&end===deck.length?line.at(-1):null
      return p?offset({...at,nx:p.nx,nz:p.nz},side*2):at
    }
    const stations=ports.filter(p=>p.side===side)
      .sort((p,q)=>p.station-q.station)
    const markers=[{at:a,station:0},...stations,{at:b,station:end}]
    if(side<0)markers.reverse()
    for(let i=1;i<markers.length;i++){
      const u=markers[i-1],v=markers[i]
      const mid=line.filter(p=>(p.s-u.station)*side>0&&(p.s-v.station)*side<0)
        .map(p=>{
          const approach=g=>g.laneOffset===10?smooth(clamp(1-Math.abs(p.s-g.station)/112)):0
          const lane=2+8*Math.max(approach(u),approach(v))
          const taper=end===deck.length?1:clamp((end-p.s)/18)
          return offset(p,side*lane*taper)
        })
      if(side<0)mid.reverse()
      add(deck.nameAt?.((u.station+v.station)/2)??name,u.at,v.at,[endpoint(u.at),...mid,endpoint(v.at)])
    }
  }
}

export const tideHeight=-5.8

// An elevated deck can span the river, dry land or both. Query the
// surface below the flight path, never the bridge we just left.
function landing(track,x,z){
  if(track.county)return track.pavement.offroad(x,z)
  const shore=track.river.surface(x,z)
  if(shore)return shore
  const {minX,minZ,maxX,maxZ}=track.bounds
  return {water:x<minX||x>maxX||z<minZ||z>maxZ,tide:tideHeight}
}

export function plunge(trial,gap){
  const {car,road,track}=trial
  const nx=gap?.nx??road.offshoreX??road.nx,nz=gap?.nz??road.offshoreZ??road.nz
  car.cancelRocket()
  car.throttle=car.brake=car.steering=0
  car.braking=false
  car.suspension.clearance=0
  const y=road.baseY+road.height
  const push=Math.max(0,3-car.vx*nx-car.vz*nz)
  car.vx+=nx*push
  car.vz+=nz*push
  return {
    elapsed:0,ended:false,nx,nz,tide:road.tide??tideHeight,fall:!!gap,
    step(dt){
      if(this.ended)return
      this.elapsed+=dt
      const t=this.elapsed,tour=track.tour
      // Keep the city running during the fall. The driver leaves the
      // collision solver as soon as the deck is clear.
      tour?.step(dt,trial)
      const fade=Math.exp(-dt*(this.entry!=null?this.land?21:10:.15))
      car.vx*=fade
      car.vz*=fade
      car.x+=car.vx*dt
      car.z+=car.vz*dt
      car.speed=Math.hypot(car.vx,car.vz)
      car.forwardSpeed*=fade
      car.rpm*=Math.exp(-dt*(this.entry!=null?6:1))
      let baseY=y-4.905*t*t
      if(this.entry==null){
        const site=gap?landing(track,car.x,car.z):road
        const land=!!gap&&!site.water&&!site.shallow
        this.tide=land?(site.baseY??0)+(site.height??0):site.tide??tideHeight
        if(baseY<=this.tide){
          this.entry=t
          this.land=land
          const speed=Math.hypot(car.speed,t*9.81)
          if(land){
            trial.impact(0,-car.spec.length*.3,speed,'concrete',car.speed)
            tour?.props?.debris?.burst?.('car',car.x,this.tide+.32,car.z,nx,nz,speed,false,null,0)
            tour?.incidents?.impact({x:car.x,z:car.z,closing:speed,slide:car.speed},this.tide,null,car)
          }else{
            this.splash={x:car.x,z:car.z,vx:car.vx,vz:car.vz,speed}
            trial.onContact?.(0,0,speed,'water',0)
          }
        }
      }
      const wet=this.entry==null?-1:t-this.entry
      const pitch=Math.min(.52,.29*t*t)
      car.suspension.crashPitch=-pitch*(this.land?Math.exp(-7*wet)*Math.cos(14*wet):1)
      if(wet>=0)baseY=this.land?this.tide+.38*Math.abs(Math.sin(13*wet))*Math.exp(-5*wet):
        Math.min(y,this.tide)-2.3*(1-Math.exp(-4.6*wet))
      car.groundY=car.bottomY=baseY
      car.suspension.road=trial.road={...road,baseY,height:0,grade:0,splash:this.splash,wet:this.land?-1:wet}
      if(wet>.92){
        this.ended=true
        car.vx=car.vz=car.speed=car.forwardSpeed=car.rpm=0
      }
    }
  }
}

// Diamond ramps leave the deck parallel to the through lanes. Each lands
// on a side street between two intersections. A shared node at each pair
// of ramp feet lets navigation turn off the avenue in the correct direction.
function crosstownRamps(artery,ramps,rows,quays){
  function access(x,half,name,offset,taper,westExit,eastExit){
    for(const side of [1,-1])for(const exit of [true,false]){
      const number=side>0?westExit:eastExit
      if(exit&&!number)continue
      // Ninth is the western edge. There is no feeder beyond it.
      if(!exit&&x===rows[0][0].x&&side===1)continue
      const dir=side*(exit?1:-1)
      const fork=port(artery,x+dir*offset,quays.centre,side,exit,exit?number:null,taper)
      const at=quays.junction(x,side)
      const end={x:x+dir*half,z:at.z,y:0,nx:0,nz:-side,grade:0}
      const gate={at,end,path:exit?[end,at]:[at,end]}
      const from=exit?fork:gate,to=exit?gate:fork
      const reach=(offset-half)/3
      const ramp=slip(exit?name:'Crosstown Expressway',from,to,[
        [along(from.end,reach),along(to.end,-reach),to.end]
      ],[],4)
      ramp.access={at,end,exit,side,name,number:exit?number:null}
      // Flare the kerb returns for a long car turning from the outside
      // lane. The rails and asphalt follow the same radius at the mouth.
      const distance=s=>exit?ramp.length-s:s
      ramp.halfAt=s=>4+(quays.mouth-4)*smooth(clamp(1-distance(s)/18))
      // Carry the low curb around the turn. The first full-height
      // parapet starts one segment in, past the front bumper sweep.
      const setback=distance(exit?ramp.line.at(-2).s:ramp.line[1].s)
      ramp.apron=s=>distance(s)<setback
      ramp.opening=(a,b)=>ramp.apron((a.s+b.s)/2)
      ramp.accept=(x,z,level)=>dir*(x-end.x)>=0&&
        (level===4||Math.abs(x-end.x)<56||!quays.streetBelow(x,z,3))
      ramps.push(ramp)
    }
  }
  access(rows[0][0].x,8,'Ninth Avenue',196,11,'13',null)
  access(rows[0][2].x,10,'Seventh Avenue',206,11,'14','15')
  access(rows[0][5].x,8,'River Drive',231,11,'16','16')
  access(1336,8,'Market Street',207,11,'17','18')
}

export function harbour(rows,highway,quays){
  const a=quays.terminal,b=rows[11][5],kane=rows.at(-1)[2]
  const begin=pt(a.x,a.z+8),west=pt(rows[0][0].x-8,quays.centre)
  const east=pt(b.x+8,b.z),south=pt(kane.x,kane.z+8)
  const entrances=[
    {node:a,mouth:begin,dx:0,dz:1},{node:b,mouth:east,dx:1,dz:0},
    {node:kane,mouth:south,dx:0,dz:1}
  ]
  // Follow the west river wall, swing past Dixon Docks and climb across
  // the shipping channel. The east approach drops between the two stacks
  // of the Knot and returns to the grid through the warehouse district.
  const cross=roadLine(begin,[
    [pt(1810,-830),pt(1810,-745),pt(1810,-650)],
    [pt(1810,-493),pt(1682,west.z),pt(1525,west.z)],
    [pt(846,west.z),pt(112,west.z),west]
  ],[[0,0],[.009,0],[.125,12.5],[1,12.5]])
  const crossLength=cross.at(-1).s
  const shore=roadLine(west,[
    // Continue through the west abutment on a common tangent. Levelling
    // out here made a short reverse bend in the middle of the descent.
    [pt(-653,west.z),pt(-725,-348.9),pt(-815,-321.9)],
    [pt(-1015,-261.9),pt(-1210,-178),pt(-1210,36)],
    [pt(-1210,198),pt(-1210,325),pt(-1210,508)],
    [pt(-1210,756),pt(-1045,899),pt(-839,1004)],
    [pt(-700,1075),pt(-598,1100),pt(-462,1100)],
    [pt(-358,1100),pt(-281,1100),pt(-180,1100)],
    [pt(132,1100),pt(270,1290),pt(620,1290)],
    [pt(805,1290),pt(970,1290),pt(1120,1290)],
    [pt(1440,1290),pt(1550,1159),pt(1790,1010)],
    [pt(2030,861),pt(2214,789),pt(2214,590)],
    [pt(2214,406),pt(2064,b.z),pt(1860,b.z)],
    [pt(1480,b.z),pt(1150,b.z),east]
  ],[[0,12.5],[.11,8],[.18,4],[.28,0],[.46,0],[.54,17],
    [.62,17],[.71,6],[.79,11],[.91,11],[.99,0],[1,0]])
  for(const p of shore)p.s+=crossLength
  const artery=street('Aparo Expressway',14,[...cross.slice(0,-1),...shore])
  Object.assign(artery,{a,b,crossLength})
  // Keep the height identifier on the route too. Crash recovery and
  // the minimap both work with route samples rather than deck objects.
  const adams=near(highway,1450,.8).s
  highway.upperLevel=5
  artery.upperLevel=4
  highway.levelAt=highway.route.levelAt=s=>Math.abs(s-adams)<48?highway.upperLevel:0
  artery.levelAt=artery.route.levelAt=s=>s<crossLength+60?artery.upperLevel:0
  artery.accept=(x,z,level)=>z>=begin.z&&(level===4||
    z>quays.centre+50||x<west.x||x>1592||!quays.streetBelow(x,z,3))
  artery.route.unshift(a)
  artery.route.push(b)
  artery.baseWidth=s=>8+6*clamp(Math.min(s,artery.length-s)/155)
  const change=near(artery,940,1290).s
  artery.nameAt=s=>s<crossLength?'Crosstown Expressway':s>change?'Essen-Gordon Expressway':artery.name

  // The old bascule spans have been closed for repairs. A level apron
  // before each barricade leaves room for a long-wheelbase car to turn.
  const rob=street('Robinson Bridge',8,roadLine(pt(-1415,243),[
    [pt(-1580,243),pt(-1784,217),pt(-2000,217)]
  ],[[0,6],[.48,16],[1,16]]))
  const sprang=street('Sprang Bridge',8,roadLine(south,[
    [pt(0,792),pt(0,900),pt(0,1155)],
    [pt(0,1425),pt(124,1610),pt(124,1900)]
  ],[[0,0],[.14,0],[.41,21],[.72,24],[1,24]]),1)
  sprang.route.unshift(kane)
  const bridges=[rob,sprang],caps=[]
  for(const bridge of bridges){
    const p=bridge.line.at(-1)
    bridge.stop=bridge.sample(bridge.length-66)
    caps.push({a:offset(p,-8),b:offset(p,8)})
  }
  const incoming=port(artery,-1210,90,1,true,'1')
  const outgoing=port(artery,-1210,403,1,false)
  const abutment=rob.line[0]
  const out={at:abutment,end:{...offset(abutment,4),grade:0},path:[]}
  const back={at:abutment,end:{...offset(abutment,-4),grade:0},path:[]}
  const kaneWest=port(sprang,0,783,1,true,'5')
  const kaneNorth=port(sprang,0,780,-1,false)
  const docks=port(artery,-345,1100,-1,false)
  const midtown=port(artery,337,1227,-1,true,'4')
  const north=port(artery,1920,931,1,true,'8')
  const narrows=port(highway,2020,-789,-1,false)
  const channel=port(highway,1230,1,-1,true,'9')
  const westbound=port(artery,1030,1290,-1,false)
  const ramps=[
    slip(rob.name,incoming,out,[[along(incoming.end,97),pt(-1308,239),out.end]]),
    slip('Dixon Docks',back,outgoing,[[pt(-1306,247),along(outgoing.end,-103),outgoing.end]]),
    slip('Dixon Docks',kaneWest,docks,[[along(kaneWest.end,163),along(docks.end,-194),docks.end]]),
    slip('Kane Street',midtown,kaneNorth,[[along(midtown.end,214),along(kaneNorth.end,-184),kaneNorth.end]]),
    slip('Narrows Bridge',north,narrows,[
      [along(north.end,203),pt(2410,713),pt(2410,343)],
      [pt(2410,-79),along(narrows.end,-339),narrows.end]
    ],[[.36,18],[.62,18]]),
    slip('The Knot',channel,westbound,[
      [along(channel.end,272),pt(1725,171),pt(1725,510)],
      [pt(1725,918),along(westbound.end,-341),westbound.end]
    ],[[.36,34],[.58,34]],2)
  ]
  // Complete the Kane Street interchange with two opposing loop ramps.
  // One climbs onto the bridge approach towards town. The other comes
  // down to the eastbound carriageway without crossing a median.
  const inbound=port(artery,73,1144,1,true,'3')
  const seventh=port(sprang,4,1260,-1,false)
  const portAdams=port(sprang,4,1250,1,true,'6')
  const coast=port(artery,-132,1103,1,false)
  ramps.push(
    slip('Seventh Avenue',inbound,seventh,[
      [along(inbound.end,87),pt(313,1283),pt(313,1375)],
      [pt(313,1573),along(seventh.end,-310),seventh.end]
    ],[],1),
    slip('Port Adams',portAdams,coast,[
      [along(portAdams.end,247),pt(-332,1510),pt(-332,1320)],
      [pt(-332,1187),along(coast.end,-124),coast.end]
    ],[],1)
  )

  // Two parallel flyovers with a collector on each flank. The northbound
  // road ducks under the ship channel first, then rises over 48th Street.
  const flyover=ramps[5]
  const shoal=port(artery,875,1290,1,true,'7')
  const heights=port(highway,2020,-510,-1,false)
  const trunk=slip('Gotham Heights',shoal,heights,[
    [along(shoal.end,224),pt(1260,1378),pt(1460,1225)],
    [pt(1660,1072),pt(1760,797),pt(1760,500)],
    [pt(1760,182),pt(2100,65),pt(2100,-212)],
    [pt(2100,-338),along(heights.end,-140),heights.end]
  ],[[.215,2],[.32,2],[.59,32],[.73,32]],3)
  const eastEnd=port(artery,1235,b.z,-1,true,'10')
  const transfer=port(flyover,1699,691,1,false)
  const bypass=port(trunk,1760,645,1,true,'11')
  const storage=port(artery,1980,337,-1,false)
  const uptown=port(artery,2015,341,1,true,'12')
  const river=port(trunk,1940,106,1,false)
  ramps.push(trunk,
    slip('West Side',eastEnd,transfer,[[along(eastEnd.end,252),along(transfer.end,-221),transfer.end]],[],2),
    slip('East End',bypass,storage,[[along(bypass.end,180),along(storage.end,-117),storage.end]],[],3),
    slip('Gotham Heights',uptown,river,[[along(uptown.end,160),along(river.end,-157),river.end]],[],3))
  crosstownRamps(artery,ramps,rows,quays)
  const roads=[artery,...bridges,...ramps]
  for(const deck of [highway,...roads])if(deck.ports.length)shoulders(deck)
  // Only the two low quay sections have unprotected edges. A raised lip
  // warns the outside tires before the centre of the chassis leaves land.
  const beaches=[[-900,974,-760,1040],[-735,1052,-305,1100]].map(([x,z,u,v])=>
    [near(artery,x,z).s,near(artery,u,v).s])
  artery.quay=s=>beaches.some(([lo,hi])=>s>=lo&&s<=hi)
  artery.opening=(p,q,side)=>side>0&&artery.quay((p.s+q.s)/2)
  const divided=(line,p)=>line===artery.line?p.s>80&&p.s<artery.length-80:
    line===sprang.line&&p.s>65&&p.s<sprang.length-130
  for(const deck of [highway,...roads]){
    if(deck.access?.exit)deck.yieldNode=deck.sample(deck.length-1.6)
    deck.describe=r=>{
      if(deck===artery)r.name=artery.nameAt(r.s)
      if(deck.yieldNode){
        r.yieldAt=deck.length-1.6
        r.yieldNode=deck.yieldNode
      }
      if(deck===sprang&&r.s<505)r.name='Kane Street'
      r.divided=deck===highway?r.s>80&&r.s<deck.length-80:divided(deck.line,r)
      if(deck.apron?.(r.s)&&Math.abs(r.lateral)>r.halfWidth-.46){
        r.height=.115
        r.surface='kerb'
        r.grip=.84
      }
      if(deck===artery&&r.lateral>13.54&&artery.quay(r.s)){
        r.height=.115
        r.surface='kerb'
        r.grip=.84
        r.water=r.lateral>14.32
      }
    }
  }
  let barriers
  const rails=()=>barriers??=deckRails(roads,[],divided,()=>false,caps)
  const approaches=[{a,b:artery.line[20]},{a:b,b:artery.line.at(-21)},{a:sprang.line[20],b:kane}]
  function guide(add){
    lanes(add,highway,highway.a,highway.b)
    lanes(add,artery,a,b)
    lanes(add,sprang,kane,sprang.stop,sprang.length-66)
    // Hand the separate lanes back to the two approach curves at the
    // abutment, then turn in the open area before the closed span.
    for(const side of [-1,1]){
      const path=rob.line.filter(p=>p.s<rob.length-66).map(p=>offset(p,side*4))
      path.push(rob.stop)
      if(side===1)add(rob.name,abutment,rob.stop,path)
      else add(rob.name,rob.stop,abutment,path.reverse())
    }
    for(const deck of ramps){
      const {name,line,from,to}=deck
      const gates=[{at:from.at,station:-1,number:from.number},
        ...[...deck.ports].sort((a,b)=>a.station-b.station),{at:to.at,station:Infinity}]
      for(let j=1;j<gates.length;j++){
        const a=gates[j-1],b=gates[j]
        const path=line.filter(p=>p.s>=a.station&&p.s<=b.station)
        if(j===1)path.unshift(...from.path.slice(0,-1))
        if(j===gates.length-1)path.push(...to.path.slice(1))
        add(name,a.at,b.at,path,0,j===1?from.number:null)
      }
    }
  }
  return {artery,bridges,ramps,roads,entrances,approaches,guide,beaches,plunge,
    routes:roads.map(r=>r.route),surface:deckSurface([highway,...roads]),
    contact:(car,damage)=>rails().contact(car,damage),rails:()=>rails().rails}
}
