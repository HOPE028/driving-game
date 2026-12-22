// Widths are measured from the median to the parapet on one side.
// Lanes 1–3 carry through traffic, 4 and 5 are for joining and leaving.
// At the eastern forks lanes 1–2 continue down to the street.
export const laneCentres=[2.5,6.4,10.6,14.5,18.3]
export const shoulders=[0,0,9.45,13.65,17.2,21]
export const dividers=[4.47,8.57,12.55,16.4]
// A stripe announces a usable lane. It needs the same clearance to
// the rail as a car following the centre of that lane.
export const laneFits=(half,lane)=>half>=Math.abs(lane)+1.2
export function dividerCount(half){
  let i=0
  while(i<dividers.length&&laneFits(half,laneCentres[i+1]))i++
  return i
}

// Openings are ordered by station, even on reverse-running ramps.
// Use exactly the same cut points for the white line and the barrier.
export function shoulderSections(road,side,start,end,section){
  if(side)for(const [l,r] of road.open[side<0?0:1]){
    if(r<=start)continue
    if(l>=end)break
    if(l>start)section(start,l)
    start=Math.max(start,r)
  }
  if(end>start)section(start,end)
}

const parallel=300
const taper=94
const compact=parallel+taper
const flare=14

// Fewer destinations between Somerset's industrial junctions and on
// the outer airport approach. Leave the city trunk routes at three.
// Stations delimit the two-lane stretch, excluding the 165 m tapers.
const quieter={
  west:[[13270,15230],[17910,19280]],
  merchant:[[4975,5930]]
}

export function outerLane(road,s,dir){
  if(road.terminal&&dir===1&&s>=road.terminal.p.s)return 6.4
  for(const [lo,hi] of road.narrows){
    if(s>=lo-330&&s<=hi+330){
      const t=Math.min(1,Math.max(0,Math.max(lo-s,s-hi)-165)/165)
      return 6.4+4.2*t*t*(3-2*t)
    }
  }
  return 10.6
}

