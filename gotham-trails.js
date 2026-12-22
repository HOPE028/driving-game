import {trace,position,lakes,landAt,parkAt,beachAt,reserved,pavedCourt} from './gotham-geography.js'
import {project,spatial,vacant,offset} from './gotham-network.js'
import {hash} from './gotham-design.js'

// County survey coordinates. Trace the shore walks separately from
// the lake polygons so that the paths can break away for a lookout.
const walks=[
  // Robinson Park, north entrance and the Mirror Lake bridle path
  [302,422,304,434,313,437,317,448,328,451,334,442,332,431,324,425,313,430,313,437,300,449],
  [322,420,324,425,340,427,350,436],
  [333,442,344,444,354,447],
  [301,467,305,475,310,490,318,498,330,505,344,504,353,497,359,483,
    357,465,348,452,331,449,313,454,305,463,305,475],
  [300,456,311,458,318,447,313,437],
  [345,444,340,450,344,455],
  [357,469,360,478,358,487],
  [330,505,336,513,345,522,361,521,381,522],
  [356,490,365,496,357,506,353,520,343,530,337,547,341,559,333,568],
  [318,517,328,511,336,513,357,506,366,509,370,506],
  [345,502,343,508,347,515,343,530,361,543,383,540,389,554],
  [332,533,353,539,356,547,351,554,345,555,329,550],
  [365,520,377,533,364,543,370,554,388,551],
  [379,521,378,539,368,545,361,557,362,563],
  // South Pond, the Pavilion lawns and the walk to Grand Circus
  [335,575,344,578,360,578,374,580,383,572,377,560,370,559,363,564,
    355,558,345,554,340,563,347,572,359,581,360,582],
  [383,573,393,567,401,570,406,574],
  [386,553,383,565,391,565,398,573,393,581],
  // Botanical Gardens. Offset ring around the glasshouse and a
  // centreline through the paired beds on each side of the approach.
  [342,283,352,272,354,254,363,249,381,252,387,260,375,269,380,281,376,292],
  [353,255,365,261,380,253,387,248],
  [348,265,355,270,363,266,366,261,369,267,375,269,386,271],
  [345,276,360,281,364,272,371,268,380,281,368,285,361,281,353,290],
  [355,246,360,256,366,261,366,267],
  [342,283,352,284,359,290,369,285,369,291],
  // West-side ball lawns, riverside arcade and Sheldon lookout
  [256,253,263,254,271,258,273,267,265,268,260,262,263,254,266,244],
  [261,268,267,261,278,250],
  [524,269,531,271,536,270,543,275,540,280,533,277,528,273,531,267],
  [528,279,534,275,540,271],
  // Arkham Avenue, the east bluff and hospital gardens
  [268,326,282,329,294,337,308,338,321,349],
  [268,350,276,342,282,329,302,325],
  [277,362,285,349,289,341,277,340,269,331],
  [290,358,299,352,311,352,315,340],
  [288,348,298,341,308,337,310,353],
  // Cape Carmine coast, North Common and Bristol Woods
  [542,399,541,407,545,416,552,416,550,409,543,406,545,399],
  [545,420,546,412,555,417],
  [452,202,459,204,466,203,476,206,472,212,461,211,452,208,452,202],
  [450,210,457,208,466,209,479,207],
  [541,43,546,39,557,38,560,45,563,50,553,57,543,55,539,49,546,45,553,44,560,45],
  [547,37,550,43,558,52,554,61],
  [548,49,546,53,545,58],
  [389,574,394,568,400,565,405,571,400,580,393,578,389,574]
]

// Round the corners twice. Shared edge vertices leave no wedges of
// exposed turf between the curved links.
function round(points){
  const path=[points[0]]
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i]
    for(const k of [.25,.75])path.push({x:p.x+(q.x-p.x)*k,z:p.z+(q.z-p.z)*k})
  }
  path.push(points.at(-1))
  return path
}

