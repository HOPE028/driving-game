import {insideCourt} from './gotham-courts.js'

// Bays are surveyed independently. Keep the cross-aisles and the double
// rows in phase across the 32 m street tiles, including clipped corners.
export const stallWidth=2.76
const sides=[-1,1]
const bay=(i,center)=>center+i*stallWidth
function scan(site,u,a,b){
  let start,count=0
  for(let i=-4;i<=4;i++){
    const x=bay(i,u),r=stallWidth/2+.08
    if(!site.block&&(!insideCourt(site,x-r,-a)||!insideCourt(site,x+r,-a)||
        !insideCourt(site,x-r,-b)||!insideCourt(site,x+r,-b)))continue
    // The surveyed polygon is convex, so every fit is contiguous.
    start??=x
    count++
  }
  return {start,count}
}

function aligned(site){
  const u=Math.round(site.x/32)*32-site.x,v=site.z-Math.round(site.z/32)*32
  const rows=[]
  for(const side of sides){
    const back=v+side*10.77
    const {start,count}=scan(site,u,v-side*1.12,back+side*.14)
    if(count<3)continue
    const row={start,count,side,back,v:v+8.03*side}
    // Fit a planted median at the backs of the cars when it will leave
    // room for a full pedestrian path along the rear property line.
    const edge=scan(site,u,v+side*10.91,v+side*14.42)
    if(edge.count>=4){
      row.bed={x:bay((edge.count-1)/2,edge.start),v:v+12.69*side,w:edge.count*stallWidth-.28,d:3.32}
    }
    rows.push(row)
  }
  return {rx:1,rz:0,rows,aisle:v,grid:true}
}

export function parkingPlan(site){
  const {width,depth,rx,rz}=site
  const count=Math.floor((width-.6)/stallWidth),both=depth>=18.3
  let plan=aligned(site)
  const {rows}=plan
  // Narrow or oblique plots use the inscribed street-aligned rectangle.
  // Always leave at least 5.6 m for manoeuvring in front of a single row.
  if(!rows.length||both&&rows.length<2||
      rows.reduce((n,row)=>n+row.count,0)<(both?2*count-3:count-1)){
    const back=depth/2-.44
    plan={rx,rz,grid:false,aisle:both?0:-2.96,rows:(both?sides:[1]).map(side=>({
      side,back:side*back,v:side*(back-2.74),start:-(count-1)*stallWidth/2,count
    }))}
  }
  for(const row of plan.rows){
    if(!row.bed){
      // An end cap protects the meter and light without obstructing a
      // through lane. Opposite rows share neither the post nor its stump.
      const left=row.side>0
      row.count--
      row.bed={x:bay(left?0:row.count,row.start),v:row.v,w:2.41,d:5.16}
      if(left)row.start+=stallWidth
    }else if(row.count>=6&&row===plan.rows.at(-1)){
      // Keep posts off the vehicle envelope and clear of the tree and
      // pay machine. Choose the outermost stall backed by the median.
      for(let i=0;i<row.count;i++){
        const x=bay(i,row.start)-row.bed.x
        if(Math.abs(x)>row.bed.w/2-.84||Math.abs(x)<3.4)continue
        if(row.bed.w>15&&Math.abs(Math.abs(x)-row.bed.w*.27)<1.47)continue
        const access=site.seed%3===0
        row.reserved={i,access,hatch:access?i+(i===row.count-1?-1:1):-1}
        break
      }
    }
  }
  return plan
}

export function parkingTrees(site,plant){
  if(site.deck)return
  const {seed,parking}=site
  for(const {bed:{x,v,w},side} of parking.rows){
    const broad=w>3,count=broad&&w>15?2:1
    const species=side>0?1+seed%3:1+(seed+1)%3
    for(let i=0;i<count;i++){
      const u=x+(i-(count-1)*.5)*w*.54
      plant(u,v+.51*side,.176,5.22+((seed>>>(9+i*4))%29)*.1,species,.35,seed+side+4*i)
    }
    for(let i=0;i<4;i++){
      const a=i-1.5
      const u=x+(broad?w*a*.21:i%2?.46:-.46)
      const z=v+(broad?i%2?.46:-.51:.75+Math.floor(i/2)*.94)*side
      plant(u,z,.17,.87+((seed>>>(3*i))%16)*.034,4,.79,seed+side+52+3*i)
    }
  }
}
