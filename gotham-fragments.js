// Separated pieces keep their original triangles and material. A crate
// becomes boards, a bin loses its lid and a work barrier sheds its rails.
// Only the pieces of a struck object need trajectories or stored bounds.
const G=9.81
export function scatter(props,obj,speed){
  const {x,z,dx,dz,baseY,cos:c,sin:s}=obj
  const shards=[]
  for(const {section,rest} of obj.pieces){
    if(!section)continue
    const a=shards[section]??={left:Infinity,right:-Infinity,front:Infinity,back:-Infinity,low:Infinity,high:-Infinity}
    for(let j=0;j<rest.length;j+=3){
      const X=rest[j]-x,Z=rest[j+2]-z,Y=rest[j+1]-baseY
      const u=X*c-Z*s,v=Z*c+X*s
      a.left=Math.min(a.left,u);a.right=Math.max(a.right,u)
      a.front=Math.min(a.front,v);a.back=Math.max(a.back,v)
      a.low=Math.min(a.low,Y);a.high=Math.max(a.high,Y)
    }
  }
  shards.forEach((a,i)=>{
    a.u=(a.left+a.right)*.5
    a.v=(a.front+a.back)*.5
    a.y=(a.low+a.high)*.5
    a.h=(a.high-a.low)*.5
    const w=(a.right-a.left)*.5,d=(a.back-a.front)*.5
    a.across=w<d
    a.r=Math.min(w,d)
    const phase=Math.sin(13.1*x+17.6*z+i*2.37)
    const kick=Math.min(5.4,speed*(.109+.031*(i%4))+.55*phase)
    const turn=a.h>a.r
    a.roll=(phase>0?1:-1)*Math.PI*((turn?.5:0)+(i%2?1:0))
    a.spin=phase*Math.min(speed*.4,7)
    const length=Math.min(9,speed*(.24+.092*phase))
    const side=phase*length*.56
    const to=props.clipCamera(obj,{x:x+dx*length-dz*side,z:z+dz*length+dx*side})
    a.x=to.x-x
    a.z=to.z-z
    a.floor=turn?a.r:a.h
    a.flight=(kick+Math.sqrt(kick*kick+2*G*(a.y-a.floor)))/G
    a.end=a.flight+.25
  })
  return shards
}

// Closed-form trajectories cover the primary arc, a short rebound and
// frictional slide. At every orientation the lowest corner stops at the
// pavement. Sampling the end pose also restores an unloaded block.
export function scatterPose(obj,time,debris){
  const {shards,x,z,baseY,cos:c,sin:s}=obj
  let moving=false
  shards.forEach(a=>{
    const t=Math.min(1,time/a.end)
    const travel=t*(2-t)
    const turn=a.roll*travel
    const C=Math.cos(turn),S=Math.sin(turn)
    const elapsed=Math.min(a.flight,time)
    const h=a.y+(a.floor-a.y)*elapsed/a.flight+.5*G*elapsed*(a.flight-elapsed)
    const y=Math.max(h,Math.abs(C)*a.h+Math.abs(S)*a.r)+
      (time>a.flight&&t<1?.075*Math.sin(Math.PI*(time-a.flight)/.25):0)
    const yaw=obj.yaw+a.spin*travel
    a.C=C;a.S=S
    a.c=Math.cos(yaw);a.s=Math.sin(yaw)
    a.X=x+c*a.u+s*a.v+travel*a.x
    a.Z=z-s*a.u+c*a.v+travel*a.z
    a.Y=baseY+y
    if(t<1)moving=true
    if(time>=a.flight&&!a.landed){
      a.landed=true
      debris?.onLand?.(obj.kind,a.X,a.Y,a.Z,Math.min(6,a.flight*4))
    }
  })
  for(const {position,rest,first,count,section} of obj.pieces){
    const a=shards[section]
    if(!a)continue
    for(let i=0;i<count;i++){
      const X=rest[3*i]-x,Z=rest[3*i+2]-z,Y=rest[3*i+1]-baseY-a.y
      let u=X*c-Z*s-a.u,v=Z*c+X*s-a.v
      const q=a.across?u:v
      const y=Y*a.C-q*a.S
      if(a.across)u=q*a.C+Y*a.S
      else v=q*a.C+Y*a.S
      position.setXYZ(first+i,a.X+a.c*u+a.s*v,a.Y+y,a.Z-a.s*u+a.c*v)
    }
  }
  return moving
}