function ribbon(path){
  const samples=[]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/14)
    for(let j=0;j<n;j++)samples.push({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n})
  }
  samples.push(path.at(-1))
  for(let i=0;i<samples.length;i++){
    const a=samples[i-1]??samples[i],c=samples[i+1]??samples[i]
    const d=Math.hypot(c.x-a.x,c.z-a.z)
    samples[i].nx=(a.z-c.z)/d
    samples[i].nz=(c.x-a.x)/d
  }
  return samples
}

const plans=new WeakMap()
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clear=(x,z)=>parkAt(x,z)&&landAt(x,z)&&!beachAt(x,z)&&!pavedCourt(x,z)

function inside(p,w){
  if(!clear(p.x,p.z))return false
  for(const side of [-w,w])if(!clear(p.x+p.nx*side,p.z+p.nz*side))return false
  return true
}

function streetSide(network,road,side,start,stop,fronts,walkAt,add){
  // A clear pedestrian way and a narrow planting bed behind the rail.
  // Reserve a break for driveways, intersecting paths and crossings.
  const frame=s=>{
    const p=road.sample(s)
    return {...offset(p,(road.width+8.44)*side),nx:p.nx*side,nz:p.nz*side}
  }
  const count=Math.ceil((stop-start)/15)
  let a=frame(start)
  let span=0
  for(let i=1;i<=count;i++){
    const station=start+(stop-start)*i/count
    const b=frame(station),len=distance(a,b)
    const p=frame(station-(stop-start)/count*.5)
    const park=parkAt(p.x,p.z)
    const out=-3.37
    if(!park||len<6||len>19||![a,p,b].every(q=>inside(q,3.74)&&!reserved(q.x,q.z,5)&&vacant(network,q.x,q.z,7.9,0,6.2))){
      span=0;a=b;continue
    }
    const f=offset(p,out)
    const crossing=[a,p,b].some(q=>walkAt(q.x+q.nx*out,q.z+q.nz*out,4.14,true))
    const entry=!crossing&&span%11===3&&len>=11
    const access=entry||crossing
    const seed=hash(i+side*1783,road.id+115)
    const site={x:f.x,z:f.z,a,b,p,len,park,access,entry,seed,span,pathEdge:true}
    site.post=span%2===0&&!access
    fronts.push(site)
    add(a,b,1.76,'front')
    if(entry){
      // Cross the sidewalk to the tree line. The curbside planting
      // pass reads the very same footprint to keep the opening clear.
      const q={...offset(p,-7.19),nx:-p.nz,nz:p.nx}
      add(q,{x:p.x,z:p.z,nx:q.nx,nz:q.nz},3.06,'gate')
    }
    span++
    a=b
  }
}

// A boundary gate faces a garden axis. Join the first suitable path
// inside the grounds. Where the bank or a road cuts it off, end the
// avenue in a small paved court with seats on the sides.
function avenue(network,site,index,walkAt,add){
  const {p,park}=site
  const point=(u,d)=>({x:p.x+p.nx*d-p.nz*u,z:p.z+p.nz*d+p.nx*u})
  const suitable=(p,r)=>parkAt(p.x,p.z)===park&&clear(p.x,p.z)&&
    !reserved(p.x,p.z,r)&&vacant(network,p.x,p.z,r+2,0,5.5)
  const candidates=[]
  for(const link of index.around(p.x,p.z,158)){
    if(!link.bank&&link.style!=='trail'&&link.style!=='front')continue
    const dx=link.x-p.x,dz=link.z-p.z
    const u=dz*p.nx-dx*p.nz,d=dx*p.nx+dz*p.nz
    if(d<11||d>154||Math.abs(u)>d*.73)continue
    const cost=d+Math.abs(u)*1.28+(link.style==='front'?18:0)
    candidates.push({u,d,cost,bank:link.bank})
  }
  // A gate facing a lake leads to the promenade, even if an
  // intermediate footpath crosses the avenue partway down.
  candidates.sort((a,b)=>!!b.bank-!!a.bank||a.cost-b.cost)
  for(const {u,d,bank} of candidates.slice(0,6)){
    const curve=ribbon(round([point(0,0),point(0,Math.min(d*.48,26)),point(u,d)]))
    if(!curve.every(q=>inside(q,2.5)&&suitable(q,2.7)))continue
    for(let i=1;i<curve.length;i++)add(curve[i-1],curve[i],2.34,'avenue')
    if(bank)site.lake={pond:bank.pond,length:Math.hypot(u,d),curve}
    site.axis=Math.min(d*.45,26)
    return
  }
  for(const d of [24,16,11]){
    const q=point(0,d)
    if(![point(0,d*.5),q,point(0,d+5.8),point(5.72,d),point(-5.72,d)].every(m=>suitable(m,5.75)))continue
    if(walkAt(q.x,q.z,5.91))continue
    const at=t=>({...point(0,t),nx:-p.nz,nz:p.nx})
    add(at(0),at(d),2.34,'avenue')
    add(at(d),at(d),5.7,'circle')
    site.court=d
    site.axis=d-4.7
    return
  }
  // A narrow strip between streets still gets a flush crossing. The
  // paired lanterns and park name belong on true garden entrances.
  site.entry=false
}

