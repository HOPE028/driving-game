import {parked,parkedSize,parkedType} from './gotham-parked.js'
import {stallWidth,parkingPlan} from './gotham-parking.js'
import {hash} from './gotham-design.js'
import {garden} from './gotham-greens.js'
import {shadeEdge} from './gotham-finish.js'
import {truckLane} from './gotham-courts.js'
import {freightLot} from './gotham-stockyards.js'
import {parkingPrint} from './gotham-posters.js'

const iron=0x26313a,steel=0x4d5964,black=0x151a24,brass=0xd39746,white=0xddd9c7,stone=0x928d85
const sides=[-1,1]

// Site outlines meet at the surveyed lot lines. The pavement and lawn
// shaders use world coordinates, so adjacent triangles share their grain.
function ground(b,site,f){
  const {x,z,width,depth,use,outline}=site
  const [mesh,y,color]=use==='parking'?[b.road,.013,0xc6c4be]:
    use==='garden'?[b.lawn,.017,0xb8c0ab]:[b.road,.014,site.hardstand?0xcecbbe:0xc6ac8f]
  if(site.block&&use==='yard'&&!site.hardstand){
    f.strip(mesh,0,0,width,truckLane*2,y,0xcecbbe)
    const border=depth/2-truckLane
    for(const side of sides)f.strip(mesh,0,side*(truckLane+border/2),width,border,y,color)
    return
  }
  if(!outline){
    f.strip(mesh,0,0,width,depth,y,color,[0,0,width/6,depth/6])
    return
  }
  const point=i=>[x+outline[i][0],y,z+outline[i][1]]
  const origin=point(0)
  for(let i=1;i<outline.length-1;i+=2){
    mesh.quad(origin,point(i),point(i+1),point(Math.min(i+2,outline.length-1)),color,[0,0,4,4])
  }
}

function ticket(b,f,x,z,near,solid){
  if(!near){
    f.box(x,1.24,z,.098,2.46,.098,steel)
    f.box(x,2.46,z,1.373,.786,.093,iron)
    f.wall(b.posters,x,2.46,z-.056,1.34,.75,parkingPrint(0),0xffffff,1.52)
    f.box(x,1,z+.47,.48,1.96,.51,0x384754)
    solid(x,z+.29,.48,.93,2.88)
    return
  }
  f.box(x,1.93,z+.47,.563,.18,.64,steel,b.relief)
  f.wall(b.posters,x,1.51,z+.209,.371,.5,parkingPrint(3))
  f.wall(b.lights,x,1.924,z+.13,.258,.024,undefined,0x85c5c6)
  for(let i=0;i<4;i++)f.wall(b.relief,x-.108+.072*i,1.449,z+.194,.043,.045,undefined,white)
  f.wall(b.relief,x,1.092,z+.206,.271,.053,undefined,black)
}

function island(b,f,bed,near,solid,paved){
  const {x,v,w,d}=bed
  if(!near){
    f.box(x,.099,v,w,.178,d,0x9d9d95)
    f.strip(paved?b.walk:b.lawn,x,v,w-.32,d-.32,.192,paved?0x817e78:0x6f8555)
    solid(x,v,w,d,.188)
    for(const s of sides)shadeEdge(b,f,x,v+s*d*.5,w+.32,-s*.53,.034,.81)
    return
  }
  // Section joints on the long kerbs, and brass reflectors at each end.
  const n=Math.ceil(w/1.62)
  for(const s of sides){
    for(let i=0;i<n;i++){
      const u=x+w*((i+.5)/n-.5)
      f.box(u,.21,v+s*(d/2-.08),w/n-.022,.051,.143,i%3?stone:0xa99d8f,b.relief)
    }
    const end=x+s*(w/2-.08)
    f.box(end,.21,v,.143,.051,d-.34,stone,b.relief)
    for(const sign of sides)f.box(end,.246,v+sign*(d/2-.61),.146,.024,.42,brass,b.relief)
  }
}

