// Shared by the dock renderer, route picker and phone map. Keep the
// berth survey independent of the WebGL materials.
import {piers,beaches} from './gotham-geography.js'

export const beam=17.84,pitch=12.5
const names=new Map([
  [31,'Eastgate'],[37,'Northwind'],[40,'Adams Star'],[49,'Bristol Bay'],
  [55,'Resolve'],[76,'Mariner'],[82,'Meridian']
])

export const cranePier=(pier,i)=>pier.width>=23&&pier.length>96&&i%3===1

// Shallow-draft feeders lie on the crane side, bows towards the channel.
// Reserve room for the aft house, a full number of 40 ft bays, the
// tapered bow and the mooring dolphins beyond both ends.
export function feeder(pier,i){
  if(!cranePier(pier,i))return
  const {x,z,nx,nz,width}=pier
  const bays=Math.floor((pier.length-51)/pitch)
  const length=36+pitch*bays
  const start=(pier.length-length)*.5
  const side=width*.5+beam*.5+1.19
  return {x:x+nx*start+nz*side,z:z+nz*start-nx*side,nx,nz,length,beam,bays,start,
    name:names.get(i)??'Gotham '+(i+1),paint:[0x264663,0x953c29,0x22635d,0x3e4b66][i%4],seed:i}
}

export const berths=[]
for(const [i,pier] of piers.entries()){
  const ship=feeder(pier,i)
  if(ship)berths.push({pier,ship,number:i+1})
}

// Constant-speed harbour circuits. The straights and turning circles
// sit clear of the quays, bridge supports and the marked swimming area.
function route(cargo,x,z,angle,straight,phase){
  const radius=cargo?123:43
  const length=4*straight+2*Math.PI*radius
  return {cargo,x,z,dx:Math.cos(angle),dz:Math.sin(angle),straight,radius,length,phase,
    speed:cargo?5.18:8.84}
}

export const shippingLanes=[
  route(false,-2947,-1509,2.534,163,.1),
  route(true,-4603,-4596,2.677,232,.34),
  route(false,-478,604,1.896,106,.4),
  route(false,1634,7242,0,249,.12),
  route(false,-3772,251,2.391,249,.19),
  route(true,-4340,2106,.741,335,.59),
  route(true,-75,6714,-.708,232,.78),
  route(true,3998,1031,.785,335,.3),
  route(false,3432,-5244,2.301,106,.57),
  route(false,-3772,-6261,1.571,249,.65)
]
for(const [i,b] of beaches.entries()){
  const angle=Math.atan2(b.dz,b.dx)
  const lane=(cargo,offshore,along,straight,phase)=>route(cargo,
    b.a.x+b.dx*(along+b.length/2)+b.nx*offshore,
    b.a.z+b.dz*(along+b.length/2)+b.nz*offshore,angle,straight,phase)
  shippingLanes.push(lane(false,i===3?125:105,0,i===2||i===5?134:210,i===5?.28:.137*i))
  shippingLanes.push(lane(true,328,[0,0,100,0,-100,-200][i],290,.65-.1*i))
}

export function sailingPose(lane,time,out={}){
  const {x,z,dx,dz,length,straight,radius,phase,speed}=lane
  const s=(time*speed+length*phase)%length
  const side=s<length/2?1:-1
  const turn=s%(length/2)-straight*2
  const angle=Math.max(turn,0)/radius
  const u=side*(straight+Math.min(0,turn)+radius*Math.sin(angle))
  const v=-side*radius*Math.cos(angle)
  out.x=x+dx*u-dz*v
  out.z=z+dz*u+dx*v
  out.dx=side*(dx*Math.cos(angle)-dz*Math.sin(angle))
  out.dz=side*(dz*Math.cos(angle)+dx*Math.sin(angle))
  out.bank=side*Math.min(1,Math.max(0,turn*.09),Math.max(0,(Math.PI*radius-turn)*.09))
  return out
}
