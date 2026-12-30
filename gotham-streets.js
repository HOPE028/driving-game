import {gotham} from './gotham-layout.js'
import {rampBracket,signalMast,streetlamp} from './gotham-lamps.js'
import {signals,arrow} from './city-roads.js'
import {panel,windowPanel,storefront,streetSign} from './gotham-art.js'
import {randomSequence} from './scenery.js'

const steel=0x687383,iron=0x303c50,white=0xdfdcca,amber=0xffb535
const sides=[-1,1]
const access=gotham.bay.ramps.map(r=>r.access).filter(Boolean)

function crossing(b,node,dx,dz,w,end){
  // Each mast addresses the *inbound* driver. On a right-hand street
  // the stop bar and signal heads both sit on the positive local side.
  const p=b.frame(node.x,node.z,dz,-dx)
  const {strip,box,wall}=p
  const z=dx?node.i===2||node.i===3?10:8:8
  const nearBroadway=!dx&&node.j>0&&node.j<14&&Math.abs(node.x-gotham.broadway[node.j].x)<34
  if(!nearBroadway){
    for(let j=-7.5;j<8;j++)strip(b.paint,j,-(z+12.2)/2,.56,12.2-z,.007,white)
    strip(b.paint,4,-13,7.52,.39,.007,white)
    const has=(x,z)=>end.some(a=>a[0]===x&&a[1]===z)
    arrow(p,b,2,has(-dx,-dz),has(-dz,dx)?-1:0)
    const ramp=!dx&&access.some(({at,end})=>at.x===node.x&&
      (end.x-at.x)*dz>0&&Math.abs(at.z-node.z-22*dz)<5)
    if(!ramp)arrow(p,b,6,has(-dx,-dz),has(dz,-dx)?1:0)
  }
  if(!node.signalised)return
  const u=w+2.1,d=z+2.1
  const [x,,v]=p.at(u,0,d)
  if(gotham.locate(x,v).height<.14)return
  const id=node.id*2+(dx?0:1)
  const suspended=access.some(({end})=>Math.abs(x-end.x)<4&&Math.abs(v-end.z)<13)
  function display(joint,fixture){
    if(fixture)fixture.bolted=true
    signalMast(b,p,u,d,id,joint,suspended)
    const sign=dx?(node.avenueSign??node.i):(node.streetSign??node.j+8)
    box(4,5.86,d,3.14,.79,.12,steel)
    wall(b.city,4,5.86,d-.074,3.09,.74,streetSign(sign),0xffffff,1.22)
    if(!dx&&node.i===2&&[0,2,5,7,11].includes(node.j)){
      box(9.05,5.74,d,3.84,.95,.13,iron)
      wall(b.city,9.05,5.74,d-.083,3.75,.88,streetSign(dz>0?7:27),0xffffff,1.52)
    }
  }
  if(suspended){
    rampBracket(b,p.at(4,6.59,d),gotham.river.centre)
    display()
  }else p.fixture('signal',u,d,.31,.31,6.69,[b.props,b.city,b.hardware,b.signals],display)
}

// Broadway crosses the signal grid between junctions. Cross traffic has
// priority here. Paint a yield line on the two incoming lanes at each end.
function yieldLines(b,p,len){
  const {at,strip}=p
  for(const k of sides){
    const end=k===1?len:0
    for(let j=0;j<15;j++)strip(b.paint,j-7,end-k*10.2,.5,2.8,.007,white)
    for(let j=0;j<8;j++){
      const u=k*(j+.5),d=end-k*12.19
      const tip=at(u,.008,d-k*1.42)
      b.paint.quad(at(u-.38,.008,d),at(u+.38,.008,d),tip,tip,white)
    }
  }
}

function markings(b){
  const links=gotham.nodes.map(()=>[])
  for(const {a,b:end,half,diagonal} of gotham.roads){
    const len=Math.hypot(end.x-a.x,end.z-a.z)
    const dx=(end.x-a.x)/len,dz=(end.z-a.z)/len
    const p=b.frame(a.x,a.z,-dz,dx)
    const {strip}=p
    if(diagonal)yieldLines(b,p,len)
    const start=14,span=len-28
    if(!diagonal){
      links[a.id].push([dx,dz,half])
      links[end.id].push([-dx,-dz,half])
    }
    const bend=diagonal?null:dx&&a.i===1?gotham.broadway[a.j].x-a.x:null
    const skip=d=>bend!==null&&Math.abs(d-bend)<13
    const paint=(u,d,length,w,color)=>{
      if(length>0)strip(b.paint,u,d,w,length,.006,color)
    }
    for(const k of sides){
      const line=(u,w,tint)=>{
        if(bend===null)paint(u,len/2,span,w,tint)
        else{
          paint(u,(start+bend-13)/2,bend-13-start,w,tint)
          paint(u,(len-start+bend+13)/2,len-start-bend-13,w,tint)
        }
      }
      line(k*.17,.123,amber)
      // Stop the edge stripe where the curb actually opens into a ramp.
      let last=start
      const edge=k*(half-.44)
      if(!dx)for(const at of gotham.river.gates){
        const d=at.z-a.z
        if(at.x!==a.x||d<=start||d>=len-start)continue
        if(!access.some(r=>r.at===at&&(at.x-r.end.x)*k>0))continue
        const gap=gotham.river.mouth+.5
        paint(edge,(last+d-gap)/2,d-gap-last,.13,white)
        last=d+gap
      }
      if(last===start)line(edge,.13,white)
      else paint(edge,(last+len-start)/2,len-start-last,.13,white)
      strip(b.rubber,k*4,len/2,7.7,span,.003,0xeaeaff,[0,0,1,span/54])
      for(let d=16;d<len-16;d+=8)if(!skip(d))paint(k*4,d,3.3,.14,white)
      if(!skip(30)&&!diagonal){
        strip(b.signs,k*(half-.85),30,.51,.85,.009,0xffffff,panel(13))
        if(k===1)strip(b.signs,1.47,29,.81,.81,.008,0xb7bdc5,panel(14))
      }
    }
  }
  for(const {node,dx,dz} of gotham.bay.entrances)links[node.id].push([dx,dz,8])
  for(const node of gotham.nodes){
    const list=links[node.id]
    if(node===gotham.highway.a)list.push([0,-1,10])
    if(node===gotham.highway.b)list.push([1,0,10])
    for(const [dx,dz,w] of list)crossing(b,node,dx,dz,w,list)
  }
}

