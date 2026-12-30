import {beachAt,landAt,landmarks,reserved} from './gotham-geography.js'
import {shadeEdge} from './gotham-finish.js'
import {parkPlan} from './gotham-trails.js'
import {hash,neighborhood} from './gotham-design.js'
import {vacant,offset} from './gotham-network.js'

// Plant the verges before loading any neighbourhood. A collision and its
// tree must always be in the same place, independent of tile and graphics.
export function streetTrees(city){
  // The junction survey populates road.cuts lazily.
  void city.junctions
  const sites=[],{network}=city
  const {walkAt,byGate}=parkPlan(network)
  for(const road of network.streets){
    if(road.quay||road.service||road.kind==='bridge')continue
    const mid=road.sample(road.length/2)
    const area=neighborhood(mid.x,mid.z,road.name)
    const leafy=['village','coast','estate','heights','garden'].includes(area)
    const sparse=['industrial','harbor'].includes(area)
    const step=leafy?31:sparse?89:49
    for(let j=0;j*step+30<road.length;j++){
      const seed=hash(j+12,road.id)
      if(seed%7===1||sparse&&seed%3)continue
      const station=(j+.47)*step+((seed>>>4)%9)
      if(station<15||station>road.length-16)continue
      if(road.cuts.some(c=>Math.abs(c.s-station)<18))continue
      const p=road.sample(station)
      for(const side of [-1,1]){
        if((!leafy||seed%4!==0)&&side!==((seed>>>12)%2?1:-1))continue
        const {x,z}=offset(p,side*(road.width+1.86))
        const h=5.67+((seed>>>5)%36)*.1+(leafy?1.81:0)
        if(!landAt(x,z)||beachAt(x,z)||reserved(x,z,4.42)||walkAt(x,z,.99)||byGate(x,z))continue
        // Check the host street again at trunk radius. It may curve
        // back under the normal used to offset this particular station.
        if(!vacant(network,x,z,5,0,h+1,road)||!vacant(network,x,z,1.19,0,h))continue
        sites.push({plant:true,x,z,rx:p.nx,rz:p.nz,h,k:1+((seed>>>20)%3)})
      }
    }
  }
  return sites
}

// Mature trees and trees without a movable crown remain solid. Small
// trunks can yield with either an instanced crown or the simple crossed
// cards used in Performance. Both tiers keep the same diameter.
export function treeTrunk(solids,x,z,h,plant,batch,baseY=0){
  const diameter=Math.min(.72,h*.048)
  if(plant&&h<11.4){
    let box
    if(batch)box=solids.fixture('tree',x,z,diameter,diameter,h,[batch],plant)
    else{
      box=solids.addBox(x,z,diameter,diameter,h)
      box.kind='tree'
      box.pieces=[]
      box.instance=plant()
    }
    box.opaqueHeight=0
    box.baseY=baseY
    box.avenue=true
    return box
  }
  plant?.()
  const box=solids.addBox(x,z,diameter,diameter,h,0,0)
  box.kind='trunk'
  return box
}

