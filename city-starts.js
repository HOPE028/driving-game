import {countyStarts} from './gotham-county.js'
import {gotham} from './gotham-layout.js'
import {city,oldTown} from './city-layout.js'
import {decks,circles} from './city-routes.js'

// Keep the same lane and heading as the local traffic. Pick from the
// actual road samples so the launch points follow any future road edits.
// Favour a stretch with room to accelerate before the first steering input.
function lane(name,fraction){
  const {length,line}=decks.find(road=>road.name===name)
  const {x,z,nx,nz}=line.find(point=>point.s>=length*fraction)
  return {x:x-2*nx,z:z-2*nz,yaw:Math.atan2(-nz,nx)}
}
const pier=circles.find(h=>h.name==='Harbour Drift Pier')
export const districts=[
  {id:'central',name:'Hikari Central',spawn:city.spawn,
    description:'Follow the shopfronts north to the pagoda at Kōyō Circle.'},
  {id:'bay',name:'Bay Expressway',spawn:lane('Bay Expressway',.205),
    description:'Cross Minato Bridge on the high road over the bay.'},
  {id:'coast',name:'Shrine Coast',spawn:lane('Shrine Coast',.082),
    description:'Wind along the water past vermilion torii gates.'},
  {id:'maple',name:'Maple Pass',spawn:lane('Maple Pass',.153),
    description:'Climb from the city to the temple turnaround.'},
  {id:'hinoki',name:'Hinoki Pass',spawn:lane('Hinoki Pass',.08),
    description:'Climb through the forest, then descend to the mountain tunnel.'},
  {id:'inari',name:'Inari Valley',spawn:lane('Inari Valley',.135),
    description:'Thread the farm roads and follow the bends to the mill.'},
  {id:'nishi',name:'Nishi Expressway',spawn:lane('Nishi Expressway',.534),
    description:'Take the elevated bypass around the western hills.'},
  {id:'hoshino',name:'Hoshino Bridge',spawn:lane('Hoshino Bridge',.381),
    description:'Drive under the red arches towards Lantern Circle.'},
  {id:'market',name:'Fish Market',spawn:lane('Fish Market',.144),
    description:'Cruise past the morning stalls and fishing boats to the pier.'},
  {id:'pier',name:pier.name,spawn:{x:pier.x,z:pier.z,yaw:0},
    description:'Warm the tires on the open pad. Traffic keeps to the rim.'},
  {id:'oldtown',name:oldTown.name,spawn:{x:-2,z:-571,yaw:0},
    description:'Drive beneath paper lanterns to the temple hill. Try this street at night.'}
]
// Gotham has its own map. A district ID travels over the existing phone
// protocol, so a map change needs no second, potentially stale city ID.
const {highway,broadway,bay}=gotham
const [robinson,sprang]=bay.bridges
function expressStart(s,road=highway,u=2){
  const {x,z,nx,nz}=road.sample(s)
  return {x:x+u*nx,z:z+u*nz,yaw:Math.atan2(-nz,nx),level:road.levelAt?.(s)??road.level}
}
const a=broadway[5],b=broadway[6]
const leftTurn=Math.atan2(b.x-a.x,b.z-a.z)
const {crossLength}=bay.artery
const riverDrive=gotham.river.west-8.4
export const gothamDistricts=[
  {id:'river',name:'River Drive',spawn:{x:riverDrive,z:463,yaw:0},
    description:'Keep the river on your right. Turn left into Midtown, or take the right-hand ramp after 56th St for Crosstown East.'},
  {id:'cross',name:'Crosstown Expressway',spawn:expressStart(crossLength-1550,bay.artery),
    description:'Head west over the river. Stay right for Exit 14 to Seventh Avenue or continue above Midtown to Aparo.'},
  {id:'eastend',name:'East End',spawn:{x:1078,z:-871,yaw:Math.PI},
    description:'Follow Quay Street south past the waterfront apartments. Turn right at Park South to cross the river.'},
  {id:'gotham',name:'Times Square',spawn:gotham.spawn,
    description:'Keep right on Seventh Avenue. Follow EXPWY under the elevated train to the bridge.'},
  {id:'narrows',name:'Narrows Bridge',spawn:expressStart(1115),
    description:'Accelerate across the illuminated suspension bridge. The expressway returns via East Tunnel.'},
  {id:'east-tunnel',name:'East Tunnel',spawn:expressStart(highway.length-355),
    description:'Run west through the waterfront tunnel to 52nd Street and the Civic Center.'},
  {id:'civic',name:'Civic Center',spawn:{x:463,z:highway.east.z-2,yaw:Math.PI/2},
    description:'Pass the courthouse on your left. Turn south on Seventh to reach the theatres.'},
  {id:'broadway',name:'Broadway',spawn:{
    x:a.x+(b.x-a.x)/4-2*Math.cos(leftTurn),z:a.z+(b.z-a.z)/4+2*Math.sin(leftTurn),yaw:leftTurn-Math.PI},
    description:'Follow the diagonal to Times Square. Yield to traffic on the cross streets.'},
  {id:'park-south',name:'Park South',spawn:{x:147,z:highway.a.z-2,yaw:Math.PI/2},
    description:'Drive west along the park and turn right onto the expressway.'},
  {id:'aparo',name:'Aparo Expressway',spawn:expressStart(crossLength+590,bay.artery),
    description:'Follow the west river. Take Exit 1 for Robinson Bridge or continue to the docks.'},
  {id:'dixon',name:'Dixon Docks',spawn:expressStart(crossLength+2190,bay.artery),
    description:'Follow the quay past the cranes. Watch the low curb. A plunge into the harbor ends your drive.'},
  {id:'sprang',name:'Sprang Bridge',spawn:expressStart(710,sprang),
    description:'Climb out over the harbor. Knock down the cones and turn before the barricade.'},
  {id:'knot',name:'The Knot',spawn:expressStart(365,bay.ramps.find(d=>d.name==='The Knot'),0),
    description:'Take the high flyover above the East End, then merge west toward Kane Street.'}
].map(d=>({...d,layout:gotham}))
export const gothamLandmarks=[
  {name:'Crosstown East ramp',spawn:{x:riverDrive,z:gotham.river.centre+32}},
  {name:'Market Street',spawn:{x:1338,z:-521}},
  {name:'Adams underpass',spawn:{x:1448,z:-37}},
  {name:'Gotham Police HQ',spawn:{x:2,z:122}},
  {name:'Gotham National Bank',spawn:{x:70,z:highway.east.z-2}},
  {name:'Courthouse clock',spawn:{x:357,z:highway.east.z+2}},
  {name:'Orpheum Theatre',spawn:{x:-2,z:355}},
  {name:'54th Street railway',spawn:{x:-230,z:a.z+2}},
  {name:highway.name,spawn:expressStart(3040)},
  {name:robinson.name,spawn:robinson.stop},
  {name:'Kane Street',spawn:expressStart(156,sprang)},
  {name:'Essen-Gordon Expressway',spawn:expressStart(crossLength+4480,bay.artery)}
]
const gothamChoices=[...countyStarts,...gothamDistricts]
export const districtsFor=id=>gothamChoices.some(d=>d.id===id)?gothamChoices:districts
export const layoutForDistrict=id=>districtFor(id).layout??city
// A live drive can wrap a layout with its own spawn and tour. Fit every
// road, including detached bridge ends, in the same frame as the picker.
export function boundsFor(layout){
  if(layout.county)return layout.chart
  if(layout.id!=='gotham')return chartBox
  let l=-2230,t=-1825,r=2750,b=2202
  function include({x,z}){
    l=Math.min(l,x-180);r=Math.max(r,x+180)
    t=Math.min(t,z-205);b=Math.max(b,z+205)
  }
  for(const route of layout.routes)for(const p of route)include(p)
  for(const road of layout.roads){include(road.a);include(road.b)}
  const aspect=4980/4027,w=Math.max(r-l,(b-t)*aspect),h=w/aspect
  return [(l+r-w)/2,(t+b-h)/2,w,h]
}

