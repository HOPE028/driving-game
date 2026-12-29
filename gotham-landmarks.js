import {courtApron} from './gotham-stone.js'
import {workshop} from './gotham-masonry.js'
import {news} from './gotham-news.js'
import {theatre} from './gotham-theatre.js'
import {municipal} from './gotham-civic.js'
import {financial} from './gotham-financial.js'
import {towers} from './gotham-towers.js'
import {transit} from './gotham-transit.js'
import {parkland} from './gotham-parkland.js'
import {heritage} from './gotham-heritage.js'
import {narrows} from './gotham-narrows.js'
import {manors} from './gotham-manor.js'
import {mile} from './gotham-mile.js'
import {marina} from './gotham-marina.js'
import {east} from './gotham-east.js'
import {airfield} from './gotham-goodwin.js'
import {river} from './gotham-shoreline.js'
import {parkBank} from './gotham-vault.js'
import {marlowe} from './gotham-brick.js'
import {state} from './gotham-state.js'
import {mews} from './gotham-mews.js'
import {corners} from './gotham-corners.js'
import {yards} from './gotham-yards.js'
import {tubeWorks,foundry} from './gotham-factories.js'
import {bowery} from './gotham-bowery.js'
export {observationWheel} from './gotham-mile.js'
import {courtRadius} from './gotham-geography.js'

const stone=0xb5aca1
export const venues=Object.freeze({
  news,parkBank,tubeWorks,harborMill:foundry,marlowe,state,...mews,...corners,...airfield,...river,...yards,...east,...marina,...mile,...manors,...narrows,...heritage,
  ...parkland,...transit,...towers,...financial,...municipal,...theatre,...bowery
})

// Large landmarks yield between wings. The initial view and distant
// silhouettes still need the complete structure before they can draw.
function assemble(site,model,incremental=false){
  const parts=venues[site.kind](model)
  if(!parts?.next)return
  if(incremental)return parts
  while(!parts.next().done){}
}

export function landmark(b,site){
  const model=workshop(b,site,'shell',b.max)
  const {at,d,approach}=model
  const edge=courtRadius(site,0),reach=approach+1.5,end=courtRadius(site,reach)
  model.ground(0,d/2+.75,2*edge,d+1.5,stone,.018)
  courtApron(b.walk,at,edge,end,reach,stone,b.ultra)
  // On a dead end the street ribbon has a square cap but the tyre
  // test wraps around it. Continue just underneath to close the seam.
  if(site.landing){
    const len=site.landing-reach+1
    model.ground(0,len/2-site.landing,24,len,stone,-.016)
  }
  assemble(site,model)
}

export function distantLandmark(b,site){
  if(site.height>48)assemble(site,workshop(b,site,'far',false))
}

// The inner tile adds architectural relief. Colliders belong to the
// shell alone, so driving past a streaming boundary never moves a wall.
export function entrance(b,site,max,incremental=false){
  return assemble(site,workshop(b,site,'detail',max),incremental)
}
