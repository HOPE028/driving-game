// Simulation keeps a fixed lens and arm. In Fun, wall clearance and framing
// must use the same extended arm, including between simulation ticks.
export const chaseDistance=5.88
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

export function drivingCamera(camera,angle,car,ride,root){
  const r=camera.aspect
  if(angle==='cockpit'){
    camera.near=.035;camera.fov=Math.min(96,Math.max(62,76/r**.44))
    const [ex,ey,ez]=car.spec.eye??defaultEye
    const x=ex+ey*ride.roll,z=ez-ey*ride.pitch
    const y=ey+ride.jolt+ride.heave-ex*ride.roll+ez*ride.pitch
    mount(camera,root,car,x,y,z,(car.spec.cockpitPitch??-.107)-.71*ride.pitch,ride.glance,-.55*ride.roll)
  }else if(angle==='hood'){
    // Just ahead of the windshield on each rig. The camera moves with
    // the chassis, keeping the nose steady under braking and on kerbs.
    const forward=car.spec.length*.22
    camera.near=.055
    camera.fov=Math.min(89,67+Math.max(0,1.12-r)*25)
    const y=car.spec.height*.84+ride.heave+ride.jolt-forward*ride.pitch
    mount(camera,root,car,0,y,-forward,-.103-ride.pitch,0,-ride.roll)
  }else{
    const high=angle==='high',truck=car.spec.id==='raptor'
    const blend=ride.speedBlend??0,distance=chaseArm(blend)
    camera.near=.115
    camera.fov=Math.min(88,(truck?74:high?62:60)+Math.max(0,1.12-r)*29+7*blend)
    const x=Math.sin(ride.followYaw)*distance-ride.insetX
    const z=Math.cos(ride.followYaw)*distance-ride.insetZ
    const reach=Math.min(1,Math.hypot(x,z)/distance)
    // Keep the high arm under the start lights even against a wall.
    const lift=high?.28:1.2,aim=(high?3.2:6.4)*reach*reach/distance
    const height=(high?4.25:truck?2.93:2.14)+lift*(1-reach)**2
    const pan=.1*ride.turn*(1+aim)*reach
    const road=car.suspension.road
    const rise=(road?.baseY??0)+.58*ride.heave
    const slope=road?.grade?road.grade*(x*road.nz-z*road.nx):0
    camera.position.set(car.x+x,rise+slope+height+ride.jolt,car.z+z)
    camera.lookAt(car.x-x*aim-z*pan,rise+.49-slope*aim*.76,car.z-z*aim+x*pan)
  }
}
