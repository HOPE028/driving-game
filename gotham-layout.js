// Midtown, 59th to 45th. Rotate the supplied survey to grid north (-Z)
// and rescale the projected map units to metres. See model/pack-gotham.mjs.
import {expressway,inEastTunnel,tunnelStart,tunnelEnd} from './gotham-expressway.js'
import {riverfront} from './gotham-river.js'
import {harbour} from './gotham-bay.js'
import {contactOverlap} from './vehicle-contact.js'

export const east=x=>Math.round((x+177)*.77*10)/10
export const south=z=>Math.round((z-3808)*.77*10)/10
const avenues=[-896,-540,-177,184,595,800].map(east)
const streets=[3058,3162,3276,3390,3494,3599,3705,3809,3914,4018,4124,4230,4337,4440,4545].map(south)
const halfWidth=8, boulevard=10
const rows=streets.map((z,j)=>avenues.map((x,i)=>({
  id:j*avenues.length+i,i,j,x,z,links:0,
  name:['Ninth','Eighth','Seventh','Sixth','Fifth','River Drive'][i],
  cross:j===0?'Park South':(59-j)+(['rd','nd','st'][j-6]||'th')+' St'
})))
const nodes=rows.flat(),roads=[],blocks=[]
const bounds={
  minX:avenues[0]-halfWidth,maxX:avenues.at(-1)+halfWidth,
  minZ:streets[0]-halfWidth,maxZ:streets.at(-1)+halfWidth
}
const spawn={x:2,z:367,yaw:0}
const broadway=[-540,-464,-416,-365,-334,-314,-304,-289,-281,-273,-266,-251,-236,-208,-177]
  .map((x,j)=>({x:east(x),z:streets[j]}))

// The two ends of Broadway merge at existing avenue intersections.
broadway[0]=rows[0][1]
broadway[broadway.length-1]=rows.at(-1)[2]

// Split only the navigation graph at the diagonal crossings. This gives
// drivers the option to turn onto Broadway without duplicating road art.
function guideRoads(link){
  for(const {a,b,diagonal} of roads){
    if(diagonal)link('Broadway',a,b)
    else if(a.i===b.i){
      const name=a.east||a.i===5?a.name:a.name+' Avenue'
      let last=a
      for(const at of river.gates)if(at.x===a.x&&at.z>a.z&&at.z<b.z){
        link(name,last,at)
        last=at
      }
      link(name,last,b)
    }
    else if(a.i===1&&a.j>0&&a.j<rows.length-1){
      link(a.cross,a,broadway[a.j])
      link(a.cross,broadway[a.j],b)
    }else link(a.cross,a,b)
  }
}

// Clip against the inward half-plane of one directed edge. Both the
// offline footprint packer and the two sides of Broadway use this offset.
export function clip(points,{x,z,dx,dz},inset){
  const result=[]
  for(let k=0;k<points.length;k++){
    const [a,b]=points[k],[c,d]=points[(k+1)%points.length]
    const u=(b-z)*dx-(a-x)*dz-inset,v=(d-z)*dx-(c-x)*dz-inset
    if(u>=0)result.push([a,b])
    if((u<0)!==(v<0))result.push([a+(c-a)*u/(u-v),b+(d-b)*u/(u-v)])
  }
  return result
}
function edge([x,z],[u,v]){
  const len=Math.hypot(u-x,v-z)
  return {x,z,dx:(u-x)/len,dz:(v-z)/len,len}
}
function lot(i,j,side){
  const width=i=>i===2||i===3?boulevard:halfWidth
  const l=avenues[i]+width(i),r=avenues[i+1]-width(i+1)
  const a=streets[j]+halfWidth,b=streets[j+1]-halfWidth
  let corners=[[l,a],[r,a],[r,b],[l,b]]
  if(side){
    const {x,z}=broadway[j],{x:u,z:v}=broadway[j+1]
    const k=(a-z)/(v-z),m=(b-z)/(v-z)
    const p=[x+k*(u-x),a],q=[x+m*(u-x),b]
    corners=clip(corners,side<0?edge(p,q):edge(q,p),halfWidth)
  }
  if(corners.length<3)return
  const curb=[]
  for(let n=0;n<corners.length;n++){
    const [x,z]=corners[n]
    for(const next of [n+corners.length-1,n+1]){
      const [u,v]=corners[next%corners.length]
      const t=Math.min(.32,3.6/Math.hypot(u-x,v-z))
      curb.push([x+(u-x)*t,z+(v-z)*t])
    }
  }
  const edges=curb.map((p,n)=>edge(p,curb[(n+1)%curb.length]))
  blocks.push({i,j,l,r,a,b,side,curb,edges})
}
function connect(a,b,half){
  roads.push({a,b,half})
  a.links++
  b.links++
}
for(const node of nodes){
  const {i,j}=node
  if(i)connect(rows[j][i-1],node,halfWidth)
  if(j)connect(rows[j-1][i],node,i===2||i===3?boulevard:halfWidth)
  if(!rows[j+1]?.[i+1])continue
  if(i===1){lot(i,j,-1);lot(i,j,1)}
  else lot(i,j,0)
}
const highway=expressway(rows[0][2],rows[7][5])
const {north,east:exit,width}=highway
highway.a.links++
highway.b.links++
const river=riverfront(rows,nodes,roads)
const bay=harbour(rows,highway,river)
river.gates.sort((a,b)=>a.z-b.z)
const rampFeet=bay.ramps.filter(d=>d.access).map(d=>d.access.end)
for(const {node} of bay.entrances)node.links++
for(const node of nodes)node.signalised=node.links>2
// Broadway is an open through route for the player. AI traffic remains
// on the signal-controlled avenues and cross streets.
for(let j=1;j<broadway.length;j++){
  roads.push({a:broadway[j-1],b:broadway[j],half:halfWidth,diagonal:true})
}

