import {hash} from './gotham-design.js'
import {landAt,beachAt,reserved} from './gotham-geography.js'
import {vacant} from './gotham-network.js'
import {axis} from './gotham-terminal.js'
import {pylon} from './gotham-pylons.js'

const sizes={barrel:[.57,.57,.94],bin:[.7,.74,1.11],sack:[.64,.54,.68],crate:[.86,.76,.72],hurdle:[1.85,.6,1.04]}
const gray=0x394450,black=0x171d28,orange=0xf36927,white=0xefe8d6

// Each object in this tile shares one material. Only the few actually
// struck get rest poses and send updated vertex ranges to the GPU.
export function looseItem(b,id,kind,x,z,rx,rz,base=.08){
  const mat=b.loose,f=b.frame(x,z,rx,rz)
  if(kind==='pylon'){
    const cone=pylon({solids:b.solids,pylons:mat,frame:b.frame},{x,z,nx:rx,nz:rz,y:base},0)
    cone.streetId=id
    return cone
  }
  const [w,d,h]=sizes[kind]
  const tint=hash(Math.floor(x),Math.floor(z))
  const box=(u,y,v,W,H,D,color)=>f.box(u,y+base,v,W,H,D,color,mat)
  const wall=(u,y,v,W,H,color)=>f.wall(mat,u,y+base,v,W,H,undefined,color)
  const obj=b.solids.fixture(kind,x,z,w,d,base+h,[mat],()=>{
    if(kind==='barrel'){
      const n=b.ultra?16:10
      const enamel=[0x953f33,0x355e74,0x766433][tint%3]
      const section=[[0,.283],[.043,.283],[.058,.268],[.272,.268],[.283,.285],[.315,.285],
        [.328,.268],[.6,.268],[.615,.285],[.65,.285],[.662,.268],[.896,.268],[.915,.285],[.94,.285],[.927,.263],[.927,0]]
      const rim=(i,[y,r])=>f.at(Math.cos(2*Math.PI*i/n)*r,y+base,Math.sin(2*Math.PI*i/n)*r)
      for(let i=0;i<n;i++){
        const gain=.72+.29*Math.sin((i+.5)*2*Math.PI/n)
        for(let j=0;j<section.length-1;j++){
          const a=section[j],c=section[j+1]
          mat.quad(rim(i,a),rim(i+1,a),rim(i+1,c),rim(i,c),j===6?0xddd1ab:j===2||j===10||j===14?enamel:gray,
            undefined,j===14?1.05:gain)
        }
      }
      box(.156,.935,0,.058,.018,.056,black)
      wall(0,.465,-.271,.117,.13,orange)
      wall(0,.455,-.274,.049,.054,black)
    }else if(kind==='bin'){
      const body=[0x23574c,0x2c475c,0x565e63][tint%3]
      box(0,.51,0,.61,.91,.64,body)
      box(0,.99,0,.69,.1,.72,black)
      box(0,1.044,.02,.53,.065,.59,body)
      for(const u of [-.26,.26]){
        box(u,.128,.25,.1,.21,.22,black)
        box(u,.54,-.33,.033,.7,.054,gray)
      }
      box(0,1.01,.352,.51,.07,.076,gray)
      wall(0,.69,-.327,.27,.24,white)
      wall(0,.69,-.334,.17,.17,body)
      for(let i=0;i<3;i++)wall(0,.47-.052*i,-.33,.18-i*.025,.023,0xabada3)
    }else if(kind==='hurdle'){
      for(const side of [-1,1]){
        box(side*.74,.064,0,.21,.128,d,black)
        box(side*.74,.53,0,.093,.97,.13,orange)
      }
      for(const y of [.35,.8]){
        box(0,y,0,w,.21,.11,white)
        for(const j of [-1,1])for(let i=0;i<5;i++){
          const p=(dx,t)=>f.at(i*.35-.84+dx+.14*t,base+y-.106+t*.212,.059*j)
          mat.quad(p(0,0),p(.17,0),p(.17,1),p(0,1),orange)
        }
      }
    }else if(kind==='crate'){
      const wood=tint%2?0xac7741:0x967053
      box(0,h/2,0,w-.06,h,d-.11,wood)
      for(const s of [-1,1]){
        for(let i=0;i<4;i++)box(0,.12+i*.166,s*.342,w,.133,.06,0xc19263)
        box(s*.33,.36,0,.083,.72,.761,wood)
        box(s*.28,h,0,.102,.04,d,wood)
      }
      wall(.05,.39,-.376,.18,.23,white)
      for(let i=0;i<5;i++)wall(i*.023,.38,-.383,.012,.11,gray)
    }else{
      const point=(j,r,y)=>f.at(r*Math.sin(j*.785)+.07*y,base+y,.81*r*Math.cos(j*.785))
      for(let i=0;i<8;i++){
        const c=i%2?0x2e3642:0x191d25
        for(const [a,l,t,r] of [[.22,0,.31,.16],[.31,.16,.27,.43],[.27,.43,.043,.6],[.043,.6,.11,.67]]){
          mat.quad(point(i,a,l),point(i+1,a,l),point(i+1,t,r),point(i,t,r),c)
        }
      }
    }
  },Math.atan2(-rz,rx))
  obj.streetId=id
  obj.baseY=base
  return obj
}

