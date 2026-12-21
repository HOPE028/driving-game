// Roadworks use the same road frame as the stripes and suspension. Each
// post owns a run of vertices in one shared buffer, including its base.
export function pylon(b,q,u){
  const x=q.x+u*q.nx,z=q.z+u*q.nz,y=q.y
  const batch=b.pylons,frame=b.frame(x,z,q.nx,q.nz)
  const obj=b.solids.fixture('pylon',x,z,.44,.44,y+1,[batch],()=>{
    frame.box(0,y+.042,0,.45,.084,.45,0x151a23,batch)
    const at=(r,h,i)=>{
      const a=i*Math.PI/4
      return frame.at(r*Math.cos(a),y+h,r*Math.sin(a))
    }
    const bands=[[.075,.164],[.41,.118],[.53,.1],[.64,.087],[.76,.072],[.93,.046]]
    for(let i=0;i<8;i++){
      const shade=.78+.28*Math.cos(Math.PI*(i-2)/4)
      for(let j=1;j<bands.length;j++){
        const [h,r]=bands[j-1],[v,w]=bands[j]
        batch.quad(at(r,h,i),at(r,h,i+1),at(w,v,i+1),at(w,v,i),
          j%2?0xff5306:0xe7f6ff,undefined,shade*(j%2?1:1.45))
      }
      batch.quad(at(.046,.93,i),at(.046,.93,i+1),at(.028,.93,i+1),at(.028,.93,i),0xff893d)
    }
  })
  obj.baseY=y
  return obj
}

export function roadworks(b,bay){
  // Guide the right shoulder away from the low edge, with enough room
  // on the left for drivers to turn around before the concrete barrier.
  for(const [lo,hi] of bay.beaches){
    for(let s=lo+5;s<hi-4;s+=8)pylon(b,bay.artery.sample(s),12.65)
  }
  for(const bridge of bay.bridges){
    const {length}=bridge
    for(let d=188;d>=27;d-=7)pylon(b,bridge.sample(length-d),d>110?3.8+(d-110)*.035:3.8)
    for(const d of [12,20])for(let i=-3;i<=3;i++)pylon(b,bridge.sample(length-d),i*2.12)
  }
}
