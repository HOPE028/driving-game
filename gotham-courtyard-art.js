import {hash} from './gotham-design.js'
import {poster} from './gotham-posters.js'

const steel=0x4d5964,black=0x151a24,brass=0xd39746,white=0xddd9c7,stone=0x928d85
const paints=[0x9ea8b6,0x4c6377,0x822e29,0xb1ada5,0x1c2930,0x36434d,0x8a704e,0x26434a]
const sides=[-1,1]
const ring=Array.from({length:11},(_,i)=>[Math.sin(i*Math.PI/5),Math.cos(i*Math.PI/5)])

function parked(b,f,seed,near){
  const mat=b.props,tint=paints[seed%paints.length],van=seed%5===1
  const length=van?2.41:2.13+(seed>>>7)%18*.01,h=van?1.88:1.43+(seed>>>5)%13*.01
  const width=van?.98:.91
  if(!near){
    // Ring contours pinch in at both bumpers and above the waist.
    const band=(w,y,nose,tail)=>{
      const k=.18
      return [[-w+k,nose],[w-k,nose],[w,nose+k],[w,tail-k],[w-k,tail],[-w+k,tail],
        [-w,tail-k],[-w,nose+k]].map(([u,z])=>f.at(u,y,z))
    }
    const body=band(width,.22,-length+.06,length-.08)
    const belt=band(width,.85,-length,length)
    const sill=band(width-.065,.96,-1.23,van?length-.06:1.73)
    const roof=band(width-.19,h,van?-.88:-.53,van?length-.2:1.15)
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      mat.quad(body[i],body[j],belt[j],belt[i],tint,undefined,i===2?.76:.57)
      mat.quad(belt[i],belt[j],sill[j],sill[i],tint,undefined,1.22)
      mat.quad(sill[i],sill[j],roof[j],roof[i],van&&i===4?tint:0x273549)
      mat.quad(roof[i],roof[j],f.at(0,h+.031,0),f.at(0,h+.031,0),tint)
    }
    f.strip(mat,0,0,width*2+.08,length*2,.031,0x111521)
    for(const sign of sides){
      f.wall(mat,sign*.55,.713,-length-.01,.43,.13,undefined,0xb8c5cf)
      f.wall(mat,sign*.58,.72,length+.01,.4,.16,undefined,0x9a2829)
      for(const v of [-length+.77,length-.73]){
        const rim=(x,y)=>f.at(sign*(width+.009),y,v+x)
        mat.quad(rim(-.246,.11),rim(.246,.11),rim(.246,.56),rim(-.246,.56),black)
        mat.quad(rim(-.244,.11),rim(.244,.11),rim(.18,.016),rim(-.18,.016),black)
      }
    }
    return {width:width*2,length:length*2,h}
  }
  const trim=b.relief
  f.box(0,.57,-length,.91,.24,.065,black,trim)
  for(const sign of sides){
    const z=sign*length
    f.box(0,.32,z,1.68,.125,.07,0x242931,trim)
    f.wall(trim,0,.45,z+sign*.048,.37,.135,undefined,0xe4dcc4)
    f.box(sign*(width+.05),1,-.92,.195,.095,.19,tint,trim)
    for(const v of [-.02,1.12]){
      f.box(sign*width,.812,v,.033,.045,.167,0xbcc1c2,trim)
    }
    const edge=(k,v)=>f.at(sign*(width-.063-.122*k),.96+(h-.96)*k,v)
    trim.quad(edge(0,.14),edge(0,.24),edge(1,.24),edge(1,.14),black)
    for(const v of [-length+.77,length-.73]){
      const wheel=(i,r,x)=>f.at(sign*(width+x),.35+ring[i][0]*r,v+ring[i][1]*r)
      const step=b.ultra?1:2
      for(let i=0;i<10;i+=step){
        const j=i+step
        trim.quad(wheel(i,.338,-.046),wheel(j,.338,-.046),wheel(j,.338,.044),wheel(i,.338,.044),black)
        trim.quad(wheel(i,.338,.044),wheel(j,.338,.044),wheel(j,.219,.052),wheel(i,.219,.052),0x202029)
        trim.quad(wheel(i,.219,.052),wheel(j,.219,.052),wheel(j,0,.061),wheel(i,0,.061),i%2?0x69717d:0xb9c4c7)
      }
    }
  }
}

