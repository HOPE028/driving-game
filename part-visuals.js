import {changed} from './buffer-updates.js'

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
  f1:        [[.505,.692,.75,.20,.335,'Paint']]
}

// Allow the tread to settle against the road up to the rig's rim lip.
// The metal wheel stays round and still spins around its original axle.
const flatTravel={r35:.052,laferrari:.045,countach:.045,aventador:.022,gt3rs:.05,
  s13:.07,sti:.064,raptor:.1,f1:.078}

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
    // FR, FL, RR, RL. Also update a paused pose when a repair happens
    // between frames, without disturbing the current suspension travel.
    for(let i=0;i<4;i++){
      const wheel=wheels[i],drop=parts?(flatTravel[spec.id]??.05)*parts.tires[i]**2:0
      wheel.hub.position.y+=wheel.drop-drop
      wheel.drop=drop
    }
  }
}