// Narrow the suspension's 120 Hz queries to curb segments in reach. The
// normal points from road into lot. Distance is negative on the sidewalk.
const key=(x,z)=>Math.floor(x/48)+128*Math.floor(z/48)
const nearby=new Map()
for(const block of blocks){
  for(let x=Math.floor((block.l-18)/48);x<=Math.floor((block.r+18)/48);x++)
    for(let z=Math.floor((block.a-18)/48);z<=Math.floor((block.b+18)/48);z++){
      const id=x+128*z
      if(!nearby.has(id))nearby.set(id,[])
      nearby.get(id).push(block)
    }
}
function paving(d,nx,nz){
  const barrier=Math.max(halfWidth,d)
  const edge=Math.max(0,Math.min(1,(.12-d)/.32))
  return {s:0,index:0,nx,nz,halfWidth,barrier,lateral:barrier-d,baseY:0,grade:0,
    surface:edge>0&&edge<1?'kerb':d<0?'paving':'asphalt',grip:edge?.83:1,height:edge*.15,
    kerb:edge>0&&edge<1?.15:0}
}
function locate(x,z,level){
  const {minX,maxX,minZ,maxZ}=bounds
  let d=Math.min(x-minX,maxX-x,z-minZ,maxZ-z)
  const cross=Math.abs(z-river.centre)<37
  if(d<=0||cross){
    const deck=bay.surface(x,z,level)
    const shore=x>=maxX&&river.surface(x,z)
    const adams=x>=1441&&x<=1459&&z>river.north.b&&z<river.south.a
    // A driver at street level can only mount a ramp at its low end.
    // Going over a curb under the bridge must never lift the car onto it.
    const below=(level??0)===0&&(adams||level===0&&cross&&x>minX-8&&x<1592&&
      deck?.index===4&&deck.baseY>.35)
    if(deck&&!below&&(!(shore||cross)&&d< -6||Math.abs(deck.lateral)<=deck.halfWidth+.29)){
      deck.covered=inEastTunnel(x,z)
      return deck
    }
    // Cut the last few centimetres of curb out of each ramp mouth.
    if(cross)for(const end of rampFeet){
      if(Math.abs(end.x-x)<1&&Math.abs(end.z-z)<river.mouth)return paving(river.mouth-Math.abs(end.z-z),0,z<end.z?-1:1)
    }
    if(shore){
      const street=paving(shore.d,shore.nx,shore.nz)
      if(shore.water){street.water=true;street.tide=shore.tide}
      return street
    }
  }
  if(d<halfWidth){
    if(d===z-minZ)d=Math.max(d,width-Math.abs(x-north.x))
    if(d===maxX-x)d=Math.max(d,width-Math.abs(z-exit.z))
    for(const {mouth,dx,dz} of bay.entrances){
      if((mouth.x-x)*dx+(mouth.z-z)*dz>halfWidth)continue
      const across=dx?z-mouth.z:x-mouth.x
      d=Math.max(d,halfWidth-Math.abs(across))
    }
  }
  let nx=d===x-minX?-1:d===maxX-x?1:0,nz=nx?0:d===z-minZ?-1:1
  for(const block of nearby.get(key(x,z))??[]){
    let gap=-Infinity,normal
    for(const edge of block.edges){
      const dist=(x-edge.x)*edge.dz-(z-edge.z)*edge.dx
      if(dist>gap){gap=dist;normal=edge}
      if(gap>=d)break
    }
    if(gap>=d)continue
    d=gap;nx=-normal.dz;nz=normal.dx
    if(d<0)break
  }
  return paving(d,nx,nz)
}