export function treeBed(b,site){
  const {x,z,rx,rz}=site
  const f=b.frame(x,z,rx,rz)
  f.strip(b.relief,0,0,1.39,1.93,.093,0x4d473a)
  f.strip(b.relief,0,0,1.26,1.8,.1,0x211d19)
  if(!b.max)return
  if(b.ultra){
    const coal=0x272b30,iron=0x4b5154
    const r=Math.min(.347,site.h*.035+.069)
    for(const t of [-1,1]){
      // The grate has an opening around the trunk, with recessed iron
      // rings and bolts at the corners. Leave the approach to each door.
      f.box(t*.66,.122,0,.054,.045,1.89,iron,b.relief)
      f.box(0,.122,t*.92,1.33,.045,.047,iron,b.relief)
      shadeEdge(b,f,0,0,1.62,t*.98,.129,.34)
      shadeEdge(b,f,0,0,site.h*.61,t*site.h*.283,.044,.26)
      for(const s of [-1,1]){
        f.box(t*.53,.205,s*.74,.114,.18,.122,coal,b.relief)
        f.box(t*.53,.52,s*.74,.058,.64,.058,iron,b.relief)
        f.strip(b.relief,t*.605,s*.849,.047,.05,.142,0x969084)
      }
      for(const y of [.39,.8])f.box(t*.53,y,0,.053,.044,1.53,iron,b.relief)
    }
    for(let i=0;i<20;i++){
      const a=(i+.5)*Math.PI/10
      const p=(a,r,y)=>f.at(r*Math.cos(a),y,r*Math.sin(a))
      const bar=(u,v,l,e,y,c)=>b.relief.quad(p(u,l,y),p(u,e,y),p(v,e,y),p(v,l,y),c)
      for(const k of [r,r+.112,r+.207])bar(a-.158,a+.158,k,k+.027,.143,iron)
      bar(a-.027,a+.027,r,r+.231,.137,iron)
    }
    for(const t of [-1,1])for(let j=0;j<14;j++){
      const u=(j-6.5)*.087,d=Math.sqrt(Math.max(0,(r+.215)**2-u*u))
      f.strip(b.relief,u,t*(d+.9)*.5,.047,.9-d,.134,coal)
    }
    return
  }
  for(let i=0;i<8;i++){
    const z=(i-3.5)*.21
    f.strip(b.relief,0,z,1.24,.079,.111,0x485360)
  }
  for(const sign of [-1,1]){
    f.box(sign*.46,.53,0,.048,.048,1.4,0x344158,b.relief)
    for(const j of [-1,1])f.box(sign*.46,.31,j*.68,.079,.58,.07,0x485461,b.relief)
  }
}

