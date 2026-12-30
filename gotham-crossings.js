// A junction on a 20 degree bend needs a much longer clear throat
// than a right-angle crossing. Use the actual edges of the adjacent
// carriageways, including ramp landings but excluding decks overhead.
// The same clipping test locates stop lines, continuous paint and kerbs.
const footprint=new WeakMap()
function asphalt(seg){
  let shape=footprint.get(seg)
  if(shape)return shape
  const {a,b,road:{width}}=seg
  const vertex=(p,d)=>[p.x+p.nx*d,p.z+p.nz*d]
  const points=[vertex(a,-(a.left??width)),vertex(b,-(b.left??width)),
    vertex(b,b.right??width),vertex(a,a.right??width)]
  shape=[]
  let c=points.at(-1)
  for(const d of points){
    const x=c[1]-d[1],z=d[0]-c[0],length=Math.hypot(x,z)
    if(length>.0001)shape.push({x:x/length,z:z/length,l:(c[0]*x+c[1]*z)/length})
    c=d
  }
  footprint.set(seg,shape)
  return shape
}

// Return the interval along a line that passes under this ribbon.
// Supplying the output lets an entire road tile reuse the same pair.
function crossing(seg,x,z,dx,dz,pad,out){
  let lo=0,hi=1
  for(const side of asphalt(seg)){
    const a=side.x*x+side.z*z-side.l+pad,b=side.x*dx+side.z*dz
    if(Math.abs(b)<1e-8){
      if(a<0)return false
    }else if(b>0)lo=Math.max(lo,-a/b)
    else hi=Math.min(hi,-a/b)
    if(lo>=hi)return false
  }
  if(out){out[0]=lo;out[1]=hi}
  return true
}

function roomAt(segments,road,p,across,pad){
  const x=p.x-across*p.nx,z=p.z-across*p.nz
  for(const seg of segments){
    if(seg.road===road||Math.abs((seg.a.y+seg.b.y)*.5-p.y)>1.42)continue
    const r=seg.span+seg.ds*.5+across+pad
    if(Math.abs(p.x-seg.mid.x)>r||Math.abs(p.z-seg.mid.z)>r)continue
    if(crossing(seg,x,z,2*across*p.nx,2*across*p.nz,pad))return false
  }
  return true
}

export function stopPosition(index,approach,stop){
  const {road,room,dir,s}=approach
  let max=Math.min(78,room-2)
  for(const cut of road.cuts??[]){
    const behind=(s-cut.s)*dir
    if(behind>stop+4&&cut.node.legs>=3)max=Math.min(max,behind-4)
  }
  const p=road.sample(s-dir*stop)
  const near=index.around(p.x,p.z,Math.max(0,max-stop)+road.width+6)
  const clear=d=>roomAt(near,road,road.sample(s-dir*d),road.width-.17,.55)
  // Keep the whole zebra crossing and both ends of the bar outside
  // merging traffic. A cramped block can take a bar without a crossing.
  let bar
  for(let d=stop;d<=max;d+=1.25){
    if(!clear(d))continue
    bar??=d
    if(clear(d-3.84))return {stop:d,zebra:true}
  }
  return {stop:bar??stop,zebra:false}
}

// Build one short candidate list per road segment, not per dash. The
// polygons are cached weakly and never retain a retired map.
export function streetEdges(network,seg,margin=0){
  const {mid,road,ds}=seg
  const near=[],range=ds*.5+seg.span+4.4+margin,height=(seg.a.y+seg.b.y)*.5
  for(const other of network.segments.around(mid.x,mid.z,range)){
    if(other.road===road||Math.abs((other.a.y+other.b.y)*.5-height)>1.47)continue
    const r=range+other.ds*.5+other.span
    const x=other.mid.x-mid.x,z=other.mid.z-mid.z
    if(x*x+z*z<=r*r)near.push(other)
  }
  const gates=road.driveways?.filter(d=>d.s+d.mouth+2>seg.a.s&&d.s-d.mouth-2<seg.b.s)
  if(!near.length&&!gates?.length)return
  const hit=[0,1],ranges=[]
  visible.crossings=near
  return visible
  function visible(p,q,u,pad){
    const x=p.x+p.nx*u,z=p.z+p.nz*u,dx=q.x+q.nx*u-x,dz=q.z+q.nz*u-z
    ranges.length=2
    ranges[0]=0;ranges[1]=1
    // A dropped curb interrupts only its own edge. Keep the lane
    // divider, centre paint and the sidewalk opposite the pier intact.
    if(gates&&Math.abs(u)>=road.width-.6&&q.s>p.s)for(const d of gates){
      if(d.side*u<0)continue
      const r=d.mouth+pad,t=d.s-p.s
      subtract(ranges,(t-r)/(q.s-p.s),(t+r)/(q.s-p.s))
    }
    for(const other of near){
      if(!crossing(other,x,z,dx,dz,pad,hit))continue
      subtract(ranges,hit[0],hit[1])
      if(!ranges.length)break
    }
    return ranges
  }
}

