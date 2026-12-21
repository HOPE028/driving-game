import {city} from './city-layout.js'
import {decks,circles} from './city-routes.js'

// Keep the same lane and heading as the local traffic. Pick from the
// actual road samples so the launch points follow any future road edits.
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
  {id:'coast',name:'Shrine Coast',spawn:lane('Shrine Coast',.115),
    description:'Wind along the water past vermilion torii gates.'},
  {id:'maple',name:'Maple Pass',spawn:lane('Maple Pass',.29),
    description:'Climb from the city to the temple turnaround.'},
  {id:'hinoki',name:'Hinoki Pass',spawn:lane('Hinoki Pass',.22),
    description:'Descend the forest switchbacks through a mountain tunnel.'},
  {id:'inari',name:'Inari Valley',spawn:lane('Inari Valley',.09),
    description:'Thread the farm roads and follow the bends to the mill.'},
  {id:'nishi',name:'Nishi Expressway',spawn:lane('Nishi Expressway',.45),
    description:'Take the elevated bypass around the western hills.'},
  {id:'hoshino',name:'Hoshino Bridge',spawn:lane('Hoshino Bridge',.34),
    description:'Drive under the red arches towards Lantern Circle.'},
  {id:'market',name:'Fish Market',spawn:lane('Fish Market',.19),
    description:'Cruise past the morning stalls and fishing boats to the pier.'},
  {id:'pier',name:pier.name,spawn:{x:pier.x,z:pier.z,yaw:0},
    description:'Warm the tires on the open pad. Traffic keeps to the rim.'}
]
export const trafficChoices=[['empty','Off'],['quiet','Light'],['normal','Normal'],['rush','Rush hour']]
export const districtFor=id=>districts.find(d=>d.id===id)??districts[0]
export function citySetup(saved,defaults={}){
  return {
    district:districtFor(saved?.district).id,
    traffic:trafficChoices.some(([id])=>id===saved?.traffic)?saved.traffic:'normal',
    rain:typeof saved?.rain==='boolean'?saved.rain:defaults.rain===true,
    night:typeof saved?.night==='boolean'?saved.night:defaults.night===true,
    ultra:saved?.ultra===true
  }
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
  const {rain,night,ultra}=citySetup(prefs.cityDrive,prefs)
  const options={...prefs,rain,night}
  if(ultra){
    options.graphics=display.graphics??'max'
    options.rivalDetail=display.rivalDetail??'quality'
    options.mapDetail='max'
  }
  return options
}

const point=p=>Math.round(p.x)+','+Math.round(p.z)
export const streetPath=()=>city.roads.map(({a,b})=>'M'+point(a)+'L'+point(b)).join('')
export const scenicPath=(lines=city.routes)=>lines.map(line=>'M'+line.map(point).join('L')).join('')
export const chartBox=[-1830,-1620,3660,2960]
