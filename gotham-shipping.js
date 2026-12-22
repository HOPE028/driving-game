// Shared by the dock renderer, route picker and phone map. Keep the
// berth survey independent of the WebGL materials.
import {piers} from './gotham-geography.js'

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
