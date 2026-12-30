import {bridgeDesign} from './gotham-bridges.js'
import {castPanel} from './gotham-barriers.js'
import {poster} from './gotham-posters.js'
import {girderSkin} from './gotham-viaduct.js'

const sides=[-1,1]
const coal=0x27313b,lead=0x485159,cream=0xf5d698,stone=0xa69c90
const mix=(a,b,t)=>a+(b-a)*t
const edge=(p,k)=>k<0?p.left:p.right

// A pair of crossed faces keeps a rod legible from the deck, along the
// shore, and in a mirror. No camera-dependent rotation or per-rod meshes.
export function rod(batch,a,c,w,color){
  const x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2]
  const xy=Math.hypot(x,z),len=Math.hypot(xy,y)
  if(len<.001)return
  const u=xy?z/xy:1,v=xy?-x/xy:0
  const offset=(p,s,t,r)=>[p[0]+s*w/2,p[1]+t*w/2,p[2]+r*w/2]
  function strip(dx,dy,dz,light){
    batch.quad(offset(a,dx,dy,dz),offset(c,dx,dy,dz),offset(c,-dx,-dy,-dz),offset(a,-dx,-dy,-dz),
      color,undefined,light)
  }
  strip(u,0,v,.72)
  strip(v*y/len,xy/len,-u*y/len,1)
}

function frame(b,p){
  const f=b.frame(p.x,p.z,p.nx,p.nz)
  const at=(x,y,z)=>f.at(x,p.y+y,z)
  const box=(x,y,z,w,h,d,c,batch=b.metal)=>f.box(x,y+p.y,z,w,h,d,c,batch)
  function band(x,y,z,w,h,c,batch=b.metal,strength=1){
    f.wall(batch,x,y+p.y,z,w,h,undefined,c,strength)
  }
  function brace(x,y,X,Y,z,w,c,batch=b.metal){
    rod(batch,at(x,y,z),at(X,Y,z),w,c)
  }
  return {b,p,at,box,band,brace}
}

// The cutwater, pier cap and transverse beam carry the main span. Their
// centres are surveyed in plan, separately from the generic approach piers.
function foundation(f,d){
  const {b,p,box}=f,{width:w,steel}=d
  box(0,-2.54,0,w*2+3,2.33,4.56,lead)
  for(const side of sides){
    const x=side*w
    box(x,-p.y-1.4,0,8.9,4.42,10.24,coal)
    box(x,-p.y*.5,0,6.65,p.y+1.45,7.6,0x879098)
    box(x,-p.y+1.53,0,7.24,1.58,8.74,lead)
    box(x,-1.56,0,6.53,4.07,7.78,steel)
    box(x,.56,0,6.71,.47,7.96,stone)
    box(x,.91,0,5.71,.32,6.86,coal)
    for(const k of sides){
      box(x,-p.y+2.64,k*4.41,.77,.46,.42,side===k?0xfc3021:0x22de9d,b.lights)
    }
  }
}

