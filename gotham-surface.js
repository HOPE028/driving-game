import {laneFits,shoulderSections} from './gotham-lanes.js'
import {kerbHeight} from './gotham-crossings.js'
import {parkPlan} from './gotham-trails.js'
import {courtSurfaces} from './gotham-courts.js'
import {contactOverlap} from './vehicle-contact.js'
import {beachAt,landAt,nearestBank,parkAt,pavedCourt,pierAt,runwayAt,sandStart,shallowsEnd,tide} from './gotham-geography.js'
import {clamp,distance,offset,project,spatial,drivewayAt} from './gotham-network.js'

function ground(x,z,walkAt){
  const sand=beachAt(x,z)
  const any=sand?.d>=-25
  const shore=any?null:landAt(x,z)??pierAt(x,z)
  const runway=shore&&runwayAt(x,z)
  const park=shore&&parkAt(x,z),grass=park&&!pavedCourt(x,z)&&!walkAt(x,z)
  const water=any?sand.d>shallowsEnd:!shore
  const shallow=any&&sand.d>sandStart&&!water
  const height=any?sand.beach.point(sand.s,Math.max(0,sand.d)).y:0
  const bank=sand?.beach??(water?nearestBank(x,z):null)
  const nx=bank?.nx??1,nz=bank?.nz??0
  return {index:0,s:0,nx:any?-nz:nx,nz:any?nx:nz,offshoreX:nx,offshoreZ:nz,lateral:0,halfWidth:6,barrier:6,
    baseY:height,height:0,grade:sand?.d>0?(tide+.04)/(sandStart*sand.scale):0,
    deepIn:any&&!water?Math.max(1,Math.ceil(shallowsEnd-sand.d)):undefined,
    surface:any?'gravel':runway?'asphalt':grass?'grass':'paving',grip:shallow?.56:any?.71:runway?1:grass?.62:.84,
    name:sand?.beach.name??runway?.name??park?.name??shore?.name,water,tide,shallow,splash:null,wet:-1}
}

