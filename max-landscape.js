// Fold landmarks into the same continuous height field as the foothills.
// A broad apron under the centreline prevents triangles from spanning the
// road surface even on switchbacks. Coordinates and heights are in metres.
const clamp=t=>Math.max(0,Math.min(1,t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const scales={
  tsukuba:[19,0x587349],monza:[27,0x385430],bahrain:[14,0xd7ac81],
  eifel:[32,0x3f6540],mesa:[35,0xb86240],kelo:[34,0xc5d6e8],drift:[21,0x554b30]
}

function ridges(x,z){
  return .44*Math.sin(.012*x-.009*z)+.28*Math.sin(.008*x+.021*z)+
    .16*Math.cos(.028*x-.021*z)+.12*Math.cos(.041*x+.045*z)
}

function skyline(id,x,z,u){
  if(id==='drift'){
    // Snow basin with a small caldera, branching radial gullies and a
    // shallow alluvial apron. The bends wind to the east of the summit.
    const dx=x+323,dz=z+936,a=Math.atan2(dz,dx),r=Math.hypot(dx,dz)
    const groove=Math.sin(a*21+r*.004)*.47+Math.sin(a*9-r*.007)*.68+Math.cos(a*37)*.24
    const slope=clamp(1-Math.max(0,r-39)/644)
    return 314*slope**1.64+smooth(r/90)*slope*(groove*11+u*15)-Math.max(0,26-r)*.41
  }
  if(id==='tsukuba'){
    const peak=(x0,z0,w,d,h)=>{
      const r=Math.hypot((x-x0)/w,(z-z0)/d)
      return h*(1-smooth(r))
    }
    const left=peak(-64,-817,467,392,136)+peak(16,-795,138,124,41)
    const right=peak(273,-857,476,380,140)+peak(206,-869,154,91,42)
    const long=peak(65,-742,843,259,94)
    const skirt=Math.max(left,right,long)
    return skirt+smooth(skirt/65)*(u*26+9*ridges(x*3,z*3)+11*Math.sin(x*.03+z*.009))
  }
  if(id==='monza'){
    const ridge=1-smooth(Math.abs(z+2288+u*79)/501)
    const spur=1-smooth(Math.abs(z+2000+u*37)/204)
    const h=205+Math.sin(x*.012)*31+99*u+64*ridges(x*2.4,z*2.6)
    return Math.max(h*ridge,(98+48*u)*spur)
  }
  return 0
}

export function landscape(b,{id,randomSequence}){
  const {centerline:line}=b.track,random=randomSequence(7106)
  const [step,ground]=scales[id],route=line.filter((p,i)=>i%10===0)
  const xs=line.map(p=>p.x),zs=line.map(p=>p.z)
  const x1=Math.min(...xs)-960,x2=Math.max(...xs)+960
  const z1=Math.min(...zs)-1120,z2=Math.max(...zs)+960
  const eifel=id==='eifel',drift=id==='drift',snow=id==='kelo'
  const desert=id==='bahrain',sand=id==='mesa',italy=id==='monza'
  const wood=!desert&&!sand,groves=[],seeds=randomSequence(3147)
  function site(x,z){
    let nearest=Infinity,p,mean=0,total=0
    for(const q of route){
      const r=(x-q.x)**2+(z-q.z)**2
      if(r<nearest){nearest=r;p=q}
      if(eifel){
        const w=1/(1+r/26000),weight=w*w*w
        mean+=q.baseY*weight
        total+=weight
      }
    }
    const gap=Math.sqrt(nearest)-Math.max(p.left,p.right)
    const reach=smooth((gap-1.38*step)/(desert?108:eifel?286:173))
    const u=ridges(x,z),y=p.baseY??0
    let high
    if(desert){
      // Unequal slip faces and windward slopes, in staggered bands.
      const wind=Math.sin(x*.031+z*.014+u*1.6)
      high=5+14*Math.pow(.5+.5*wind,1.73)+8*(.45+u)+gap*.024
    }else if(eifel){
      // Smooth between the upper and lower legs of the valley instead
      // of switching abruptly where they are equally far from a vertex.
      high=mean/total+25+u*61+Math.sin(x*.005+z*.007)*44
    }else if(drift)high=15+u*47+gap*.085
    else if(sand)high=22+u*57+gap*.063
    else if(snow)high=12+u*24+gap*.048
    else high=(.55+u)*17+Math.max(0,gap-180)*(.065+.043*Math.sin(x*.006)*Math.cos(z*.004)+.021*u)
    const peak=skyline(id,x,z,u)
    if(peak>0)high=Math.max(high,peak)
    const low=eifel?y-49:drift?-19:!sand&&!snow?-1:y-23
    const height=low+reach*(high-low)
    if(wood&&gap>(snow?138:105)&&gap<387&&random()<.72&&height>low+6){
      const kind=snow?random()<.52?0:1:eifel?0:id==='tsukuba'?3:Math.floor(random()*4)
      b.plant([x,height-4,z],kind,14+random()*15)
    }
    // A second, cheaper canopy can reach the horizon without thousands
    // of complete branch meshes. Leave clearings and an alpine tree line.
    if(wood&&gap>204&&gap<(eifel?1210:964)&&height>low+12){
      const bare=(italy||drift)?smooth((height-74)/65):0
      const cover=smooth(.66+u*.74+.47*ridges(x*1.92,z*1.83))
      if(seeds()<cover*(1-bare))groves.push([x,height,z,.74+seeds()*.75,cover])
    }
    return [x,height,z]
  }
  const vertices=[]
  let previous
  for(let z=z1;z<z2;z+=step){
    const row=[]
    for(let x=x1;x<x2;x+=step){
      const a=site(x+random()*step*jitter,z+random()*step*jitter),k=row.length
      if(k&&previous){
        const q=row[k-1],c=previous[k],d=previous[k-1]
        const light=desert?.94:.86+.38*Math.tanh((a[1]-d[1])*.042)
        const ridge=a[1]>(drift?87:119)&&(drift||italy)
        b.terrain.quad(d,c,a,q,ridge?0x637087:ground,undefined,light)
      }
      row.push(a)
      if(wood)vertices.push(a)
    }
    previous=row
  }
  const cover=groves.length?terrainCover(vertices,previous.length,x1,z1,step):null
  return {groves,cover}
}

// A grid cell can reach beyond its nominal right and bottom edges by
// this fraction. The terrain is a continuous, opaque sheet of triangles.
const jitter=.42,split=3

// Divide each grid interval in three. A plane is lowest at a corner
// of a square. Both that value and the triangle's lowest vertex bound
// the terrain from below, so take the larger of the two for each face.
function floorGrid(vertices,cols,x1,z1,step){
  const inv=split/step,width=cols*split
  const floor=new Float32Array(vertices.length*split*split).fill(Infinity)
  function triangle(a,b,c){
    // Use the same position precision as the packed geometry.
    const ax=(Math.fround(a[0])-x1)*inv,az=(Math.fround(a[2])-z1)*inv,ay=Math.fround(a[1])
    const bx=(Math.fround(b[0])-x1)*inv,bz=(Math.fround(b[2])-z1)*inv,by=Math.fround(b[1])
    const cx=(Math.fround(c[0])-x1)*inv,cz=(Math.fround(c[2])-z1)*inv,cy=Math.fround(c[1])
    const dx=bx-ax,dz=bz-az,ex=cx-ax,ez=cz-az
    const det=dx*ez-dz*ex
    const gx=((by-ay)*ez-(cy-ay)*dz)/det
    const gz=(dx*(cy-ay)-ex*(by-ay))/det
    const base=ay-gx*ax-gz*az+Math.min(0,gx)+Math.min(0,gz)
    const left=Math.floor(Math.min(ax,bx,cx)),right=Math.floor(Math.max(ax,bx,cx))
    const top=Math.floor(Math.min(az,bz,cz)),bottom=Math.floor(Math.max(az,bz,cz))
    const low=Math.min(ay,by,cy)
    for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
      const j=v*width+u
      floor[j]=Math.min(floor[j],Math.max(low,base+gx*u+gz*v))
    }
  }
  // Match the d-c-a and d-a-q triangles sent to the GPU.
  for(let i=cols+1;i<vertices.length;i++){
    if(i%cols===0)continue
    const d=vertices[i-cols-1],a=vertices[i]
    triangle(d,vertices[i-cols],a)
    triangle(d,a,vertices[i-1])
  }
  return {floor,width}
}

// Consider all lines from the eye to a group of trees. At fraction t,
// their horizontal spread is at most t times the group's radius. When the
// entire cross-section lies under a ridge, every line had to cross it.
export function terrainCover(vertices,cols,x1,z1,step){
  const heights=Float32Array.from(vertices,p=>p[1])
  const {floor,width}=floorGrid(vertices,cols,x1,z1,step)
  const rows=heights.length/cols,inv=1/step
  let x,y,z

  function hidden(cx,cz,r,peak,prior,index){
    const dx=(cx-x1)*inv-x,dz=(cz-z1)*inv-z
    if(dx*dx+dz*dz<16)return false
    // The same ridge often still hides a grove on the next frame.
    // Try its previous cross-section first. Still test the full footprint.
    let i=prior?.[index]||1
    section:for(let n=1;n<16;n++,i=i===15?1:i+1){
      const t=i/16,a=x+t*dx,b=z+t*dz
      const ceiling=y+t*(peak-y)+.25
      if(floor[Math.floor(b*split)*width+Math.floor(a*split)]<ceiling)continue
      const pad=(t*r+.25)*inv
      if(a-pad<jitter||b-pad<jitter||a+pad>=cols-1||b+pad>=rows-1)continue
      const left=Math.floor((a-pad)*split),right=Math.floor((a+pad)*split)
      const top=Math.floor((b-pad)*split),bottom=Math.floor((b+pad)*split)
      for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
        const sample=floor[v*width+u]
        if(sample<ceiling||!Number.isFinite(sample))continue section
      }
      if(prior)prior[index]=i
      return true
    }
    return false
  }

  return camera=>{
    if(!camera?.isPerspectiveCamera||camera.near<.03||camera.far>3500)return
    // All four corners of the near plane must also clear the landscape.
    // Leave asymmetric projections and cameras at the edge of the grid alone.
    const p=camera.projectionMatrix.elements,e=camera.matrixWorld.elements
    const guard=camera.near*Math.hypot(1/p[0],1/p[5],1)+.25
    if(guard>1||p[8]||p[9]||camera.matrixWorld.getMaxScaleOnAxis()>1.00001)return
    x=(e[12]-x1)*inv;z=(e[14]-z1)*inv;y=e[13]
    const left=Math.floor(x-guard*inv-jitter),right=Math.floor(x+guard*inv)+1
    const top=Math.floor(z-guard*inv-jitter),bottom=Math.floor(z+guard*inv)+1
    if(left<0||top<0||right>=cols||bottom>=rows)return
    for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
      if(heights[v*cols+u]>=y-guard)return
    }
    return hidden
  }
}