// A walk can continue under several crossing streets. Even with an 8 mm
// drop it can shine through the asphalt in a high camera or distant view.
// Split just the covered faces, keeping both slab coordinates in metres.
function outsideRoad(polygon,planes,output){
  const original=polygon,start=output.length
  for(const {x,z,l} of planes){
    let hit=false
    for(const p of polygon)if(x*p[0]+z*p[2]>l){hit=true;break}
    if(!hit){output.push(polygon);return}
  }
  for(const {x,z,l} of planes){
    let a=polygon.at(-1),d=x*a[0]+z*a[2]-l
    const inside=[],outside=[]
    for(const b of polygon){
      const e=x*b[0]+z*b[2]-l
      if(d*e<0){
        const t=d/(d-e),p=a.map((v,i)=>v+(b[i]-v)*t)
        inside.push(p)
        outside.push(p)
      }
      if(e>=0)inside.push(b)
      if(e<=0)outside.push(b)
      a=b;d=e
    }
    if(outside.length>=3)output.push(outside)
    if(inside.length<3){
      // The corner misses the strip. Undo intermediate cuts so a
      // cluster of junctions cannot subdivide empty pavement.
      output.length=start
      output.push(original)
      return
    }
    polygon=inside
  }
}

export function sidewalk(batch,seg,side,neighbors,uv){
  const {a,b,road:{width:w}}=seg
  const [u,v,U,V]=uv
  const at=(p,d,s,t)=>[p.x+p.nx*side*d,p.y-.008,p.z+p.nz*side*d,s,t]
  const strip=[at(a,w,u,v),at(a,w+4.1,U,v),at(b,w+4.1,U,V),at(b,w,u,V)]
  let pieces=[strip]
  for(const other of neighbors){
    if(other.road.level)continue
    const next=[]
    for(const face of pieces)outsideRoad(face,asphalt(other),next)
    if(!next.length)return
    pieces=next
  }
  for(const face of pieces){
    if(face===strip){
      batch.quad(...strip,0xd6d7d9,uv)
      continue
    }
    for(let i=1;i<face.length-1;i+=2){
      const corners=[face[0],face[i],face[i+1],face[i+2]??face[i+1]]
      batch.quad(...corners,0xd6d7d9)
      const coords=batch.uv
      let j=coords.length-8
      for(const p of corners){
        coords[j++]=p[3]
        coords[j++]=p[4]
      }
    }
  }
}

// Subtract the blocked part. An angled mouth can split a line into
// two separate visible pieces within a single survey span.
function subtract(ranges,a,b){
  for(let i=ranges.length-2;i>=0;i-=2){
    const l=ranges[i],r=ranges[i+1]
    if(l>=b||r<=a)continue
    if(l>=a&&r<=b)ranges.splice(i,2)
    else if(l>=a)ranges[i]=b
    else if(r<=b)ranges[i+1]=a
    else ranges.splice(i+1,0,a,b)
  }
}

const sides=[-1,1],white=0xf5f1dc,amber=0xffbd45
function along(a,b,t,u,y){
  return [a.x+(b.x-a.x)*t+u*(a.nx+(b.nx-a.nx)*t),
    a.y+(b.y-a.y)*t+y,a.z+(b.z-a.z)*t+u*(a.nz+(b.nz-a.nz)*t)]
}

