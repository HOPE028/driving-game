// The trunk turns around the far edge of its broken base. The centre of
// each crown cluster traces a circular arc, translated by the root skid.
// Solve the heights and the reach of those arcs before the first tick.
const base=.15,vertical=Math.PI/2

function contacts(props,obj,dx,dz,split,push){
  const foot=obj.spec.width*.5
  let limit=vertical,landing
  for(const crown of obj.wood.crowns){
    const {x,y,z,r}=crown
    const h=y-base-split,u=x*dx+z*dz-foot,v=z*dx-x*dz
    const length=Math.hypot(h,u),start=Math.atan2(u,h)
    // A spray compresses a little under its own weight.
    const floor=Math.acos(.92*r/length)-start
    const a={x:obj.x+x,z:obj.z+z}
    const reach=push+length-u
    const end=props.clipCamera(a,{x:a.x+dx*reach,z:a.z+dz*reach},r)
    const allowed=Math.hypot(end.x-a.x,end.z-a.z)
    const wall=allowed<reach-.001?Math.asin(Math.max(-1,(allowed+u-push)/length))-start:vertical
    const angle=Math.max(0,Math.min(floor,wall))
    if(angle>=limit)continue
    limit=angle
    landing={along:foot+length*Math.sin(start+angle),across:v,
      height:base+length*Math.cos(start+angle),wall:wall<floor}
  }
  return {dx,dz,limit,landing}
}

export function releaseTree(props,obj,speed,threshold,nx,nz,offset){
  const {wood}=obj
  // A direct blow above the fibre strength shears the trunk. A slower
  // push pulls up the roots instead. Stronger roots leave more of a stump.
  const split=speed>threshold*(1.78+.32*Math.abs(offset))?wood.cut:0
  const drag=split?7.9:13
  const velocity=Math.sqrt(Math.max(0,speed*speed-threshold*threshold))*(split?.43:.23)
  const distance=Math.min(split?2.2:.52,velocity*velocity/(2*drag))
  const skew=.32*offset,sign=Math.sign(skew)||1
  let best,score=-Infinity
  for(const turn of [0,.39,-.39,.83,-.83,1.27,-1.27,1.59,-1.59]){
    const angle=skew+sign*turn,c=Math.cos(angle),s=Math.sin(angle)
    const dx=nx*c-nz*s,dz=nz*c+nx*s
    // A nearby wall can both brake the base and redirect the crown.
    const end=props.clipCamera(obj,{x:obj.x+dx*(distance+1),z:obj.z+dz*(distance+1)})
    const space=Math.hypot(end.x-obj.x,end.z-obj.z)
    const travel=Math.min(distance,.38*space)
    const hit=contacts(props,obj,dx,dz,split,travel)
    const value=Math.min(1,hit.limit)-.36*Math.abs(turn)
    if(value>score){
      score=value
      best={...hit,split,slide:{x:0,y:split,z:0,vy:split?Math.min(.86,speed*.034):0,
        v:velocity,travel:0,length:travel,u:dx,w:dz,drag}}
    }
    if(!turn&&hit.limit>=1)break
  }
  return best
}

// The outer leaves can compress beyond the support radius. During this
// strike each point travels along a single horizontal line. Precompute the
// available distance on that line so even a corner stays outside a window.
export function branchClearance(props,obj,dx,dz){
  const span=obj.height*1.5+3
  let near=false
  props.query(obj.x-span,obj.z-span,obj.x+span,obj.z+span,other=>{
    if(other.kind==='building')near=true
  })
  if(!near)return
  const a={},end={}
  for(const piece of obj.pieces){
    if(piece.stump)continue
    const {rest,count}=piece
    const travel=piece.travel=new Float32Array(count)
    for(let i=0;i<count;i++){
      a.x=rest[3*i];a.z=rest[3*i+2]
      end.x=a.x+dx*span;end.z=a.z+dz*span
      props.clipCamera(a,end,.09)
      travel[i]=(end.x-a.x)*dx+(end.z-a.z)*dz
    }
  }
}
