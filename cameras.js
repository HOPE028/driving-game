// Simulation keeps a fixed lens and arm. In Fun, wall clearance and framing
// must use the same extended arm, including between simulation ticks.
export const chaseDistance=5.88
export const lookPitchLimit=.6
export function chaseArm(blend,base=chaseDistance){
  return base+.9*blend
}
const defaultEye=[.354,1.157,.173]

// Attach the camera to the same road orientation as the car. Use the
// sprung height and pitch once, above the sloped (unsprung) root.
function mount(camera,root,car,x,y,z,pitch,yaw,roll){
  if(root){
    camera.position.set(x,y-.003,z).applyQuaternion(root.quaternion).add(root.position)
    camera.rotation.set(pitch,yaw,roll,'YXZ')
    camera.quaternion.premultiply(root.quaternion)
  }else{
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    camera.position.set(car.x+x*c+z*s,y,car.z+z*c-x*s)
    camera.rotation.set(pitch,car.yaw+yaw,roll,'YXZ')
  }
}

// Both the mirrors and the direct rear view follow the same rotating
// chassis as the driver's eye, including the pivot about the centre of mass.
export function mountRear(camera,car,root,offset,height,pitch){
  const ride=car.suspension
  if(root&&(ride.crashPitch||ride.crashRoll)){
    mount(camera,root,car,0,height+ride.heave,offset,pitch,Math.PI,0)
    // The rear mount sits above the roof on low cars. When inverted,
    // keep the near plane above the pavement under the lens.
    const road=ride.road,{x,z}=camera.position
    const slope=road?.grade?road.grade*((x-car.x)*road.nz-(z-car.z)*road.nx):0
    const floor=(road?.baseY??0)+(road?.height??0)+slope
    camera.position.y=Math.max(camera.position.y,floor+camera.near+.08)
    return
  }
  const s=Math.sin(car.yaw),c=Math.cos(car.yaw),road=ride.frame
  const slope=road?.grade?road.grade*(s*road.nz-c*road.nx):0
  const y=(road?.baseY??0)+offset*slope+height+ride.heave
  camera.position.set(car.x+offset*s,y,car.z+offset*c)
  camera.rotation.set(Math.atan(slope)+pitch,car.yaw+Math.PI,0,'YXZ')
}

// Cockpit and hood have no trailing arm. Look straight back from within
// the car's footprint, clear of spoilers and cabin trim on every rig.
export function rearCamera(camera,car,root){
  camera.near=.1
  camera.fov=Math.min(88,Math.max(54,78/camera.aspect**.44))
  mountRear(camera,car,root,car.spec.length*.36,1.48,-.105)
}

export function drivingCamera(camera,angle,car,ride,root,look,track){
  const r=camera.aspect
  const pitch=look?.pitch??0,yaw=look?.yaw??0
  if(angle==='cockpit'){
    camera.near=.035;camera.fov=Math.min(96,Math.max(62,76/r**.44))
    if(car.spec.id==='batmobile')camera.fov=Math.max(camera.fov,76)
    let glance=ride.glance
    if(car.spec.openWheel){
      // The F1 mirror rims reach 52° either side of centre. Allow room
      // for the automatic glance into turns without limiting free look.
      camera.fov=Math.max(camera.fov,2*Math.atan(1.4/Math.max(1,r))*180/Math.PI)
      glance/=3
    }
    const [ex,ey,ez]=car.spec.eye??defaultEye
    const x=ex+ey*ride.roll,z=ez-ey*ride.pitch
    const y=ey+ride.jolt+ride.heave-ex*ride.roll+ez*ride.pitch
    mount(camera,root,car,x,y,z,(car.spec.cockpitPitch??-.107)-.71*ride.pitch+pitch,glance+yaw,-.55*ride.roll)
  }else if(angle==='hood'){
    // Just ahead of the windshield on each rig. The camera moves with
    // the chassis, keeping the nose steady under braking and on kerbs.
    const forward=car.spec.length*.22
    camera.near=.055
    camera.fov=Math.min(89,67+Math.max(0,1.12-r)*25)
    const y=car.spec.height*.84+ride.heave+ride.jolt-forward*ride.pitch
    mount(camera,root,car,0,y,-forward,-.103-ride.pitch+pitch,yaw,-ride.roll)
  }else{
    const high=angle==='high',truck=car.spec.id==='raptor'
    const blend=ride.speedBlend??0,distance=chaseArm(blend)
    camera.near=.115
    camera.fov=Math.min(88,(truck?74:high?62:60)+Math.max(0,1.12-r)*29+7*blend)
    const road=car.suspension.frame
    // Ease the normal chase lag and corner pan back in as the view faces
    // forward. Side and rear views stay aligned with the body of the car.
    const follow=look?Math.max(0,Math.cos(yaw))**2:1
    const heading=ride.followYaw+yaw+(car.yaw-ride.followYaw)*(1-follow)
    // Keep the sprung wall correction near center only. The orbit checks
    // clearance again at its own endpoint, including on the way back.
    const insetWeight=follow**4
    let x=Math.sin(heading)*distance-ride.insetX*insetWeight
    let z=Math.cos(heading)*distance-ride.insetZ*insetWeight
    if(yaw&&!track?.tour){
      const end=track.locate(car.x+x,car.z+z,road?.index,true)
      const inset=Math.sign(end.lateral)*Math.max(0,Math.abs(end.lateral)-end.barrier+.38)
      x-=end.nx*inset
      z-=end.nz*inset
    }
    const reach=Math.min(1,Math.hypot(x,z)/distance)
    // Bring the aim back to the car as the orbit tilts. Stay above the
    // pavement, below the start lights and clear of the car near walls.
    const tilt=Math.abs(pitch)/lookPitchLimit
    const aim=(high?3.2:6.4)*reach*reach/distance*(1-tilt)
    const base=(high?4.25:truck?2.93:2.14)+(high?.28:1.2)*(1-reach)**2
    const limit=pitch<0?4.6:.42+3*(1-reach)**2
    const height=base+(limit-base)*tilt
    const pan=.1*ride.turn*(1+aim)*reach*follow
    // Let the car climb in the frame over a jump, keeping the landing
    // surface in view. Keep the free-look orbit centred on the car.
    const lift=car.suspension.clearance??0
    const rise=(road?.baseY??0)+.58*ride.heave-lift/(2+lift)*(1-tilt)*reach
    const slope=road?.grade?road.grade*(x*road.nz-z*road.nx):0
    camera.position.set(car.x+x,rise+slope+height+ride.jolt,car.z+z)
    track?.clipCamera?.(car,camera.position)
    camera.lookAt(car.x-x*aim-z*pan,rise+.49-slope*aim*.76,car.z-z*aim+x*pan)
  }
}
