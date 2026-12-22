import {blockProfile,towerPlans,parkResidences} from './gotham-profiles.js'
import {metre,parkOutlook} from './gotham-geography.js'

// The survey address determines the entire elevation, including across a
// stream boundary. Nothing here depends on camera, detail level or load order.
export function hash(x,z){
  let v=Math.imul(x,0x1f123bb5)^Math.imul(z,0x5f356495)
  v=Math.imul(v^v>>>16,0x7feb352d)
  return (v^v>>>15)>>>0
}

// District, frontage rhythm, cladding swatches and typical uses. The four
// members of a row have different structure, proportions and street detail.
const stock={
  row:['Stoop','Mezzanine','Bay house','Townhouse'],
  brick:['Cold water flat','Loft','Tenement','Corner walkup'],
  terrace:['Garden flat','Gallery','Maisonette','Balcony block'],
  stone:['Mansion block','Arcade','Pension','Limestone hotel'],
  deco:['Wedding cake','Fluted tower','Lantern','Terrace office'],
  glass:['Curtain wall','Fin tower','Atrium','Ribbon office'],
  trade:['Workshop','Merchant house','Print shop','Arcade shop'],
  iron:['Cast iron loft','Textile mill','Department store','Foundry'],
  works:['Depot','Packing house','Cold store','Machine hall'],
  country:['Coach house','Lodge','Estate villa','Garden house']
}
export const families=Object.entries(stock).flatMap(([type,names])=>
  names.map((name,variant)=>({name,type,variant})))

const profiles={
  night:[6,7,1,3,4],civic:[3,4,4,5,7],village:[0,1,2,6,0],
  central:[4,5,5,3,6],harbor:[8,7,8,1,6],heights:[3,2,4,0,1],
  industrial:[8,7,1,8,7],garden:[0,2,3,9,2],coast:[2,6,3,1,6],
  estate:[9,9,0,9,2],suburb:[9,8,6,0,8]
}
const zones=[
  ['industrial','Foundry Way|Mooring Rd|Cargo Avenue|North Basin Rd|East Basin Rd|Slipway Rd|Keel St|Lock St|Shipwright St|Gate 7 Rd|Rivet St|Shipyard Rd'],
  ['night','Bowery|Chinatown|Chambers|Otisburg|Lincoln|Foundry|Tribune|Old Slip|Railroad'],
  ['central','Times Square|Theatre Row|Gotham Plaza|Fashion|Grand|Diamond|Design|Exchange|Garment|Plaza'],
  ['civic','Financial|Union|South Street|Town Hall|Civic|King|Waterloo|Customs|South Broadway'],
  ['industrial','Docks|Dixon|West Slip|Rail Slip|Narrows|Canal|Burnley|Arkham|Asylum|Tricorner|Power'],
  ['harbor','Port Adams|Drydock|Harbor|Port Avenue|Wharf|Pier|Seaport|Old Port|South Wharf|Blackgate|East Landing'],
  ['coast','Sprang|Sheldon|East End|East River|Robbinsville|Rogers|East Market|Amusement|Boardwalk|Beach|Cape|Carmine|Ocean|North Promenade'],
  ['garden','East Park|Lower Park|West Park|Park South|Park Lane|South Park|Gardens West|Upper West|Lake|Reservoir|Garden|Aparo'],
  ['heights','Bristol|Uptown|Cathedral|Gotham Heights|Hill|Old Gotham|Museum|Madison'],
  ['village','Grant|Gotham West|Upper Quay|East Village|Townsend|Broadway']
].map(([key,names])=>[key,new RegExp('^('+names+')( |$)')])
export function neighborhood(x,z,street=''){
  const u=x/metre+350,v=z/metre+470
  if(u<180)return 'suburb'
  if(v<140||u>583)return 'estate'
  for(const [id,re] of zones)if(re.test(street))return id
  if(v>690||v>540&&u>490)return 'harbor'
  if(v<320)return u>431?'coast':'heights'
  if(v>550)return u<278?'night':u>340?'central':'civic'
  return 'village'
}