// Clip an edge against the exact tapered walk quads used by the
// renderer. The same half planes can classify a wheel contact.
function clip(plane,x,z,dx,dz){
  let start=0,end=1
  for(let i=0;i<plane.length;i+=3){
    const nx=plane[i],nz=plane[i+1]
    const v=nx*x+nz*z-plane[i+2],k=nx*dx+nz*dz
    if(Math.abs(k)<1e-9){
      // Rounding a shared edge in the two opposite directions can
      // put a wheel on neither slab at the exact join.
      if(v< -1e-8)return
      continue
    }
    if(k>0)start=Math.max(start,-v/k)
    else end=Math.min(end,-v/k)
    if(end<=start)return
  }
  return [start,end]
}

function sides({a,b,w}){
  const corner=(p,t)=>({x:p.x+p.nx*t,z:p.z+p.nz*t})
  const points=[corner(a,-w),corner(a,w),corner(b,w),corner(b,-w)]
  const planes=[]
  for(let i=0;i<4;i++){
    const p=points[i],q=points[(i+1)%4]
    const nx=q.z-p.z,nz=p.x-q.x
    const sign=(a.x+b.x-2*p.x)*nx+(a.z+b.z-2*p.z)*nz<0?-1:1
    planes.push(sign*nx,sign*nz,sign*(p.x*nx+p.z*nz))
  }
  return planes
}

function border(index,link,side){
  const {a,b,w}=link
  const u=(w-.052)*side
  const x=a.x+a.nx*u,z=a.z+a.nz*u
  const dx=b.x+b.nx*u-x,dz=b.z+b.nz*u-z
  const len=Math.hypot(dx,dz)
  let spans=[[0,1]]
  for(const path of index.around(link.x,link.z,len*.5)){
    if(path===link||path.a===b||path.b===a)continue
    let hit
    if(path.style==='circle'){
      const X=x-path.x,Z=z-path.z
      const t=-(X*dx+Z*dz)/(len*len)
      const s=path.w**2-(X+t*dx)**2-(Z+t*dz)**2
      if(s>0)hit=[t-Math.sqrt(s)/len,t+Math.sqrt(s)/len]
    }else hit=clip(path.planes,x,z,dx,dz)
    if(!hit)continue
    const left=hit[0]-.025/len,right=hit[1]+.025/len
    const next=[]
    for(const [l,r] of spans){
      if(l<left)next.push([l,Math.min(left,r)])
      if(r>right)next.push([Math.max(right,l),r])
    }
    spans=next
    if(!spans.length)break
  }
  return spans
}

