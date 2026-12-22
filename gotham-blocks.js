import {landAt,parkAt,reserved,beachAt} from './gotham-geography.js'
import {yardHalfWidth} from './gotham-terminal.js'
import {hash,neighborhood} from './gotham-design.js'

// Pairs of cross streets with a through avenue at both ends. These have
// no motorway ports. A player can drive either way but directions and
// civilian traffic follow the arrows.
const pairs=new Map([
  ['Aparo',2],['Gardens West',4],['Bristol',7],['Cathedral',2],['Rogers',2],
  ['Robbinsville',3],['Upper West',2],['East Park',4],['East Village',7],
  ['West Park',3],['Union',12],['Park South',4],['Diamond',2],['Fashion',7],
  ['South Street',4],['Otisburg',2],['Bowery',7],['Financial',3],['Lincoln',2],
  ['Exchange',2],['Waterloo',2],['Seaport',2],['Gotham West',4]
])

export function streetProfile(road){
  const {name,kind,line}=road,p=line[Math.floor(line.length/2)]
  road.zone=neighborhood(p.x,p.z,name)
  const match=name.match(/^(.+) (\d+) St$/)
  const start=match&&pairs.get(match[1])
  if(start&&(+match[2]===start||+match[2]===start+1)){
    road.oneWay=+match[2]===start?1:-1
    return 3.48
  }
  if(name==='Tricorner Yards')return yardHalfWidth
  if(kind==='bridge')return 9.4
  if(road.quay)return 5.7
  if(road.freight&&kind==='street')return road.gate?6.65:4.75
  if(name==='Town Hall'||name==='Civic Avenue')return 12.4
  if(name==='Times Square'||name==='Diamond Avenue')return 10.6
  if(kind==='avenue')return /^(Foundry|Tribune|Water) Street$/.test(name)?9.22:8.55
  if(name==='Old Slip'||road.zone==='heights'&&match)return 4.14
  if(road.zone==='industrial'||road.zone==='harbor')return 6.25
  if(road.zone==='night'||road.zone==='village')return 4.48
  if(road.zone==='garden'||road.zone==='coast')return 5.04
  return 5.7
}

const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})
const lengths=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const names=['Mews','Court','Service Rd','Lane','Passage','Alley']

// Start and finish at real survey lines. A through cut crosses a long
// block in the short direction. Cul-de-sacs terminate in delivery yards.
// Keep shortcuts outside the normal itinerary and the traffic pool.
export function backStreets(blocks,segments,add){
  const paths=[]
  for(const {name,i,j,points} of blocks){
    const [a,b,c,d]=points,seed=hash(Math.round(a.x),Math.round(a.z))
    const zone=neighborhood(a.x,a.z,name)
    const busy=zone==='night'||zone==='central'||zone==='industrial'
    if(seed%10>=(busy?7:4))continue
    const split=(seed>>>8)%24*.01+.385
    const vertical=lengths(a,b)>lengths(a,d)
    const p=mix(a,vertical?b:d,split),q=mix(vertical?d:b,c,split)
    const length=lengths(p,q)
    if(length<73||length>340)continue
    const yard=(seed>>>13)%5<2
    const end=yard?mix(p,q,.52):q
    const bend=mix(p,end,.52)
    const jog=((seed>>>17)%23-11)*(yard?.44:1)
    bend.x+=(p.z-q.z)/length*jog
    bend.z+=(q.x-p.x)/length*jog
    const width=yard?2.97:2.39+(seed%4)*.21
    const line=[p,bend,end]
    let ok=true
    for(const [k,point] of line.entries()){
      if(!k)continue
      const before=line[k-1],n=Math.ceil(lengths(point,before)/7)
      for(let u=0;u<=n;u++){
        const v=mix(before,point,u/n)
        if(!landAt(v.x,v.z)||parkAt(v.x,v.z)||beachAt(v.x,v.z)||reserved(v.x,v.z,width+6)){
          ok=false;break
        }
        let connected=false
        for(const {a,dx,dz,road,ds} of segments.at(v.x,v.z)){
          const x=v.x-a.x,z=v.z-a.z,t=Math.max(0,Math.min(1,(x*dx+z*dz)/(ds*ds)))
          const d=(x-dx*t)**2+(z-dz*t)**2
          if(d>(road.width+width+3)**2)continue
          if(road.level||road.service){ok=false;break}
          if(d<.01)connected=true
          if(lengths(v,p)>23&&(yard||lengths(v,end)>23)){ok=false;break}
        }
        if(!ok||(!connected&&((k===1&&!u)||(k===2&&u===n&&!yard)))){ok=false;break}
      }
      if(!ok)break
    }
    if(!ok)continue
    const title=name+' '+(i+1)+'-'+(j+1)+' '+(yard?'Yard':names[(seed>>>10)%names.length])
    const road={name:title,kind:'street',level:0,service:true,zone,yard,width,line}
    add(road)
    paths.push(road)
  }
  return paths
}
