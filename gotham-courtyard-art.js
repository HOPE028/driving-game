import {parked,parkedSize} from './gotham-parked.js'
import {hash} from './gotham-design.js'
import {garden} from './gotham-greens.js'
import {shadeEdge} from './gotham-finish.js'
import {container,hardware,containerHeight} from './gotham-freight.js'
import {poster} from './gotham-posters.js'

const iron=0x26313a,steel=0x4d5964,black=0x151a24,brass=0xd39746,white=0xddd9c7,stone=0x928d85
const sides=[-1,1]

// Site outlines meet at the surveyed lot lines. The pavement and lawn
// shaders use world coordinates, so adjacent triangles share their grain.
function ground(b,site,f){
  const {x,z,width,depth,use,outline}=site
  const [mesh,y,color]=use==='parking'?[b.road,.013,0xc6c4be]:
    use==='garden'?[b.lawn,.017,0xb8c0ab]:[b.sand,.014,0x90877e]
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
    f.wall(b.posters,x,2.46,z-.056,1.34,.75,poster('parking'),0xffffff,1.52)
    f.box(x,1,z+.47,.48,1.96,.51,0x384754)
    solid(x,z+.29,.48,.93,2.88)
    return
  }
  f.box(x,1.93,z+.47,.563,.18,.64,steel,b.relief)
  f.wall(b.relief,x,1.51,z+.209,.371,.5,undefined,black)
  f.wall(b.lights,x,1.625,z+.197,.268,.143,undefined,0x85c5c6)
  for(let i=0;i<4;i++)f.wall(b.relief,x-.108+.072*i,1.449,z+.194,.043,.045,undefined,white)
  f.wall(b.relief,x,1.092,z+.206,.271,.053,undefined,black)
}

function island(b,f,x,v,near,solid){
  if(!near){
    f.box(x,.099,v,2.35,.178,4.99,0x9d9d95)
    f.strip(b.lawn,x,v,1.99,4.61,.192,0x709368)
    solid(x,v,2.35,4.99,.184)
    return
  }
  for(const side of sides){
    for(let i=-2;i<=2;i++)f.box(x+1.099*side,.203,v+i*.978,.129,.059,.961,stone,b.relief)
    f.box(x,.201,v+side*2.391,2.03,.061,.143,stone,b.relief)
    f.box(x,.243,v+side*2.392,.73,.027,.145,brass,b.relief)
  }
}

// Double-loaded rows with a central drive aisle and a cross-aisle
// between blocks. Islands and the ticket machine sit outside the aisle.
function parking(b,site,f,near,solid){
  const {width:w,depth:d,seed,zone,block,deck}=site
  const trees=w>=17&&!deck,step=2.84
  const left=-w/2+(trees?2.86:.48),right=w/2-(block?4.22:1.07)
  const n=Math.floor((right-left)/step),center=(left+right)/2
  const back=d/2-(block?5.23:.44),bay=back-2.74
  const rows=block?sides:[1]
  if(!near)site.fleet=[]
  for(const side of rows){
    if(trees)island(b,f,-w/2+1.46,side*(d/2-2.69),near,solid)
    if(!near){
      f.strip(b.paint,center,side*back,n*step,.091,.029,white)
      for(let i=0;i<=n;i++)f.strip(b.paint,center+(i-n*.5)*step,side*bay,.093,5.48,.029,white)
      if(block){
        for(let i=-1;i<=1;i++)f.strip(b.paint,i*6,side*2.79,2.44,.114,.028,0xd8c17a)
      }
    }
    for(let i=0;i<n;i++){
      const x=center+(i+.5-n*.5)*step,k=hash(seed+side*85,i+1)
      if(near){
        f.box(x,.109,side*(back-.39),1.79,.168,.176,stone,b.relief)
        for(const sign of sides)f.box(x+sign*.61,.2,side*(back-.39),.23,.012,.18,brass,b.relief)
      }
      if(near||i!==(seed>>>7)%n&&k%10>2+(zone>>>9)%4)continue
      const v=side*(bay-.095-(k%8)*.024),[X,,Z]=f.at(x,0,v)
      const dir=k%7<2?-side:side
      site.fleet.push({x:X,z:Z,dir,k})
      solid(x,v,...parkedSize(k))
    }
  }
  if(near)parkedRow(b,site,true)
  if(block){
    // Recessed drain grates flank an open circulating aisle.
    if(near)for(const s of sides){
      f.strip(b.relief,0,12.37*s,1.48,.44,.044,black)
      for(let i=-7;i<=7;i++)f.strip(b.relief,i*.092,s*12.37,.049,.46,.048,steel)
    }
  }
  if(seed%4===0||block)ticket(b,f,w/2-(block?1.56:1.06),-d/2+1.87,near,solid)
}

