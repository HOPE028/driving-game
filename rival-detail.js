import {Frustum,Matrix4,Sphere} from './vendor/three.core.min.js'

// Distances in metres. AI has a second body with independent wheels.
// Remote players go directly from the original rig to a batched exterior.
const tiers={
  performance:{ai:18,wheels:54,remote:46,hidden:36},
  balanced:{ai:36,wheels:110,remote:90,hidden:70},
  quality:{}
}
export function normalizeRivalDetail(value){
  return typeof value==='string'&&Object.hasOwn(tiers,value)?value:'balanced'
}

// Use the actual circuit footprint. Half a long straight on a small course
// should never count as being across the map.
function farRange(track){
  let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity
  for(const {x,z} of track.centerline){
    left=Math.min(left,x);right=Math.max(right,x)
    front=Math.min(front,z);back=Math.max(back,z)
  }
  return Math.max(400,(right-left)/2,(back-front)/2)
}

// At fraction t along the sight line, all rays to a sphere of radius r
// pass through a sphere of radius t*r. Only accept a solid block containing
// that entire cross-section. Gaps, fences and uncertain cover stay visible.
function covered(blocks,eye,center,radius){
  const dx=center.x-eye.x,dy=center.y-eye.y,dz=center.z-eye.z
  const lengthSq=dx*dx+dy*dy+dz*dz
  for(const block of blocks){
    const {x,y,z,nx,nz,w,h,d}=block
    // Grounded blocks have no underside.
    if(eye.y<=y-h)continue
    const t=((x-eye.x)*dx+(y-eye.y)*dy+(z-eye.z)*dz)/lengthSq
    if(t<=0||t>=1)continue
    const pad=t*radius+.1
    if(Math.abs(eye.y+t*dy-y)+pad>=h)continue
    const u=eye.x+t*dx-x,v=eye.z+t*dz-z
    if(Math.abs(u*nx+v*nz)+pad<w&&Math.abs(v*nx-u*nz)+pad<d)return true
  }
  return false
}

// One frustum per screen draw, using the final camera (including a held
// look behind). Each rival owns its history, independent of mirror draws.
export class RivalDetail {
  frustum=new Frustum()
  matrix=new Matrix4()
  bounds=new Sphere()

  begin(camera,track,tier){
    if(track.centerline!==this.centerline){
      this.centerline=track.centerline
      this.far=farRange(track)
    }
    this.blocks=track.occluders??[]
    this.tier=tiers[normalizeRivalDetail(tier)]
    camera.updateMatrixWorld()
    this.eye=camera.position
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }

  select(state,position,remote=false){
    const {bounds,eye,tier}=this
    bounds.center.copy(position)
    bounds.center.y+=.8
    const distance=bounds.center.distanceTo(eye)
    // Enclose the entire car, plus an angular lead-in. Retain a wider
    // margin on exit and 12% extra range when moving away from the camera.
    bounds.radius=4+distance*(state.inView?.14:.08)
    const quality=tier===tiers.quality
    const retained=state.level&&state.level!=='hidden'
    const cutoff=(quality?this.far:tier.hidden)*(retained?1.12:1)
    state.inView=this.frustum.intersectsSphere(bounds)&&
      (distance<(quality?cutoff:22)||!covered(this.blocks,eye,bounds.center,state.inView?6:4))
    if(!state.inView&&distance>=cutoff)state.level='hidden'
    else if(quality)state.level='full'
    else{
      const full=state.inView?(remote?tier.remote:tier.ai):10
      const wheels=state.inView?tier.wheels:22
      const spinning=state.level==='near'||state.level==='full'
      if(distance<full*(state.level==='full'?1.12:1))state.level='full'
      else if(!remote&&distance<wheels*(spinning?1.12:1))state.level='near'
      else state.level='far'
    }
    return state.level
  }
}