// Angled lamp boxes, charge pedestals and stop blocks make the forecourt
// readable from a ramp, with wheel and trim geometry confined to close range.
function parking(b,site,f,near,solid){
  const {width:w,depth:d,seed}=site
  const n=Math.floor((w-2)/2.87),back=d/2-.84,step=2.87,z=back-2.81
  if(!near){
    f.strip(b.road,0,0,w,d,.012,0xb5b6b6,[0,0,w/9,d/9])
    f.strip(b.paint,0,back-5.45,n*step,.104,.024,white)
    f.strip(b.paint,0,back,n*step,.104,.024,white)
    for(let i=0;i<=n;i++)f.strip(b.paint,(i-n*.5)*step,back-2.74,.094,5.5,.024,white)
  }
  for(let i=0;i<n;i++){
    const x=(i+.5-n*.5)*step,k=hash(seed,i+1)
    if(near){
      f.box(x,.1,back-.43,1.91,.148,.18,stone,b.relief)
      if(i%2)for(const sign of sides)f.box(x+sign*.61,.176,back-.43,.27,.012,.184,brass,b.relief)
    }
    if(i!==(seed>>>7)%n&&k%5>1)continue
    const [X,,Z]=f.at(x,0,z),dir=k%7<2?-1:1
    const shape=parked(b,b.frame(X,Z,site.rx*dir,site.rz*dir),k,near)
    if(!near)solid(x,z,shape.width,shape.length,shape.h)
  }
  if(near){
    const u=w/2-.84
    f.box(u,1.34,-d/2+2,.108,2.68,.108,steel,b.relief)
    f.box(u,2.49,-d/2+2,1.39,.8,.11,steel,b.relief)
    f.wall(b.posters,u,2.49,-d/2+1.94,1.34,.75,poster('parking'),0xffffff,1.58)
    f.box(u,1,-d/2+3,.41,1.99,.45,0x394d5f,b.relief)
    f.wall(b.relief,u,1.57,-d/2+2.77,.35,.43,undefined,black)
    f.wall(b.lights,u,1.66,-d/2+2.76,.26,.135,undefined,0x80d7d6)
  }
}

function freight(b,{width:w,depth:d,seed},f,near,solid){
  const tint=[0x894638,0x405851,0x475e77,0x856537][seed%4]
  const z=d*.5-1.94,length=Math.min(12.2,w-1.43)
  if(!near){
    f.strip(b.sand,0,0,w,d,.017,0xbcb5ac,[0,0,w/4,d/4])
    f.box(0,1.38,z,length,2.68,2.45,tint,b.props)
    solid(0,z,length,2.45,2.68)
    return
  }
  for(let k=-length/2+.17;k<length/2-.1;k+=.33){
    f.box(k,1.36,z-1.23,.127,2.43,.066,tint,b.relief)
  }
  for(const side of sides){
    f.box(side*(length*.5-.07),1.38,z-1.24,.144,2.67,.144,steel,b.relief)
    f.box(0,1.38+1.25*side,z-1.255,length,.16,.136,steel,b.relief)
    for(const dz of [-.8,-.3,.3,.8])f.box(side*(length*.5+.05),1.38,z+dz,.07,2.46,.06,0xa0a4a2,b.relief)
    f.wall(b.relief,side*(length/2-.72),2.42,z-1.295,.79,.19,undefined,brass)
  }
  f.wall(b.posters,-length*.18,1.48,z-1.3,2.74,1.38,poster('freight'),white)
  for(let i=0;i<4;i++){
    const x=w*(.21-.46*(i%2))
    f.strip(b.relief,x+i*.61,0,.18,d-1,.022,0x504941)
  }
}

