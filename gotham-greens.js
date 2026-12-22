import {beds,inBed,verge} from './gotham-borders.js'
import {hash} from './gotham-design.js'
import {insideCourt,onWalk} from './gotham-courts.js'
import {shadeEdge} from './gotham-finish.js'

const sides=[-1,1],iron=0x26313a,pewter=0x5f695e,sandstone=0xb6a691,amber=0xffd38b
const wood=[0x875334,0x996342,0x633e2e,0x875945]

// Plant adjacent parcels in related colours, varying height and crown
// profile within each group. The planting budget is per species.
export function gardenTrees(site,plant){
  const {width:w,depth:d,seed,block,deck,zone}=site
  const n=block?3+seed%2:w>=18?2:w>=11?1:0
  const free=(u,v,pad)=>{
    const x=site.rx*u+site.rz*v,z=site.rz*u-site.rx*v
    if(!insideCourt(site,x,z)||onWalk(site,x,z,pad)||inBed(site.beds,x,z,pad))return false
    return !site.furniture?.some(o=>(x-o.x)**2+(z-o.z)**2<(pad+(o.lamp?.24:1.13))**2)
  }
  const sign=seed%2?1:-1
  let count=0,shrubs=0
  for(const side of sides){
    const row=n?Math.min(n,side===sign||n===1?n:n-1):side===sign?1:0
    for(let i=0;i<row;i++){
      const k=hash(seed+217*side,i+11)
      // Break the rhythm of a row at mid-block, leaving room for a
      // promenade with a view into the next stand of trees.
      const span=w/(row+1)
      let x=(i+1)*span-w/2+((k%101)/100-.5)*Math.min(span*.52,3.6)
      if(!n)x=w*.26*sign
      const y=side*(d*(.265+((k>>>5)%13)*.009))
      if(!free(x,y,.83)){
        if(free(x+1.46,y,.83)&&x+1.46<w/2-.6)x+=1.46
        else if(free(x-1.46,y,.83)&&x-1.46>-w/2+.6)x-=1.46
        else continue
      }
      const h=deck?3.3+(k%8)*.21:Math.min(4.5+w*.34,4.1+d*.4)+((k>>>8)%7-3)*.46
      const species=1+(zone+count)%3
      plant(x,y,.02,h,species,.31+((k>>>9)%9)*.012,k)
      count++
      if((!n||w<12)&&shrubs>0||shrubs>6||i&&(k&3)===0)continue
      const dir=x>0?-1:1
      for(let t=0;t<(n?2:1);t++){
        const a=x+dir*(.76+1.06*t),v=y+side*(.42-(k%7)*.124)
        if(!free(a,v,.54))continue
        plant(a,v,.022,1.01+(k%7)*.117,4,.87+((k>>>9)%12)*.027,k+t+57)
        shrubs++
      }
    }
  }
}

function promenade(b,site,near){
  for(const path of site.walks){
    const h=path.cross?.061:.039
    const at=([x,z])=>[site.x+x,h,site.z+z]
    if(!near){
      for(let i=1;i<path.length-1;i+=2)b.walk.quad(at(path[0]),at(path[i]),at(path[i+1]),
        at(path[Math.min(i+2,path.length-1)]),0xdfd1bf)
    }else{
      // A stone ribbon along both sides. Leave the joints between
      // path segments and the junction with a crossing path open.
      let a=path.at(-1)
      for(const c of path){
        const dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz)
        if(l>.36&&Math.abs(path.cross?dz:dx)>.82*l){
          const x=dz*.107/l,z=-dx*.107/l
          const p=([u,v],r)=>[site.x+u+x*r,h+.009,site.z+v+z*r]
          b.relief.quad(p(a,0),p(c,0),p(c,1),p(a,1),sandstone)
        }
        a=c
      }
    }
  }
}

