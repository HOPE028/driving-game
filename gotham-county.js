import {parkPlan} from './gotham-trails.js'
import {position,metre,beaches,landmarks,lakes} from './gotham-geography.js'
import {nearest,offset,roadNetwork,closestStreet} from './gotham-network.js'
import {countyJunctions} from './gotham-junctions.js'
import {berths} from './gotham-shipping.js'
import {terminal} from './gotham-terminal.js'
import {countySurface} from './gotham-surface.js'
import {plunge} from './gotham-bay.js'

// The phone lists the starts but never needs to build a street graph.
// Even on desktop, defer the network until the driver chooses Gotham.
let survey,intersections,surface
function network(){return survey??=roadNetwork()}
function crossings(){return intersections??=countyJunctions(network())}
function physics(){return surface??=countySurface(network())}
function locate(x,z,level){return physics().locate(x,z,level)}

function place(id,name,route,u,v,sign,description){
  let entry
  function start(){
    if(entry)return entry
    const {main,streets}=network()
    const road=main.get(route)??streets.find(r=>r.name===route)
    const p=nearest(road,position(u,v))
    const lane=road.level?6.4:road.width>7?2.15:2.45
    const spawn={...offset(p,sign*lane),level:road.level,yaw:Math.atan2(-sign*p.nz,sign*p.nx)}
    return entry={spawn,road}
  }
  return {id,name,description,get layout(){return county},get spawn(){return start().spawn},get road(){return start().road}}
}

// A driveway ends head-on at its gate. A tiny rounding error to the left
// or right of its centre line must never turn the car back out of town.
function arrive(site,road,p){
  if(road.oneWay)return road.oneWay
  const x=site.x-p.x,z=site.z-p.z
  const side=site.landing?x*p.nz-z*p.nx:x*p.nx+z*p.nz
  return side>=0?1:-1
}

// Start outside the entrance, far enough back to approach at street speed.
function approachStart(id,title,kind,description){
  let start
  function approach(){
    if(start)return start
    const site=landmarks.find(site=>site.kind===kind)
    const {road,p}=closestStreet(network().streets,visit(site).spawn)
    const sign=arrive(site,road,p)
    const q=road.sample(Math.max(15,Math.min(road.length-15,p.s-80*sign)))
    const spawn={...offset(q,road.oneWay?0:sign*2.28),level:0,yaw:Math.atan2(-sign*q.nz,sign*q.nx)}
    return start={spawn,road}
  }
  return {id,name:title,description,get layout(){return county},get spawn(){return approach().spawn},get road(){return approach().road}}
}

export const countyStarts=[
  place('trigate','Trigate Bridge','trigate',159,301,1,
    'Cross Gotham River toward Arkham. At the far bank, stay on Trigate for the lights of Uptown or take Exit 9 to the island.'),
  approachStart('county-bowery','Bowery at night','club',
    'Look for the neon iceberg on Tribune Street. Follow the service roads through the Bowery.'),
  approachStart('county-wayne','Wayne Tower','wayne',
    'Approach the copper spires from Grand Circus, then follow the lights on Gotham Plaza.'),
  approachStart('county-neon','Theatre District','square',
    'Follow the light boards through Times Square and turn onto Theatre Row for the Orpheum.'),
  approachStart('county-narrows','The Narrows','asylum',
    'Drive beneath the iron arch at Arkham. Turn back to Asylum Road and follow the furnace glow to the foundry.'),
  approachStart('county-cathedral','Cathedral Quarter','cathedral',
    'Follow Third Avenue to the rose window and twin spires. Turn at Eighth Street for the north transept.'),
  approachStart('county-central','Central Station','central',
    'Take Central Avenue to the clock over the railway concourse. Follow the blue lights to Gotham General.'),
  approachStart('county-bank','Financial District','bank',
    'Find the painted shutters at Gotham National Bank. Follow Old Slip to the exchange.'),
  approachStart('county-civic','Civic Centre','hall',
    'Cruise along the colonnades of City Hall. Look for the clock tower on the way to the library.'),
  place('west-bank','West River Drive','West River Drive',239,413,1,
    'Southbound beside Gotham River. Keep the city on your left and the water on your right, then pass under Brown Bridge for West Beach.'),
  place('mile','Amusement Mile','Amusement Mile',377,187,1,
    'Follow the promenade east past the beach and the marina. The ramps by the gardens lead to Trigate.'),
  place('carmine','Cape Carmine','Beach Road',539,405,1,
    'Drive past the last bend onto the sand. The shallow edge throws spray. Turn back before the deep water.'),
  place('robinson','Robinson Park','Reservoir Drive',360,464,1,
    'Follow the lake south to Grand Circus and the Diamond District. Turn west to cross the park.'),
  place('brown','Brown Bridge','brown',138,618,1,
    'Head east across the river. Stay right for the Dixon Docks ramps or take the through lanes to Port Adams.'),
  place('aparo-south','Aparo South','aparo',224,476,1,
    'Sweep south above the west side. The Brown interchange splits toward the mainland and Downtown.'),
  place('adams','Port Adams','eastern',520,624,1,
    'Follow the elevated waterfront toward Blackgate and Sullivan. Exit 37 leads down to the causeway.'),
  place('yards','Tricorner Yards','Tricorner Yards',244,748,1,
    'Enter the freight terminal between the orange cranes, pass the rail siding or follow the beach to Gotham Harbor.'),
  place('quay','Tricorner Quay','Tricorner Quay',257,770,1,
    'Keep the finger piers on your right or turn up Lock Street to Cargo Avenue and the freight terminal.'),
  place('goodwin','Goodwin Airport','merchant',125,133,1,
    'Pass the Somerset interchange and climb Merchants Bridge to Bristol. Watch for the terminal barriers.'),
  place('somerset','Somerset','west',91,641,1,
    'Run north along the mainland. Take Brown or Trigate across the river, or stay on the motorway to Goodwin.'),
  place('kane','Robert Kane Bridge','trigate',550,227,-1,
    'Cross from Bristol to the city. Follow the expressway into Uptown or head south on Gotham Parkway.')
]