// Pointed masonry openings, cut voussoirs and a pierced crown on Trigate.
function gate(f,d){
  const {b,box,at,band,brace}=f,{width:w,height:h,steel,edge,light}=d
  const r=w-2.55
  for(const k of sides){
    const x=w*k
    box(x,h*.5,0,5.24,h,6.66,steel)
    for(const i of [-1,1]){
      box(x+i*2.13,h*.44,0,1.28,h*.88,7.74,stone)
      box(x+i*2.06,h*.908,0,.96,h*.068,6.84,edge)
      box(x+i*2.064,h*.95,0,.624,h*.018,6.14,steel)
    }
    for(const [y,W,H,depth,c] of [[4,6.14,6.08,8.43,stone],[7.26,6.24,.65,8.64,edge],
      [32,6,.67,8.42,edge],[34,5.78,3.23,7.92,stone],[53,5.89,.82,8.08,edge],
      [h*.802,5.81,.67,8.42,edge],[h+1.13,4.82,3.57,5.97,steel],
      [h+3.1,3.86,1.48,4.41,stone],[h+4.26,2.46,1.03,3.14,edge],
      [h+6.5,.57,4.28,1.35,lead]])box(x,y,0,W,H,depth,c)
    for(const dir of sides){
      for(const q of [-1,0,1]){
        const off=x+q*.922
        box(off,h*.56,dir*3.48,.679,h*.855,.55,lead)
        band(off,h*.546,dir*3.78,.312,h*(q?.697:.782),light,b.lights,.72)
      }
      band(x,4,dir*4.26,3.83,3.84,lead)
      band(x,4,dir*4.284,3.084,3.36,steel)
      band(x,4,dir*4.323,.42,2.94,light,b.lights)
      box(x,7.86,dir*4.03,3.56,.22,.32,light,b.lights)
      box(x,h*.885,dir*3.25,1.65,7.65,.94,edge)
    }
    box(x,h+8.75,0,.69,.74,.74,0xff4539,b.lights)
  }
  for(const [spring,rise,cap] of [[11.43,14.85,35.18],[44,19.48,72.8]]){
    for(const s of sides)for(let j=0;j<15;j++){
      const a=j/15,t=(j+1)/15
      const curve=(q,v,z)=>at(s*(r-v)*(1-q*q),spring+rise*q+v,z)
      for(const dir of sides){
        const z=2.813*dir
        const top=k=>at(s*r*(1-k*k),cap,z)
        b.metal.quad(curve(a,0,z),curve(t,0,z),top(t),top(a),j%2?stone:steel)
        for(const [lo,hi,tint,z2] of [[0,.51,edge,2.872],[.54,1.49,j%2?0x9b8f83:stone,2.91],[1.47,1.81,coal,3.01]]){
          const q=(k,h)=>curve(k,h,z2*dir)
          b.metal.quad(q(a,lo),q(t,lo),q(t,hi),q(a,hi),tint)
        }
        b.lights.quad(curve(a,.153,dir*2.98),curve(t,.153,dir*2.98),
          curve(t,.332,dir*2.98),curve(a,.332,dir*2.98),light,undefined,.77)
      }
      b.metal.quad(curve(a,0,-2.82),curve(t,0,-2.82),curve(t,0,2.82),curve(a,0,2.82),stone)
    }
    box(0,cap+.16,0,w*2,.83,6.44,edge)
    box(0,cap-.71,0,2*w,.62,6.11,coal)
    for(const dir of sides){
      band(0,cap-.79,dir*3.097,2*r,.194,light,b.lights)
      for(let j=-3;j<=3;j++)box(4.17*j,cap-4,3.05*dir,.74,5.84,.96,stone)
      for(const s of sides){
        brace(0,cap-7,2.93*s,cap-4.83,3.63*dir,.456,cream,b.lights)
        brace(2.93*s,cap-4.83,0,cap-2.68,3.63*dir,.456,cream,b.lights)
      }
    }
  }
  // External ribs across the open crown, visible above the city haze.
  box(0,78,0,w*2,1.12,5.7,steel)
  for(const s of sides){
    for(let i=-4;i<=4;i++)box(i*3.27,75.51,2.22*s,.47,4.72,.74,stone)
    brace(s*r,89.6,s*(r-5),78,0,.89,edge)
    band(0,77.92,s*2.87,w*2,.36,light,b.lights)
  }
}