// A low granite kerb along real street and building edges only. The
// survey grid is shared by neighbouring lawns, so never edge its seams.
// Leave pedestrian openings plus a little clearance for the path trim.
function border(b,site){
  if(!site.outline)return
  const {x,z,outline,seed}=site
  const X=x-Math.round(x/32)*32,Z=z-Math.round(z/32)*32
  let a=outline.at(-1)
  for(const c of outline){
    const dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz)
    const shared=Math.abs(dx)<.0001&&Math.abs(a[0]+X)>15.9999||
      Math.abs(dz)<.0001&&Math.abs(a[1]+Z)>15.9999
    if(!shared&&len>.32){
      const n=Math.max(1,Math.ceil(len/1.52)),step=len/n
      const rx=dx/len,rz=dz/len
      const at=(u,h,v)=>[x+a[0]+rx*u-rz*v,h,z+a[1]+rz*u+rx*v]
      for(let i=0;i<n;i++){
        const t=(i+.5)*step,u=a[0]+rx*t-rz*.06,v=a[1]+rz*t+rx*.06
        if(onWalk(site,u,v,step*.5+.19)||inBed(site.beds,u,v,.13))continue
        const l=t-.5*step+.014,r=t+.5*step-.014
        const A=at(l,.107,.014),B=at(r,.107,.014),C=at(r,.107,.174),D=at(l,.107,.174)
        b.relief.quad(A,B,C,D,(seed+i)%3?0x9f9e95:0x8d908d)
        b.relief.quad(A,B,at(r,.008,.014),at(l,.008,.014),0x717273)
        b.relief.quad(D,C,at(r,.018,.174),at(l,.018,.174),0x5b5d56)
      }
    }
    a=c
  }
}

// Fit the seat along one of the path edges. Keep a clear landing at
// either end and move the lamp to another bank when a path crosses.
function furniture(site){
  const {walks,seed}=site,items=[]
  function place(lamp){
    for(let k=0;k<walks.length;k++){
      const p=walks[((seed>>>(lamp?8:13))+k)%walks.length]
      let x=0,z=0
      for(const a of p){x+=a[0];z+=a[1]}
      x/=p.length;z/=p.length
      const rx=p.cross?0:1,rz=p.cross?1:0
      for(const sign of sides){
        const side=sign*(seed&1?-1:1),u=x+rz*1.89*side,v=z-rx*1.89*side
        if(!insideCourt(site,u,v)||onWalk(site,u,v,.43))continue
        if(inBed(site.beds,u,v,lamp?.54:1.62))continue
        if(items.some(a=>(a.x-u)**2+(a.z-v)**2<5.48))continue
        if(!lamp&&sides.some(s=>!insideCourt(site,u+rx*s*1.43,v+rz*s*1.43)||
          onWalk(site,u+rx*s*1.32,v+rz*s*1.32,.46)))continue
        items.push({x:u,z:v,rx,rz,lamp,side})
        return
      }
    }
  }
  place(true)
  if(!items.length){
    // Verge without a promenade. Put the bollard on the outside edge.
    for(const s of sides)for(const k of sides){
      const u=site.width*.414*s,v=site.depth*.414*k
      const x=site.rx*u+site.rz*v,z=site.rz*u-site.rx*v
      if(!onWalk(site,x,z,.27)&&!inBed(site.beds,x,z,.54))return [{x,z,rx:1,rz:0,lamp:true}]
    }
  }
  if(site.area>250&&seed%5<3)place(false)
  return items
}

export function seat(b,f,x,v,side,wood,near,solid){
  if(!near){
    f.box(x,.49,v,2.14,.118,.56,wood)
    f.wall(b.props,x,.765,v+side*.27,2.12,.334,undefined,wood)
    f.strip(b.walk,x,v,2.64,1.33,.042,0xc1b6a4)
    for(const turn of sides)f.wall(b.props,x+turn*.81,.27,v,.116,.47,undefined,iron)
    shadeEdge(b,f,x,v+.36,2.68,1.18,.055,.91)
    solid(x,v,2.18,.58,.97)
    return
  }
  const part=(x,y,z,w,h,d,c)=>f.box(x,y,z,w,h,d,c,b.relief)
  for(const turn of sides){
    const u=x+turn*.81
    part(u,.278,v,.082,.477,.443,iron)
    part(u,.709,v+side*.247,.061,.538,.09,iron)
    part(u,.663,v-.156*side,.054,.228,.053,iron)
    part(u,.766,v,.084,.065,.52,pewter)
    part(u,.078,v,.168,.094,.511,iron)
  }
  for(let i=-1;i<=1;i++){
    part(x,.777+i*.135,v+side*(.319+i*.021),2.168,.102,.082,wood)
    part(x,.558,v+i*.191,2.146,.029,.161,wood)
  }
}

