import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'

// Survey numbers depend on how many other roads have been drawn first.
function crossing(...names){
  const hits=county.junctions.nodes.filter(n=>names.every(k=>n.arms.some(a=>k===a.road.name)))
  assert.equal(hits.length,1,names.join(' / '))
  return hits[0]
}

export const museum=crossing('Museum Row','Old Gotham Road')
export const adamsFork=crossing('Port Adams 6 Ave','Port Avenue')
export const courtSites=[crossing('Tribune Street','Old Slip'),crossing('Founders Bridge','East River Road')]