// At Broadway the two pavement runs diverge around Lake Terrace.
// Follow their surveyed ends into a shared court and out to the path
// around the reservoir. The arch spans the western approach.
function terrace(paths,fronts,add){
  const corner=position(299,474)
  const at=(x,z)=>({x:corner.x+x,z:corner.z+z})
  const centre=at(43,1.5)
  const end=(samples,target,limit)=>{
    let p
    for(const q of samples){
      const d=distance(target,q)
      if(d<limit){p=q;limit=d}
    }
    return p
  }
  const tips=fronts.flatMap(f=>[f.a,f.b])
  const north=end(tips,at(28,-17),6),south=end(tips,at(35,20),6)
  const east=end(paths.filter(p=>p.style==='trail').map(p=>p.a),at(142,8),23)
  if(!north||!south||!east)return
  const path=(route,w)=>{
    const line=ribbon(round(round(route)))
    for(let i=1;i<line.length;i++)add(line[i-1],line[i],w,'terrace')
  }
  path([north,at(27,-13),at(31,-9.25),at(37,-7)],2.19)
  path([south,at(31,15.7),at(33,11.1),at(38,9.78)],2.19)
  path([at(24.4,1.5),centre,at(78,1.5),at(103,-2),east],3.77)
  add(centre,centre,13.55,'circle')
  paths.at(-1).memorial=true
}

// Follow the actual lake polygons. Mitre both the coping and the
// walks at each corner so the two adjoining slabs share a vertex.
function lakeWalks(network,paths,index,add){
  for(const [pond,{points}] of lakes.entries()){
    const ends=points.map((a,i)=>{
      const c=points[(i+1)%points.length],len=distance(a,c)
      return {a,len,nx:(c.z-a.z)/len,nz:(a.x-c.x)/len}
    })
    const rim=ends.map(({a,nx,nz},i)=>{
      const prev=ends[(i+ends.length-1)%ends.length]
      const den=1+prev.nx*nx+prev.nz*nz
      return {...a,nx:(prev.nx+nx)/den,nz:(prev.nz+nz)/den}
    })
    const point=(q,t)=>({...offset(q,t),nx:q.nx,nz:q.nz})
    let run=0,link=67,part=0
    const set=pond?8.8:4.41,w=pond?1.74:2.67
    for(const [i,{len,nx,nz}] of ends.entries()){
      const A=rim[i],B=rim[(i+1)%rim.length]
      const n=Math.ceil(len/12.6)
      let a=A,left=point(A,set)
      for(let j=1;j<=n;j++){
        const b=j===n?B:{x:A.x+(B.x-A.x)*j/n,z:A.z+(B.z-A.z)*j/n,nx,nz}
        run+=len/n
        // The footpaths on the two natural banks arc around the reed
        // beds. The reservoir's promenade is a level engineered edge.
        const bend=pond&&j!==n?Math.sin(Math.PI*j/n)*(1.84*Math.sin(run*.059)+2.22*Math.sin(run*.031)):0
        const right=point(b,set+bend)
        add(left,right,w,'lake')
        const path=paths.at(-1)
        const seed=hash(i+1123*pond,part+83)
        path.bank={a,b,nx,nz,len:len/n,pond,seed,part}
        if(run>=link){
          const p={x:path.x,z:path.z}
          const back=nearestWalk(index,p,nx,nz)
          if(back){
            const stations=ribbon([p,back])
            for(let t=1;t<stations.length;t++)add(stations[t-1],stations[t],1.58,'spur')
            link=run+183+seed%90
          }
        }
        a=b
        left=right
        part++
      }
    }
  }
  function nearestWalk(index,p,nx,nz){
    let best=182,target
    for(const {a,b,style} of index.around(p.x,p.z,181)){
      if(style!=='trail')continue
      const t=project(a,b,p.x,p.z)
      const q={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}
      const dx=q.x-p.x,dz=q.z-p.z
      const len=Math.hypot(dx,dz)
      if(len<9||len>=best||dx*nx+dz*nz<len*.74)continue
      let good=true
      const steps=Math.ceil(len/4)
      for(let j=0;j<=steps;j++){
        const x=p.x+dx*j/steps,z=p.z+dz*j/steps
        if(!inside({x,z,nx:-dz/len,nz:dx/len},1.58)||reserved(x,z,3.12)||!vacant(network,x,z,3.66,0,4)){
          good=false
          break
        }
      }
      if(good){best=len;target=q}
    }
    return target
  }
}

