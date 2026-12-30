import {randomSequence} from './scenery.js'
import {pedestrian} from './city-sidewalks.js'
import {hash} from './gotham-design.js'
import {landAt,beachAt,reserved} from './gotham-geography.js'
import {drivewayAt,offset,vacant} from './gotham-network.js'

// Sweep a rectangle the length of the walk. Use the fixture's own axes
// as well as the path axes, especially on the diagonal avenues.
export function openPath(props,x,z,dx,dz,span,pad=.81){
  const r=span*.5+pad,w=r*Math.abs(dx)+pad*Math.abs(dz),d=r*Math.abs(dz)+pad*Math.abs(dx)
  let clear=true
  props.query(x-w,z-d,x+w,z+d,box=>{
    if(!clear||box.height<.13)return
    const u=box.x-x,v=box.z-z,c=box.cos,s=box.sin
    const a=Math.abs(dx*c-dz*s),b=Math.abs(dx*s+dz*c)
    const half=box.spec.width*.5,deep=box.spec.length*.5
    if(Math.abs(u*dx+v*dz)>r+half*a+deep*b||Math.abs(u*dz-v*dx)>pad+half*b+deep*a)return
    if(Math.abs(u*c-v*s)>half+r*a+pad*b||Math.abs(u*s+v*c)>deep+r*b+pad*a)return
    clear=false
  })
  return clear
}

// dx,dz follow the frontage. The curb is to the right. Every party
// owns a separate stretch, including room to turn with an umbrella.
function party(list,props,random,x,z,y,dx,dz,span,busy,companion=0,clear){
  const role=random()
  const walk=role<(busy?.65:.79)
  const pair=!walk&&role>.84
  const reach=walk?span:pair?1.57:0
  if(!openPath(props,x,z,dx,dz,reach))return
  if(walk){
    const p=pedestrian(random,x,z,dx,dz,span,'walk')
    p.y=y
    list.push(p)
    if(companion&&p.shade<.47){
      const u=x-companion*dz,v=z+companion*dx
      if(!openPath(props,u,v,dx,dz,span))return
      if(clear&&!clear(u,v))return
      const friend=pedestrian(randomSequence(hash(Math.round(100*x),Math.round(100*z))),u,v,dx,dz,span,'walk')
      Object.assign(friend,{speed:p.speed,pause:p.pause,start:p.start+.24,rank:p.rank,y})
      list.push(friend)
    }
    return
  }
  const rank=random(),lean=random()*.28+.06
  for(const side of pair?[-1,1]:[0]){
    const at=side*.785
    const angle=pair?(side<0?lean:Math.PI-lean):.95+random()*1.26
    const c=Math.cos(angle),s=Math.sin(angle)
    const p=pedestrian(random,x+at*dx,z+at*dz,c*dx+s*dz,c*dz-s*dx,0,
      pair?'talk':role<.77?'phone':'hail')
    p.y=y
    p.rank=rank
    if(pair){
      p.partner={x:-2*at*dx,z:-2*at*dz}
      p.frontage=span
    }
    list.push(p)
  }
}

// These are the same clipped curb edges that form the actual Midtown
// paving. The missing row is the river channel, not another city block.
export function midtownWalks(layout,props){
  const people=[]
  for(const [index,block] of layout.blocks.entries()){
    if(block.j===2)continue
    for(const [n,{x,z,dx,dz,len}] of block.edges.entries()){
      if(len<17)continue
      const random=randomSequence(hash(index+43,n+19))
      const busy=Math.abs(x)<259&&z> -215
      const slots=Math.max(1,Math.round((len-8)/(busy?13:22)))
      const size=(len-8)/slots
      for(let i=0;i<slots;i++){
        if(!busy&&random()<.28)continue
        const u=4+(i+.5)*size,d=1.88+.54*random()
        const X=x+u*dx-d*dz,Z=z+u*dz+d*dx
        party(people,props,random,X,Z,.157,dx,dz,size-2.2,busy,busy?1.65:0)
      }
    }
  }
  // The East End uses rectangular apartment blocks beyond the grid.
  // Keep the narrow quays between the bridge abutments walkable too.
  for(const {l,r,a,b} of layout.river.lots){
    const random=randomSequence(hash(l,a))
    for(const [x,z,dx,dz,length] of [[l,a,1,0,r-l],[r,a,0,1,b-a],[r,b,-1,0,r-l],[l,b,0,-1,b-a]]){
      const count=Math.floor((length-12)/23)
      for(let i=0;i<count;i++){
        const step=(length-12)/count,u=6+step*(i+.5)
        party(people,props,random,x+u*dx-2.38*dz,z+u*dz+2.38*dx,.157,dx,dz,step-3,false)
      }
    }
  }
  for(const {x,a,b,side} of layout.river.shore){
    const random=randomSequence(hash(x,a))
    for(let z=a+14;z<b-14;z+=28){
      party(people,props,random,x-side*1.18,z,.157,0,side,21,false)
    }
  }
  return {people}
}