// Resolve vertical ownership before lateral distance. At a flyover the
// lower road stays selected until the player actually enters a slip.
export function countySurface(network){
  const {segments,highways}=network
  const courtyards=courtSurfaces()
  const {walkAt}=parkPlan(network)
  function offroad(x,z){
    const site=ground(x,z,walkAt)
    if(site.water||site.shallow)return site
    for(const plot of network.docks?.plots.at(x,z)??[]){
      if(!plot.walk)continue
      const dx=x-plot.x,dz=z-plot.z
      const u=dx*plot.rx+dz*plot.rz,v=dx*plot.rz-dz*plot.rx
      if(Math.abs(u)>plot.width*.5||Math.abs(v)>plot.depth*.5)continue
      const grass=plot.walk.beds.some(bed=>Math.abs(u-bed.u)<bed.width*.5&&
        Math.abs(v-plot.depth*.5-bed.v)<bed.depth*.5)
      site.surface=grass?'grass':'paving'
      site.grip=grass?.62:.84
      site.name=plot.walk.name
      return site
    }
    return courtyards.patch(x,z,site)
  }
  const walls=spatial()
  // Rails already have a spatial index through their source segments.
  // Bound their working set independently of how far the driver travels.
  const railCache=new Array(2048),empty=[]
  let cursor=0
  const barricades=[]
  // The centreline ribbons stop at their own edges. Fill the remaining
  // triangles against the same diagonals as the streamed asphalt mesh.
  const aprons=spatial()
  function triangle(x,z,a,b,c){
    const u=b.x-a.x,v=b.z-a.z,w=c.x-a.x,t=c.z-a.z,det=u*t-v*w
    if(Math.abs(det)<1e-7)return
    const X=x-a.x,Z=z-a.z
    const i=(X*t-Z*w)/det,j=(u*Z-v*X)/det
    if(i<-.001||j<-.001||i+j>1.001)return
    return a.y+(b.y-a.y)*i+(c.y-a.y)*j
  }
  function apronAt(x,z,level){
    for(const {fork,ramp,a,b} of aprons.at(x,z)){
      const {main,side}=fork
      if(level&&level!==main.level&&level!==ramp.level)continue
      const y=triangle(x,z,a.a,a.b,b.b)??triangle(x,z,a.a,b.b,b.a)
      if(y===undefined||!level&&y>.5)continue
      const f=project(a.a,b.a,x,z)
      const p=main.sample(a.u+(b.u-a.u)*f)
      return {index:main.level,s:p.s,baseY:y,height:0,grade:p.grade,curvatureY:0,nx:p.nx,nz:p.nz,
        lateral:side*main.halfAt(p.s,side),halfWidth:main.halfAt(p.s,side),barrier:main.halfAt(p.s,side),surface:'asphalt',grip:1,
        name:main.name,roadId:main.id,bridge:!landAt(x,z),shallow:false,water:false,splash:null,wet:-1}
    }
  }
  function locate(x,z,level=0){
    const near=segments.at(x,z)
    let active=0,depth=Infinity
    if(level)for(const {a,b,road} of near){
      if(road.level!==level)continue
      const t=project(a,b,x,z)
      const d=(x-a.x-(b.x-a.x)*t)**2+(z-a.z-(b.z-a.z)*t)**2
      if(d<depth){
        active=a.y+(b.y-a.y)*t
        depth=d
      }
    }
    let chosen,error=Infinity,part,normal,dist,width
    for(const seg of near){
      const {a,b,dx,dz,ds,road}=seg
      const f=clamp(((x-a.x)*dx+(z-a.z)*dz)/(ds*ds))
      const rx=x-a.x-dx*f,rz=z-a.z-dz*f
      const d=rx*rx+rz*rz
      if(d>(seg.span+2.8)**2)continue
      let w=road.width
      if(road.halfAt){
        w=dx*rz>dz*rx?a.right+(b.right-a.right)*f:a.left+(b.left-a.left)*f
      }
      const h=a.y+(b.y-a.y)*f,rise=Math.abs(h-active)
      if(rise>.64&&road.level!==level)continue
      // Prefer the surface actually under the tyres at the tapered end
      // of an on-ramp. Ignore a nearby deck on the opposite carriageway.
      const outside=d>(w+.16)**2
      if(outside&&road.level!==level)continue
      // At a junction a narrow side street can end under the outside
      // lane of a wider avenue. Continuous pavement wins over its kerb.
      const kerb=!road.level&&d>(road.width-.13)**2
      const score=d+rise*rise*20+(outside?500:kerb?150:0)-(level&&road.level===level?240:0)
      if(score>=error)continue
      error=score;chosen=seg;part=f;normal=(dz*rx-dx*rz)/ds;dist=d;width=w
    }
    if(!chosen||dist>width**2||level&&depth===Infinity){
      const apron=apronAt(x,z,level)
      if(apron)return apron
      if(!chosen)return offroad(x,z)
    }
    const {a,b,dx,dz,ds,road}=chosen
    const lateral=-normal,w=width,h=a.y+(b.y-a.y)*part
    // The loading apron runs up to the first cross section. There is
    // no kerb across the yard entrance at the radial end of the road.
    if(road.gate&&part===0&&a.s===0)return offroad(x,z)
    if(dist>(w+.26)**2&&!road.level){
      const site=offroad(x,z)
      // Off-road patches have a nominal lateral offset of zero. Keep
      // sampling the rear axle after the nose crosses the pavement.
      site.nearKerb=true
      return site
    }
    let edge=road.level?0:clamp((Math.sqrt(dist)-w+.12)/.215)
    if(edge&&network.docks){
      if(drivewayAt(road,a.s+ds*part,Math.sign(lateral),.97))edge=0
      // At an aligned T the radial end of the cross street can be
      // closer than the quay. Keep the same opening across both.
      else for(const plot of network.docks.plots.at(x,z)){
        if(plot.walk)continue
        const u=x-plot.x,v=z-plot.z
        if(2*Math.abs(u*plot.rx+v*plot.rz)<plot.width&&
          2*Math.abs(u*plot.rz-v*plot.rx)<plot.depth){edge=0;break}
      }
    }
    const kerb=edge?kerbHeight(network,chosen,part,Math.sign(lateral)):0
    const grade=a.grade+(b.grade-a.grade)*part
    return {index:road.level,s:a.s+ds*part,baseY:h,height:edge*kerb,kerb,
      grade,curvatureY:(b.grade-a.grade)/ds,nx:-dz/ds,nz:dx/ds,
      lateral,halfWidth:w,barrier:w,surface:kerb?'kerb':'asphalt',grip:kerb?.9:1,
      name:road.name,bridge:chosen.water,roadId:road.id,shallow:false,splash:null,wet:-1}
  }

  function wall(a,b,type){
    return {a,b,type,x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2,
      yaw:Math.atan2(b.x-a.x,b.z-a.z),spec:{width:type==='divider'?.62:.43,length:distance(a,b)+.06}}
  }
  for(const ramp of network.ramps)for(const fork of ramp.forks){
    const {flare,wedge,tip}=fork
    for(const strip of [flare,wedge])for(let i=1;i<strip.length;i++){
      const a=strip[i-1],b=strip[i]
      aprons.insert({fork,ramp,a,b},a.a,b.a,10)
    }
    fork.rails=[]
    if(tip.a.y<.48&&landAt(tip.a.x,tip.a.z))continue
    const outer=wall(flare[0].a,flare.at(-1).b,'rail')
    const nose=wall(tip.a,tip.b,'nose')
    for(const barrier of [outer,nose]){
      fork.rails.push(barrier)
      walls.insert(barrier,barrier.a,barrier.b,6)
    }
  }
  for(const road of highways){
    for(const [end,flag] of [[0,1],[-1,2]]){
      if(!(road.closed&flag))continue
      const p=road.sample(flag===1?2:road.length-2)
      const barrier=wall(offset(p,-road.width),offset(p,road.width),'closed')
      walls.insert(barrier,barrier.a,barrier.b,6)
      barricades.push({road,p,barrier,sign:flag===1?-1:1})
    }
  }

  // Build just the barriers in the current neighbourhood. The same
  // objects are used for drawing and collision, including gore openings.
  function barriers(seg){
    if(seg.rails)return seg.rails
    const {road,a,b,water}=seg
    if(!road.level&&!water)return empty
    const y=(a.y+b.y)/2,station=(a.s+b.s)/2
    if(!water&&y<.48)return empty
    const old=railCache[cursor]
    if(old)old.rails=null
    railCache[cursor]=seg
    cursor=(cursor+1)%railCache.length
    const rails=seg.rails=[]
    function add(side,type){
      const at=s=>offset(s===a.s?a:s===b.s?b:road.sample(s),side*(road.halfAt?.(s,side)??road.width))
      function section(start,end){
        if(end-start<.03)return
        const u=at(start),v=at(end)
        // Only flat junctions can share a carriageway. An unrelated
        // road passing underneath a viaduct never opens its parapet.
        if(Math.min(u.y,v.y)<3.65){
          const n=Math.ceil(distance(u,v)/3)
          for(let i=0;i<=n;i++){
            const t=i/n,x=u.x+(v.x-u.x)*t,z=u.z+(v.z-u.z)*t,h=u.y+(v.y-u.y)*t
            for(const other of segments.at(x,z)){
              const {road:r,a:l,b:m}=other
              if(r===road||r.level&&road.level&&
                (r.from?.road===road||r.to?.road===road||road.from?.road===r||road.to?.road===r))continue
              const q=project(l,m,x,z)
              if(Math.abs(l.y+q*(m.y-l.y)-h)>3.4)continue
              if((x-l.x-q*other.dx)**2+(z-l.z-q*other.dz)**2<(r.width+1.1)**2)return
            }
          }
        }
        // Join the same short castings in both the renderer and the
        // collision grid. Approach ramps still use their surveyed gaps.
        const count=Math.max(1,Math.ceil(distance(u,v)/7.6))
        let from=u
        for(let i=1;i<=count;i++){
          const to=i===count?v:at(start+(end-start)*i/count)
          const panel=wall(from,to,type)
          panel.breakable=true
          panel.side=side
          panel.start=start+(end-start)*(i-1)/count
          panel.end=start+(end-start)*i/count
          rails.push(panel)
          from=to
        }
      }
      // Clip to the measured opening. Dropping a whole intersecting
      // segment could leave up to 36 metres of unprotected drop.
      shoulderSections(road,side,a.s,b.s,section)
    }
    if(road.kind==='highway'&&y>3.8&&station>54&&station<road.length-54)add(0,'divider')
    for(const side of [-1,1])add(side,water?'bridge':'rail')
    return rails
  }
  function wallContact(car,damage){
    const {x,z}=car
    let hit=null
    const y=car.bottomY??car.groundY??car.y??0
    function check(obj){
      if(Math.abs(y-obj.y)>3.4||Math.abs(x-obj.x)+Math.abs(z-obj.z)>10+obj.spec.length)return
      if(damage?.missing(obj))return
      const next=contactOverlap(car,obj)
      if(next&&(!hit||next.depth>hit.depth)){
        hit=next
        if(obj.breakable)hit.panel=obj
      }
    }
    for(const seg of segments.at(x,z)){
      if(!seg.road.level&&!seg.water)continue
      for(const obj of barriers(seg))check(obj)
    }
    for(const obj of walls.at(x,z))check(obj)
    return hit
  }
  // An empty or blocked rewind trail must not drop a car through a
  // bridge. Work on the measured roads here, not the 2D chart polylines.
  function recoveryLane(x,z,yaw,level,height,clear){
    let best,score=Infinity
    const nearest=new Map()
    for(const radius of [62,420]){
      for(const {a,b,dx,dz,ds,road} of segments.around(x,z,radius)){
        const t=project(a,b,x,z)
        const d=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2
        if(d>radius*radius||d>=(nearest.get(road)?.d??Infinity))continue
        nearest.set(road,{s:a.s+t*ds,d})
      }
      for(const [road,{s,d}] of nearest){
        if(d>(score+road.width)**2||road.length<18)continue
        const lanes=road.laneOffsets??(road.oneWay||road.service?[0]:road.kind==='highway'?
          [2.5,6.4,10.6,-2.5,-6.4,-10.6]:road.width>7?[2.3,6.1,-2.3,-6.1]:[2.4,-2.4])
        const same=road.level===level
        const low=road.closed&1?36:9,high=road.length-(road.closed&2?36:9)
        for(const delta of [0,-8,8,-16,16,-25,25]){
          const at=clamp(s+delta,low,high)
          const p=road.sample(at)
          if(!same&&Math.abs(p.y-height)>2.5)continue
          const junction=road.cuts?.some(q=>Math.abs(q.s-at)<14&&q.node.arms.length>1)
          for(const lane of lanes){
            if(road.halfAt&&!laneFits(road.halfAt(at,lane),lane))continue
            const direction=road.kind==='ramp'?1:road.oneWay??(lane<0?-1:1),angle=Math.atan2(-p.nz*direction,p.nx*direction)
            const q=offset(p,lane)
            const cost=Math.hypot(q.x-x,q.z-z)+11*(1-Math.cos(angle-yaw))+(same?0:39)+(junction?14:0)
            if(cost>=score)continue
            const hit=locate(q.x,q.z,road.level)
            if(hit.surface!=='asphalt'||hit.index!==road.level||Math.abs(hit.baseY-p.y)>.5)continue
            const pose={x:q.x,z:q.z,yaw:angle,level:road.level,groundY:hit.baseY}
            if(clear(pose)){best=pose;score=cost}
          }
        }
      }
      if(best)break
    }
    return best
  }

  return {locate,offroad,barriers,barricades,wallContact,recoveryLane,courtyards}
}
