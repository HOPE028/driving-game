import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutFor } from '../layout.js'
import { plantCircuit } from '../vegetation.js'

// Exercise the full planting pass without canvas, WebGL or a loaded car.
// Each accepted plant submits two crossed quads, even in the mirrors.
for(const [id,limit] of [['tsukuba',2000],['monza',6000],['bahrain',1750]]) {
  test(id+' keeps the middle and final sectors planted and clear of the walls',()=>{
    const track=layoutFor(id)
    let seed=540, count=0, excluded=0
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const reserved=(x,z)=>x>-50&&x<63&&z<55&&z>-210
    const occupied=(x,z)=>{
      if(!reserved(x,z))return false
      excluded++
      return true
    }
    const sectors=new Uint16Array(12)
    plantCircuit(track,random,occupied,(x,z,height,species,low)=>{
      const q=track.locate(x,z)
      assert.ok(Math.abs(q.lateral)-q.barrier>=(low?2.8:5.8))
      assert.ok(!reserved(x,z))
      assert.ok(height>0 && Number.isInteger(species) && species>=0 && species<4)
      count++
      if(!low)sectors[Math.floor(q.s*sectors.length/track.length)]++
    })
    assert.ok(excluded>0)
    assert.ok(count<=limit, count+' plants exceed the mesh budget')
    for(let i=4;i<sectors.length;i++)assert.ok(sectors[i]>=20,'Thin canopy in sector '+(i+1))
  })
}
