import assert from 'node:assert/strict'
import {test} from 'node:test'
import {county} from '../gotham-county.js'
import {parcels,overlaps} from '../gotham-lots.js'
import {families,businesses} from '../gotham-design.js'
import {landAt} from '../gotham-geography.js'

test('street and interior lots retain unique addresses, distinct elevations and stable ownership',()=>{
  const net=county.network
  const near=new Map(),ids=new Set(),shapes=new Set(),shops=new Set(),types=new Set(),zones=new Set()
  const key=(x,z)=>x+z*65536
  const grid=n=>Math.floor(n/96)
  const tiles=new Map()
  for(const street of net.streets)for(const p of street.line){
    const x=Math.floor(p.x/240),z=Math.floor(p.z/240)
    for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++)tiles.set(key(i,j),[240*i+120,240*j+120])
  }
  let width=0,low=0,total=0,inner=0
  for(const [x,z] of tiles.values())for(const lot of parcels(net,x,z,240)){
    const id=lot.address
    assert.ok(!ids.has(id),id)
    ids.add(id)
    assert.ok(landAt(lot.x,lot.z))
    assert.ok(lot.baseHeight<=lot.height&&lot.baseHeight>0)
    assert.ok(lot.width>4&&lot.depth>10)
    const i=grid(lot.x),j=grid(lot.z)
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const other of near.get(key(a,b))??[]){
      assert.ok(!overlaps(lot,other),id+' overlaps '+other.address)
    }
    if(!near.has(key(i,j)))near.set(key(i,j),[])
    near.get(key(i,j)).push(lot)
    total++
    if(lot.inner)inner++
    else{
      if(lot.brand!=null)shops.add(businesses[lot.brand])
      zones.add(lot.district)
      types.add(lot.family)
      shapes.add([lot.family,lot.use,lot.columns,lot.crown?lot.shape:'flat',lot.floors].join('/'))
      if(lot.width<15)low++
      if(lot.width>35)width++
    }
  }
  console.log({total,inner,wide:width,narrow:low,families:types.size,elevations:shapes.size,shops:shops.size})
  assert.equal(types.size,families.length)
  assert.ok(zones.size>=10&&types.size>=40&&shapes.size>=1000)
  assert.ok(shops.size>=150&&!shops.has(undefined))
  assert.ok(low>900&&width>500&&total>25000)
})