export function parkPlan(network){
  if(plans.has(network))return plans.get(network)
  const index=spatial(),paths=[],fronts=[]
  function add(a,b,w,style){
    const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5
    const edge={a,b,x,z,w,style,trail:true}
    if(style==='lake')edge.reach=w*Math.max(1,Math.hypot(a.nx,a.nz),Math.hypot(b.nx,b.nz))
    if(style!=='circle')edge.planes=sides(edge)
    index.insert(edge,a,b,w+12)
    paths.push(edge)
  }
  function walkAt(x,z,pad=0,inside=false){
    for(const {a,b,w,style,planes,reach=w} of index.at(x,z)){
      if(inside&&style!=='trail')continue
      const t=project(a,b,x,z)
      const X=x-a.x-(b.x-a.x)*t,Z=z-a.z-(b.z-a.z)*t
      if(X*X+Z*Z>(reach+pad)**2)continue
      if(pad||!planes||clip(planes,x,z,0,0))return true
    }
    return false
  }
  for(const points of walks){
    const path=ribbon(round(round(trace(points))))
    let a=path[0],good=inside(a,2.1)
    for(let i=1;i<path.length;i++){
      const b=path[i],legal=inside(b,2.1)
      if(good&&legal&&clear((a.x+b.x)*.5,(a.z+b.z)*.5))add(a,b,1.82,'trail')
      a=b
      good=legal
    }
  }
  for(const road of network.streets){
    if(road.quay||road.service||road.length<46)continue
    for(const side of [-1,1])streetSide(network,road,side,15,road.length-15,fronts,walkAt,add)
  }
  lakeWalks(network,paths,index,add)
  const gates=[]
  for(const site of fronts)if(site.entry){
    avenue(network,site,index,walkAt,add)
    const lake=site.lake
    if(lake&&(!gates[lake.pond]||lake.length<gates[lake.pond].lake.length))gates[lake.pond]=site
  }
  terrace(paths,fronts,add)
  for(const [i,gate] of gates.entries())gate.nameplate=lakes[i]
  // Leave the line of sight to each enamel name panel open as well
  // as the strip of paving between its two piers.
  function byGate(x,z){
    for(const p of index.at(x,z)){
      if(p.style!=='gate')continue
      const dx=x-p.a.x,dz=z-p.a.z
      if(Math.abs(dx*p.a.nx+dz*p.a.nz)<8.4&&Math.abs(dx*p.a.nz-dz*p.a.nx)<4.56)return true
    }
    return false
  }
  const plan={paths,fronts,walkAt,byGate,lakeGates:gates,nearby:index.around,border:(link,side)=>border(index,link,side)}
  plans.set(network,plan)
  return plan
}