// The sign's front and the arrows point into the aisle for each row.
// Painted markings are on the road batch. Wheel stops are close detail.
function lanes(b,f,row,plan){
  const {start,count,side,back,v}=row
  const center=start+stallWidth*(count-1)/2
  f.strip(b.paint,center,back,count*stallWidth,.103,.034,white)
  for(let i=0;i<=count;i++)f.strip(b.paint,start+(i-.5)*stallWidth,v,.093,5.46,.032,white)
  if(count<4||!plan.grid&&plan.rows.length===1)return
  const axis=plan.aisle
  const tip=(u,z)=>f.at(center-u*side,.036,axis+z*side)
  f.strip(b.paint,center+.45*side,axis+side*1.68,2.42,.205,.036,white)
  b.paint.quad(tip(.76,2.24),tip(1.75,1.68),tip(.76,1.12),tip(.76,1.68),white)
  if(row===plan.rows[0]){
    for(let i=-1;i<=1;i++)f.strip(b.paint,center+i*stallWidth*1.38,axis,1.88,.148,.036,0xeabb51)
  }
}

function priorityBay(b,site,f,row,near,solid){
  const {reserved:{i,access,hatch},side,v,start,back}=row
  const x=start+stallWidth*i,z=back+side*.75
  const [X,,Z]=f.at(x,0,z)
  const g=b.frame(X,Z,site.parking.rx*side,site.parking.rz*side)
  const ink=access?0x68abda:0x54baa5
  if(!near){
    if(access){
      f.box(x,1.34,z,.085,2.66,.085,steel)
      g.box(0,2.22,0,.79,.86,.102,iron)
      g.wall(b.posters,0,2.22,-.06,.75,.76,parkingPrint(1))
      solid(x,z,.1,.1,2.66)
    }else{
      f.box(x,1.04,z,.58,2.05,.37,0xd6d7d3)
      g.box(0,1.43,-.16,.503,.98,.112,iron)
      g.wall(b.posters,0,1.55,-.224,.443,.468,parkingPrint(4))
      g.wall(b.lights,0,1.938,-.22,.451,.049,undefined,ink)
      solid(x,z,.58,.37,2.08)
    }
    g.strip(b.posters,0,-4.85,1.42,1.42,.047,0xbfbcb8,parkingPrint(access?1:2))
    for(const s of sides)f.strip(b.paint,x+s*1.23,v,.133,5.36,.034,ink)
    if(access){
      const h=start+stallWidth*hatch
      for(let j=-2;j<=2;j++){
        const t=v+1.013*j
        b.paint.quad(f.at(h-1.32,.035,t-.46),f.at(h+1.32,.035,t+.32),
          f.at(h+1.32,.035,t+.46),f.at(h-1.32,.035,t-.32),ink)
      }
    }
  }else if(!access){
    // Suspended charging lead and protective bollards at the curb.
    for(const s of sides){
      g.box(s*.61,.584,0,.134,.79,.134,brass,b.relief)
      g.box(s*.61,.853,0,.14,.084,.14,iron,b.relief)
      g.box(s*.238,.877,-.244,.044,.9,.05,black,b.relief)
    }
    for(let j=0;j<8;j++){
      const p=(i,r)=>g.at(Math.cos(i*Math.PI/8)*r,.427-Math.sin(i*Math.PI/8)*r,-.249)
      b.relief.quad(p(j,.258),p(j,.216),p(j+1,.216),p(j+1,.258),black)
    }
  }
}