// Leave all highway mouths open all the way through the outer sidewalk.
const perimeter=[]
function rail(x,z,u,v){
  perimeter.push({x:(x+u)/2,z:(z+v)/2,yaw:0,
    spec:{width:Math.abs(u-x)||.5,length:Math.abs(v-z)||.5}})
}
const l=bounds.minX-6,r=river.west,a=bounds.minZ-6,b=bounds.maxZ+6
const {mouth:kane}=bay.entrances[2]
rail(l,a,l,b)
rail(l,b,kane.x-halfWidth,b)
rail(kane.x+halfWidth,b,r,b)
rail(l,a,north.x-width,a)
rail(north.x+width,a,r,a)
function wallContact(car,damage){
  const {x,z}=car
  const y=car.groundY??car.bottomY??car.y??0
  if(x>bounds.minX&&x<bounds.maxX&&z>bounds.minZ&&z<bounds.maxZ){
    if(Math.abs(z-river.centre)<35)return bay.contact(car,damage)
    return null
  }
  if(y<4)for(const wall of perimeter){
    if(Math.abs(x-wall.x)>wall.spec.width/2+5||Math.abs(z-wall.z)>wall.spec.length/2+5)continue
    const hit=contactOverlap(car,wall)
    if(hit)return hit
  }
  if(y<4&&x>river.west-5)for(const wall of river.walls){
    if(Math.abs(x-wall.x)>wall.spec.width/2+5||Math.abs(z-wall.z)>wall.spec.length/2+5)continue
    const hit=contactOverlap(car,wall)
    if(hit)return hit
  }
  return highway.contact(car,damage)??bay.contact(car,damage)
}
function district(x,z,level=0){
  if(level===0&&Math.abs(x-1450)<9&&Math.abs(z)<80)return 'Adams Avenue'
  if(level===4||Math.abs(z-river.centre)<32){
    const road=locate(x,z,level)
    if(road.index===4)return road.name
  }
  if(z<bounds.minZ||x>bounds.maxX||x<bounds.minX||z>bounds.maxZ){
    const deck=bay.surface(x,z,level)
    if(!deck||Math.abs(deck.lateral)>deck.halfWidth){
      const shore=river.surface(x,z)
      if(shore?.bridge)return 'Gotham River'
      if(shore&&!shore.water)return x<river.east?'River Drive':x<1093?'Quay Street':z<0?'East End':'Port Adams'
    }
    if(deck&&deck.name!==highway.name)return deck.name
    if(z< -1230&&x>420&&x<1580)return 'Narrows Bridge'
    if(inEastTunnel(x,z))return 'East Tunnel'
    return highway.name
  }
  if(x>738)return 'River Drive'
  if(z< -465)return 'Park South'
  if(x>165&&x<520&&Math.abs(z)<185)return 'Civic Center'
  if(x> -150&&x<135&&z>145)return 'Times Square'
  if(x> -300&&x< -30)return 'Broadway'
  return 'Gotham City'
}
const start={...spawn,s:0,nx:1,nz:0,halfWidth,left:halfWidth,right:halfWidth}
export const gotham={
  id:'gotham',surface:'asphalt',night:true,spawn,nodes,roads,blocks,bounds,halfWidth,broadway,highway,bay,river,perimeter,district,guideRoads,rightHand:true,
  routes:[highway.route,...bay.routes],ramps:[...highway.ramps,...bay.approaches],
  tunnelShade({x,z}){return inEastTunnel(x,z)?Math.min(1,(x-tunnelStart)/10,(tunnelEnd-x)/10):0},
  trafficLevel(car){
    if(car.groundY>4){
      if(Math.abs(car.x-1450)<48&&Math.abs(car.z)<16)return 5
      if(car.z<river.centre+60&&car.x>bounds.minX-80&&car.z> -930)return 4
    }
    return 0
  },
  locate,wallContact,barrierMaterial:()=>'concrete',length:0,centerline:[start],
  sample:()=>start,heightNear(x,z,level){const road=locate(x,z,level);return road.baseY+road.height}
}
