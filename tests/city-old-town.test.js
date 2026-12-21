import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {city,oldTown} from '../city-layout.js'
import {shopDirectory} from '../city-art.js'
import {townHouse,festival} from '../city-old-town.js'
import {CityProps} from '../city-props.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
hook.deregister()

test('shop choices exclude the neighbours and facing storefronts but allow the next block',()=>{
  const pick=shopDirectory(),frame=streets({})
  const west=frame(-8,-580,0,-1),east=frame(8,-596,0,1)
  assert.equal(pick(west,0,5),5)
  const second=pick(west,9,5)
  assert.notEqual(second,5)
  const opposite=pick(east,12,5)
  assert.ok(opposite!==5&&opposite!==second)
  assert.equal(pick(west,56,5),5)
  assert.equal(pick(east,16,5,true),5)
  assert.equal(pick(frame(0,-528,1,0),-5,5),5)
  assert.notEqual(pick(frame(0,-512,-1,0),5,5),5)
})

test('Shirakawa follows the existing roads on both sides of Hikari-dori',()=>{
  assert.equal(city.district(city.spawn.x,city.spawn.z),undefined)
  for(const [a,b] of oldTown.lines){
    for(let i=0;i<=100;i++){
      const x=a.x+(b.x-a.x)*i/100,z=a.z+(b.z-a.z)*i/100
      assert.equal(city.district(x,z),oldTown.name)
      assert.equal(city.locate(x,z).surface,'asphalt')
    }
  }
})

function row(max){
  const b={timber:new Batch('shops'),props:new Batch('beams'),relief:new Batch('boards'),
    craft:shopDirectory(),solids:new CityProps(),sidewalks:{shop(){}}}
  const frame=streets(b),heights=[]
  for(const side of [-1,1]){
    const p=frame(side*8,-590,0,side)
    for(let i=-5;i<=9;i++){
      const u=side*i*18,h=townHouse(b,p,u,5,17.8,15,true,max)
      heights.push(h)
      const [x,,z]=p.at(u,0,12.5)
      b.solids.addBox(x,z,15,17.8,h)
    }
  }
  const timber=b.timber
  assert.ok(timber.pos.every((v,i)=>Number.isFinite(v)&&(i%3!==0||Math.abs(v)>10)))
  assert.ok(timber.coords.every(v=>v>=0&&v<=1))
  const first=timber.pos.length
  festival(b,frame,max)
  const rows=new Set()
  for(let i=first;i<timber.pos.length;i+=3){
    const y=timber.pos[i+1],z=timber.pos[i+2]
    assert.ok(y>4.9&&y<7)
    rows.add(Math.round(z))
  }
  assert.ok(rows.size>=4)
  return heights
}

test('both detail levels preserve roof lines, a clear sidewalk and high lantern strings',()=>{
  const heights=row(true)
  assert.deepEqual(heights,row(false))
  assert.ok(new Set(heights).size>20)
  assert.ok(heights.every(h=>h>7.9&&h<11))
})