// Give each approach its own stopping point. The outside shoulder of
// a T junction still follows the continuous side of the through street.
export function streetPaint(batch,seg,edges){
  const {a,b,road,ds}=seg
  const stops=[]
  for(const {node,s} of road.cuts??[]){
    if(s<a.s-82||s>b.s+82||node.arms.length<2&&!node.slips)continue
    const gap=node.legs>=5?15:node.signalised?10:6
    let start=s-gap,end=s+gap
    for(const c of node.approaches??[])if(c.road===road&&!c.lead){
      if(c.dir>0)start=Math.min(start,c.bar-.3)
      else end=Math.max(end,c.bar+.3)
    }
    stops.push([(start-a.s)/ds,(end-a.s)/ds])
  }
  function ink(u,w,color,edge=false,dashed=false){
    const ranges=edges?.(a,b,u,edge?.56:.4)??[0,1]
    if(!edge)for(const [l,r] of stops)subtract(ranges,l,r)
    else for(const c of road.controls??[]){
      if(c.lead||!c.zebra)continue
      const t=c.bar+c.dir*2.39
      subtract(ranges,(t-1.78-a.s)/ds,(t+1.78-a.s)/ds)
    }
    function draw(l,r){
      if((r-l)*ds<.45)return
      batch.quad(along(a,b,l,u-w,.014),along(a,b,l,u+w,.014),
        along(a,b,r,u+w,.014),along(a,b,r,u-w,.014),color)
    }
    for(let i=0;i<ranges.length;i+=2){
      const l=ranges[i],r=ranges[i+1]
      if(dashed){
        const start=a.s+l*ds,end=a.s+r*ds
        for(let s=Math.floor(start/11)*11;s<end;s+=11)draw(Math.max(l,(s-a.s)/ds),Math.min(r,(s+4-a.s)/ds))
      }else draw(l,r)
    }
  }
  for(const side of sides){
    ink(side*(road.width-.45),.074,white,true)
    ink(side*.13,.07,amber)
    if(road.width>7)ink(side*4.1,.078,white,false,true)
  }
}

// The tyre model climbs from 13 cm inside the edge to a 10.5 cm lip
// 25 cm beyond. Keep the gutter and bevel on that same slope and lower
// the blocks at crossings. Exclude narrow alleys and beach entrances.
const kerbs=new WeakMap()
function stoneHeight(road,s){
  for(const c of road.controls??[])if(c.zebra&&Math.abs(c.bar+2.39*c.dir-s)<2.6)return .024
  return .105
}

// Cache the cut-outs on first tyre contact. streetEdges returns one
// working array, so copy each side before sampling the opposite edge.
export function kerbHeight(network,seg,t,side){
  const {road,a,b,ds}=seg
  if(road.service||road.beach||road.level||seg.water)return 0
  let cuts=kerbs.get(seg)
  if(!cuts){
    const edge=streetEdges(network,seg)
    const span=u=>edge?edge(a,b,u,.97).slice():[0,1]
    cuts=[span(-road.width),span(road.width)]
    kerbs.set(seg,cuts)
  }
  const ranges=cuts[side>0?1:0]
  for(let j=0;j<ranges.length;j+=2){
    const l=ranges[j],r=ranges[j+1]
    if(t<l||t>r||(r-l)*ds<.57)continue
    const n=Math.max(1,Math.round((r-l)*ds/2.13)),step=(r-l)/n
    const i=Math.min(n-1,Math.floor((t-l)/step))
    return stoneHeight(road,a.s+ds*(l+(i+.5)*step)-.009)
  }
  return 0
}

export function curbstones(b,seg,edges){
  const {a,b:end,road,ds}=seg
  for(const side of sides){
    const u=side*road.width
    const ranges=edges?.(a,end,u,.97)??[0,1]
    const at=(t,d,y)=>along(a,end,t,u+side*d,y)
    for(let j=0;j<ranges.length;j+=2){
      const l=ranges[j],r=ranges[j+1]
      if((r-l)*ds<.57)continue
      const n=Math.max(1,Math.round((r-l)*ds/2.13)),step=(r-l)/n
      b.metal.quad(at(l,-.295,.006),at(r,-.295,.006),at(r,-.087,.009),at(l,-.087,.009),0x5d6165)
      for(let i=0;i<n;i++){
        const t=l+i*step,v=t+step-.018/ds,s=a.s+ds*(t+v)*.5
        const height=stoneHeight(road,s)
        const A=at(t,.095,height),B=at(v,.095,height)
        b.metal.quad(at(t,-.12,.006),at(v,-.12,.006),B,A,0x898888)
        b.metal.quad(A,B,at(v,.253,height),at(t,.253,height),(i+seg.i)%3?0xb5b1a6:0xa5a39b)
        b.metal.quad(at(t,.253,height),at(v,.253,height),at(v,.26,-.008),at(t,.26,-.008),0x757677)
        if(height<.1||(i+seg.i+side)%19!==0||v-t<1/ds)continue
        const k=(t+v)*.5
        const strip=(x,w,d,e,y,color)=>{
          const l=k+(x-w*.5)/ds,r=k+(x+w*.5)/ds
          b.metal.quad(at(l,d,y),at(l,e,y),at(r,e,y),at(r,d,y),color)
        }
        strip(0,.91,-.407,-.072,.013,0x20262a)
        for(let q=-4;q<=4;q++)strip(q*.096,.036,-.404,-.075,.018,0x5b615e)
      }
    }
  }
}