// Keep contacts in the owning street tile for the whole drive. Stream
// the bodywork in smaller groups and leave lenses and rims for close up.
export function parkedRow(b,site,near=false){
  for(const {x,z,dir,k} of site.fleet){
    parked(b,b.frame(x,z,site.rx*dir,site.rz*dir),k,near)
  }
}

function freight(b,site,f,near,solid){
  const {width:w,depth:d,seed,block,deck}=site
  const full=w>13.5,rows=block?2:d>16?2:1
  const count=block?2:1
  const len=full?12.18:6.04,z=block?9:d/2-rows*1.33-.62
  for(let i=0;i<count;i++){
    const u=(i+.5-count/2)*12.47,n=deck?1:1+(seed+i)%((w>18)?3:2)
    if(!near){
      solid(u,z,len,rows*2.58,n*containerHeight)
      shadeEdge(b,f,u,z-rows*1.29,len+2.5,2,.052,.82)
      f.strip(b.props,u,z,len,rows*2.65,.025,0x19181a)
    }
    for(let j=0;j<rows;j++)for(let k=0;k<n;k++){
      const v=z+(j+.5-rows*.5)*2.61
      const id=(full?0:8)+hash(seed+i,j+33*k)%(full?8:10)
      const h=.035+k*containerHeight
      if(!near)container(b,f,u,h,v,id,k===n-1)
      else if(k<2){
        hardware(b,f,u,h,v,id,1,j===0?-1:1)
        hardware(b,f,u,h,v,id,-1,rows===1?1:0)
      }
    }
  }
  if(!near){
    f.strip(b.paint,0,z-rows*1.34-.46,count*(len+.62),.112,.034,brass)
    if(block){
      // A second work face opposite the loading row, open through
      // the middle. A low work pad belongs under a viaduct.
      for(let i=0;i<3;i++){
        const u=-8+i*7.41,id=8+hash(seed,i+37)%10
        container(b,f,u,.037,-9,id)
        solid(u,-9,6.04,2.44,containerHeight)
      }
    }
    return
  }
  for(let i=0;i<4;i++){
    const x=w*(.21-.46*(i%2))
    f.strip(b.relief,x+i*.61,0,.119,d-1,.022,0x504941)
  }
}

function lamp(b,site,f,near,solid){
  const {use,width:w,depth:d,deck,block,seed}=site
  const yard=use==='yard',color=yard?0xffc088:0xd4e5f7
  const h=deck?4.42:block?7.23:5.34,x=w/2-.47
  const z=yard?-d*.19:block?-5.51:2.44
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
  const {x,z,rx,rz}=site,f=b.frame(x,z,rx,rz)
  const solid=(u,v,w,d,h)=>{
    const [X,,Z]=f.at(u,0,v)
    b.solid(X,Z,w,d,h,Math.atan2(-rz,rx))
  }
  if(!near)ground(b,site,f)
  if(site.use==='garden')garden(b,site,f,near)
  else{
    if(site.use==='parking')parking(b,site,f,near,solid)
    else freight(b,site,f,near,solid)
    lamp(b,site,f,near,solid)
  }
}
