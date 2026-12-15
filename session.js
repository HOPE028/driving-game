// Lap progress is unwrapped in metres. Reversing over the timing line
// cannot score a lap. A reset repairs the car and starts a fresh run.
export const stepSize=1/120
const cadence=12
export function lapTime(t) {
  if(!Number.isFinite(t))return '–:––.–––'
  const ms=Math.floor(t*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
// The bicycle model uses the mean of the four tire contacts. Crossing a
// shoulder feeds in grip and rolling drag one wheel at a time. Skip the
// additional projections when even a sideways car fits on the asphalt.
function surfaceGrip(track,road,car){
  car.kerbLoad=0
  const {wheelbase,frontWeight,trackWidth}=car.spec
  const rear=wheelbase*frontWeight, front=wheelbase-rear
  const width=trackWidth*.5
  if(road.halfWidth-Math.abs(road.lateral)>Math.max(rear,front)+width+.25){
    car.tireContacts.fill(null)
    return road.grip
  }
  const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  const grip=(i,along,across)=>{
    const contact=track.locate(car.x-s*along+c*across,car.z-c*along-s*across,road.index,true)
    car.tireContacts[i]=contact
    if(contact.surface==='kerb')car.kerbLoad+=.25
    return contact.grip
  }
  return (grip(0,front,width)+grip(1,front,-width)+grip(2,-rear,width)+grip(3,-rear,-width))*.25
}

export class TimeTrial {
  constructor(car,track,hit,finish){
    this.car=car;this.track=track;this.hit=hit;this.finish=finish
    this.reset()
  }
  reset(){
    this.car.reset()
    this.road=this.track.locate(0,0)
    this.key='apex.2.'+this.car.spec.id+'.tsukuba.'+(this.car.wetness?'wet':'dry')
    let saved
    try{saved=JSON.parse(localStorage.getItem(this.key))}catch{}
    this.best=saved?.time??Infinity
    this.ghost=saved?.frames||[]
    this.lap=1;this.running=false;this.elapsed=0;this.distance=0;this.ticks=0
    this.frames=[];this.record()
    this.invalid=false;this.wrong=false
  }
  record(){
    const c=this.car
    this.frames.push(Math.round(c.x*100),Math.round(c.z*100),Math.round(c.yaw*1000))
  }
  replay(out){
    const f=this.ghost
    if(!this.running||!f.length||this.elapsed>this.best)return false
    const i=this.ticks/cadence|0, a=3*i, b=Math.min(a+3,f.length-3)
    if(a>=f.length)return false
    const length=Math.min(cadence,Math.round(this.best/stepSize)-i*cadence)
    const t=length?(this.ticks-i*cadence)/length:0
    out.x=(f[a]+(f[b]-f[a])*t)/100;out.z=(f[a+1]+(f[b+1]-f[a+1])*t)/100
    out.yaw=(f[a+2]+(f[b+2]-f[a+2])*t)/1000
    return true
  }
  step(input){
    if(!this.running && !(input.throttle||input.brake))return
    this.running=true
    const c=this.car,prev=this.road,L=this.track.length
    c.step(stepSize,input,surfaceGrip(this.track,prev,c))
    let r=this.road=this.track.locate(c.x,c.z,prev.index)
    const side=r.lateral<0?-1:1
    const wx=r.wallNx??side*r.nx,wz=r.wallNz??side*r.nz
    const norm=Math.hypot(wx,wz),nx=wx/norm,nz=wz/norm
    const s=Math.sin(c.yaw),k=Math.cos(c.yaw)
    const localX=nx*k-nz*s,localZ=nx*s+nz*k
    const extent=Math.abs(localX)*c.spec.width*.48+Math.abs(localZ)*c.spec.length*.48
    const clearance=(r.barrier-Math.abs(r.lateral))*side*(r.nx*nx+r.nz*nz)
    const overlap=extent-clearance
    if(overlap>0){
      c.x-=nx*overlap;c.z-=nz*overlap
      const v=c.vx*nx+c.vz*nz
      if(v>0){
        // Sustained contact cancels inward speed without bouncing. Scale
        // yaw damping by the impulse so scraping still lets the driver turn.
        const rebound=v>1.75?1.18:1
        const drag=Math.max(.66,1-v*.013)
        c.vx=(c.vx-rebound*nx*v)*drag;c.vz=(c.vz-rebound*nz*v)*drag
        c.yawRate=c.yawRate*Math.max(.69,1-v*.1)-localX*localZ*Math.min(v*.072,1.26)
        if(v>1.75){
          const energy=Math.min(1,(v-1.75)/21)
          c.damage=Math.min(1,c.damage+.84*energy**1.35)
          this.hit?.(localX*c.spec.width*.5,localZ*c.spec.length*.5,v,energy)
        }
      }
      c.speed=Math.hypot(c.vx,c.vz)
      c.forwardSpeed=-c.vx*s-c.vz*k
      r=this.road=this.track.locate(c.x,c.z,r.index)
    }
    let ds=r.s-prev.s
    if(ds<-L*.5)ds+=L
    if(ds>L*.5)ds-=L
    this.distance+=ds
    this.wrong=c.speed>2&&c.vx*r.nz-c.vz*r.nx<-1.5
    this.ticks++;this.elapsed=this.ticks*stepSize
    // Entire car off the circuit invalidates this lap only.
    const roadX=r.nx*k-r.nz*s,roadZ=r.nx*s+r.nz*k
    if(Math.abs(r.lateral)>r.halfWidth+Math.abs(roadX)*c.spec.trackWidth/2+Math.abs(roadZ)*c.spec.wheelbase/2+.14)this.invalid=true
    if(this.ticks%cadence===0&&this.ticks<=120*900)this.record()
    if(this.distance>=L-.001&&prev.s>L-.99&&r.s<1){
      const best=!this.invalid&&this.elapsed<this.best
      if(best){
        if(this.ticks%cadence)this.record()
        this.best=this.elapsed;this.ghost=this.frames
        try{localStorage.setItem(this.key,JSON.stringify({time:this.best,frames:this.ghost}))}catch{}
      }
      this.finish?.(this.elapsed,best,this.invalid)
      this.ticks=0;this.lap++;this.elapsed=0;this.distance-=L;this.invalid=false;this.frames=[];this.record()
    }
  }
}