function portal(f,d){
  const {b,box,brace,band}=f,{style,width:w,height:h,steel,edge,light}=d
  const truss=style==='lattice',crane=style==='crane'
  for(const side of sides){
    const x=side*w
    const wide=crane?2.86:3.92
    box(x,h*.5,0,wide,h,5.1,steel)
    for(const dir of sides)band(x,h*.5,dir*2.57,wide*.61,h-.8,coal)
    for(const sign of sides){
      box(x+sign*wide*.45,h*.5,0,.45,h,5.77,edge)
      for(const dir of sides){
        band(x+sign*.64,h*.5,dir*2.63,.18,h-.84,light,b.lights,.8)
        for(let j=0;j<11;j++){
          const y=h*(j+.5)/11
          brace(x+sign*.85,y-h*.041,x-sign*.85,y+h*.042,2.74*dir,.145,steel)
        }
      }
    }
    for(const y of [.05,.36,.69,1])box(x,y*h,0,wide+1.35,1.32,6.22,steel)
    box(x,h+1.07,0,wide+.64,.77,5.89,edge)
    box(x,h+1.674,0,wide,.63,5.28,light,b.lights)
    box(x,h+2.75,0,wide-1.1,1.53,4.58,coal)
    box(x,h+4.33,0,.55,1.97,.51,lead)
    box(x,h+5.46,0,.57,.54,.58,0xff433a,b.lights)
    if(crane)box(x,h*.842,0,6.13,5.13,7.3,edge)
  }
  const lower=crane?16:truss?20:24,top=h-4
  const r=w-1.82
  for(const y of [lower,top]){
    box(0,y,0,2*w,1.35,4.06,steel)
    box(0,y+.766,0,2*w,.31,4.35,edge)
    for(const s of sides){
      band(0,y-.41,s*2.082,2*r,.296,light,b.lights)
      for(const k of sides)brace(k*r,y-6.11,k*(r-8.48),y-.61,s*1.83,.69,steel)
    }
  }
  if(crane){
    box(0,top-2.4,0,2*r,4.35,4.36,coal)
    for(const k of sides){
      band(0,top-2.47,2.24*k,r*2,2.58,edge)
      for(let j=-8;j<=8;j++)brace(j*2-1,top-3.62,j*2+1,top-1.34,2.31*k,.74,coal)
      for(const a of sides)brace(a*r,lower+.88,a*r*.37,top-4.53,1.37*k,.74,steel)
    }
    return
  }
  // Different span-to-height proportions give Merchants a double lattice
  // and Brown a series of tall, braced openings and maintenance rails.
  const cells=truss?3:2
  for(let j=0;j<cells;j++){
    const y=mix(lower,top,j/cells),Y=mix(lower,top,(j+1)/cells)
    if(j)box(0,y,0,2*w,.83,4.17,steel)
    for(const dir of sides){
      const z=dir*1.9
      for(const k of sides){
        const spans=truss?2:1
        for(let m=0;m<spans;m++){
          const x=spans===1?0:(m-.5)*r
          const a=x-k*r/spans,c=x+k*r/spans
          brace(a,y,c,Y,z,truss?.67:1.12,steel)
          brace(a,y,c,Y,z+dir*.11,truss?.15:.23,edge)
          box(x,(y+Y)*.5,z,1.9,1.87,.58,edge)
        }
      }
      band(0,y+.21,dir*2.13,2*r,.127,light,b.lights)
    }
  }
}

// Twin concrete needles with a high splayed portal on Robert Kane.
function fork(f,d){
  const {b,box,at,brace}=f,{width:w,height:h,edge,light,steel}=d
  for(const k of sides){
    const point=(x,y,z)=>at(k*x,y,z)
    const ankle=w+1.57
    for(const dir of sides){
      const z=dir*2.66
      b.metal.quad(point(w-2.29,.37,z),point(ankle+1.69,.37,z),point(w+1.63,h,z),point(w-1.52,h,z),steel)
      b.metal.quad(point(w+2*dir,.37,-2.71),point(w+2*dir,.37,2.71),
        point(w+1.52*dir,h,2.71),point(w+1.52*dir,h,-2.71),edge)
      brace(w*k,.37,w*k,h,z,.47,light,b.lights)
      brace((w-1)*k,9,k*.18,48,z,1.65,edge)
      brace((w-1)*k,10.2,k*.19,49,z,.36,light,b.lights)
      brace((w-1)*k,87,k*.18,48,z,1.32,edge)
      brace((w-1)*k,85.55,k*.18,47,z,.27,light,b.lights)
    }
    box(w*k,h*.5,0,3.48,h,4.7,steel)
    box(w*k,h-1.47,0,3.31,3.54,5.45,edge)
    box(w*k,h+2.42,0,.37,4.34,.47,lead)
    box(w*k,h+4.72,0,.56,.63,.54,0xff4827,b.lights)
  }
  box(0,48,0,1.87,3.45,6.14,steel)
}