function passengers(people,site,props){
  const {x,z,rx,rz,seed}=site
  const random=randomSequence(seed)
  const count=site.local?1:site.long?2+seed%2:1+seed%2
  for(let i=0;i<count;i++){
    const u=(i-(count-1)*.5)*1.33+.26*random()
    const X=x+u*rx-.46*rz,Z=z+u*rz+.46*rx
    if(!openPath(props,X,Z,rx,rz,0,.32))continue
    const turn=random()*.94-.21,c=Math.cos(turn),s=Math.sin(turn)
    const p=pedestrian(random,X,Z,s*rx-c*rz,s*rz+c*rx,0,i?'phone':'wait',!site.local)
    p.y=.007
    p.rank*=.57
    people.push(p)
  }
}

// Anchor slots to the survey station, never the tile edge. Driving
// round a block regenerates the same people at the same clock phases.
export function countyWalks(tile,sites,layout,props,atStop){
  const people=[]
  for(const site of sites)if(site.busStop)passengers(people,site,props)
  for(const {a,b,road,water} of tile.roads){
    if(road.level||road.service||water||a.y>.01||b.y>.01)continue
    const busy=['night','central','village','civic'].includes(road.zone)||road.name==='Amusement Mile'
    const quiet=['industrial','harbor','estate'].includes(road.zone)
    const size=busy?13:quiet?32:19
    for(let i=Math.ceil(a.s/size-.5);(i+.5)*size<b.s;i++){
      const s=(i+.5)*size
      if(s<10||s>road.length-10)continue
      const mid=road.sample(s)
      for(const side of [-1,1]){
        const random=randomSequence(hash(road.id+1,side*(i+1)))
        if(random()<(quiet?.47:busy?.03:.18))continue
        const dx=side*mid.nz,dz=-side*mid.nx
        const span=Math.min(18,size-2.5)
        const distance=side*(road.width+2.19+.67*random())
        const {x,z}=offset(mid,distance)
        if(!landAt(x,z)||beachAt(x,z)||reserved(x,z,1.3))continue
        // Keep the entire path inside the 4.1 m paved shoulder, clear
        // of crossing roads, platform ends, wharf edges and driveways.
        function safe(u){
          const X=x+u*dx,Z=z+u*dz
          const station=s+side*u,p=road.sample(station)
          if(p.y>.01||Math.abs((X-p.x)*p.nx+(Z-p.z)*p.nz-distance)>.47)return false
          if(drivewayAt(road,station,side,2.9)||atStop?.(X,Z,2.9))return false
          return landAt(X,Z)&&vacant(layout.network,X,Z,3.5,0,2.2,road)
        }
        if(!safe(0)||!safe(-span/2)||!safe(span/2)||!safe(-span/4)||!safe(span/4))continue
        // A companion uses the inner strip of the same sidewalk.
        // Recheck the inside of the bend and crossing streets on that line.
        const together=busy&&Math.abs(distance)>2.66&&!atStop?.(x,z,5)
        function clear(u,v){
          for(let i=-2;i<=2;i++){
            const X=u+i*dx*span/4,Z=v+i*dz*span/4
            if(!landAt(X,Z)||!vacant(layout.network,X,Z,1.3,0,2.2))return false
          }
          return true
        }
        party(people,props,random,x,z,0,dx,dz,span,busy,together?-1.35:0,clear)
      }
    }
  }
  return people
}

// The paving strip in front of County storefronts rises 75 mm above
// the continuous shoulder. Use the same local axes as frontage().
export function thresholdHeight(props,x,z){
  let height=0
  props.query(x-4.2,z-4.2,x+4.2,z+4.2,box=>{
    if(!box.verge)return
    const u=(x-box.x)*box.cos-(z-box.z)*box.sin
    const v=(x-box.x)*box.sin+(z-box.z)*box.cos-box.spec.length/2
    if(Math.abs(u)<box.spec.width/2+.12&&v>=-.24&&v<box.verge)height=.081
  })
  return height
}
