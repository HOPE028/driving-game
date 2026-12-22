import {parcels} from './gotham-lots.js'
import {terminalAt} from './gotham-terminal.js'
import {landAt,parkAt,beachAt,reservationsAt} from './gotham-geography.js'
import {project,bridgeSupport} from './gotham-network.js'
import {hash,neighborhood} from './gotham-design.js'

// Each cell owns the ground up to the lot line. Clipping the edge plots
// lets a grove or parking aisle run across several streamed tiles without
// having to generate a neighbour first. Coordinates in the outline are
// local to the centre of the cell until the final survey.
const pitch=32,edge=pitch/2
const cell=(i,j)=>i+65536*j
const square=[[-edge,-edge],[edge,-edge],[edge,edge],[-edge,edge]]
const dry=(x,z)=>landAt(x,z)&&!parkAt(x,z)&&!beachAt(x,z)
const plots=[[29.2,23.4],[26,18.3],[22,16],[18,13.5],[14.1,11.6],[11.2,9.5],[9.2,7.4],[7.2,6.3]]
// Crown rows are per species. Each garden has at most three of any
// tree species and eight shrubs, including the two partial edge cells.
export const plantingCapacity=(range,shrubs)=>(Math.ceil(2*range/pitch)+2)**2*(shrubs?8:3)

function trim(points,nx,nz,limit){
  const reach=edge*(Math.abs(nx)+Math.abs(nz))
  if(limit>=reach)return points
  if(limit<=-reach||points.length<3)return []
  const out=[]
  let a=points.at(-1),u=a[0]*nx+a[1]*nz-limit
  for(const b of points){
    const v=b[0]*nx+b[1]*nz-limit
    if(u*v<0){
      const t=u/(u-v)
      out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
    }
    if(v<=0)out.push(b)
    a=b;u=v
  }
  return out
}

// Leave a service joint round adjacent walls. Only clip against walls
// that can reach this square, so the result is independent of tile size.
function wall(points,lot,x,z,joint=.45){
  const dx=lot.x-x,dz=lot.z-z
  if(Math.abs(dx)+Math.abs(dz)>lot.width+lot.depth+2*joint+34)return points
  const {rx,rz,width,depth}=lot
  const u=dx*rx+dz*rz,v=dx*rz-dz*rx
  const a=Math.abs(u)-width/2-joint,b=Math.abs(v)-depth/2-joint
  const reach=edge*(Math.abs(rx)+Math.abs(rz))
  if(a>=reach||b>=reach)return points
  const s=u<0?-1:1,t=v<0?-1:1
  if(a>0&&b>0){
    const d=Math.hypot(a,b)
    return trim(points,(s*rx*a+t*rz*b)/d,(s*rz*a-t*rx*b)/d,d)
  }
  return a>b?trim(points,s*rx,s*rz,a):trim(points,t*rz,-t*rx,b)
}

function survey(points,X,Z,rx,rz){
  if(points===square)return {x:X,z:Z,rx:1,rz:0,width:pitch,depth:pitch,block:true,area:pitch*pitch}
  let area=0,cx=0,cz=0,a=points.at(-1)
  for(const b of points){
    const weight=a[0]*b[1]-a[1]*b[0]
    area+=weight;cx+=weight*(a[0]+b[0]);cz+=weight*(a[1]+b[1])
    a=b
  }
  if(area<154)return
  cx/=3*area;cz/=3*area
  // The central furnishing rectangle can follow the frontage, the
  // street grid or a perpendicular bay on a long, narrow piece of land.
  const faces=[]
  for(const b of points){
    const x=b[1]-a[1],z=a[0]-b[0]
    faces.push([x,z,2*((a[0]-cx)*x+(a[1]-cz)*z)])
    a=b
  }
  for(const [w,d] of plots){
    for(const [r,s] of [[rx,rz],[1,0],[rz,-rx],[0,-1]]){
      if(faces.some(([x,z,h])=>Math.abs(x*r+z*s)*w+Math.abs(x*s-z*r)*d>h+.00001))continue
      return {x:X+cx,z:Z+cz,rx:r,rz:s,width:w,depth:d,area:area/2,
        outline:points.map(([x,z])=>[x-cx,z-cz])}
    }
  }
}

// A radius test at the centre of a clipped lawn left up to 30 m of
// unused paving beside large public buildings. Use their surveyed
// walls and hold a separate corridor for the entrance and landing.
const aprons=new WeakMap()
function publicSpace(points,site,x,z){
  points=wall(points,site,x,z,4.16)
  if(!site.approach||points.length<3)return points
  let entry=aprons.get(site)
  if(!entry){
    const {rx,rz}=site,depth=Math.max(site.landing,site.approach+1.5)
    const d=(site.depth+depth)*.5
    entry={rx,rz,x:site.x-rz*d,z:site.z+rx*d,width:site.width+4.92,depth}
    aprons.set(site,entry)
  }
  return wall(points,entry,x,z,.16)
}