function subway(b,p,u){
  const {at,box}=p
  p.fixture('rail',u,1.83,5.65,1.67,1.18,[b.relief,b.lights,b.bloom,b.signs],()=>{
    box(u,.22,1.83,5.65,.14,1.67,0x09131a,b.relief)
    for(const k of sides){
      const d=1.83+k*.82
      box(u,.72,d,5.63,1.15,.16,0x163630,b.relief)
      box(u,1.33,d,5.67,.075,.27,0x568173,b.relief)
      if(k===-1)p.wall(b.signs,u,.8,d-.094,4.2,.91,panel(11,1,.24,0,.002))
      box(u-2.73,1.12,d,.15,2.1,.15,iron,b.relief)
      box(u-2.73,2.27,d,.36,.39,.36,0x72ffd5,b.lights)
      b.halo(at(u-2.73,2.3,d),2.5,0x39ffaf,.48)
    }
  })
}

function pavement(b,random,max){
  for(const {curb,edges,j} of gotham.blocks){
    if(j===2)continue
    const first=[curb[0][0],.15,curb[0][1]]
    for(const {x,z,dx,dz,len} of edges){
      const p=b.frame(x,z,-dx,-dz)
      const a=p.at(0,.15,0),c=p.at(-len,.15,0)
      b.walk.quad(first,a,c,c)
      p.wall(b.walk,-len/2,.074,0,len,.152,undefined,0x97a0ac)
      p.strip(b.walk,-len/2,.134,len,.27,.155,0xc5bac0)
      if(len<13)continue
      const count=Math.max(1,Math.round(len/33))
      const cool=x>130&&x<540||z< -400
      for(let i=0;i<count;i++){
        const u=-len*((i+.5)/count)
        streetlamp(b,p,u,cool)
        if(!max||len<40||dx*dz!==0)continue
        if(i===0&&random()<.24)subway(b,p,u-6)
        else if(random()<.3){
          p.fixture('rail',u-5,.69,5.4,.12,1.18,[b.relief],()=>{
            for(const v of [-7.6,-5,-2.4])p.box(u+v,.67,.69,.12,1.04,.12,steel,b.relief)
            for(const h of [.54,1.11])p.box(u-5,h,.69,5.42,.083,.09,steel,b.relief)
          })
        }
      }
    }
  }
}

function edgeBlocks(b,random){
  // One outside pavement per edge, with real openings at the highway approaches.
  // The park has a stone balustrade and a tree line. Beyond the other
  // three boundaries the source model supplies the next skyline.
  for(const barrier of gotham.perimeter){
    const {x,z,spec}=barrier,ns=spec.width>spec.length
    const rx=ns?-Math.sign(z):0,rz=ns?0:Math.sign(x)
    const length=Math.max(spec.width,spec.length)
    const p=b.frame(x,z,rx,rz)
    const park=z<gotham.bounds.minZ
    p.strip(b.walk,0,-3,length,6,.15,white)
    p.wall(b.walk,0,.075,-6,length,.15)
    p.strip(b.walk,0,-5.86,length,.25,.155,0xcebfad)
    const count=Math.max(1,Math.round(length/28)),w=length/count
    for(let i=0;i<count;i++){
      const u=(i+.5)*w-length/2
      const [lx,,lz]=p.at(u,0,-6)
      if(lx< -550&&Math.abs(lz-gotham.river.centre)<51)continue
      streetlamp(b,b.frame(lx,lz,rx,rz),0,park)
      if(park){
        p.box(u,.77,0,w,1.38,.66,0x49546a)
        p.box(u,1.49,0,w,.13,.94,0x838899)
        p.box(u,2,0,w,.13,.14,iron)
        for(let j=0;j<9;j++)p.box(u-w/2+j*w/9,1.78,0,.12,.57,.12,iron)
      }else{
        const h=6+Math.floor(random()*7)*3.6
        storefront(b,p,u,2.7,0,w,5.4,(i+2)%8)
        p.wall(b.city,u,(h+5.4)/2,0,w,h-5.4,windowPanel(i%7,w/22,(h-5.4)/26,i))
        p.box(u,h,5,w+.01,.69,10,iron)
        p.box(u,5.48,-.16,w,.27,.58,steel)
        p.box(u-w/2,h/2,5,.41,h,10,iron)
      }
    }
  }
}
export function buildStreets(b,max){
  const {minX,maxX,minZ,maxZ}=gotham.bounds
  const p=b.frame(0,0,1,0),random=randomSequence(25806)
  for(let x=minX;x<maxX;x+=44)for(let z=minZ;z<maxZ;z+=44){
    const u=Math.min(x+44,maxX),v=Math.min(z+44,maxZ)
    p.strip(b.road,(u+x)/2,-(z+v)/2,u-x,v-z,0,0xffffff,[x/14,-v/14,u/14,-z/14])
  }
  const light=signals(b,gotham)
  markings(b)
  pavement(b,random,max)
  edgeBlocks(b,random)
  light(0)
  return light
}