// Space each tree and seat in world coordinates, so opposite borders
// of a narrow green cannot claim the same patch of ground.
export function parkPlanting(network,plan=parkPlan(network)){
  const {fronts,paths,walkAt}=plan
  const places=spatial(),trees=[],fixtures=[]
  function free(q,r,h){
    const {x,z}=q
    if(!clear(x,z)||reserved(x,z,r)||walkAt(x,z,r*.5))return false
    if(!vacant(network,x,z,Math.max(5,r),0,h+.5))return false
    for(const other of places.at(x,z))if(distance(other,q)<other.r+r)return false
    return true
  }
  function hold(q,r){
    q.r=r
    places.insert(q,q,q,r+5)
  }
  function tree(q,seed,h){
    if(!free(q,2.75,h))return
    hold(q,2.75)
    trees.push({...q,seed,h,k:1+(seed>>>6)%3})
    if(seed%3===0)return
    for(let j=0;j<2;j++){
      const a=seed*.001+j
      const pt={x:q.x+Math.cos(a)*1.74,z:q.z+Math.sin(a)*1.74}
      if(clear(pt.x,pt.z)&&!walkAt(pt.x,pt.z,.5))trees.push({...pt,seed:seed+j+1,h:.96+(seed>>>9)%8*.107,k:4})
    }
  }
  function fixture(q,nx,nz,seed,seat){
    const r=seat?1.21:.35
    if(!free(q,r,3.8))return
    hold(q,r)
    fixtures.push({x:q.x,z:q.z,rx:-nz,rz:nx,seat,seed,rest:true})
  }
  function bed(q,rx,rz,seed){
    const r=2.62
    if(!free(q,r,2.1))return
    for(const u of [-2.38,2.38])for(const d of [-.88,.88]){
      const x=q.x+u*rx+d*rz,z=q.z+u*rz-d*rx
      if(!clear(x,z)||walkAt(x,z,.22))return
    }
    hold(q,r)
    fixtures.push({x:q.x,z:q.z,rx,rz,seed,rest:true,bed:true})
    for(let j=-2;j<=2;j++)trees.push({x:q.x+rx*j*.89,z:q.z+rz*j*.89,k:4,h:1.1+seed%5*.077,rise:.4})
  }
  for(const site of fronts){
    const {p,len,seed,span,access,entry}=site
    if(!access||entry)hold({x:site.x,z:site.z},.86)
    if(site.axis>9){
      for(const s of [-1,1]){
        if(site.axis>=15)bed(offset(p,11.73,s*4.37),p.nx,p.nz,seed+751)
        const q=offset(p,6.87,s*3.48)
        fixture(q,s*p.nz,-s*p.nx,seed,false)
        if(site.court){
          const q=offset(p,site.court,s*6.32)
          fixture(q,s*p.nz,-s*p.nx,seed,true)
        }
      }
    }
    if(span%4===1)fixture(offset(p,2.71),p.nx,p.nz,seed,true)
    if(entry&&site.axis>14){
      for(const s of [-1,1]){
        for(let j=0;j<3;j++){
          const k=hash(seed+s*71,j+1)
          tree(offset(p,8+j*9,s*(9.34+(k%17)*.23)),k,8+(k%82)*.1)
        }
      }
    }
    const u=entry?5.69:len*.23
    tree(offset(p,4.63,span%2?u:-u),seed,8.5+seed%68*.1)
    if(!entry&&!(seed%5))tree(offset(p,11+seed%9,-u),seed+257,11+(seed>>>9)%10)
  }
  // A row of lanterns leads out of the vaulted entrance towards the
  // water. Reserve the positions before the trees claim this walk.
  let run=0,lamp=33
  for(const {a,b,x,z,w,style} of paths){
    if(style!=='terrace'||w<3)continue
    run+=distance(a,b)
    if(run<lamp)continue
    const k=hash(Math.floor(x),Math.floor(z)),q={x,z,nx:a.nx,nz:a.nz}
    for(const sign of [-1,1]){
      fixture(offset(q,sign*(w+1.21)),a.nx*sign,a.nz*sign,k+47*sign,false)
      if(k%2)fixture(offset(q,sign*(w+1.68),5.71),a.nx*sign,a.nz*sign,k+99,true)
    }
    lamp=run+15
  }
  // Keep the granite curb clear of tree trunks. Seats face out over
  // the lake, with the lanterns and shade trees behind the walk.
  for(const {bank,x,z,w} of paths){
    if(!bank)continue
    const {a,b,nx,nz,seed,part,pond}=bank
    const q={x,z,nx,nz}
    if(!pond){
      for(let j=0;j<4;j++)hold({x:a.x+(b.x-a.x)*j/4+nx*.51,z:a.z+(b.z-a.z)*j/4+nz*.51},.67)
    }
    if(part%(pond?3:2)===0)fixture(offset(q,w+1.05),nx,nz,seed,false)
    if(part%5===1)fixture(offset(q,w+1.25,2.82),nx,nz,seed,true)
    if(part%6===3&&!pond)bed(offset(q,w+1.76),-nz,nx,seed)
    if(seed%6<4)tree(offset(q,w+5.76+seed%9,-3.6),seed+17,9+(seed>>>8)%84*.103)
    if(pond&&seed%5<=2)tree(offset(q,w+6.28,4.52),seed+3,11+(seed>>>15)%7)
  }
  let station=0,next=8
  for(const link of paths){
    if(link.style!=='trail'&&link.style!=='avenue')continue
    const {x,z,a,b,w}=link
    station+=distance(a,b)
    if(station<next)continue
    const k=hash(Math.floor(x*2),Math.floor(z*3)),dir=k%2?1:-1
    const q={x,z,nx:a.nx*dir,nz:a.nz*dir}
    if(!vacant(network,x,z,13,0,4))continue
    if(k%4!==1)fixture(offset(q,w+.96),q.nx,q.nz,k,false)
    if(k%3===1)fixture(offset(q,-w-.98),-q.nx,-q.nz,k+73,true)
    const h=7.8+k%51*.13
    tree(offset(q,5.85,-3.9),k+11,h)
    if(k%5<3)tree(offset(q,-8.1,4.6),k+503,h+2)
    next=station+21+k%16
  }
  // Deep borders behind the ironwork, and irregular groups on the
  // inland side of walks. One side of a lake walk stays open for views.
  // Use the same clearances on every setting, including the low mesh.
  function wood(p,seed,count){
    const kind=1+seed%3
    const spread=6.8+(seed>>>9)%27*.11
    const high=13.2+(seed>>>16)%59*.13
    for(let i=0;i<count;i++){
      const n=hash(seed,i+23)
      const t=i*.94+(n%31)*.014
      const u=(i-(count-1)*.5)*spread*.86+((n>>>6)%27-13)*.142
      const v=Math.cos(t)*spread+((n>>>14)%27-13)*.38+(i%2)*5.8
      const q=offset(p,v,u)
      const h=high*(.58+((n>>>12)%47)*.01)
      if(!free(q,3.31,h))continue
      hold(q,3.31)
      const k=n%5?kind:1+(n>>>6)%3
      trees.push({x:q.x,z:q.z,seed:n,h,k,wood:true,width:.44+(n>>>9)%19*.009})
      if(n%3===0)continue
      for(let j=0;j<2+(n&1);j++){
        const a=t+.59*j,r=2+(n>>>j)%8*.25
        const x=q.x+Math.cos(a)*r,z=q.z+Math.sin(a)*r
        if(clear(x,z)&&!walkAt(x,z,1)&&!reserved(x,z,1)&&vacant(network,x,z,1.6,0,3.4)){
          trees.push({x,z,seed:n+j+1,h:1.24+(n>>>j)%13*.139,k:4})
        }
      }
    }
  }
  for(const {p,seed,span} of fronts)if(span%6===2){
    wood({...p,...offset(p,18+(seed>>>12)%23)},seed,6+seed%6)
  }
  let deep=0
  for(const {a,b,x,z,style} of paths){
    if(style!=='trail')continue
    deep-=distance(a,b)
    if(deep>0)continue
    const seed=hash(Math.floor(x),Math.floor(z))
    const q={x,z,nx:a.nx,nz:a.nz}
    const reach=23+(seed>>>10)%33
    const sign=seed&1?1:-1
    const p=offset(q,reach*sign)
    wood({...q,...(clear(p.x,p.z)?p:offset(q,-reach*sign))},seed,5+(seed>>>11)%7)
    deep=84+seed%89
  }
  function claim(q,r,h){
    if(!free(q,r,h))return false
    hold(q,r)
    return true
  }
  // A grove repeats the same species in a loose crescent. Leave a
  // long sightline through the centre of the lawns and over the water.
  function grove(x,z,seed){
    seed>>>=0
    if(seed%5>1)return
    for(let i=0;i<3;i++){
      const a=seed+i*1.556,r=8+(seed>>>i)%11
      const q={x:x+Math.cos(a)*r,z:z+Math.sin(a)*r}
      const h=7.6+(seed>>>i)%9
      if(!free(q,3.08,h))continue
      hold(q,3.08)
      trees.push({...q,seed,h,k:1+seed%3})
    }
  }
  return {trees,fixtures,claim,grove}
}
