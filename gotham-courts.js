import {terminalAt} from './gotham-terminal.js'
import {landAt,parkAt,beachAt,reserved} from './gotham-geography.js'
import {project} from './gotham-network.js'
import {hash,neighborhood} from './gotham-design.js'
import {overlaps} from './gotham-lots.js'

// Keep each rotated footprint inside its own survey cell. A tile only
// needs the adjacent buildings, never the other tile's rendering state.
const pitch=32
// Only visible instances need buffer rows. Allow one tree and two
// shrub beds per plot, including the outermost partial row of plots.
export const plantingCapacity=(range,shrubs)=>(Math.ceil(2*range/pitch)+2)**2*(shrubs?2:1)
const plots=[[24.6,17.8],[19.6,13.7],[14.1,11.6],[9.2,7.4]]
const cell=(i,j)=>i+65536*j
const dry=(x,z)=>landAt(x,z)&&!parkAt(x,z)&&!beachAt(x,z)

function fits(lot,edges,lots){
  const {x,z,rx,rz,width:w,depth:d}=lot
  const radius=Math.hypot(w,d)*.5
  // Distance to the supporting line of the footprint in the direction
  // of the closest point on this road. Protect bridge piers separately.
  for(const {dx,dz,len,pad} of edges){
    if(len>radius+pad)continue
    if(len<=pad||2*(len-pad)*len<w*Math.abs(dx*rx+dz*rz)+d*Math.abs(dx*rz-dz*rx))return false
  }
  // Reject a road or another building before checking all four corners.
  if(lots.some(other=>overlaps(lot,other)))return false
  if(reserved(x,z,radius+3))return false
  for(const side of [-.5,.5])for(const end of [-.5,.5]){
    if(!dry(x+rx*side*w+rz*end*d,z+rz*side*w-rx*end*d))return false
  }
  return true
}

export function courts(network,x,z,size,lots){
  const result=[],left=x-size/2,top=z-size/2
  const nearby=network.segments.around(x,z,size/2+98)
  if(!nearby.size)return result
  // Each column shares a single shortlist in the original road order.
  const column=[]
  for(let i=Math.ceil(left/pitch);i*pitch<left+size;i++){
    const X=i*pitch
    column.length=0
    for(const side of nearby)if(Math.abs(X-side.mid.x)<=96+side.ds/2)column.push(side)
    if(!column.length)continue
    for(let j=Math.ceil(top/pitch);j*pitch<top+size;j++){
      const Z=j*pitch
      if(!dry(X,Z))continue
      let nearest=Infinity,rx,rz,street,deck=false,blocked=false
      const edges=[]
      for(const {a,b,dx,dz,ds,road,mid} of column){
        if(Math.abs(Z-mid.z)>96+ds/2)continue
        const t=project(a,b,X,Z),u=X-a.x-t*dx,v=Z-a.z-t*dz,len=Math.sqrt(u*u+v*v)
        const high=road.level&&Math.min(a.y,b.y)>8
        const pad=high?4.4:road.width+(road.service?1.6:4.42)
        if(len<pad+3.6){blocked=true;break}
        if(len<pad+16)edges.push({dx:u,dz:v,len,pad})
        if(high&&len<road.width+14)deck=true
        if(!road.level&&len<nearest){
          nearest=len;street=road.name
          const sign=u*dz-v*dx>0?1:-1
          rx=sign*dx/ds;rz=sign*dz/ds
        }
      }
      if(blocked||nearest>89)continue
      const seed=hash(i-264,j+703)
      const district=neighborhood(X,Z,street)
      const wild=district==='estate'||district==='suburb'
      if(wild&&(nearest>52||seed%3))continue
      const service=deck||district==='industrial'||district==='harbor'
      for(const [width,depth] of plots){
        const lot={x:X,z:Z,rx,rz,width,depth,seed,id:cell(i,j)}
        if(!fits(lot,edges,lots))continue
        // A fenced yard belongs at a loading bay. Pocket gardens suit
        // residential gaps. Only use a parking layout with a turning aisle.
        lot.use=service&&seed%4!==1?'yard':wild||width<14||seed%5<2?'garden':'parking'
        result.push(lot)
        break
      }
    }
  }
  return result
}

// Tyre lookups only need the one cell under the wheel. Registration is
// paired with tile unload, including an immediate restart in another area.
export function courtSurfaces(){
  const current=new Map()
  return {
    load(list){for(const site of list)current.set(site.id,site)},
    release(list){for(const site of list)if(current.get(site.id)===site)current.delete(site.id)},
    patch(x,z,ground){
      if(terminalAt(x,z)&&!ground.water&&!ground.shallow){
        ground.name='Tricorner Freight Terminal'
        ground.surface='asphalt'
        ground.grip=.98
        return ground
      }
      const lot=current.get(cell(Math.round(x/pitch),Math.round(z/pitch)))
      if(!lot||ground.water||ground.shallow)return ground
      const {rx,rz,width,depth,use}=lot,dx=x-lot.x,dz=z-lot.z
      const u=Math.abs(dx*rx+dz*rz),v=Math.abs(dx*rz-dz*rx)
      if(u>=width/2||v>=depth/2)return ground
      if(use==='parking'){
        ground.surface='asphalt';ground.grip=1
      }else if(use==='yard'){
        ground.surface='gravel';ground.grip=.72
      }else if(u>1.12&&v>1.02){
        ground.surface='grass';ground.grip=.62
      }
      return ground
    }
  }
}
