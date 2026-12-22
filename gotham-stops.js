import {landAt,beachAt,reserved} from './gotham-geography.js'
import {drivewayAt,offset,spatial,vacant} from './gotham-network.js'
import {parkPlan} from './gotham-trails.js'
import {hash} from './gotham-design.js'

// The number stays with the avenue in both directions. Leave the
// industrial service lanes and the seaward side of the quay open.
export const routes=[
  'Broadway','East Broadway','South Broadway','Town Hall','Times Square','Diamond Avenue',
  'Gotham Plaza','Tribune Street','Water Street','Foundry Street','King Street','Dixon Docks',
  'Gotham Quay','Port Avenue','Port Adams Way','South Park Avenue','Reservoir Drive',
  'Sprang Avenue','Miller Road','East Park Drive','Garden Avenue','Gotham University',
  'Cathedral Way','Gotham Heights','Amusement Mile','Aparo Quay','Museum Row',
  'Rogers Yacht Basin','Sheldon Drive','Carmine Drive','Arkham Avenue','Canal Avenue',
  'Goodwin Road','Archie Goodwin Terminal','Tricorner Yards','Cargo Avenue'
]
const verge=1.63
const gap=318

// Each boarding point sits on the far side of the intersection. There
// must be a straight curb even where the roadway itself curves. Reserve
// the whole platform plus a few metres either side of the boarding pole.
function available(network,walkAt,objects,road,s,dir){
  if(s<31||s>road.length-31||drivewayAt(road,s,dir,10))return
  if(road.controls?.some(a=>a.zebra&&Math.abs(a.bar+2.39*a.dir-s)<10))return
  if(road.cuts.some(c=>Math.abs(c.s-s)<26))return
  if(Math.abs(s-53*Math.round(s/53))<6)return
  const p=road.sample(s)
  if(p.y>.015)return
  const point=offset(p,dir*(road.width+verge)),{x,z}=point
  if(!landAt(x,z)||beachAt(x,z)||reserved(x,z,6)||walkAt(x,z,4.4))return
  if(!vacant(network,x,z,7,0,4.25,road)||!vacant(network,x,z,1.44,0,3.7))return
  for(const tree of objects.at(x,z)){
    if((x-tree.x)**2+(z-tree.z)**2<5.62**2)return
  }
  for(const u of [-9,9]){
    const q=road.sample(s+u)
    const end=offset(q,dir*(road.width+verge))
    if(q.y>.015||p.nx*q.nx+p.nz*q.nz<.997||!landAt(end.x,end.z))return
    if(Math.abs((end.x-x)*p.nx+(end.z-z)*p.nz)>.18)return
    if(!vacant(network,end.x,end.z,3.35,0,3.6,road))return
  }
  return {x,z,rx:-dir*p.nz,rz:dir*p.nx,s,dir,width:8.4,depth:2.3}
}

export function busStops(city,trees){
  void city.junctions
  const {network}=city
  const {walkAt}=parkPlan(network),objects=spatial(),stops=[]
  for(const tree of trees)if(tree.plant)objects.insert(tree,tree,tree,6)
  for(const road of network.streets){
    const line=routes.indexOf(road.name)+1
    if(!line||road.level||road.oneWay||road.service)continue
    const last=[-Infinity,-Infinity]
    for(const {node,s} of road.cuts){
      if(node.legs<3)continue
      const cross=node.arms.find(a=>a.road!==road&&!a.road.level&&!a.road.service&&a.road.name!==road.name)
      if(!cross)continue
      for(const dir of [1,-1]){
        for(const after of [34,44,55,66,78,91]){
          const at=s+dir*after
          if(at-last[dir>0?0:1]<gap)continue
          const site=available(network,walkAt,objects,road,at,dir)
          if(!site)continue
          site.busStop=true
          site.street=road.name
          site.cross=cross.road.name
          site.route='G'+String(line).padStart(2,'0')
          site.seed=hash(road.id,Math.round(s)*dir)
          site.long=road.width>=10||line===1||line===8
          site.local=!site.long&&(line>=30||line===28||site.seed%7===3)
          last[dir>0?0:1]=at
          stops.push(site)
          objects.insert(site,site,site,6)
          break
        }
      }
    }
  }
  // A storefront bin can be owned by a different streaming tile. Use
  // the whole-county index so the order of arrivals cannot move it.
  function occupied(x,z,pad){
    for(const site of objects.at(x,z)){
      if(!site.busStop)continue
      const dx=x-site.x,dz=z-site.z
      if(Math.abs(dx*site.rx+dz*site.rz)<site.width/2+pad&&
        Math.abs(dx*site.rz-dz*site.rx)<site.depth/2+pad)return true
    }
    return false
  }
  return {stops,occupied}
}