// Carry a continuous six-sided cable across the clamp stations.
// The steeper shore spans need a finer curve than the central sag.
function cable(b,road,span,a,c,curve,t0,t1,start,end,side=0){
  const at=t=>road.sample(mix(a,c,t))
  const error=Math.abs(curve((t0+t1)*.5)-(curve(t0)+curve(t1))*.5)
  const n=span.style==='bow'?1:Math.max(1,Math.min(8,Math.ceil(Math.sqrt(error/.017))))
  const {edge:rim,width}=span
  const sections=b.max?6:4
  for(const k of sides){
    if(side&&side!==k)continue
    let prior
    for(let i=0;i<=n;i++){
      const t=mix(t0,t1,i/n),p=i===0?start:i===n?end:at(t)
      const h=p.y+curve(t)
      const slope=p.grade+(curve(t+.001)-curve(t-.001))*.5e3/(c-a)
      const norm=1/Math.hypot(slope,1)
      const next=[]
      for(let j=0;j<sections;j++){
        const angle=j*Math.PI*2/sections
        const u=k*width+.325*Math.cos(angle),v=.325*Math.sin(angle)*norm
        next.push([p.x+u*p.nx-p.nz*slope*v,h+v,p.z+u*p.nz+p.nx*slope*v])
      }
      if(prior)for(let j=0;j<sections;j++){
        const m=(j+1)%sections
        const gleam=.75+.45*Math.sin((j+.5)*Math.PI*2/sections)
        b.metal.quad(prior[j],next[j],next[m],prior[m],rim,undefined,gleam)
      }
      prior=next
    }
  }
}

function hangers(b,span,road,a,c,first,curve,sites){
  const count=span.style==='bow'?10:Math.max(4,Math.ceil((c-a)/16))
  const {width:w,steel,light,style}=span
  let last
  for(let i=0;i<=count;i++){
    const t=i/count,p=road.sample(mix(a,c,t)),f=frame(b,p)
    const y=curve(t),panel={x:p.x,z:p.z,bridgeSection:span,road,p,y,prev:last,
      marker:curve((i-.5)/count)}
    if(last){
      const from=frame(b,last.p).at
      cable(b,road,span,a,c,curve,(i-1)/count,t,last.p,p)
      for(const k of sides){
        const u=k*w
        if(style==='arch'||style==='bow'){
          if(style==='bow'){
            // A short through truss at Arkham, with a level crown and
            // diagonal panel braces instead of vertical arch ties.
            rod(b.metal,from(u,last.y+2.15,0),f.at(u,y+2.15,0),1.28,steel)
            rod(b.metal,from(u,last.y+2.15,0),f.at(u,y,0),.43,steel)
            rod(b.metal,from(u,i%2?last.y:0,0),f.at(u,i%2?0:y,0),.56,steel)
            if(y>16&&last.y>16){
              rod(b.metal,from(-u,last.y+2.14,0),f.at(u,y+2.14,0),.74,steel)
              if(k>0){
                f.box(0,y,0,2*w,.84,1.28,steel)
                f.box(0,y-.49,0,2*w,.126,1.14,light,b.lights)
              }
            }
          }else{
            cable(b,road,span,a,c,t=>curve(t)+1.57,(i-1)/count,t,last.p,p,k)
            rod(b.metal,from(u,last.y+1.57,0),f.at(u,y,0),.33,steel)
            if(y>17.4&&last.y>17.4&&i%2===0)
              rod(b.metal,from(-u,last.y+1.54,0),f.at(u,y+1.54,0),.49,steel)
          }
        }
      }
    }
    if(i===0&&!first){last={p,y};continue}
    for(const k of sides){
      const u=k*w
      if(y>2)rod(b.metal,f.at(u,-.99,0),f.at(u,y,0),.173,steel)
      f.box(u,y+.51,0,.53,.47,.58,light,b.lights)
    }
    sites.push(panel)
    last={p,y}
  }
}

// Fan stays run straight from the actual deck anchor into the needle.
// Segmentation only affects culling and shading, never cable geometry.
function stays(b,span,road,a,c,sites){
  const head=frame(b,road.sample(a))
  const {width:w,light,edge:rim,height:h}=span
  const length=Math.abs(c-a),count=Math.ceil(length/21)
  let prev={p:head.p}
  for(let j=1;j<=count;j++){
    const t=j/count,p=road.sample(mix(a,c,t)),f=frame(b,p)
    const row={x:p.x,z:p.z,bridgeSection:span,road,p,y:2.13,prev}
    sites.push(row)
    prev={p}
    for(const s of sides){
      const A=f.at(w*s,2.13,0),Z=head.at(w*s,h*(.36+.62*t),0)
      const parts=Math.ceil(length*t/50)
      let point=A
      for(let i=1;i<=parts;i++){
        const next=Z.map((value,k)=>mix(A[k],value,i/parts))
        rod(b.metal,point,next,.32,rim)
        if(j%4===0)rod(b.lights,point,next,.104,light)
        point=next
      }
    }
  }
}

