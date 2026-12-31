import {speedAfterImpact} from './impact-physics.js'

// A streamed road can be rebuilt while the driver is in another borough.
// Endpoints identify the same casting after its tile or collider expires.
function key(rail){
  const {a,b}=rail
  return rail.panelKey??=[a.x,a.y,a.z,b.x,b.y,b.z].map(x=>Math.round(x*1000)).join('/')
}

// A glancing crossing can reach the end of the next casting several
// metres from the initial impact. Only share damage across a real joint.
function joined(a,b){
  return a===b||Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+Math.abs(a.z-b.z)<.03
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
    const median=rail.median||rail.type==='divider'
    // Breaking the first panel needs enough energy normal to its face.
    // The exposed end at a freshly sheared joint can then give way even
    // when the contact solver reports a lengthwise normal on that end.
    const last=this.last
    let end
    if(last&&time>=last.time&&time<last.clear&&last.median===median&&last.nx*nx+last.nz*nz>.93){
      if(joined(last.a,a)||joined(last.a,b))end='a'
      else if(joined(last.b,a)||joined(last.b,b))end='b'
    }
    const adjacent=!!end
    if(!adjacent&&hit.nx*nx+hit.nz*nz<.49)return
    const resistance=rail.open?168000:median?385000:302000
    const threshold=2*resistance/car.spec.massKg
    if(speed<4||!adjacent&&speed*speed<threshold)return
    const id=key(rail)
    const gap={x:hit.x,z:hit.z,y:(a.y+b.y)*.5,nx,nz,dx,dz,length,median,time,a}
    this.open.set(id,gap)
    for(const p of this.pieces.get(id)??[])change(p,true)
    // A seam impact can open the gap in either order. Extend only the
    // end that broke, keeping the original impact time and direction.
    const loss=adjacent?speed*.04:speed-Math.sqrt(speed*speed-.78*threshold)
    if(adjacent)last[end]=joined(last[end],a)?b:a
    else{
      // Use the projected car length across the divider and the speed
      // left after impact. A shallow crossing takes longer to clear.
      const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
      const span=Math.abs(s*nx+c*nz)*car.spec.length+Math.abs(c*nx-s*nz)*car.spec.width
      const clear=time+Math.min(.5,(span+(rail.spec?.width??.6))/(speed-loss))
      this.last={a,b,nx,nz,median,time,clear}
    }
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