function allowed(lot){
  const {x,z}=lot
  if(!dry(x,z))return false
  let r=0
  for(const [u,v] of lot.outline??square){
    if(!dry(x+u,z+v)||!dry(x+u*.5,z+v*.5))return false
    r=Math.max(r,u*u+v*v)
  }
  return !terminalAt(x,z,Math.sqrt(r)+1)
}

// Full freight blocks share the same paved lane through gravel yards.
export const truckLane=3.9

// One business serves a 160 m group of plots. Buildings and high
// equipment need a whole block away from a viaduct. Reclaimed strips
// beside its columns take lower stock and still have a drive aisle.
function industry({block,deck,width,depth,zone,seed}){
  const k=(seed>>>12)%10
  if(!block||deck){
    if(width>=17&&depth>=13&&k<3&&!deck)return 'trailer'
    if(width>=11&&k<5)return 'steel'
    return 'stack'
  }
  switch((zone>>>8)%6){
    case 0:return k<2?'depot':k<5?'trailer':'stack'
    case 1:return k<2?'silo':k<5?'depot':'steel'
    case 2:return k<2?'depot':k<6?'salvage':'trailer'
    case 3:return k<3?'trailer':k<5?'silo':'stack'
    case 4:return k<2?'salvage':k<4?'depot':k<7?'trailer':'steel'
    default:return k<2?'stack':k<4?'silo':k<7?'steel':k<9?'trailer':'depot'
  }
}

// Shared by the street renderer and the close-up chart. The wider lot
// survey keeps the same setbacks at a boundary even with no neighbour.
export const blockSize=240
export function surveyBlock(network,x,z){
  const vicinity=[],lots=parcels(network,x,z,blockSize,vicinity)
  return {x,z,lots,courts:courts(network,x,z,blockSize,vicinity)}
}

export function courts(network,x,z,size,lots){
  const result=[],left=x-size/2,top=z-size/2
  const nearby=network.segments.around(x,z,size/2+146)
  if(!nearby.size)return result
  const column=[],fronts=[]
  for(let i=Math.ceil(left/pitch);i*pitch<left+size;i++){
    const X=i*pitch
    column.length=0
    for(const side of nearby)if(Math.abs(X-side.mid.x)<=142+side.ds/2)column.push(side)
    if(!column.length)continue
    for(let j=Math.ceil(top/pitch);j*pitch<top+size;j++){
      const Z=j*pitch
      fronts.length=0
      if(!dry(X,Z)||terminalAt(X,Z))continue
      let nearest=Infinity,rx,rz,street,deck=false,outline=square
      for(const seg of column){
        const {a,b,dx,dz,ds,road,mid,span}=seg
        if(Math.abs(Z-mid.z)>142+ds/2)continue
        const t=project(a,b,X,Z),u=X-a.x-t*dx,v=Z-a.z-t*dz,len=Math.sqrt(u*u+v*v)
        if(road.level&&Math.min(a.y,b.y)>8){
          // Leave room for the footing and access strip. The space
          // between supports is usable, including under curved ramps.
          if(len<(span??road.width)+23)deck=true
          if(len<27+ds/2){
            const pier=bridgeSupport(network,seg)
            if(pier)outline=wall(outline,pier,X,Z,1.36)
            if(outline.length<3)break
          }
          continue
        }
        const pad=(span??road.width)+(road.service?1.85:4.42)
        if(len<.001||len<pad-10){outline=[];break}
        if(len<pad+23){
          const nx=-u/len,nz=-v/len,limit=len-pad
          const before=outline
          outline=trim(outline,nx,nz,limit)
          if(outline!==before&&!road.level&&!road.service)fronts.push({nx,nz,limit})
          if(outline.length<3)break
        }
        if(!road.level&&len<nearest){
          nearest=len;street=road.name
          const sign=u*dz-v*dx>0?1:-1
          rx=sign*dx/ds;rz=sign*dz/ds
        }
      }
      if(outline.length<3||nearest>136)continue
      for(const other of lots){
        outline=wall(outline,other,X,Z)
        if(outline.length<3)break
      }
      if(outline.length<3)continue
      if(network.docks)for(const apron of network.docks.plots.at(X,Z)){
        outline=wall(outline,apron,X,Z,.93)
        if(outline.length<3)break
      }
      for(const site of reservationsAt(X,Z)){
        outline=publicSpace(outline,site,X,Z)
        if(outline.length<3)break
      }
      if(outline.length<3)continue
      const lot=survey(outline,X,Z,rx,rz)
      if(!lot||!allowed(lot))continue
      const district=neighborhood(X,Z,street)
      const wild=district==='estate'||district==='suburb'
      const service=district==='industrial'||district==='harbor'
      // A single use serves several adjacent frontages. An expressway
      // provides shelter for a motor court. Small verges stay planted.
      const zone=hash(Math.floor(i/5),Math.floor(j/5))
      const green=wild||district==='garden'||district==='coast'||nearest>93
      const yard=service&&zone%6!==1&&lot.width>=9
      const parking=lot.width>=14&&lot.depth>=11&&(deck||(!wild&&zone%10>=(green?8:5)))
      lot.use=yard?'yard':parking?'parking':'garden'
      lot.deck=deck
      lot.zone=zone
      lot.seed=hash(i-264,j+703)
      lot.id=cell(i,j)
      if(yard){
        lot.operation=industry(lot)
        lot.hardstand=lot.operation!=='steel'&&lot.operation!=='salvage'
      }
      if(lot.use==='garden'){
        lot.walks=walkways(lot,X,Z,i,j)
        // Preserve the surviving sidewalk edges. Never fence a survey
        // seam, building return, garage apron or viaduct support.
        if(!deck&&lot.outline&&fronts.length)lot.fronts=sidewalks(lot,X,Z,fronts)
      }
      result.push(lot)
    }
  }
  return result
}