export function courtyardPlants(trees){
  for(const site of landmarks){
    const {x,z,rx,rz,depth}=site
    const plant=(u,v,y,h,k,s)=>trees.plant(x+rx*u+rz*(v-depth/2),y,z+rz*u-rx*(v-depth/2),h,k,s)
    if(site.kind==='news')for(const side of [-1,1]){
      for(let j=-2;j<=2;j++)plant(7.424*side+j*.928,-5.632,.703,j%2?.834:1.053,4,.93)
    }
    if(site.kind==='parkBank')for(const u of [-6.73,5.77]){
      plant(u,-2.64,.69,u>0?6.87:7.55,u>0?2:3,.315)
      for(let j=-2;j<=2;j++)plant(u+j*.81,-3.11,.684,j%2?.92:1.08,4,.87)
    }
    if(site.kind==='marlowe')for(const k of [-1,1]){
      plant(6.532*k,-2.38,.713,6.566,1,.343)
      for(let j=-2;j<=2;j++)plant(6.532*k+j*.724,-2.768,.721,1.139,4,1.08)
    }
    if(site.kind==='state')for(const k of [-1,1]){
      for(const j of [-1,1])plant(22.62*k+j*5.436,-7.68,.89,8.91,1,.37)
      for(let j=-5;j<=5;j++)plant(22.62*k+j*1.29,-8.594,.89,1.08,4,1.054)
    }
    if(site.kind==='borough')for(const k of [-1,1]){
      plant(9.81*k,-4.53,.8,7.65,2,.4)
      for(let j=-2;j<=2;j++){
        plant(9.81*k+1.29*j,-5.07,.79,1.06,4,.86)
        plant(13.5,42+18*k+1.78*j,.72,j%2?7.2:1.4,j%2?1:4,j%2?.32:.94)
      }
    }
    if(site.kind==='customs')for(const k of [-1,1]){
      for(const i of [-1,1])plant(k*24+i*4.9,-7.25,.87,9,3,.47)
      for(let j=-4;j<=4;j++)plant(k*24+j*1.56,-7.72,.87,1.25+.3*(j&1),4,.96)
    }
    if(site.kind==='station')for(const k of [-1,1])for(let j=0;j<4;j++){
      const u=k*(17-2*j),v=-25-18*j
      plant(u,v,.72,9.7+.51*j,3,.39)
      for(const dir of [-1,1])plant(u,v+dir*3.04,.72,1.87,4,1.13)
    }
    if(site.kind==='estate')for(const k of [-1,1]){
      for(const [u,v] of [[17,-12],[29,-12],[12,-27],[11,-40]]){
        plant(k*u,v,.71,u>12?10.13:6.6,k>0?3:2,.42)
        for(let i=-1;i<=1;i++)plant(u*k+1.02*i,v-1.16,.72,1.46,4,.95)
      }
    }
    if(site.kind==='asylum')for(const k of [-1,1])for(const x of [18,29]){
      plant(k*x,-16,.74,12.85+(x%3),0,.31)
      for(let i=-2;i<=2;i++)plant(k*x+1.21*i,-18,.74,1.92-(i&1)*.38,4,.9)
    }
    if(site.kind==='glass')for(const k of [-1,1]){
      for(const u of [12,30,45]){
        const v=u===12?7.35:13.87
        plant(k*u,v,1.07,u===12?18.7:9.3,u===30?2:3,.51)
        for(let j=-2;j<=2;j++)plant(k*u+1.93*j,v-3.4,1.03,2.28+(j&1),4,.88)
      }
      for(const v of [23,38,54])plant(k*52,v,.82,10.2,2,.5)
      for(const u of [18,34]){
        plant(u*k,-11,.85,8.52,u===18?0:1,.54)
        for(let i=-3;i<=3;i++)plant(u*k+i*1.24,-12.25,.87,1.51+(i&1)*.35,4,.9)
      }
    }
    if(site.kind==='museum')for(const k of [-1,1]){
      plant(k*20,-12.71,.89,8.64,1,.35)
      for(let j=-1;j<=1;j++)plant(k*20+1.17*j,-13.89,.9,1.23,4,.82)
    }
    if(site.kind==='cathedral')for(const k of [-1,1]){
      plant(k*16.15,-10.1,1,7.16,3,.31)
      for(let j=-1;j<=1;j++)plant(k*16.15+1.17*j,-11.4,1,1.01,4,.75)
    }
    if(site.kind==='pavilion')for(const k of [-1,1])for(let j=0;j<4;j++){
      const u=k*(27-j*4.5),v=-12-j*14
      plant(u,v,.72,12.66-j*.8,1,.39)
      for(let n=-1;n<=1;n++)plant(u+1.29*n,v-1.24,.71,1.25,4,.79)
    }
    if(site.kind==='college')for(const k of [-1,1]){
      plant(k*14,-9.15,.78,7.12,3,.34)
      for(let j=-2;j<=2;j++)plant(k*14+j*1.14,-9.97,.79,1.18,4,.81)
    }
    if(site.kind==='stadium')for(const sign of [-1,1])for(const u of [9,24,37]){
      for(let j=-2;j<=2;j++)plant(sign*u+1.25*j,-18,.82,1.4+.11*(j&1),4,.92)
      if(u===37)plant(sign*u,-18,.8,8.61,3,.37)
    }
    if(site.kind==='central')for(const sign of [-1,1]){
      for(let j=-2;j<=2;j++)plant(sign*16+j*1.2,-22.62,.68,1.05,4,.86)
    }
    if(site.kind==='wayne')for(const i of [-1,1]){
      plant(12.14*i,-13.4,.91,8.11,3,.34)
      for(let j=-3;j<=3;j++)plant(12.14*i,-13.4+j*1.26,.91,1.26+(j&1)*.32,4,1.1)
    }
    if(site.kind==='heights')for(const i of [-1,1]){
      for(const x of [12,19,25.66]){
        plant(i*x,-9,.87,5.39+x*.017,2,.38)
        for(const j of [-1,0,1])plant(i*x+j,-9.68,.96,.93-.12*j,4,.72)
      }
    }
    if(site.kind==='plaza')for(const i of [-1,1]){
      plant(i*16,-13.29,1,5.83,3,.37)
      for(let j=-3;j<=3;j++)plant(i*16+j,-13.29,1,1.03,4,.79)
    }
    if(site.kind==='circus')for(const i of [-1,1])for(const j of [-1,1]){
      plant(39*i,depth*.5+39*j,0,14,2,.43)
      for(let a=0;a<12;a++){
        const t=a*Math.PI/6
        plant(39*i+9*Math.cos(t),depth*.5+39*j+9*Math.sin(t),0,2.24+a%3*.29,4,.78)
      }
    }
    if(site.kind==='gate')for(const sign of [-1,1]){
      plant(sign*11.43,-7,0,7.83,3,.35)
    }
    if(site.kind==='hall')for(const a of [-37,-25,25,37]){
      plant(a,-24,1.09,9.13,1,.39)
      for(let i=0;i<12;i++){
        const t=i*Math.PI/6
        plant(a+3.29*Math.sin(t),-24+4.45*Math.cos(t),1.01,1.31+i%3*.29,4,.9)
      }
    }
  }
}
