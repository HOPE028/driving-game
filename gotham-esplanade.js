import {hash} from './gotham-design.js'
import {beaches,beachAt,landAt,piers,reserved,shores} from './gotham-geography.js'

// A quay is a separate surveyed line from its road. Rounding a bend on
// the street must not pull the path out over water, or kink a seawall.
// Follow the actual bank, only where it has a coastal road behind it.
function quayside(network,x,z,nx,nz){
  if(beachAt(x,z)||reserved(x,z,5.2)||!landAt(x-3.65*nx,z-3.65*nz))return
  let best=Infinity,street
  for(const seg of network.segments.at(x,z)){
    const {a,dx,dz,ds,road,span}=seg
    if(road.level&&Math.min(a.y,seg.b.y)>7.2)continue
    const u=x-a.x,v=z-a.z
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(ds*ds)))
    const q=(u-t*dx)**2+(v-t*dz)**2
    if(q<((span??road.width)+6.4)**2)return
    if(road.quay&&q<34**2&&q<best&&(nx*(u-t*dx)+nz*(v-t*dz))>8){
      best=q
      street=road
    }
  }
  return street
}

// Fit the landward edge to the closest street or apron, including the
// inside of a bend. Reserve this before allocating neighbouring courts.
function ribbon(network,site){
  const {x,z,rx,rz,nx,nz,width:w,seed,works}=site
  let reach=24.3
  for(let i=0;i<=12;i++){
    const u=w*(i/12-.5),X=x+u*rx,Z=z+u*rz
    for(const seg of network.segments.at(X,Z)){
      const {a,b,ds,dx,dz,span,road}=seg
      if(road.level&&Math.min(a.y,b.y)>12)continue
      const A=X-a.x,C=Z-a.z
      const t=Math.max(0,Math.min(1,(A*dx+C*dz)/(ds*ds)))
      reach=Math.min(reach,Math.hypot(A-dx*t,C-dz*t)-(span??road.width)-3.97)
    }
    for(const dock of network.docks.plots.at(X,Z)){
      for(let d=3.1;d<reach+.8;d+=.85){
        const a=X-d*nx-dock.x,c=Z-d*nz-dock.z
        if(Math.abs(a*dock.rx+c*dock.rz)<dock.width*.5+.47&&
          Math.abs(a*dock.rz-c*dock.rx)<dock.depth*.5+.47){
          reach=Math.min(reach,d-.85)
          break
        }
      }
    }
    if(reach>3.08&&(!landAt(X-nx*reach,Z-nz*reach)||beachAt(X-nx*reach,Z-nz*reach)||
      reserved(X-nx*reach,Z-nz*reach,3.3)))reach=3.08
  }
  site.reach=Math.max(3.08,reach)
  site.beds=[]
  if(reach<5.36||w<13)return
  // A planted ribbon between the two walks, with breaks to see the river
  // from the street and cross to the benches. The ports keep wider breaks.
  const parts=w>28?2:1
  for(let i=0;i<parts;i++){
    const k=hash(seed,i+51)
    if(works&&parts>1&&i===1&&k%2&&reach<11)continue
    const width=Math.min(19,w/parts-(works?6.55:4.4))
    const depth=Math.min(reach-3.93,Math.max(4.73,reach*.44))
    const centre=(i+.5)*w/parts-w*.5
    const v=-3.42-(reach-3.93)*.5
    const bed={x:x+centre*rx+v*nx,z:z+centre*rz+v*nz,rx,rz,width,depth,u:centre,v,seed:k}
    site.beds.push(bed)
  }
}

export function quayPlants(site,plant){
  for(const {u,v,width:w,depth:d,seed:k} of site.beds){
    const z=v+Math.min(.5,d*.13)
    const trees=w<11||site.works||k%4===0?1:2
    for(let j=0;j<trees;j++){
      const x=u+(trees===1?(k%2?-.21:.21):j===0?-.271:.271)*w
      const h=4.86+((k>>>(3+5*j))%22)*.147
      plant(x,z,h,1+((k>>>16)+j)%3,.298+(k%6)*.013)
    }
    const groups=d>6?3:1+(k%3)
    for(let i=0;i<groups;i++){
      const x=u+w*((i+.5)/groups-.5)
      for(const sign of [-1,1]){
        plant(x+.54*sign,v-d*.234,1.04+.074*((k+sign+i)%7),4,.874)
      }
    }
  }
}

export function esplanades(network){
  const walks=[]
  for(const {name,points} of shores){
    if(name!=='Downtown'&&name!=='Uptown'&&name!=='Tricorner')continue
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length]
      if(beaches.some(q=>q.a.x===a.x&&q.a.z===a.z))continue
      const length=Math.hypot(b.x-a.x,b.z-a.z)
      const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
      const side=landAt((a.x+b.x)*.5-dz,(a.z+b.z)*.5+dx)?-1:1
      const nx=-dz*side,nz=dx*side
      const gaps=[]
      for(const p of piers){
        const x=p.x-a.x,z=p.z-a.z
        const s=x*dx+z*dz
        if(s< -24||s>length+24||Math.abs(x*nx+z*nz)>7)continue
        const r=Math.max(p.width*.5+.85,(network.docks.byPier.get(p)?.mouth??0)+3.5)
        gaps.push([s-r,s+r])
      }
      function run(from,to,road){
        if(to-from<7)return
        const cells=Math.ceil((to-from)/41),width=(to-from)/cells
        for(let j=0;j<cells;j++){
          const s=from+(j+.5)*width
          const x=a.x+s*dx,z=a.z+s*dz
          const seed=(((x|0)*2137)^((z|0)*24571))>>>0
          const works=road.name==='Tricorner Quay'||road.name==='Harbor Esplanade'||
            road.name==='West River Drive'&&z>1100
          walks.push({x,z,rx:-nz,rz:nx,nx,nz,width,seed,works,name:road.name,esplanade:true})
        }
      }
      // Sweep in two-metre intervals at the ends of a gap. A flush ramp at
      // a pier takes precedence over all furniture and both coping ends.
      const steps=Math.ceil(length/2),pitch=length/steps
      let start=0,current
      for(let k=0;k<=steps;k++){
        const s=k*pitch
        const road=s<4||s>length-4||gaps.some(([lo,hi])=>s>=lo&&s<=hi)?null:
          quayside(network,a.x+dx*s,a.z+dz*s,nx,nz)
        if(road===current)continue
        if(current)run(start,s-pitch,current)
        start=s
        current=road
      }
    }
  }
  for(const site of walks)ribbon(network,site)
  for(const site of walks){
    const {x,z,rx,rz,nx,nz,width,reach}=site
    const plot={x:x-reach*.5*nx,z:z-reach*.5*nz,width,depth:reach,rx,rz,walk:site}
    network.docks.plots.insert(plot,plot,plot,width*.5+43)
  }
  return walks
}
