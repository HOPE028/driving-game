// Samantha Smith's export batches all four wheels together, with a split
// through the right rear. Both axles use the same wheel and tire design.
import * as T from 'three'
import {sections} from './raptor-mesh.js'

export function raptorWheels(model,spec,parts){
  // Reuse the intact front left assembly. Its pivot is the center of the
  // tread, not the bounding box of the protruding spokes.
  const rim=sections(parts.wheel_lf,(face,{min,max})=>{
    if(min.x<0||min.z<0)return
    if(Math.max(Math.abs(min.y+21.382),Math.abs(max.y+21.382),
      Math.abs(min.z-192.724),Math.abs(max.z-192.724))>30)return 'Tire'
    if(face===27833||face>=28569&&face<28973||min.x>111)return 'Machined'
    return 'Rim'
  })
  const radius=.436
  for(const g of rim.values()){
    g.translate(-96.78,21.382,-192.724).scale(.00975,radius/49.153,radius/49.153)
  }
  // Each corner in hub_lr has a stationary caliper followed by the
  // spinning rotor. The rear brakes are smaller and mounted at an angle.
  const rotorStart={RL:730,FL:3034,FR:5340,RR:6550}
  const brakes=sections(parts.hub_lr,(face,b)=>{
    const corner=(b.min.z>0?'F':'R')+(b.min.x>0?'L':'R')
    return corner+(face<rotorStart[corner]?'Caliper':'Disc')
  })
  const materials={}
  for(const [name,color,roughness,metalness] of [
    ['Tire',0x222329,.85,.02],['Rim',0x383c43,.36,.68],['Machined',0xb4b9c3,.29,.8],
    ['Disc',0x6b6b70,.48,.62],['Caliper',0x3a3c40,.42,.35]
  ])materials[name]=new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})

  for(const side of ['L','R']){
    const left=side==='L'
    const assembly=[...rim].map(([role,g])=>[role,left?g:g.clone().rotateY(Math.PI)])
    for(const axle of ['F','R']){
      const hub=new T.Group(),wheel=new T.Group(),corner=axle+side
      hub.name='Hub'+corner
      wheel.name='Wheel'+corner
      hub.position.set((left?1:-1)*spec.trackWidth/2,radius,(axle==='F'?1:-1)*spec.wheelbase/2)
      model.add(hub)
      hub.add(wheel)
      const hardware=['Disc','Caliper'].map(role=>{
        const g=brakes.get(corner+role)
        if(axle==='F')g.translate(left?-93.3:93.46,20.62,-192.34)
        else g.translate(left?-93.1:93.25,19.73,146.3)
        return [role,g.scale(.00996,.00996,.00996)]
      })
      for(const [role,g] of [...assembly,...hardware]){
        const mesh=new T.Mesh(g,materials[role])
        mesh.name=wheel.name+'_'+role
        if(role==='Caliper')hub.add(mesh)
        else wheel.add(mesh)
      }
    }
  }
}