export function lantern(b,f,x,v,near,solid,tall){
  const h=tall?3.32:1.14
  if(!near){
    f.box(x,h*.48,v,.113,h*.95,.113,iron)
    f.box(x,.21,v,.244,.419,.244,pewter)
    for(const s of sides){
      f.wall(b.lights,x,h,v+s*.136,.272,.34,undefined,amber,1.24)
      const at=(y,t)=>f.at(x+s*.136,h+y,v+t)
      b.lights.quad(at(-.17,-.136),at(-.17,.136),at(.17,.136),at(.17,-.136),amber,undefined,1.24)
    }
    f.box(x,h+.2,v,.404,.08,.404,iron)
    b.spill(f.at(x,h,v),tall?13.4:8.3,amber,tall?.81:.56)
    for(const s of sides)b.halo(f.at(x,h,v+.169*s),tall?2.08:1.17,amber,.62)
    solid(x,v,.244,.244,h+.25)
  }else{
    for(const a of sides)for(const c of sides)
      f.box(x+a*.141,h,v+c*.141,.036,.36,.036,iron,b.relief)
    for(const y of [h-.192,.42])f.box(x,y,v,.313,.057,.313,iron,b.relief)
    if(tall){
      f.box(x,h+.274,v,.29,.079,.29,pewter,b.relief)
      f.box(x,h+.365,v,.11,.105,.11,iron,b.relief)
    }
  }
}

// Planting strips follow the pedestrian paths instead of floating in
// pairs on the pavement. The lamps and seats are kept clear of trunks.
export function garden(b,site,f,near){
  const {width:w,depth:d,seed,block}=site
  const side=seed%2?1:-1
  site.beds??=beds(site)
  site.furniture??=furniture(site)
  if(!near||b.ultra)for(const bed of site.beds)verge(b,site,bed,near)
  promenade(b,site,near)
  for(const {x,z,rx,rz,lamp,side} of site.furniture){
    const type=b.frame(site.x+x,site.z+z,rx,rz)
    const hold=(u,v,w,d,h)=>b.solid(site.x+x,site.z+z,w,d,h,Math.atan2(-rz,rx))
    if(lamp)lantern(b,type,0,0,near,hold,w>14&&!site.deck)
    else seat(b,type,0,0,side,wood[(seed>>>4)%4],near,hold)
  }
  if(!near||!b.ultra)return
  border(b,site)
  // Peripheral wildflowers are low and grouped in drifts. Never spend
  // geometry on the whole lawn to get a few leaves at the kerb.
  const n=w<12?6:block?25:13
  for(let i=0;i<n;i++){
    const k=hash(seed+778,i)
    const u=((k%100)/100-.5)*(w-1)
    const z=(i%3===0?-side:side)*(d*.5-.47-((k>>>7)%10)*Math.min(.133,d*.011))
    if(onWalk(site,u*site.rx+z*site.rz,u*site.rz-z*site.rx,.15))continue
    const h=.19+((k>>>11)%14)*.017
    const p=(dx,y,dz)=>f.at(u+dx,.019+y,z+dz)
    for(const sign of sides){
      b.relief.quad(p(0,0,0),p(.045*sign,h*.66,-.056),p(.172*sign,h,.034),p(.09*sign,h*.44,.069),
        k%2?0x64824b:0x476848)
      if((k&3)!==0)b.relief.quad(p(-.04,h-.042,0),p(-.076,h+.043,sign*.052),p(.059,h+.096,sign*.047),
        p(.045,h-.05,0),k%3?0xf8dfa4:0xdf947d)
    }
  }
}