function garden(b,{width:w,depth:d,seed},f,near,solid){
  const v=d*.31,hedge=0x486b45
  if(!near){
    f.strip(b.lawn,0,0,w,d,.018,0xbdc9ae,[0,0,w/6,d/6])
    f.strip(b.walk,0,0,w,2.04,.031,0xd3d0c8)
    for(const s of sides)f.strip(b.walk,0,s*(d/2+1.02)*.5,2.24,d/2-1.02,.031,0xd3d0c8)
  }
  for(const s of sides){
    const x=s*w*.29,z=s*v,len=Math.min(6.12,w*.34)
    if(!near){
      f.box(x,.22,z,len,.38,1.12,stone,b.props)
      if(!b.liveShrubs)f.box(x,.71,z,len-.15,.65,.97,hedge,b.props)
      else f.box(x,.466,z,len-.12,.134,1.05,0x483c34,b.props)
      solid(x,z,len,1.12,1.05)
    }else{
      f.box(x,.4,z,len+.08,.085,1.16,0xb1a494,b.relief)
      for(let i=0;i<Math.floor(len*2.6);i++){
        const k=hash(seed,i+34),u=x-len*.5+.25+i*.378
        if(!b.liveShrubs)f.box(u,1.03,z,.37,.1+(k%4)*.052,.84,k%2?0x598253:0x395541,b.relief)
        if(!b.ultra)continue
        // Paired tapered leaves cradle a flower head. Stagger their
        // heights and face the beds out towards both approaches.
        const h=(b.liveShrubs?.71:1.12)+(k%13)*.012,v=z+s*(.29+(k%8)*.02)
        const petal=k%4===0?0xffdd96:k%3===0?0xd3615c:0xefaf89
        const p=(dx,y,dz)=>f.at(u+dx,h+y,v+dz)
        for(const sign of sides){
          b.relief.quad(p(0,-.24,0),p(.064*sign,-.15,-.056),p(.158*sign,-.058,.034),p(.09*sign,-.14,.057),
            k%2?0x598253:0x395541)
          b.relief.quad(p(-.03,-.084,0),p(-.088,.028,sign*.052),p(.061,.052,sign*.047),p(.036,-.08,0),petal)
        }
      }
    }
    const seatX=s*(w*.5-1.57),seatZ=-s*1.67
    if(!near){
      f.box(seatX,.49,seatZ,2.19,.11,.58,0x7d5237,b.props)
      solid(seatX,seatZ,2.18,.58,.88)
      for(const dx of [-.8,.8])f.wall(b.props,seatX+dx,.24,seatZ,.09,.48,undefined,steel)
    }else{
      for(const dx of [-.8,.8])f.box(seatX+dx,.29,seatZ,.075,.52,.57,steel,b.relief)
      for(let i=0;i<3;i++)f.box(seatX,.63+i*.12,seatZ-s*.27,2.21,.089,.067,0x966242,b.relief)
      f.box(seatX-s*1.3,.68,seatZ,.17,1.28,.17,black,b.relief)
      f.box(seatX-s*1.3,1.23,seatZ,.18,.21,.18,0xffd694,b.lights)
    }
  }
}

export function courtyard(b,site,near){
  const {x,z,rx,rz}=site,f=b.frame(x,z,rx,rz)
  const solid=(u,v,w,d,h)=>{
    const [X,,Z]=f.at(u,0,v)
    b.solid(X,Z,w,d,h,Math.atan2(-rz,rx))
  }
  if(site.use==='parking')parking(b,site,f,near,solid)
  else if(site.use==='garden')garden(b,site,f,near,solid)
  else freight(b,site,f,near,solid)
  if(!near){
    const color=site.use==='garden'?0xffca88:site.use==='yard'?0xffb979:0xc5def9
    const x=site.width*.5-.43,z=site.use==='yard'?-.71:site.depth*.2
    if(site.use==='garden'){
      for(const s of sides)b.spill(f.at(s*(x-2.44),1.23,-s*1.67),9.87,color,.67)
    }else{
      b.spill(f.at(x-.95,4,z),18,color,.85)
      if(site.width>17)b.spill(f.at(-x*.39,4,z-.48),15,color,.49)
    }
    if(site.use!=='garden'){
      f.box(x,2.16,z,.111,4.32,.111,steel,b.props)
      f.box(x-.58,4.27,z,1.23,.13,.42,steel,b.props)
      f.box(x-.95,4.19,z,.49,.045,.34,color,b.lights)
      b.halo(f.at(x-.95,4.12,z),3.2,color,.86)
    }
  }
}