export function dressStreet(b,tile,network,sites){
  const objects=[]
  function place(id,owner,u,v,kind,base=.08,venue=false){
    const {rx,rz}=owner
    const x=owner.x+u*rx+v*rz,z=owner.z+u*rz-v*rx
    if(!landAt(x,z)||beachAt(x,z)||!venue&&reserved(x,z,1))return
    if(b.atStop?.(x,z,kind==='hurdle'?1:.58))return
    if(!vacant(network,x,z,kind==='hurdle'?1.2:.61,0,1.35))return
    objects.push(looseItem(b,id,kind,x,z,rx,rz,base))
  }
  for(const site of tile.terminal??[]){
    const {type,u,v,s,tag}=site
    const prefix='terminal/'+type+'/'+u+'/'+v+'/'
    const frame={...site,rx:axis.rx,rz:axis.rz}
    const put=(i,x,z,kind)=>place(prefix+i,frame,x,z,kind,.027,true)
    if(type==='gate'){
      for(const k of [-1,1]){
        put(k,6.1*k,s*3,'pylon')
        put(k*2,6.1*k,s*6.8,'pylon')
      }
      put(3,10.4*s,3*s,'barrel')
      put(4,11.32*s,3*s,'barrel')
    }else if(type==='stacks'&&tag%3){
      const edge=(tag%2?1:-1)*(site.count*6.205+1.06)
      put(0,edge,0,tag%5?'barrel':'crate')
      put(1,edge,1.12,tag%4?'crate':'barrel')
      if(tag%2)put(2,edge,-1.05,'pylon')
    }else if(type==='salvage'){
      for(let i=0;i<6;i++)put(i,5+i*1.25,-6.7,i%2?'barrel':'crate')
    }
  }
  for(const lot of tile.courts??[]){
    if(lot.use==='garden')continue
    const u=lot.width*.5-1.4,v=1.44-lot.depth*.5,key='court/'+lot.id
    if(lot.use==='yard'){
      place(key,lot,u,v,'crate',.02)
      place(key+'/2',lot,u-1.11,v,lot.seed%2?'crate':'pylon',.02)
      if(lot.width>13)place(key+'/3',lot,-u,v,'hurdle',.02)
    }else if(lot.seed%3===1)place(key,lot,-u,lot.block?v+5.98:v,'bin',.02)
  }
  for(const lot of tile.lots){
    if(lot.inner)continue
    const {width:w,depth:d,address:id,seed}=lot
    const work=lot.service||lot.use==='freight'||lot.use==='yard'
    if(!work&&seed%5>1)continue
    const u=w*.5-1,v=-d/2-(lot.service?1:2.62)
    const type=work?['crate','bin','hurdle','pylon'][seed%4]:'bin'
    place(id,lot,u,v,type)
    if(w>8&&(work||seed%7===1))place(id+'/2',lot,u-1.52,v,work?'crate':'sack')
    if(work&&w>11)place(id+'/3',lot,-u,v,'pylon')
  }
  for(const {road,i} of tile.roads){
    if(!road.yard||i!==road.line.length-1)continue
    const p=road.sample(road.length-2),frame={x:p.x,z:p.z,rx:p.nx,rz:p.nz}
    for(const dir of [-1,1])place(road.name+dir,frame,dir*1.83,-1.44,'pylon',.02,true)
    place(road.name,frame,0,0,'hurdle',.02,true)
  }
  for(const site of sites){
    const {name,kind,depth:d,approach}=site
    if(!kind||approach<11||kind==='estate')continue
    const spot=(index,u,v,type)=>place(name+'/'+index,site,u,-d/2-v,type,.04,true)
    if(kind==='market'||kind==='press'){
      for(const side of [-1,1]){
        const x=side*(kind==='market'?23:26)
        for(let i=0;i<3;i++)spot('box'+side+'/'+i,x+side*i*1.23,6,'crate')
        spot('bin'+side,x-side*1.31,7.86,'bin')
      }
      if(kind==='press')for(let i=0;i<4;i++)spot('dock'+i,2+5.8*i,5.84,'pylon')
    }else if(kind==='police'){
      for(const sign of [-1,1]){
        spot(sign,sign*17,6,'hurdle')
        for(let j=0;j<3;j++)spot('c'+sign+'/'+j,sign*(14+j*3),7.3,'pylon')
      }
    }else if(kind==='bank'){
      for(const [i,type] of ['bin','sack','crate'].entries())spot(i,26-i*1.1,2.78,type)
      spot(4,-19,6.5,'bin')
    }else if(kind==='club'){
      for(const [i,type] of ['bin','bin','sack','crate','crate'].entries())spot(i,-23+i*1.17,3.62,type)
      for(let j=0;j<4;j++)spot(10+j,14+1.42*j,8.5,'pylon')
      spot(21,21,8.5,'hurdle')
    }else{
      const lateral=kind==='hall'?19:Math.min(17,site.width*.34)
      for(const sign of [-1,1])spot(sign,sign*lateral,approach-2,'bin')
    }
  }
  return objects
}