export function bridgeTowers(b,layout){
  const sites=[]
  for(const road of layout.network.highways)for(const [start,end] of road.bridges){
    const span=bridgeDesign(road,start)
    if(!span)continue
    const {height:h,style}=span
    const station=t=>mix(start,end,t)
    const [a,c]=span.piers.map(station),[l,r]=span.anchors.map(station)
    const arch=style==='arch'||style==='bow'
    for(const s of [a,c]){
      const p=road.sample(s),f=frame(b,p)
      foundation(f,span)
      if(style==='gothic')gate(f,span)
      else if(style==='fan')fork(f,span)
      else if(!arch)portal(f,span)
      sites.push({p,x:p.x,z:p.z,bridgeSection:span,tower:true,arch})
    }
    if(arch){
      const curve=style==='bow'?t=>1.32+h*Math.min(t*3,(1-t)*3,.74):t=>1.32+4*t*(1-t)*h
      hangers(b,span,road,a,c,true,curve,sites)
    }else if(style==='fan'){
      for(const [lo,hi] of [[a,l],[a,(a+c)*.5],[c,(a+c)*.5+1],[c,r]])stays(b,span,road,lo,hi,sites)
    }else{
      hangers(b,span,road,l,a,true,t=>1.68+h*t*t,sites)
      hangers(b,span,road,a,c,false,t=>1.68+h*(1-3.43*t*(1-t)),sites)
      hangers(b,span,road,c,r,false,t=>1.68+h*(1-t)**2,sites)
    }
  }
  return sites
}

function pierTrim(f,d,arch){
  const {box,b,at,brace,band,p}=f
  const {width:w,steel,edge:rim,light,height:h,style}=d
  const stonework=style==='gothic'
  for(const k of sides){
    const x=k*w
    for(const sign of sides){
      const v=sign*4.34
      box(x,2.16-p.y,v,4.3,.21,.18,rim)
      box(x,-p.y-1.46,v*1.203,6.48,.42,.38,0xf0b54a)
      if(!arch)for(let i=0;i<(stonework?9:8);i++){
        const Y=8.68+i*(stonework?8.421:(h-11.8)/8)
        if(stonework){
          band(x,Y,sign*3.902,5.37,.169,coal)
          box(x,Y+.236,sign*3.874,5.6,.28,.235,stone)
        }else if(style!=='fan'){
          box(x,Y,sign*2.827,4.22,.39,.281,steel)
          for(let j=-3;j<=3;j++)band(x+j*.602,Y,sign*2.99,.119,.115,rim)
        }
      }
      const nav=at(x,2.64-p.y,4.78*sign)
      b.halo(nav,4,k===sign?0xfc3021:0x22de9d,.98)
      const u=x-k*(stonework?2.93:2.29)
      const z=sign*(stonework?4.16:3.27)
      if(arch)continue
      if(stonework){
        if(b.ashlar){
          const lip=v=>at(v,7.07,4.233*sign),foot=v=>at(v,1.17,4.233*sign)
          b.ashlar.quad(foot(x-3.052),foot(x+3.052),lip(x+3.052),lip(x-3.052),0xfffded,poster('ashlar'))
          const base=x-k*3.108
          b.ashlar.quad(at(base,1.17,0),at(base,1.17,4.206*sign),
            at(base,7.07,4.206*sign),at(base,7.07,0),0xdecfc1,poster('ashlar'))
        }
        box(u,15.57,z,.37,16.4,.41,0xc5b081)
        box(u,15.57,z+sign*.22,.157,16.32,.093,light,b.lights)
        for(let j=0;j<11;j++)brace(x-2,9.7+j*1.81,x+2,9.7+j*1.81,z-.19*sign,.066,lead)
        box(x,32.56,z+sign*.04,5.5,.38,.276,light,b.lights)
        for(const x0 of [-.86,0,.86])band(x+x0,3.99,v,.114,2.12,light,b.lights)
      }
      b.halo(at(x,stonework?7.86:h+1.72,z+sign*.286),5.67,light,.91)
      b.spill(at(x-2.83*k,6.5,z),18.7,light,.99,0,{nx:p.nx,nz:p.nz,half:11,y:p.y})
    }
    if(!arch)b.halo(at(x,h+(stonework?8.74:style==='fan'?4.72:5.46),0),5.48,0xff3021,1.36)
  }
}