// Snap a destination to the road facing its entrance. A motorway
// running over the forecourt is never a passenger drop-off point.
function visit(site){
  let spawn
  const {kind,name,x,z,rx,rz,approach,depth}=site
  const ids={square:'square',prison:'institution',asylum:'asylum',circus:'circus'}
  const id=ids[kind]??(name==='Botanical Gardens'?'botanical':name)
  return {id,name,get spawn(){
    if(spawn)return spawn
    const d=approach+depth*.5
    const {road,p}=closestStreet(network().streets,{x:x-rz*d,z:z+rx*d})
    const sign=arrive(site,road,p)
    spawn={...offset(p,road.oneWay?0:sign*2.2),yaw:Math.atan2(-sign*p.nz,sign*p.nx),level:0}
    return spawn
  }}
}
// Route to the public road at the entrance. The ship and gate labels
// sit beyond the curb, where the trip planner has no driveable edges.
function freight(id,name,mark,approach){
  let spawn
  return {id,name,mark,freight:true,get spawn(){
    if(spawn)return spawn
    const {road,s,side}=approach(network())
    const p=road.sample(s)
    return spawn={...offset(p,side*2.15),yaw:Math.atan2(-side*p.nz,side*p.nx),level:0}
  }}
}
const quays=berths.map(({pier,ship,number})=>{
  const mark={x:pier.x+pier.nx*pier.length,z:pier.z+pier.nz*pier.length}
  return freight('pier-'+number,'Pier '+number+' · '+ship.name,mark,n=>n.docks.byPier.get(pier))
})
const gates=terminal.filter(t=>t.type==='gate').sort((a,b)=>a.number-b.number).map(gate=>
  freight('gate-'+gate.number,'Gate '+gate.number,gate,n=>{
    const access=gate.number===7
    const road=n.streets.find(r=>r.name===(access?'Gate 7 Rd':'Tricorner Yards'))
    return {road,s:nearest(road,gate).s,side:access?-1:-gate.s}
  }))

// The printed name belongs on the water. Navigation stops at the
// public road outside the shortest connected entrance to each walk.
function lakeVisit({name,points},pond){
  const mark={x:0,z:0}
  for(const p of points){
    mark.x+=p.x/points.length
    mark.z+=p.z/points.length
  }
  let spawn
  return {id:name,name,pond,mark,get spawn(){
    if(spawn)return spawn
    const gate=parkPlan(network()).lakeGates[pond]
    const {road,p}=closestStreet(network().streets,gate)
    const side=arrive(gate,road,p)
    return spawn={...offset(p,side*2.2),yaw:Math.atan2(-side*p.nz,side*p.nx),level:0}
  }}
}

export const countyPlaces=[
  ...quays,...gates,
  ...landmarks.map(visit),
  ...lakes.map(lakeVisit),
  place('dixon-wharf','Dixon Docks','Dixon Docks',209,579,1),
  place('diamond','Diamond District','Diamond Avenue',389,470,1),
  place('marina','Rogers Yacht Basin','Rogers Yacht Basin',458,242,1),
  place('robins','Robbinsville','Carmine Drive',527,393,1),
  place('arch','Robinson Arch','West Park 1 St',296.85,474,1),
  place('civic-park','Sheldon Park','Sheldon Drive',537,272,1),
  place('ocean','Ocean Avenue','Ocean Avenue',414,184,1),
  place('esplanade','Harbor Esplanade','Harbor Esplanade',545,610,1),
  place('ferry','Ferry Landing','West River Drive',201,463,1),
  place('mariner','Mariner Point','West River Drive',184,536,1),
  place('bristol','Bristol','Bristol Pike',430,94,1),
  place('manor','Wayne Manor Road','Wayne Manor Road',510,42,1),
  place('merchant-span','Merchants Bridge','merchant',240,78,1),
  place('essen','Essen-Gordon Expressway','crosstown',388,296,1),
  place('port-slip','Gotham Parkway','eastern',482,405,1),
  place('sullivan','Sullivan Island','Sullivan Bridge',405,690,1),
  place('paris','Paris Island','Paris Bridge',366,708,1),
  ...beaches.map(({name,point,length})=>({id:name,name,spawn:point(length/2,-5)}))
]

