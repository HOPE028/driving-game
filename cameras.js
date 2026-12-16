// A lower, wider view brings the near asphalt and passing barriers into
// frame. Move the chase camera in slightly so the car keeps its scale.
// Smooth changes in speed independently of the suspension and contact jolts.
export const chaseDistance=flow=>6.33-1.04*flow

export function drivingCamera(camera,angle,car,ride,flow){
  const r=camera.aspect
  if(angle==='cockpit'){
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    camera.near=.035;camera.fov=Math.min(96,Math.max(58,72/r**.44)+12*flow)
    const [ex,ey,ez]=car.spec.eye??[.354,1.157,.173]
    const x=ex+ey*ride.roll,z=ez-ey*ride.pitch
    const y=ey+ride.jolt+ride.heave-ex*ride.roll+ez*ride.pitch
    camera.position.set(car.x+x*c+z*s,y,car.z+z*c-x*s)
    camera.rotation.set(-.107-.71*ride.pitch,car.yaw+ride.glance,-.55*ride.roll,'YXZ')
  }else if(angle==='hood'){
    // Just ahead of the windshield on each rig. The camera moves with
    // the chassis, keeping the nose steady under braking and on kerbs.
    const forward=car.spec.length*.22
    camera.near=.055
    camera.fov=Math.min(89,62+14*flow+Math.max(0,1.12-r)*25)
    camera.position.set(car.x-forward*Math.sin(car.yaw),
      car.spec.height*.84+ride.heave+ride.jolt-forward*ride.pitch,car.z-forward*Math.cos(car.yaw))
    camera.rotation.set(-.103-ride.pitch,car.yaw,-ride.roll,'YXZ')
  }else{
    const high=angle==='high'
    camera.near=.115
    camera.fov=Math.min(88,(high?57+10*flow:55+21*flow)+Math.max(0,1.12-r)*29)
    const distance=chaseDistance(flow)-Math.max(0,ride.pitch)*6
    const x=Math.sin(ride.followYaw)*distance-ride.insetX
    const z=Math.cos(ride.followYaw)*distance-ride.insetZ
    const reach=Math.min(1,Math.hypot(x,z)/distance)
    // Keep the high arm under the start lights even against a wall.
    const lift=high?.28:1.2,aim=(high?3.2:5+4*flow)*reach*reach/distance
    const height=(high?4.25:2.46-.76*flow)+lift*(1-reach)**2
    const rise=car.suspension.heave
    camera.position.set(car.x+x,height+ride.jolt+.18*ride.ripple+.58*rise,car.z+z)
    camera.lookAt(car.x-x*aim,.49+.58*rise,car.z-z*aim)
  }
}
