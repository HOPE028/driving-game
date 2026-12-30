import {speedAfterImpact} from './impact-physics.js'

// A streamed road can be rebuilt while the driver is in another borough.
// Endpoints identify the same casting after its tile or collider expires.
function key(rail){
  const {a,b}=rail
  return rail.panelKey??=[a.x,a.y,a.z,b.x,b.y,b.z].map(x=>Math.round(x*1000)).join('/')
}

function change(piece,broken){
  const {geometry,start,count}=piece,index=geometry.index
  if(broken){
    if(piece.rest)return
    piece.rest=index.array.slice(start,start+count)
    index.array.fill(0,start,start+count)
  }else{
    if(!piece.rest)return
    index.array.set(piece.rest,start)
    piece.rest=null
  }
  index.addUpdateRange(start,count)
  index.needsUpdate=true
}

// Tag whole triangles in the existing metal and reflector batches. No
// per-panel mesh, shader test or extra draw when the barrier is intact.
export function castPanel(b,rail,draw){
  const damage=b.solids?.barriers
  if(!damage||!rail.breakable)return draw()
  const metal=b.metal.pos.length/12,lights=b.lights.pos.length/12
  draw()
  const id=key(rail)
  function tag(batch,start){
    const end=batch.pos.length/12
    if(end===start)return
    if(!batch.faceOwners){
      const ids=new Map()
      batch.faceOwners={ids,bind:(g,q,next)=>damage.bind(g,q,next,ids)}
    }
    const ids=batch.faceOwners.ids
    for(let q=start;q<end;q++)ids.set(q,id)
  }
  tag(b.metal,metal)
  tag(b.lights,lights)
}

export class BarrierDamage{
  constructor(){
    this.pieces=new Map()
    this.open=new Map()
  }
  bind(geometry,first,next,ids){
    const registered=[]
    let last
    for(let i=0,q=first;i<geometry.index.count;i+=6,q=next?next[q]:q+1){
      const id=ids.get(q)
      if(!id){last=null;continue}
      if(last?.id===id){last.count+=6;continue}
      let set=this.pieces.get(id)
      if(!set)this.pieces.set(id,set=new Set())
      last={id,geometry,start:i,count:6}
      set.add(last)
      registered.push(last)
    }
    if(!registered.length)return
    geometry.hasPanels=true
    for(const p of registered)if(this.open.has(p.id))change(p,true)
    // The main pass and the road reflection can release the same buffers.
    const release=()=>{
      geometry.removeEventListener('dispose',release)
      for(const p of registered){
        const set=this.pieces.get(p.id)
        set.delete(p)
        if(!set.size)this.pieces.delete(p.id)
      }
    }
    geometry.addEventListener('dispose',release)
  }
  missing(rail){
    return this.open.size&&rail.breakable&&this.open.has(key(rail))
  }
  reset(){
    for(const id of this.open.keys())for(const p of this.pieces.get(id)??[])change(p,false)
    this.open.clear()
    this.last=null
  }
  strike(rail,hit,car,time){
    if(!rail.breakable||this.missing(rail))return
    const {a,b}=rail
    const length=Math.hypot(b.x-a.x,b.z-a.z)
    const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
    const normal=car.vz*dx-car.vx*dz,speed=Math.abs(normal)
    const nx=-dz*Math.sign(normal),nz=dx*Math.sign(normal)
    if(hit.nx*nx+hit.nz*nz<.49)return
    const median=rail.median||rail.type==='divider'
    // Only energy directed into the panel can shear its anchors.
    // An impact on a seam can take two adjacent panels in one blow.
    const last=this.last
    const adjacent=last&&time-last.time<.22&&Math.hypot(last.x-hit.x,last.z-hit.z)<5.8&&
      last.nx*nx+last.nz*nz>.93
    const resistance=rail.open?168000:median?385000:302000
    const threshold=2*resistance/car.spec.massKg
    if(speed<4||!adjacent&&speed*speed<threshold)return
    const id=key(rail)
    const gap={x:hit.x,z:hit.z,y:(a.y+b.y)*.5,nx,nz,dx,dz,length,median,time,a}
    this.open.set(id,gap)
    for(const p of this.pieces.get(id)??[])change(p,true)
    if(!adjacent)this.last=gap
    const loss=adjacent?speed*.04:speed-Math.sqrt(speed*speed-.78*threshold)
    car.vx-=nx*loss
    car.vz-=nz*loss
    speedAfterImpact(car)
    return {x:hit.x,z:hit.z,nx,nz,breaks:true,closing:speed,loss,adjacent,slide:Math.abs(car.vx*dx+car.vz*dz)}
  }
  departure(car,road){
    if(!this.open.size||road.baseY<1.4)return
    for(const gap of this.open.values()){
      if(gap.median||Math.abs(road.baseY-gap.y)>3.4)continue
      const {a,dx,dz,nx,nz,length}=gap
      const x=car.x-a.x,z=car.z-a.z
      const across=x*nx+z*nz,along=x*dx+z*dz
      if(along<-.1||along>length+.1||across<.13||across>2.7)continue
      if(car.vx*nx+car.vz*nz>.01)return gap
    }
  }
}
