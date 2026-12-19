// Terraces above the hairpin and the seaward approach to the tunnel.
const marble=0xfff0d1,red=0xd12d32,slate=0x25374a,brass=0xb99352
const glass=0x163957,steel=0xb9cad0
const tau=2*Math.PI

export function portier(b,{point,frame,block,randomSequence,gardens,city,crowd,beam}){
  const random=randomSequence(9186)
  // Mirabeau overlooks a stepped garden cut into the hillside.
  // The terraces face south. Box positions are relative to each platform.
  for(let i=0;i<3;i++){
    const width=179-i*11
    const p={...frame(705,-647-i*19,-Math.PI/2),baseY:32+7*i}
    block(b,p,6,-p.baseY/2-1,0,17,p.baseY+2,width,0xb8a184)
    block(b,p,6,-.14,0,17.53,.31,width+.31,marble)
    block(b,p,6,.016,0,15.4,.084,width-1,0x586331)
    for(const h of [.3,1.07])block(b,p,-2.35,h,0,.076,.087,width,slate)
    for(let j=-12;j<=12;j++){
      const z=j*width/25
      block(b,p,-2.33,.47,z,.13,1.09,.13,slate)
      block(b,p,-2.59,-3.28,z,.45,6.45,.62,0xe3ceb0)
      if(j%2===0)gardens.tree(p,random()*2.41,z,6.5+random()*6,i===2?1:3)
      if(i<2&&j%4===1)gardens.tree(p,6,z,8.8+random()*4,0)
    }
    if(i===2){
      for(const [z,len,floors] of [[-53,31,5],[-11,40,8],[36,34,4],[66,21,6]]){
        city.building({...p,x:p.x+z},1,3.71,len,17,floors,floors===8?'hotel':'apartment')
      }
    }else{
      for(const z of [-51,-18,19,58]){
        const row={...p,x:p.x+z}
        crowd.row(row,1,-1.3,.12,8.44)
        crowd.flag(row,-2.11,0,5.19)
        block(b,row,3,3.14,0,8.77,.21,13.03,marble)
        for(const s of [-1,1]){
          block(b,row,-.65,1.58,s*6,.22,3.19,.22,brass)
          block(b,row,6.75,1.58,s*6,.22,3.19,.22,brass)
          block(b,row,-1.46,2.99,s*3.23,.096,.44,6.44,slate)
        }
      }
    }
  }

  // Seaward promenade with a low rail. The tip curves away from Portier.
  const quay={...b,props:b.quay}
  // Fixed fingers in the marina carry power pedestals, fenders and
  // twin mooring posts. Keep the dock hardware out of the yacht poses.
  for(let i=0;i<5;i++){
    const pier={...frame(234,-115+79*i),baseY:-1.85}
    const box=(...args)=>block(quay,pier,...args)
    for(const s of [-1,1]){
      box(0,.56,s*1.73,179,.26,.16,slate)
      box(0,.85,s*1.72,179,.11,.21,0xb38359)
    }
    for(let j=-5;j<=5;j++){
      const x=j*16+5.6
      box(x,1.46,.54,.61,1.17,.42,marble)
      box(x,2.04,.54,.71,.15,.53,i%2?slate:0x21617b)
      box(x,1.63,.32,.47,.28,.04,slate)
      for(const u of [x-4,x+4]){
        box(u,.34,-1.79,.46,1.21,.52,slate)
        box(u,.93,-1.79,.51,.12,.58,marble)
        box(u,1.08,1.34,.25,.38,.31,slate)
        box(u,1.28,1.34,.63,.11,.32,steel)
      }
    }
  }
  const fittings={props:b.relief,occluders:b.occluders}
  // Quayside ladders descend into the water below the promenade. Life
  // rings and capstans are on the seaward edge, well behind the barriers.
  for(const [start,end] of [[1952,2077],[2221,2374],[2423,2696],[2786,2900]]){
    for(let s=start,i=0;s<end;s+=10.4,i++){
      const p=b.track.sample(s),x=-p.left-4.51
      const at=(u,h,d)=>point(p,x+u,h,d)
      const box=(u,h,d,w,r,l,c)=>block(fittings,p,x+u,h,d,w,r,l,c)
      box(0,.132,0,.46,.135,.71,slate)
      for(const d of [-.16,.16]){
        const round=(i,y,r)=>at(r*Math.cos(tau*i/10),y,d+r*Math.sin(tau*i/10))
        for(let k=0;k<10;k++){
          for(const [y,h,r,R,tint] of [[.19,.24,.154,.12,slate],[.24,.44,.12,.109,slate],
            [.44,.47,.109,.154,0xd89228],[.47,.55,.154,.147,0xf5b74c],[.55,.571,.147,0,0xffc470]]){
            b.relief.quad(round(k,y,r),round(k+1,y,r),round(k+1,h,R),round(k,h,R),tint,undefined,
              R?.81+.32*Math.cos(tau*k/10):1)
          }
        }
        for(const u of [-.171,.171])box(u,.214,d*1.67,.056,.038,.056,steel)
      }
      if(i%5===1){
        for(const d of [1.61,2.27]){
          beam(b.relief,at(-.66,-p.baseY-2.13,d),at(-.66,.47,d),.045,steel)
          beam(b.relief,at(-.66,.47,d),at(-.22,.47,d),.045,steel)
          beam(b.relief,at(-.22,.47,d),at(-.22,.11,d),.045,steel)
        }
        for(let y=-.12;y>-p.baseY-1.92;y-=.33)
          beam(b.relief,at(-.66,y,1.61),at(-.66,y,2.27),.036,steel)
      }
      if(i%7!==3)continue
      box(.077,.87,1.17,.09,1.58,.09,steel)
      box(.077,.11,1.17,.38,.09,.36,slate)
      box(.077,1.52,1.17,.17,.12,.54,slate)
      const ring=(i,k)=>{
        const r=.336+.075*Math.cos(k*tau/8)
        return at(.226+.075*Math.sin(k*tau/8),1.16+r*Math.sin(i*tau/32),1.17+r*Math.cos(i*tau/32))
      }
      for(let i=0;i<32;i++)for(let j=0;j<8;j++){
        const light=.79+.29*Math.sin(i*tau/32)*Math.cos((j+.5)*tau/8)
        b.relief.quad(ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1),i%8<2?marble:0xff5521,undefined,light)
      }
    }
  }
  for(let s=1454;s<1510;s+=2){
    const p=b.track.sample(s),q=b.track.sample(s+2)
    const x=-(p.left+4.62),X=-(q.left+4.62)
    for(const h of [.42,1.08])beam(b.props,point(p,x,h),point(q,X,h),.038,steel)
    beam(b.props,point(p,x,.04),point(p,x,1.08),.038,slate)
  }
  for(const s of [1464,1484,1504]){
    const p=b.track.sample(s)
    crowd.row(p,-1,p.left+2.28,.09,6.68)
    crowd.flag(p,-p.left-4.15,0,4.2)
  }

  // Granite breakwater and a lantern tower at the entrance to the basin.
  const jetty={...frame(826,-411,.28),baseY:-1.85}
  for(let j=0;j<48;j++){
    const x=j*1.95-95
    for(const s of [-1,1]){
      const angle=random()*1.57
      const [X,,Z]=point(jetty,x,0,s*(3+random()*2.53))
      const stone={...frame(X,Z,angle),baseY:jetty.baseY}
      const h=1.26+random()*1.56
      block(quay,stone,0,.04,0,2.36+random(),h*1.7,2.2+random(),j%2?0x96867c:0x827f7a)
    }
  }
  block(quay,jetty,-44,.83,0,105,3.77,7.51,0xb79d80)
  block(quay,jetty,-44,2.62,0,105,.31,7.85,marble)
  function ring(y,r,phase=0){
    return Array.from({length:20},(_,i)=>point(jetty,r*Math.cos(tau*i/20+phase),y,r*Math.sin(tau*i/20+phase)))
  }
  let edge=ring(2.61,3.32)
  for(const [y,r,tint] of [[3.6,3.32,slate],[3.78,2.21,marble],[5.2,2.18,marble],[8.9,1.91,red],
    [13.09,1.68,marble],[13.56,2.43,marble],[13.9,2.43,slate],[13.96,1.48,slate],
    [14.88,1.48,red],[16.71,1.48,glass],[16.87,1.74,marble],[17.51,1.22,red],[18.03,.16,red],[19,.08,slate]]){
    const next=ring(y,r)
    for(let i=0;i<edge.length;i++){
      const k=(i+1)%edge.length
      b.quay.quad(edge[i],edge[k],next[k],next[i],tint)
    }
    edge=next
  }
  for(const [r,y,h] of [[2.41,13.9,1.25],[1.47,14.88,1.92]]){
    const base=ring(y,r),rim=ring(y+h,r)
    for(let i=0;i<base.length;i++){
      beam(b.quay,base[i],rim[i],.047,slate)
      beam(b.quay,rim[i],rim[(i+1)%20],.046,slate)
    }
  }
  for(let j=0;j<4;j++){
    block(quay,jetty,0,4.79+j*2.46,2.2-.18*j,.65,1.22,.05,marble)
    block(quay,jetty,0,4.79+j*2.46,2.25-.18*j,.49,1.08,.05,slate)
  }

  // A small regatta offshore. The two sails are cut separately. Horizontal
  // battens hold the camber while the trailing edge twists up the mast.
  for(const [x,z,angle,k] of [[856,-294,.46,1.24],[936,-148,.73,1.46],[902,-347,.22,.72],
    [814,-211,.57,.94],[725,-135,.61,1.18],[621,-44,.15,1.48],[579,73,.26,1.23],
    [483,189,.31,1.65],[407,284,.19,.93],[279,436,.38,1.52],[329,364,.44,1.2]]){
    b.berths.place(b,{...frame(x,z,angle),baseY:-1.85},k,p=>sailboat(p,k),true)
  }
  function sailboat(p,k){
    const P=(u,h,v)=>point(p,u*k,h*k,v*k)
    const stripe=random()<.34?red:random()<.5?0x197185:slate
    for(const s of [-1,1]){
      const keel=(i,height)=>{
        const t=i/10
        const width=Math.sin(t*Math.PI*.79)*1.94
        return P(s*width*(.8+height*.22),height-.19+.33*t*t,14.9*t-7.6+(.22-height*.2))
      }
      for(let i=0;i<10;i++)for(const [a,c,color] of [[-.58,.87,stripe],[.87,1.31,marble]]){
        b.quay.quad(keel(i,a),keel(i+1,a),keel(i+1,c),keel(i,c),color)
      }
      b.quay.quad(keel(10,-.58),keel(10,1.31),P(0,1.44,7.31),P(0,-.53,7.49),marble)
      beam(b.quay,P(s*1.65,1.25,0),P(0,17.75,-1),.016*k,steel)
    }
    block(quay,p,0,1.24*k,2.11*k,2.72*k,.91*k,6.38*k,marble)
    beam(b.quay,P(0,1,-1),P(0,18.51,-1),.085*k,steel)
    beam(b.quay,P(0,2.41,-1),P(-.51,2.54,6.32),.104*k,slate)
    for(const side of [-1,1]){
      const sail=(i,j)=>{
        const u=i/7,v=j/11
        const width=(side<0?6.2:7.53)*(1-v*.98)
        const billow=(.094+.027*v)*Math.sin(u*2.98)*width
        return P(billow-u*(.35+v*.51),2.61+v*(side<0?13.12:15.61)+.48*u,
          -1+side*(.12+u*width))
      }
      for(let j=0;j<11;j++)for(let i=0;i<7;i++){
        const tint=j===8||j===2&&side>0||i===6&&side<0?stripe:0xfffdf1
        b.quay.quad(sail(i,j),sail(i+1,j),sail(i+1,j+1),sail(i,j+1),tint,undefined,.79+.21*Math.sin(i*.51))
      }
    }
  }
}

