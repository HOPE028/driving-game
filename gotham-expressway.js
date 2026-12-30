import {roadLine,deckRails,deckSurface} from './city-deck.js'

export const tunnelStart=790,tunnelEnd=1025
export const inEastTunnel=(x,z)=>x>tunnelStart&&x<tunnelEnd&&Math.abs(z)<13

// A continuous two-way highway. Its ends meet Seventh Avenue at the park
// and 52nd at the east side. The long centre span sits level over the bay.
export function roadSample(line,s){
  let i=0,j=line.length-1
  while(j-i>1){
    const m=(i+j)>>1
    if(line[m].s<=s)i=m
    else j=m
  }
  const u=line[i],v=line[j],t=Math.min(1,Math.max(0,(s-u.s)/(v.s-u.s)))
  return {x:u.x+(v.x-u.x)*t,z:u.z+(v.z-u.z)*t,y:u.y+(v.y-u.y)*t,
    nx:u.nx+(v.nx-u.nx)*t,nz:u.nz+(v.nz-u.nz)*t,grade:u.grade+(v.grade-u.grade)*t}
}

export function expressway(a,b){
  const p=(x,z)=>({x,z})
  const north=p(a.x,a.z-8),east=p(b.x+8,b.z)
  const line=roadLine(north,[
    [p(0,-730),p(0,-900),p(0,-1030)],
    [p(0,-1251),p(179,-1430),p(400,-1430)],
    [p(780,-1430),p(1200,-1430),p(1580,-1430)],
    [p(1823,-1430),p(2020,-1233),p(2020,-990)],
    [p(2020,-800),p(2020,-620),p(2020,b.z-430)],
    [p(2020,b.z-192),p(1828,b.z),p(1590,b.z)],
    [p(1330,b.z),p(990,b.z),east]
  ],[[0,0],[.008,0],[.17,27],[.49,27],[.69,11],[.78,17],[.94,0],[1,0]])
  const length=line.at(-1).s,width=10,name='Gotham Expressway'
  const ports=[]
  const deck={name,line,width,length,ports,level:0}
  const decks=[deck]
  let walls
  const barriers=()=>walls??=deckRails(decks,[],(_,q)=>q.s>80&&q.s<length-80)
  const route=Object.assign([a,...line,b],{name,halfWidth:width})
  const ramps=[{a:line[20],b:a},{a:b,b:line.at(-21)}]
  // Cars in the highway lanes share the same FIFO queues and traffic
  // signals as the grid. Use distance along the curve between junctions.
  const sample=s=>roadSample(line,s)
  return Object.assign(deck,{a,b,north,east,route,ramps,sample,
    surface:deckSurface(decks),contact:(car,damage)=>barriers().contact(car,damage),rails:()=>barriers().rails})
}
