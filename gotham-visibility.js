// A conservative horizon for the current camera, independent of GPU
// state. Each bin is a narrow vertical slice of the view. A building
// can block a slice only when its opaque walls fill the entire width.
// Partial coverage, gaps between buildings and rooflines remain visible.
const bins=512,scale=bins/(2*Math.PI)
export function streetView(){
  const depth=new Float32Array(bins),ceiling=new Float32Array(bins)
  let x,y,z,near,active
  function begin(eye,clip=.1){
    x=eye.x;y=eye.y;z=eye.z
    near=Math.max(2,clip*3)
    active=false
    depth.fill(Infinity)
  }
  function block(lot){
    const roof=(lot.crown?lot.height*.72:lot.height)-.2
    if(y<.2||roof<=y)return
    const u=lot.x-x,v=lot.z-z,r2=u*u+v*v
    if(r2>300*300)return
    const radius=Math.sqrt(lot.width**2+lot.depth**2)*.5
    const dist=Math.sqrt(r2)
    if(dist<=radius+near)return
    // The extrema of a convex rectangle are at its four corners.
    // Measure relative angles so a facade can straddle the seam at pi.
    const mid=Math.atan2(v,u)*scale
    const a=lot.width*.5-.12,b=lot.depth*.5-.12
    const p=(u*lot.rx+v*lot.rz)*a,q=(v*lot.rx-u*lot.rz)*b
    const l=(u*lot.rz-v*lot.rx)*a,k=(v*lot.rz+u*lot.rx)*b
    const c0=Math.atan2(l+k,r2+p+q),c1=Math.atan2(l-k,r2+p-q)
    const c2=Math.atan2(k-l,r2-p+q),c3=Math.atan2(-l-k,r2-p-q)
    const left=Math.ceil(mid+scale*Math.min(c0,c1,c2,c3))
    const right=Math.floor(mid+scale*Math.max(c0,c1,c2,c3))
    const far=dist+radius+.3,top=(roof-y)/far
    for(let i=left;i<right;i++){
      const j=i&(bins-1)
      if(depth[j]<=far)continue
      depth[j]=far
      ceiling[j]=top
      active=true
    }
  }
  function hidden(box){
    if(!active)return false
    const {min,max}=box
    const u=(min.x+max.x)*.5-x,v=(min.z+max.z)*.5-z
    const d=Math.sqrt(u*u+v*v),r=Math.sqrt((max.x-min.x)**2+(max.z-min.z)**2)*.5+.15
    const first=d-r
    if(first<near)return false
    const upper=Math.max(0,max.y+.08-y)/first
    // A bridge can expose the underside of a deck below ground level.
    const lower=Math.min(0,min.y-.08-y)/first
    const mid=Math.atan2(v,u)*scale,span=Math.asin(r/d)*scale
    const end=Math.ceil(mid+span)
    for(let i=Math.floor(mid-span);i<end;i++){
      const j=i&(bins-1)
      if(depth[j]>=first||ceiling[j]<=upper||lower*depth[j]<.04-y)return false
    }
    return true
  }
  return {begin,block,hidden}
}