// Open, stepped viewing terraces on the ascent from Sainte Dévote.
// Short rail spans follow the actual grade. The feet stay on the paving.
export function overlook(b,{point,block,crowd,beam,gardens}){
  const sample=b.track.sample
  const right=p=>p.right+1.35
  const fittings={...b,props:b.relief}
  for(const [start,end] of [[410,475],[506,563],[586,652],[679,744]]){
    for(let s=start;s<end;s+=1.62){
      const p=sample(s),q=sample(s+1.62),x=right(p),X=right(q)
      for(const h of [.24,.64,1.17])beam(b.relief,point(p,x,h),point(q,X,h),h>1?.048:.023,h>1?brass:slate)
      for(let i=0;i<6;i++){
        const t=sample(s+i*.27),u=right(t)
        beam(b.relief,point(t,u,.15),point(t,u,1.17),i?.018:.038,slate)
      }
      block(fittings,p,x,1.21,0,.13,.13,.13,brass)
      block(fittings,p,x,.19,0,.24,.26,.22,marble)
      if((s-start)%14.58<1.62){
        crowd.flag(p,x,.23,0)
      }else{
        crowd.row(p,1,x+.49,.077,.84)
        if((s-start)%6.48>1.57)crowd.row(sample(s+.79),1,x+.68,.077,.85)
      }
    }
    for(let s=start+5.34;s<end-4.3;s+=17.83){
      const p=sample(s),x=right(p)+.11
      const at=(i,j,k)=>point(p,x+i,j,k)
      const high=3.74,low=3.14,d=3.24
      const color=s%5<2?0x265854:s%8<5?0xb73833:0x26466a
      for(const sign of [-1,1]){
        const z=4.7*sign
        for(const r of [.13,d]){
          beam(b.relief,at(r,-.46,z),at(r,r===d?high:low,z),.063,slate)
          beam(b.relief,at(r,1.98,z),at(1.73,3.34,z),.034,brass)
        }
        beam(b.relief,at(-.22,low,z),at(d,high,z),.08,marble)
      }
      beam(b.relief,at(-.26,low,-4.72),at(-.26,low,4.72),.063,brass)
      for(let i=0;i<18;i++){
        const a=-4.77+i*.53,c=a+.53
        const tint=i%2?marble:color
        for(let j=0;j<4;j++){
          const u=j/4,v=(j+1)/4
          const canopy=(t,z)=>at(-.28+t*(d+.43),low+.6*t-.66*t*(1-t),z)
          b.relief.quad(canopy(u,a),canopy(v,a),canopy(v,c),canopy(u,c),tint)
          const hem=(t,h)=>at(-.28,low-h,a+t*.53)
          const curve=t=>.14+.123*Math.sin(Math.PI*t)
          b.relief.quad(hem(u,0),hem(v,0),hem(v,curve(v)),hem(u,curve(u)),tint,undefined,.79)
        }
      }
    }
  }

  // Vertical pilasters against the stepped quay. A projecting rim and
  // clustered, overhanging plants break up each run of stone courses.
  for(const [start,end,side,step] of [[412,573,1,6.08],[1142,1224,-1,4.9]]){
    for(let s=start;s<end;s+=step){
      const p=sample(s),wide=side===1
      const x=wide?p.right+5:-p.left-3
      const origin=(u,h,d)=>point(p,x+side*d,h,u)
      const drop=wide?p.baseY+1:Math.min(14,p.baseY-8)
      for(const [h,depth,rise] of [[-.34,.38,.54],[-1.08,.23,.23],[-2.03,.37,.46]]){
        block(fittings,p,x,h,0,depth*2,rise,step+.09,marble)
      }
      block(fittings,p,x,-drop/2,0,.86,drop,.92,0xcebda3)
      block(fittings,p,x,-2.65,0,1.37,.51,1.55,marble)
      if(wide){
        const radius=step*.5
        for(let i=0;i<12;i++){
          const arc=(j,r,d)=>{
            const a=j*Math.PI/12
            return origin(-radius+r*Math.cos(a),-6.64+r*Math.sin(a),d)
          }
          const a=arc(i,radius-.57,.59),c=arc(i+1,radius-.57,.59)
          b.relief.quad(a,c,arc(i+1,radius,.59),arc(i,radius,.59),i%2?marble:0xd6c3a3)
          b.relief.quad(a,c,arc(i+1,radius-.57,-.22),arc(i,radius-.57,-.22),0x716356)
        }
        if(s%9<6.4){
          const ledge={...p,baseY:p.baseY-.31}
          block(fittings,p,x+.69,-.61,0,1.45,.57,step*.84,0xc78d65)
          for(let i=-2;i<=2;i++)gardens.flowers(ledge,x+1.02,i*.85)
        }
      }else if(s>1162&&s<1210){
        const ledge={...p,baseY:p.baseY-2.12}
        block(fittings,p,x-.38,-2.41,0,.89,.56,step*.91,0xb78062)
        for(let j=-2;j<=2;j++)gardens.flowers(ledge,x-.61,j*.73)
      }
    }
  }
}