function sidewalks(lot,X,Z,fronts){
  const u=lot.x-X,v=lot.z-Z,edges=[]
  let a=lot.outline.at(-1)
  for(const b of lot.outline){
    const dx=a[0]-b[0],dz=a[1]-b[1],len=Math.hypot(dx,dz)
    if(len>3.7&&fronts.some(({nx,nz,limit})=>
      Math.abs(nx*(a[0]+u)+nz*(a[1]+v)-limit)<.001&&Math.abs(nx*dx+nz*dz)<.001)){
      edges.push({x:b[0],z:b[1],rx:dx/len,rz:dz/len,len})
    }
    a=b
  }
  return edges
}

function contains(points,x,z,pad=0){
  let a=points.at(-1)
  for(const b of points){
    const dx=b[0]-a[0],dz=b[1]-a[1],side=dx*(z-a[1])-dz*(x-a[0])
    if(side<-.00001&&(!pad||side*side>pad*pad*(dx*dx+dz*dz)))return false
    a=b
  }
  return true
}

export const insideCourt=(lot,x,z)=>contains(lot.outline??square,x,z)
export const onWalk=(lot,x,z,pad=0)=>lot.walks?.some(p=>contains(p,x,z,pad))

// Survey paths in county coordinates, then cut the pavement to the
// exact lawn edge. This keeps entrances and tyre grip continuous even
// when the neighbouring gardens face streets with different bearings.
function walkways(lot,X,Z,i,j){
  const u=lot.x-X,v=lot.z-Z
  const turf=lot.outline?lot.outline.map(([x,z])=>[u+x,v+z]):square
  const result=[]
  function run(cross){
    const point=x=>cross?1.84*Math.sin((Z+x)*.073+X*.13):
      1.48*Math.sin((X+x)*.081+Z*.047)+.93*Math.cos((X+x)*.033-Z*.031)
    const cut=(outline,x,z,d)=>cross?trim(outline,z,x,d):trim(outline,x,z,d)
    for(let x=-16;x<16;x+=4){
      const a=point(x),b=point(x+4),m=(b-a)/4,k=a-x*m
      let p=cut(turf,-1,0,-x)
      p=cut(p,1,0,x+4)
      p=cut(p,-m,1,k+1.165)
      p=cut(p,m,-1,1.165-k)
      if(p.length<3)continue
      const path=p.map(([x,z])=>[x-u,z-v])
      path.cross=cross
      result.push(path)
    }
  }
  if(j%3!==1&&j%3!==-2)run(false)
  if(i%2===0)run(true)
  return result
}

export function courtSurfaces(){
  const current=new Map(),blocks=new Map()
  return {
    blocks,
    load(list,lots,x,z){
      if(lots)blocks.set(list,{x,z,lots,courts:list})
      for(const site of list)current.set(site.id,site)
    },
    release(list){
      blocks.delete(list)
      for(const site of list)if(current.get(site.id)===site)current.delete(site.id)
    },
    patch(x,z,ground){
      if(terminalAt(x,z)&&!ground.water&&!ground.shallow){
        ground.name='Tricorner Freight Terminal'
        ground.surface='asphalt'
        ground.grip=.98
        return ground
      }
      const lot=current.get(cell(Math.round(x/pitch),Math.round(z/pitch)))
      if(!lot||ground.water||ground.shallow)return ground
      const {use}=lot,dx=x-lot.x,dz=z-lot.z
      if(!insideCourt(lot,dx,dz))return ground
      const truckRoute=use==='yard'&&lot.block&&Math.abs(dz)<=truckLane
      if(use==='parking'||lot.hardstand||truckRoute){
        ground.surface='asphalt';ground.grip=1
      }else if(use==='yard'){
        ground.surface='gravel';ground.grip=.72
      }else if(!onWalk(lot,dx,dz)){
        ground.surface='grass';ground.grip=.62
      }
      return ground
    }
  }
}