// Pair the two ends of each straight or curved stretch in driving
// order. No duplicate strips of coplanar asphalt on a shared lane.
function carriageway(road,side,ends,mark){
  const along=s=>side>0?s:road.length-s
  const ports=ends.filter(e=>e.heading===side).sort((a,b)=>along(a.p.s)-along(b.p.s))
  const knots=[]
  function add(s,n){
    const width=shoulders[n]
    const last=knots.at(-1)
    if(last&&s<=last.s+.01){
      if(width!==last.width||s<last.s-.01)throw Error('Overlapping lane tapers on '+road.name+' at '+s)
      return
    }
    knots.push({s,width})
    mark(along(s))
  }
  for(const [i,e] of ports.entries()){
    const {exit,lanes}=e
    const s=along(e.p.s)
    const before=ports[i+(exit?-1:1)],beyond=ports[i+(exit?1:-1)]
    const near=q=>q&&Math.abs(q.p.s-e.p.s)<compact
    // A run of close off-ramps peels away from a continuous fourth
    // lane. The inverse arrangement receives successive on-ramps.
    const carry=near(beyond)&&exit===beyond.exit
    const shared=near(before)&&(before.exit===exit||before.lanes===1||before.local)
    const through=e.local?2:carry?4:3
    const total=e.local||shared||lanes===1&&!carry?4:5
    const centre=laneCentres[total-1]-(lanes-1)*1.9
    Object.assign(e,{through,total,centre,station:s,flare})
    if(e.local)road.terminal=e
  }
  // Use the same lane count at both ends of short weaving sections.
  for(let i=1;i<ports.length;i++){
    const a=ports[i-1],b=ports[i]
    if(a.exit||!b.exit||b.station-a.station>=compact||a.total===b.total)continue
    for(const e of [a,b]){
      e.total=4
      e.centre=laneCentres[3]-(e.lanes-1)*1.9
    }
  }
  const first={station:0,exit:true,through:3,limit:road.closed&(side>0?1:2)?45:20}
  const last={station:road.length,exit:false,through:ports.at(-1)?.local?2:3,limit:road.closed&(side>0?2:1)?45:20}
  add(0,3)
  for(let i=0;i<=ports.length;i++){
    const a=ports[i-1]??first,b=ports[i]??last
    const l=a.exit?a.through:a.total,r=b.exit?b.total:b.through
    const low=a.station+(a.limit??(a.exit?78:flare))
    const high=b.station-(b.limit??(b.exit?flare:78))
    const gap=high-low
    // Merge into the next exit instead of forcing a merge out and
    // immediately back in. Where there is room, drop a lane at a time.
    const floor=l===2?2:l>3&&r>3&&gap<2*compact+110?Math.min(l,r):3
    const count=l+r-2*floor
    let finish
    if(count){
      const space=gap/((l>floor)+(r>floor))
      function change(start,n,step){
        const delta=n-floor
        const run=Math.min(taper,space*.67/delta)
        const length=Math.min(space,parallel-flare+delta*run)
        for(let j=0;j<=delta;j++){
          const k=step===1?j:delta-j
          add(start+(length-(delta-k)*run)*step,n-k)
        }
        return length+flare
      }
      if(l>floor)a.run=change(low,l,1)
      if(r>floor)finish=()=>b.run=change(high,r,-1)
    }
    for(const [start,end] of side>0?road.narrows:road.narrows.slice().reverse()){
      const l=along(side>0?start:end),r=along(side>0?end:start)
      if(l<low||r>high)continue
      add(l-165,3)
      add(l,2)
      add(r,2)
      add(r+165,3)
    }
    if(finish)finish()
    if(i===ports.length)break
    if(!a.exit)a.run??=b.station-a.station
    if(b.exit)b.run??=b.station-a.station
    if(b.exit)add(b.station-flare,b.total)
    add(b.station,b.through)
    if(!b.exit)add(b.station+flare,b.total)
  }
  add(road.length,last.through)
  for(const e of ports){
    const p=road.sample(e.p.s),d=side*e.centre
    e.p={...p,x:p.x+p.nx*d,z:p.z+p.nz*d}
  }
  if(side<0)knots.reverse()
  for(const k of knots)k.s=along(k.s)
  return knots
}

function value(knots,s){
  let i=0,j=knots.length-1
  while(j-i>1){
    const m=i+j>>1
    if(s<knots[m].s)j=m
    else i=m
  }
  const a=knots[i],b=knots[j]
  return a.width+(b.width-a.width)*(s-a.s)/(b.s-a.s)
}

// Insert exact width breakpoints before indexing segments. Geometry,
// collisions and supports all share these same piecewise-linear edges.
export function planLanes(highways,ramps){
  const ports=new Map(highways.map(h=>[h,[]]))
  for(const r of ramps){
    const lanes=r.from.road.level&&r.to.road.level?2:1
    if(r.from.road.level)ports.get(r.from.road).push(Object.assign(r.from,{exit:true,lanes,local:r.number===64||r.number===99}))
    if(r.to.road.level)ports.get(r.to.road).push(Object.assign(r.to,{exit:false,lanes}))
  }
  for(const road of highways){
    const points=[],mark=s=>points.push(road.sample(s))
    road.narrows=quieter[road.key]??[]
    road.connections=ports.get(road)
    const left=carriageway(road,-1,ports.get(road),mark)
    const right=carriageway(road,1,ports.get(road),mark)
    road.halfAt=(s,side)=>value(side<0?left:right,s)
    const line=road.line
    const all=[...line,...points].sort((a,b)=>a.s-b.s)
    line.length=0
    for(const p of all){
      if(line.length&&p.s-line.at(-1).s<.001)continue
      p.left=value(left,p.s)
      p.right=value(right,p.s)
      line.push(p)
    }
  }
}