const skin=[
  [1,2,0,1],[1,0,1,7],[7,2,7,0],[6,0,2,6],[2,6,4,0],
  [3,5,4,3],[1,7,0,2],[0,1,6,1],[1,7,0,1],[1,2,7,0]
]
const finishes=[
  [0xffdfcc,0xb9937c,0xe1c8b4,0xe5afa5,0xeeb48f,0xb89d9e],
  [0xffe6be,0xe1d1c6,0xdec1a2,0xc6cbdb,0xf4edde,0xe6ceac],
  [0xcbe2ff,0x9bcecc,0xd9d4fe,0x9cb2d0,0xb9e3ee,0xefdbb0]
]
const floorsByType=[[3,5],[4,9],[5,13],[6,15],[12,36],[14,46],[3,7],[3,8],[1,4],[2,4]]
const uses=[
  ['stoop','stoop','porch'],['stoop','store','porch'],['lobby','porch','lobby'],
  ['lobby','arcade','store'],['arcade','lobby','store'],['lobby','store','lobby'],
  ['store','store','cafe'],['store','freight','cafe'],['freight','yard','freight'],['porch','stoop','porch']
]
export function design(lot,district){
  const {seed,width:w,inner}=lot
  const roll=hash(seed,79),row=profiles[district]
  const residence=inner&&parkResidences.get(lot.address)
  let type=residence?(roll%2?4:5):row[roll%row.length]
  // Apartments above the perimeter shops form the lower tier of
  // the skyline. Narrow shopfronts and service lanes keep their roofs.
  if(!residence&&!lot.service&&w>=21&&(district==='garden'||district==='village')&&
    (roll>>>16)%10<6&&parkOutlook(lot.x,lot.z)>.21)type=(seed>>>6)%3===0?5:4
  if(w<14&&type>=3&&type<=5)type=seed%2?1:6
  if(w<11&&type===8)type=7
  const variant=(roll>>>9)%4,family=type*4+variant
  const tower=type===4||type===5
  const [lo,hi]=floorsByType[type]
  const neon=!inner&&district==='central'&&/^(Times Square|Theatre Row|Design Way)$/.test(lot.street)
  const billboard=!inner&&district==='central'&&(neon||(seed>>>4)%5===0)&&w>15
  const plan=inner?hash(seed,167):0
  const form=towerPlans[plan%towerPlans.length]
  const profile=residence?residence.profile:blockProfile(lot,type,roll,billboard,plan,form)
  const towerPlan=residence?residence.plan:profile?.group==='round'&&form!=='round'?form:null
  const pitch=profile?.pitch??(type===8?4.8:3.36)
  // Re-use the two marina podium dimensions and measured floor pitch.
  // The original round towers stay full height. The adjoining hotels
  // and offices give back whole storeys for their terraces and machinery.
  const floors=residence?residence.floors:towerPlan?profile.podium-1+Math.round((profile.stories-profile.podium)*(.62+((plan>>>8)%44)*.01)):
    profile?profile.stories-1:lo+(seed>>>13)%(hi-lo+1)
  const style=families[family].type
  const shape=(roll>>>20)%5,roof=(seed>>>7)%5
  const use=inner?'back':uses[type][(roll>>>15)%3]
  const grid=profile?profile.width/Math.round(profile.width/(type===8?4.4:3.2)):0
  const spacing=grid||[2.75,3.1,3.5,4.15][variant]*(type===8?1.35:1)
  const kind=skin[type][variant],columns=profile?.group==='office'?5*Math.max(1,Math.round(w/15)):Math.max(2,Math.round(w/spacing))
  const tone=finishes[kind===1?0:kind>=3&&kind<=5?2:1][(seed>>>20)%6]
  const height=4.85+floors*pitch
  const crown=profile?profile.podium>0:floors>5&&(tower||shape>1)
  // Keep the same property order for the many neighbouring facades.
  // Direct writes avoid a temporary object for each address.
  lot.district=district
  lot.family=family
  lot.style=style
  lot.variant=variant
  lot.shape=shape
  lot.roof=roof
  lot.use=use
  lot.kind=kind
  lot.tone=tone
  lot.columns=columns
  lot.floors=floors
  lot.height=height
  lot.crown=crown
  lot.neon=neon
  lot.billboard=billboard
  lot.docks=type===8
  lot.profile=profile
  lot.towerPlan=towerPlan
  if(residence)lot.parkTower=true
  const podium=profile?profile.podium-1:Math.round(floors*[.84,.75,.64,.79,.7][shape])
  lot.baseHeight=crown?4.85+podium*pitch:height
  return lot
}

// Give a business a 10 m cell. Permuting 16 rows and columns puts
// repetitions at least 150 m apart, including across a tile boundary.
const names=['Beacon','Marble','Harlow','Ivy','Fulton','Grand','Mercer','East End',
  'Union','Harbor','New Moon','Sterling','Seven','Westside','Orchid','Franklin']
const trades=['Coffee','Hotel','Optical','Deli','Florist','Records','Bistro','Tailors',
  'Pharmacy','Cinema','Books','Bakery','Hardware','Pizza','Market','Exchange']
export const businesses=names.flatMap(name=>trades.map(trade=>name+' '+trade))
export function businessAt(x,z){
  const i=Math.floor(x/10),j=Math.floor(z/10)
  // Mix both axes into the trade as well as the name, so a run of
  // adjacent addresses cannot all become bistros or hotels.
  const code=(Math.imul((i&15)+16*(j&15),107)+53)&255
  return code^(code>>>4)
}
