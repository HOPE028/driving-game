// In the traffic frame the nose faces -Z. The first hub is steerable.
// These are rigid chassis, so the rear bogie turns with the load.
export function heavy(id,length,width,height,massKg,cgHeight,radius,axles,freight,service,colors){
  const hubs=axles.map(z=>[width*.5-.195,radius,z])
  const front=axles[0],rear=(axles[1]+axles.at(-1))*.5
  const frontLamp=service==='medic'?.84:.91
  return {id,length,width,height,massKg,cgHeight,hubs,freight,service,colors,
    lamps:[[width*.5-.276,frontLamp,length/2-.076],[width*.5-.218,.81,-length/2+.036]],
    wheelRadius:radius,wheelbase:front+rear,trackWidth:2*hubs[0][0],
    yawInertia:massKg*(width*width+length*length)*.084,steeringLock:.59,
    idleRpm:650,redline:3350,gearRatios:[6.3,3.93,2.27,1.47,1,.76],finalDrive:4.3,
    voice:'raptor',streetWeight:0,highwayWeight:freight?33:0}
}

export const heavyVehicles=[
  heavy('fuel-tanker',9.44,2.48,3.52,15600,1.39,.51,[3.29,1.98,3.36],'tanker',null,[0x8a2319,0xe6e2d6,0x254b70,0x995115]),
  heavy('box-truck',8.92,2.47,3.83,9450,1.26,.49,[3.06,1.99,3.27],'box',null,[0x193958,0xd4dbe1,0xa59880,0x36685f]),
  heavy('ambulance',6.84,2.3,2.98,4920,.98,.416,[2.12,1.86],null,'medic',[0xf0f1ec]),
  heavy('fire-engine',8.76,2.49,3.29,13050,1.18,.488,[2.92,2.63],null,'fire',[0xb41719])
]

export function tractor(){
  const spec=heavy('road-tractor',8.44,2.595,3.62,8310,1.12,.547,[3.402,1.991,3.401],
    'tractor',null,[0x7b1e28,0x68232a,0x363e4a,0xaca186])
  spec.lamps=[[.945,1.061,4.106],[1.079,.81,-4.184]]
  return spec
}