export const trafficChoices=[['empty','Off'],['quiet','Light'],['normal','Normal'],['rush','Rush hour']]
export const districtFor=id=>districtsFor(id).find(d=>d.id===id)??districts[0]
export function citySetup(saved,defaults={}){
  return {
    district:districtFor(saved?.district).id,
    traffic:trafficChoices.some(([id])=>id===saved?.traffic)?saved.traffic:'normal',
    rain:typeof saved?.rain==='boolean'?saved.rain:defaults.rain===true,
    night:typeof saved?.night==='boolean'?saved.night:defaults.night===true,
    ultra:saved?.ultra===true
  }
}
// Old saves and phone launches include their own weather. The map picker
// keeps the district and traffic but always starts from the garage controls.
export function cityForMap(prefs,id){
  const setup=citySetup(prefs.cityDrive)
  if(id&&layoutForDistrict(setup.district).id!==id)setup.district=id==='gotham'?countyStarts[0].id:'central'
  setup.rain=prefs.rain
  setup.night=prefs.night
  setup.ultra=setup.ultra&&prefs.soloMap==='city'&&prefs.mapDetail==='max'
  return setup
}
export function validCitySetup(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const setup=citySetup(value)
  // A wheel loaded before the graphics upgrade has four fields.
  if(!Object.hasOwn(value,'ultra'))delete setup.ultra
  return Object.keys(value).length===Object.keys(setup).length&&
    Object.entries(setup).every(([key,v])=>Object.hasOwn(value,key)&&value[key]===v)
}
export function citySettings(prefs,display={}){
  const {rain,night,ultra,district}=citySetup(prefs.cityDrive,prefs)
  // Keep the user's Hikari time setting when returning from Gotham.
  const options={...prefs,rain,night:layoutForDistrict(district).night||night}
  if(ultra){
    options.graphics=display.graphics??'max'
    options.rivalDetail=display.rivalDetail??'quality'
    options.mapDetail='max'
  }
  return options
}

const point=p=>Math.round(p.x)+','+Math.round(p.z)
export const streetPath=(layout=city)=>layout.roads.map(({a,b})=>'M'+point(a)+'L'+point(b)).join('')
export const scenicPath=(lines=city.routes)=>lines.map(line=>'M'+line.map(point).join('L')).join('')
export const chartBox=[-1830,-1620,3660,2960]