function parking(b,site,f,near,solid){
  const {seed,zone,parking:plan}=site
  if(!near)site.fleet=[]
  for(const row of plan.rows){
    const {side,v,bed,back,start,count}=row
    island(b,f,bed,near,solid,site.deck)
    const broad=bed.w>3
    if(row===plan.rows[0]){
      lamp(b,site,f,near,solid,bed.x+(broad?0:.41),bed.v-side*(broad?.88:1.62))
    }
    if(row===plan.rows.at(-1)&&(count>=5||!(zone%4))){
      const u=bed.x+(broad?1.46:-.45),z=bed.v-side*(broad?1.33:2.05)
      const [X,,Z]=f.at(u,0,z)
      ticket(b,b.frame(X,Z,side*plan.rx,side*plan.rz),0,0,near,
        (x,v,...size)=>solid(u+side*x,z+side*v,...size))
    }
    if(!near)lanes(b,f,row,plan)
    if(row.reserved)priorityBay(b,site,f,row,near,solid)
    let fixed=(seed>>>7)%count
    while(row.reserved&&(fixed===row.reserved.i||fixed===row.reserved.hatch))fixed=(fixed+1)%count
    for(let i=0;i<count;i++){
      if(row.reserved?.hatch===i)continue
      const x=start+stallWidth*i,k=hash(seed+side*85,i+1)
      if(near){
        f.box(x,.109,back-side*.39,1.79,.168,.176,stone,b.relief)
        for(const sign of sides)f.box(x+sign*.61,.2,back-side*.39,.23,.012,.18,brass,b.relief)
        continue
      }
      if(row.reserved?.i===i||i!==fixed&&k%100>=48+(zone>>>9)%24)continue
      const y=v-side*(.105+(k%8)*.024),[X,,Z]=f.at(x,0,y)
      const dir=k%7<2?-side:side
      const bay={x:X,z:Z,dir,k}
      if(b.parked?.length){
        // Reserve some of each original silhouette. Use the same
        // deterministic stall at every streaming distance and on revisit.
        const type=parkedType(k)
        let n=0
        for(let j=0;j<b.parked.length;j++)if(b.parked[j].type===type){
          n++
          if((k>>>5)%(n+1)===n)bay.coach=j
        }
      }
      site.fleet.push(bay)
      solid(x,y,...parkedSize(k))
    }
  }
  if(near)parkedRow(b,site,true)
}

// Keep contacts in the owning street tile for the whole drive. Stream
// the bodywork in smaller groups and leave lenses and rims for close up.
export function parkedRow(b,site,near=false){
  const {rx,rz}=site.parking??site
  for(const {x,z,dir,k,coach} of site.fleet){
    if(near&&coach!=null)continue
    parked(b,b.frame(x,z,rx*dir,rz*dir),k,near)
  }
}

function lamp(b,site,f,near,solid,x,z){
  const {use,deck,block,seed}=site
  const yard=use==='yard',color=yard?0xffc088:0xd4e5f7
  const h=deck?4.42:block?7.23:5.34
  if(!near){
    f.box(x,h/2,z,.126,h,.126,steel)
    f.box(x,.37,z,.356,.74,.356,0x636970)
    f.box(x-.56,h,z,1.23,.086,.183,steel)
    f.box(x-1.12,h,z,.91,.143,.473,0x34414e)
    f.strip(b.lights,x-1.18,z,.617,.322,h-.078,color)
    b.spill(f.at(x-1.23,h-.12,z),block?24:19,color,.77+(seed%5)*.041)
    b.halo(f.at(x-1.2,h-.118,z),2.2,color,.58)
    solid(x,z,.358,.358,h)
  }else{
    f.box(x,.658,z,.364,.17,.365,brass,b.relief)
    f.box(x-1.118,h+.096,z,.82,.06,.428,steel,b.relief)
    for(let i=0;i<6;i++)f.box(x-1.43+.115*i,h+.161,z,.037,.09,.401,iron,b.relief)
  }
}

export function courtyard(b,site,near){
  if(site.use==='parking')site.parking??=parkingPlan(site)
  const {x,z}=site,{rx,rz}=site.parking??site,f=b.frame(x,z,rx,rz)
  const solid=(u,v,w,d,h)=>{
    const [X,,Z]=f.at(u,0,v)
    b.solid(X,Z,w,d,h,Math.atan2(-rz,rx))
  }
  if(!near)ground(b,site,f)
  if(site.use==='garden')garden(b,site,f,near)
  else if(site.use==='parking')parking(b,site,f,near,solid)
  else{
    freightLot(b,site,f,near,solid)
    lamp(b,site,f,near,solid,site.width/2-.47,-site.depth*.19)
  }
}