// Follow a clear, continuous avenue across the whole junction. A side
// branch gets a shorter guide which ends before it crosses the through
// lanes. Never route an arrow into an outgoing one-way in reverse.
export function movements(a){
  const {node,road,point,dir}=a
  let straight
  let best=.84
  const choices=[]
  for(const arm of node.arms){
    const other=arm.road
    for(const sign of sides){
      if(other===road&&sign!==dir)continue
      if(other.oneWay&&other.oneWay!==sign)continue
      if((sign>0?other.length-arm.s:arm.s)<9)continue
      const p=other.sample(arm.s+sign*16)
      const turn=dir*sign*(point.nx*p.nz-point.nz*p.nx)
      const forward=dir*sign*(point.nx*p.nx+point.nz*p.nz)
      if(forward<-.72)continue
      // At the theatre and the circus the named avenue turns the corner.
      // The straight-ahead arrow belongs to the best aligned departure.
      const choice={turn}
      choices.push(choice)
      if(forward>best){best=forward;straight=choice}
    }
  }
  let left=false,right=false
  for(const choice of choices)if(choice!==straight){
    if(choice.turn<-.25)left=true
    if(choice.turn>.25)right=true
  }
  return {ahead:!!straight,left,right}
}

function approachArrow(batch,a,u,turn,straight){
  const {road,dir,bar}=a
  const at=(x,d)=>alongPoint(road.sample(bar+dir*(d-12)),dir*(u+x),.032)
  if(straight){
    batch.quad(at(-.143,-3.18),at(.143,-3.18),at(.143,1.6),at(-.143,1.6),white)
    const tip=at(0,3.19)
    batch.quad(at(-.719,1.36),at(.719,1.36),tip,tip,white)
  }
  if(!turn)return
  const p=(x,y)=>at(turn*x,y+(straight?-.95:1.46))
  if(!straight)batch.quad(p(-.163,-4.64),p(.163,-4.64),p(.163,-.57),p(-.163,-.57),white)
  batch.quad(p(-.163,-.57),p(.163,-.57),p(.494,-.179),p(.278,.152),white)
  batch.quad(p(.278,.152),p(.494,-.179),p(.847,-.179),p(.847,.152),white)
  const tip=p(1.58,0)
  batch.quad(p(.679,.676),p(.679,-.676),tip,tip,white)
}

function alongPoint(p,u,y){
  return [p.x+p.nx*u,p.y+y,p.z+p.nz*u]
}

export function junctionGuides(b,network,a){
  const {node,road,dir,bar,stop,room}=a
  const multiple=road.width>7&&!road.oneWay
  const moves=movements(a)
  if(multiple&&room>stop+20){
    const local=network.segments.around(a.point.x,a.point.z,27)
    const clear=[8.2,12,15.8].every(d=>roomAt(local,road,road.sample(bar-dir*d),road.width-.45,.33))
    if(clear){
      if(moves.ahead||moves.left)approachArrow(b.paint,a,2.02,moves.left?-1:0,moves.ahead)
      if(moves.ahead||moves.right)approachArrow(b.paint,a,6.08,moves.right?1:0,moves.ahead)
    }
  }
  if(!a.zebra||stop<20||road.oneWay)return
  const other=node.approaches.find(c=>c.road===road&&c.dir!==dir&&!c.lead)
  // Never carry dashed lane lines around the bend across a different phase.
  const through=moves.ahead&&other?.zebra&&other.axis===a.axis
  const main=through&&!node.arms.some(c=>c.road!==road&&c.s>8&&c.s<c.road.length-8&&
    (c.road.width>road.width||c.road.width===road.width&&c.road.id<road.id))
  const limit=main?stop+other.stop-5.16:Math.min(stop*.64,stop-9)
  const at=(d,u)=>alongPoint(road.sample(bar+dir*d),dir*u,.024)
  for(let t=5.14;t<limit-.73;t+=3.68){
    const end=Math.min(t+1.39,limit)
    function dash(u,color){
      b.paint.quad(at(t,u-.079),at(t,u+.079),at(end,u+.079),at(end,u-.079),color)
    }
    if(multiple)dash(4.1,white)
    // Only one direction paints the centre of a continuous street.
    if(main&&(other.stop<20||dir===1)||!through&&t<stop*.42)dash(0,0xeeb457)
    if(main&&multiple&&other.stop<20)dash(-4.1,white)
  }
}
