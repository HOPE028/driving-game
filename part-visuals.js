import {changed} from './buffer-updates.js'
import {damageStage} from './crash-damage.js'

// Measured on the imported rigs, in metres before the model's half turn.
// Each housing shares one or more material batches with the rest of the
// car. Keep a face only if all three corners fall inside the housing.
// [minimum |X|, bottom, top, back, front, ...Body_ batches]
const housings={
  r35:       [[.803,.866,1.10,.20,.42,'Paint','Exterior']],
  laferrari: [[.677,.760,1.00,.584,.773,'Paint']],
  countach:  [[.89,.72,.96,.70,.90,'0','2','Silver']],
  aventador: [[.885,.65,.89,.65,.89,'1']],
  gt3rs:     [[.79,.80,1.01,.21,.49,'Paint','13']],
  s13:       [[.685,.834,1.00,.215,.54,'Paint'],[.77,.87,.99,.22,.32,'body_plastic']],
  sti:       [[.765,.90,1.05,.51,.69,'Paint']],
  raptor:    [[1.01,1.21,1.51,.71,.93,'Trim','Graphite']],
  batmobile: [[.72,.77,1,.22,.6,'Pods']],
  f1:        [[.505,.692,.75,.20,.335,'Paint']]
}

// Front and rear rim lips measured on the supplied wheels, in metres.
// The Porsche batches spokes and tires together, so protect the entire
// inner radius even when the mesh contains more than just rubber.
const rimRadius={r35:[.289,.289],laferrari:[.276,.291],countach:[.29,.318],
  aventador:[.291,.34],gt3rs:[.282,.299],s13:[.205,.206],sti:[.237,.237],
  raptor:[.257,.257],batmobile:[.247,.268],f1:[.245,.245]}

function tireShape(spec,wheel,i,stage,resources){
  const lip=rimRadius[spec.id][i<2?0:1]
  let width=0
  // Lazily copy only the affected corner. Never edit the geometry shared
  // with another car, and put that exact original back on repair.
  wheel.rubber??=wheel.rim.children
    .filter(m=>/_(tire|rubber|sidewall|backing)$/i.test(m.name)||spec.id==='gt3rs')
    .map(mesh=>{
      const source=mesh.geometry,damaged=source.clone()
      resources.add(damaged)
      return {mesh,source,damaged}
    })
  for(const {mesh,source,damaged} of wheel.rubber){
    mesh.geometry=stage?damaged:source
    if(!stage)continue
    const p=damaged.attributes.position,rest=source.attributes.position
    // Axle-local folds rotate with the tread. As the sidewall lets go,
    // the rubber spreads outward, then shreds down to the metal lip.
    for(let j=0;j<p.count;j++){
      const x=rest.getX(j),y=rest.getY(j),z=rest.getZ(j)
      const radius=Math.hypot(y,z)
      if(radius<=lip)continue
      width=Math.max(width,Math.abs(x))
      const a=Math.atan2(y,z)+i
      const fold=Math.sin(3*a)*Math.cos(8*a)
      const loss=stage===1?.13+.075*fold:stage===2?.49+.22*fold:.9+.095*fold
      const scale=1-loss*(radius-lip)/radius
      const bulge=Math.min(1,(radius-lip)/.025)*(stage===1?.08:stage===2?.23:.13+.18*fold)
      p.setXYZ(j,x*(1+bulge),y*scale,z*scale)
    }
    changed(p,0,p.count)
  }
  // Broad, low-profile tires ride on their outside edge under camber.
  const wall=wheel.rest-lip
  wheel.tilt=[0,.05,.14,.235][stage]
  const travel=wall*[0,.19,.48,.81][stage]
  const drop=travel-Math.min(.65*travel,.65*wheel.tilt*Math.max(0,width-wall))
  wheel.hub.position.y+=wheel.drop-drop
  wheel.drop=drop
  wheel.stage=stage
  // Tilt around the steering frame after spin, preserving the stationary
  // brakes and F1 deflectors as well as the Porsche's factory camber.
  wheel.rim.rotation.order=stage?'ZXY':wheel.order
  if(!stage)wheel.rim.rotation.z=wheel.camber
}

function mirrorFaces(mesh,box){
  const {index,attributes:{position:p}}=mesh.geometry
  const sides=[[],[]]
  function inside(i){
    const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
    return x>=box[0]&&y>=box[1]&&y<=box[2]&&z>=box[3]&&z<=box[4]
  }
  for(let j=0;j<index.count;j+=3){
    const a=index.array[j]
    // Side glass is already a separate mesh. The central rear-view
    // mirror is part of the interior and never enters this list.
    if(box&&!(inside(a)&&inside(index.array[j+1])&&inside(index.array[j+2])))continue
    sides[p.getX(a)>0?0:1].push(j,a)
  }
  return {mesh,sides}
}

export function partVisuals(spec,chassis,wheels,shared,resources){
  // Select once in the pristine pose. The same triangles stay attached
  // to the same mirror even if a dent has since moved their vertices.
  const batches=[]
  for(const mesh of chassis.children){
    if(!mesh.isMesh||!mesh.name.startsWith('Body_'))continue
    const role=mesh.name.slice(5)
    const box=housings[spec.id]?.find(rule=>rule.includes(role,5))
    if(box||role==='Mirror'||role==='Mirrors')batches.push(mirrorFaces(mesh,box))
  }
  const missing=[false,false]
  return parts=>{
    for(let side=0;side<2;side++){
      const broken=parts?.mirrors[side]>=1
      if(broken===missing[side])continue
      missing[side]=broken
      for(const {mesh,sides} of batches){
        const faces=sides[side]
        if(!faces.length)continue
        // The glass can be shared with an opponent. Copy it on the first
        // break only. Deformable panels are already private to this rig.
        if(shared?.geometries.has(mesh.geometry)){
          mesh.geometry=mesh.geometry.clone()
          resources.add(mesh.geometry)
        }
        // Collapse each triangle onto its second vertex. Keeping its
        // original first index is enough for a byte-exact repair.
        const {index}=mesh.geometry
        for(let j=0;j<faces.length;j+=2){
          const i=faces[j]
          index.array[i]=broken?index.array[i+1]:faces[j+1]
        }
        changed(index,faces[0],faces.at(-2)-faces[0]+1)
      }
    }
    // FR, FL, RR, RL. Rebuild only on a stage change, never while rolling.
    for(let i=0;i<4;i++){
      const stage=parts?damageStage(parts.tires[i]):0
      if(stage!==wheels[i].stage)tireShape(spec,wheels[i],i,stage,resources)
    }
  }
}