const tour=(name,...ids)=>({name,stops:ids.map(id=>[...countyStarts,...countyPlaces].find(p=>p.id===id))})
const drives=[
  tour('River trade','Gotham Light & Power','Somerset Customs Hall','brown','Port Adams Station','institution'),
  tour('After hours','Fifth Avenue Printworks','Iceberg Lounge','Gotham National Bank','Port Adams Service Station'),
  tour('Freight by night','Port Adams Station','brown','Dixon Docks Crane Hall','dixon-wharf','Tricorner Roundhouse','quay'),
  tour('East End lights','East Market Hall','Sheldon Park Observatory','Rogers Yacht Club','robins','Cape Carmine Lighthouse','carmine'),
  tour('From sail to steam','Rogers Yacht Club','Amusement Mile Arcade','Amusement Wheel','West River Ferry Terminal','dixon-wharf'),
  tour('Bristol at midnight','Goodwin Aircraft Hangars','Goodwin Tower','Goodwin Terminal','merchant-span','bristol','Wayne Manor'),
  tour('Across the Narrows','Gotham University','Narrows Foundry','asylum','botanical'),
  tour('Game night','Gotham Stadium','Reservoir Gatehouse','Gotham Central Station','Gotham Plaza'),
  tour('Last train','54th Street Elevated Station','Gotham Central Station','Gotham General Hospital'),
  tour('Closing bell','Gotham Stock Exchange','Gotham National Bank','GCPD Headquarters','Gotham Courthouse'),
  tour('Night shift','Tribune Press Works','Iceberg Lounge','Bowery Market','Chinatown Gate'),
  tour('Civic lights','Gotham Public Library','Gotham Courthouse','Gotham City Hall','Gotham Plaza'),
  tour('Opening night','Iceberg Lounge','square','Diamond Tower','Orpheum Theatre','Gotham Opera House','Gotham Plaza'),
  tour('Three bridges at night','brown','robinson','mile','kane','bristol','merchant-span','goodwin'),
  tour('West River to the beach','west-bank','ferry','mariner','West Beach'),
  tour('Aparo to the docks','trigate','asylum','aparo-south','dixon-wharf','yards'),
  tour('Harbor and islands','adams','institution','sullivan','paris','yards'),
  tour('Gotham after dark','mile','Amusement Wheel','Amusement Mile Arcade','Gotham Cathedral','Gotham Museum','botanical','asylum','Gotham University'),
  tour('Under the towers','Heights Tower','Uptown Exchange','Wayne Tower','Diamond Tower','Gotham Plaza','Port Adams Station'),
  tour('Park lights','West Park Bank','arch','Reservoir Gatehouse','Robinson Pavilion','circus'),
  tour('Robinson Park to the beach','robinson','circus','essen','robins','carmine')
]

const centre=position(327,470)
const h=metre*966,w=h*4980/4027
export const county={
  id:'gotham',county:true,surface:'asphalt',night:true,rightHand:true,
  chart:[centre.x-w/2,centre.z-h/2,w,h],starts:countyStarts,places:countyPlaces,drives,
  get network(){return network()},
  get junctions(){return crossings()},
  get pavement(){return physics()},
  get spawn(){return countyStarts[0].spawn},
  get highway(){return network().main.get('trigate')},
  get routes(){return network().lines.map(r=>r.line)},
  get centerline(){return [this.sample()]},
  bay:{plunge,guide(add){crossings().guide(add)}},
  guideRoads(){},
  ramps:[],roads:[],nodes:[],length:0,halfWidth:8.55,
  locate,wallContact:(car,damage)=>physics().wallContact(car,damage),
  heightNear(x,z,level){const r=locate(x,z,level);return r.baseY+r.height},
  district(x,z,level){return locate(x,z,level).name},
  trafficLevel:car=>car.level??0,barrierMaterial:()=>'concrete',tunnelShade:()=>0,
  sample(){
    const p=countyStarts[0].spawn
    return {...p,s:0,nx:Math.cos(p.yaw),nz:-Math.sin(p.yaw),halfWidth:13.65,left:13.65,right:13.65}
  }
}
