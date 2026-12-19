import {beam,steel,alloy} from './max-common.js'

export const sides=[-1,1],tau=Math.PI*2
export const edge=(p,side)=>side<0?p.left:p.right
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

// Builders work in the road's frame. Local x points right and z points
// back down the road. Preserve the base height at every secondary site.
export function builders(b,{point,block,randomSequence}){
  const {id,sample,locate}=b.track
  function at(p,x,y=0,z=0,angle=0){
    const [X,baseY,Z]=point(p,x,y,z),c=Math.cos(angle),s=Math.sin(angle)
    return {x:X,z:Z,baseY,nx:p.nx*c-p.nz*s,nz:p.nx*s+p.nz*c}
  }
  function site(s,side,offset,y=0,angle=0){
    const p=sample(s)
    return at(p,side*(edge(p,side)+offset),y,0,angle)
  }
  // Scenic sites on sloped courses are chosen after the banks have
  // generated their tree positions. Keep trunks out of those footprints.
  const clearings=[]
  function reserve(p,w,d){
    clearings.push({p,w:w*.5,d:d*.5})
  }
  function occupied(x,z,margin=0){
    for(const {p,w,d} of clearings){
      const dx=x-p.x,dz=z-p.z
      if(Math.abs(dx*p.nx+dz*p.nz)<w+margin&&Math.abs(dz*p.nx-dx*p.nz)<d+margin)return true
    }
    return false
  }
  function clear(p,w,d,margin=1.2){
    const steps=Math.ceil(d/4)
    for(const u of [-w/2,0,w/2])for(let i=0;i<=steps;i++){
      const [x,,z]=point(p,u,0,d*(i/steps-.5))
      if(occupied(x,z)||b.sites?.occupied(x,z))return false
      const q=locate(x,z)
      if(Math.abs(q.lateral)<q.barrier+margin)return false
    }
    return true
  }
  const target={props:b.props,occluders:b.occluders}
  function box(p,x,y,z,w,h,d,tint,batch=b.props){
    target.props=batch
    block(target,p,x,y,z,w,h,d,tint)
  }
  function bar(p,a,c,r=.05,color=steel,batch=b.relief){
    beam(batch,point(p,...a),point(p,...c),r,color)
  }
  // Tapered surfaces of revolution with per-panel lighting and optional
  // end caps. Used for watch towers, floodlight heads, drums and lanterns.
  function lathe(p,x,y,z,profile,count,batch=b.props,arc=tau){
    for(let i=0;i<count;i++){
      const a=i*arc/count,c=(i+1)*arc/count
      const xy=(angle,[h,r])=>point(p,x+Math.cos(angle)*r,y+h,z+Math.sin(angle)*r)
      const u=Math.cos(a)*p.nx-Math.sin(a)*p.nz,v=Math.sin(a)*p.nx+Math.cos(a)*p.nz
      for(let j=1;j<profile.length;j++){
        const low=profile[j-1],high=profile[j],tint=high[2]
        const light=high[0]===low[0]?(low[1]>high[1]?1.07:.58):.56+.53*Math.max(0,-.81*u-.59*v)
        batch.quad(xy(a,low),xy(c,low),xy(c,high),xy(a,high),tint,undefined,light)
      }
    }
  }
  function cylinder(p,x,y,z,r,h,color,count=12,batch=b.props){
    lathe(p,x,y,z,[[0,0],[0,r,color],[h,r,color],[h,0,color]],count,batch)
  }
  function railing(p,x,y,z,length,height=1.1,color=alloy,across=false){
    const rail=(a,h,w,d)=>box(p,x+(across?a:0),y+h,z+(across?0:a),across?d:w,w,across?w:d,color,b.relief)
    for(const h of [.46,1])rail(0,h*height,.053,length)
    const n=Math.ceil(length/1.48)
    for(let i=0;i<=n;i++){
      const d=length*(i/n-.5)
      box(p,x+(across?d:0),y+height/2,z+(across?0:d),.058,height,.058,color,b.relief)
    }
  }
  function cable(a,c,slack,thickness=.022,tint=0x202325,batch=b.relief,segments=12){
    let last=a
    for(let j=1;j<=segments;j++){
      const t=j/segments,p=mix(a,c,t)
      p[1]-=4*slack*t*(1-t)
      beam(batch,last,p,thickness,tint)
      last=p
    }
  }
  function truss(p,x,y,z,length,height,width,color=steel){
    const n=Math.ceil(length/1.7)
    for(const side of sides){
      const flank=z+side*width/2
      for(const dy of [-height*.5,height*.5])box(p,x,y+dy,flank,length,.098,.088,color,b.relief)
      for(let i=0;i<n;i++){
        const a=x+length*(i/n-.5),c=a+length/n
        bar(p,[a,y-height*.5,flank],[c,y+height*.5,flank],.035,color)
        bar(p,[a,y+height*.5,flank],[c,y-height*.5,flank],.035,color)
      }
    }
  }
  function tent(p,w,d,h,tint,top=1.86){
    for(const i of sides)for(const j of sides){
      box(p,i*w*.5,(h-1)*.5,j*d*.5,.085,h+1,.085,alloy)
      box(p,i*w*.5,.12,j*d*.5,.41,.35,.42,0x383c4a)
    }
    const pt=(x,z,y=h)=>point(p,x*w/2,y,z*d/2)
    const ring=[[-1,1],[1,1],[1,-1],[-1,-1]]
    for(let j=0;j<4;j++){
      const a=ring[j],c=ring[(j+1)%4]
      const A=pt(...a),C=pt(...c)
      b.props.quad(pt(...a,h-.34),pt(...c,h-.34),C,A,tint,undefined,.74)
      b.props.quad(A,C,pt(.08*c[0],.18*c[1],h+top),pt(.08*a[0],.18*a[1],h+top),tint,undefined,[.84,.65,1,1.12][j])
      bar(p,[a[0]*w/2,h,a[1]*d/2],[0,h+top,0],.04,alloy)
    }
    box(p,0,h+top,0,w*.085,.075,d*.18,tint)
  }
  return {id,sample,at,site,point,clear,reserve,occupied,box,bar,lathe,cylinder,railing,cable,truss,tent,randomSequence}
}