// One maintenance walk along each side. The floor meets the live
// width at both ends, even when two and three lane sections transition.
// Detail travels with the street tiles and shares their light/metal batches.
export function spanDetail(b,site,layout){
  const {p,prev,y,bridgeSection:span,tower,arch}=site
  const {width:w,steel,edge:rim,light,style}=span
  const f=frame(b,p)
  const {at,box}=f
  if(tower)return pierTrim(f,span,arch)
  const q=prev?.p,from=q&&frame(b,q).at
  for(const k of sides){
    const x=k*w,inside=k*(edge(p,k)-.46)
    const cross=(x+inside)*.5
    box(cross,-1.18,0,Math.abs(x-inside)+1.64,1.08,1.22,steel)
    box(x,.114,0,1.04,2.21,.94,lead)
    box(x,1.32,0,1.28,.274,1.22,rim)
    box(x,1.51,0,.67,.216,.66,light,b.lights)
    if(style==='fan')box(x,1.87,0,.682,.76,.69,steel)
    else{
      box(x,y,0,.83,.69,.85,coal)
      if(y>5.7)box(x,y-.459,0,.51,.314,.59,rim)
      b.halo(at(x,y+.83,0),2.71,light,1)
    }
    if(b.ultra){
      rod(b.metal,at(x,-1,0),at(inside,-4.23,0),.44,steel)
      box(x,.37,0,1.098,.16,.99,rim)
      if(style!=='fan'&&y>4){
        box(x,2.67,0,.298,2.26,.372,lead)
        box(x,3.73,0,.34,.172,.44,rim)
        box(x,1.97,0,.358,.321,.44,rim)
      }
      box(x,.77,0,1.08,.09,1.13,light,b.lights)
    }
    if(!q)continue
    const outer=(w+.53)*k
    b.metal.quad(from(k*(edge(q,k)-.12),-.128,0),at(inside,-.128,0),
      at(outer,-.128,0),from(outer,-.128,0),lead)
    girderSkin(b.metal,from(outer,-1.86,0),at(outer,-1.86,0),at(outer,-.128,0),from(outer,-.128,0),steel)
    const chord=(h,thick,mat,color)=>{
      mat.quad(from(outer,h,0),at(outer,h,0),at(outer,h+thick,0),from(outer,h+thick,0),color)
    }
    chord(-1.91,.212,b.metal,rim)
    // The handrail beyond the concrete follows a separate survey.
    // Break its horizontal bars and posts with the adjacent casting.
    const count=b.max?5:3
    const a=from(outer,-.16,0),c=at(outer,-.16,0)
    const point=(t,h)=>[mix(a[0],c[0],t),mix(a[1],c[1],t)+h,mix(a[2],c[2],t)]
    for(let j=1;j<=count;j++){
      const l=(j-1)/count,r=j/count
      const draw=()=>{
        for(const [h,d] of [[.6,.097],[1.34,.144]])
          b.metal.quad(point(l,h),point(r,h),point(r,h+d),point(l,h+d),rim)
        rod(b.metal,point(r,0),point(r,1.46),.079,rim)
      }
      let rail
      if(layout&&b.solids?.barriers){
        const s=mix(q.s,p.s,(l+r)*.5),v=site.road.sample(s)
        const seg=layout.network.segments.at(v.x,v.z).find(e=>e.road===site.road&&e.a.s<=s&&e.b.s>=s)
        if(seg)rail=layout.pavement.barriers(seg).find(e=>e.side===k&&e.start<=s&&e.end>=s)
      }
      if(rail)castPanel(b,rail,draw)
      else draw()
    }
    if(b.ultra){
      if(style==='steel'||style==='lattice'||style==='crane'){
        rod(b.metal,from(outer,.156,0),at(outer,1.28,0),.089,steel)
        rod(b.metal,from(outer,1.28,0),at(outer,.156,0),.089,steel)
      }
      if(style==='arch'){
        const u=x-.28*k
        rod(b.lights,from(u,prev.y+.77,0),at(u,y+.77,0),.206,light)
      }
      if(style!=='fan'&&prev.y>2&&y>2){
        const height=(style==='bow'?.5*(y+prev.y):site.marker)+.45
        const start=from(x,height,0)
        const lamp=at(x,height,0).map((v,i)=>mix(v,start[i],.5))
        rod(b.lights,lamp,[lamp[0],lamp[1]+.28,lamp[2]],.342,light)
        b.halo(lamp,2.73,light,.82)
      }
    }
  }
}
