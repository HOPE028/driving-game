// Each bin covers an entire angular slice. The nearest opaque
// building in that slice sets its conservative skyline and near limit.
const bins=1024,scale=bins/(2*Math.PI)
const cos=Float64Array.from({length:bins},(_,i)=>Math.cos(i/scale))
const sin=Float64Array.from({length:bins},(_,i)=>Math.sin(i/scale))
export function streetView(){
  const depth=new Float32Array(bins),ceiling=new Float32Array(bins)
  let x,y,z,near,active

  // A deck is two opaque triangles with one continuous boundary.
  // Each edge and the eye define a plane. Only hide a box if it
  // lies below the triangles and inside the outer silhouette.
  const decks=[],starts=new Map(),hull=Array.from({length:4},()=>({}))
  const startEdge=0,rightEdge=3,endEdge=6,leftEdge=9
  let count=0,headroom
  function point(i,p,w){
    const q=hull[i]
    q.x=p.x-x+p.nx*w
    q.y=p.y-y
    q.z=p.z-z+p.nz*w
  }
  function deck({road,a,b,mid}){
    if(road.kind!=='highway'&&road.kind!=='ramp')return
    if(Math.min(a.y,b.y)<2.5||Math.max(a.y,b.y)>y-headroom)return
    if((mid.x-x)**2+(mid.z-z)**2>120**2)return
    point(0,a,-(a.left??road.width))
    point(1,a,a.right??road.width)
    point(2,b,b.right??road.width)
    point(3,b,-(b.left??road.width))
    const section=decks[count]??={face:new Float64Array(12)}
    const face=section.face
    for(let i=0,j=0;i<4;i++,j+=3){
      const p=hull[i],q=hull[(i+1)%4],r=hull[(i+2)%4],s=hull[(i+3)%4]
      const nx=q.y*p.z-q.z*p.y,ny=q.z*p.x-q.x*p.z,nz=q.x*p.y-q.y*p.x
      // A crest seen edge-on can fold across a diagonal.
      if(nx*r.x+ny*r.y+nz*r.z<=0||nx*s.x+ny*s.y+nz*s.z<=0)return
      // Scale once so the distance test can include a 4 cm margin
      // on each axis of every parking box without expanding the box.
      const scale=1/(Math.abs(nx)+Math.abs(ny)+Math.abs(nz))
      face[j]=nx*scale
      face[j+1]=ny*scale
      face[j+2]=nz*scale
    }
    section.height=Math.min(a.y,b.y)-.1
    section.road=road
    section.end=b
    starts.set(a,section)
    count++
  }
  // The minimum signed distance across all eight corners, or the
  // maximum when the two bounds are passed in reverse order.
  function margin(f,j,min,max){
    const a=f[j],b=f[j+1],c=f[j+2]
    return a*((a>0?min:max).x-x)+b*((b>0?min:max).y-y)+c*((c>0?min:max).z-z)
  }
  function underneath({min,max}){
    // Upper storeys clear every deck we registered for this eye.
    if(!count||max.y>=y-headroom-.1)return false
    for(let i=0;i<count;i++){
      const first=decks[i]
      // Start where the box first overlaps the projected road.
      if(max.y>=first.height||margin(first.face,startEdge,min,max)<=.04||
        margin(first.face,endEdge,max,min)<-.04)continue
      // Two adjacent spans have opposite planes at their shared
      // edge. Rays missing the end of one enter the start of the
      // next. Keep both side planes and the height test for each.
      let section=first
      for(let steps=0;section&&steps<count;steps++){
        const f=section.face
        if(section.road!==first.road||max.y>=section.height)break
        if(margin(f,rightEdge,min,max)<=.04||margin(f,leftEdge,min,max)<=.04)break
        if(margin(f,endEdge,min,max)>.04)return true
        section=starts.get(section.end)
      }
    }
    return false
  }

  function begin(eye,clip=.1){
    x=eye.x;y=eye.y;z=eye.z
    near=Math.max(2,clip*3)
    count=0
    starts.clear()
    headroom=Math.max(.4,clip*3)
    active=false
    depth.fill(Infinity)
  }
  function block(lot,recess=0){
    const roof=(lot.baseHeight??(lot.crown?lot.height*.72:lot.height))-.2
    if(y<.2||roof<=y)return
    // A storefront can be several metres behind the front of a
    // tower. Only count the solid core behind that display case.
    const {rx,rz}=lot
    const u=lot.x-x+rz*recess*.5,v=lot.z-z-rx*recess*.5,r2=u*u+v*v
    if(r2>300*300)return
    const a=lot.width*.5-.12,b=(lot.depth-recess)*.5-.12
    if(a<=0||b<=0)return
    const radius=Math.sqrt(lot.width**2+lot.depth**2)*.5
    const dist=Math.sqrt(r2)
    if(dist<=radius+near)return
    // The extrema of a convex rectangle are at its four corners.
    // Measure relative angles so a facade can straddle the seam at pi.
    const mid=Math.atan2(v,u)*scale
    const s=u*rx+v*rz,t=v*rx-u*rz
    const p=s*a,q=t*b,l=-t*a,k=s*b
    const c0=Math.atan2(l+k,r2+p+q),c1=Math.atan2(l-k,r2+p-q)
    const c2=Math.atan2(k-l,r2-p+q),c3=Math.atan2(-l-k,r2-p-q)
    const left=Math.ceil(mid+scale*Math.min(c0,c1,c2,c3))
    const right=Math.floor(mid+scale*Math.max(c0,c1,c2,c3))
    if(left>=right)return
    // Intersect each bounding ray with the two near slab planes.
    // The later intersection is the wall. Its greatest distance
    // across the slice occurs at one of the two bounding rays.
    const along=Math.abs(s)-a,across=Math.abs(t)-b
    function enter(i){
      // Without a measured podium keep the entire footprint as a buffer.
      if(lot.baseHeight==null)return dist+radius
      const j=i&(bins-1),dx=cos[j],dz=sin[j]
      return Math.max(along>0?along/Math.abs(dx*rx+dz*rz):0,
        across>0?across/Math.abs(dz*rx-dx*rz):0)
    }
    let start=enter(left)
    for(let i=left;i<right;i++){
      const j=i&(bins-1),end=enter(i+1)
      const far=Math.max(start,end)+.3
      start=end
      if(depth[j]<=far)continue
      depth[j]=far
      ceiling[j]=(roof-y)/far
      active=true
    }
  }
  function hidden(box){
    if(!active)return false
    const {min,max}=box
    const minX=min.x-x-.1,minZ=min.z-z-.1,maxX=max.x-x+.1,maxZ=max.z-z+.1
    const dx=Math.max(minX,0,-maxX),dz=Math.max(minZ,0,-maxZ)
    const first=Math.sqrt(dx*dx+dz*dz)
    if(first<near)return false
    const upper=Math.max(0,max.y+.08-y)/first
    // A road bridge can expose the underside below street level.
    const lower=Math.min(0,min.y-.08-y)/first
    // Use the actual tangent corners. A circle around a long,
    // thin row of windows can stick out past both street corners.
    const closest=minZ>0?minZ:maxZ
    const lo=minX>0?minZ:maxX<0?maxZ:closest
    const hi=minX>0?maxZ:maxX<0?minZ:closest
    const left=Math.floor(Math.atan2(lo,lo>=0?maxX:minX)*scale)
    let right=Math.ceil(Math.atan2(hi,hi>0?minX:maxX)*scale)
    if(right<=left)right+=bins
    for(let i=left;i<right;i++){
      const j=i&(bins-1)
      if(depth[j]>=first||ceiling[j]<=upper||lower*depth[j]<.04-y)return false
    }
    return true
  }
  return {begin,block,deck,hidden,underneath}
}

// Index the places a driver can see each plant from. The lists retain
// planting order, so changing cells doesn't reshuffle the instance rows.
// Use the nearest point on the cell, including its corners and edges.
export function gardenCells(items,range,reserve=0){
  const span=384,grid=new Map(),empty=[]
  const cell=n=>Math.floor(n/span)
  let capacity=0,last=empty,visit=0
  function insert(item,keys){
    const m=item.matrix.elements,x=m[12],z=m[14]
    for(let j=cell(z-range);j<=cell(z+range);j++){
      const dz=Math.max(0,Math.abs(z-(j+.5)*span)-span/2)
      for(let i=cell(x-range);i<=cell(x+range);i++){
        const dx=Math.max(0,Math.abs(x-(i+.5)*span)-span/2)
        if(dx*dx+dz*dz>range*range)continue
        const key=i+65536*j
        if(!grid.has(key))grid.set(key,[])
        const count=grid.get(key).push(item)
        if(keys)keys.push(key)
        else capacity=Math.max(capacity,count)
      }
    }
  }
  for(const item of items)insert(item)
  // Courtyard crowns stay in the same bins as permanent street trees.
  // Unload them with the plot, including any cached list under the camera.
  function add(item){
    const keys=[]
    insert(item,keys)
    return ()=>{
      for(const key of keys){
        const row=grid.get(key),i=row.indexOf(item)
        if(i>=0)row.splice(i,1)
        if(!row.length)grid.delete(key)
      }
      keys.length=0
    }
  }
  function at(x,z){
    const next=grid.get(cell(x)+65536*cell(z))??empty
    if(next!==last){
      // Keep the detail thresholds for crowns shared across a boundary.
      // A long jump must forget the close-up level at the old location.
      visit++
      for(const item of next)item.visit=visit
      for(const item of last)if(item.visit!==visit)item.level=3
      last=next
    }
    return next
  }
  return reserve?{capacity:capacity+reserve,at,add}:{capacity,at}
}

const reflectedKeys=new Set(['city','props','cargo','signs','metal','lights','signals','trees','hardware','bloom','wheel','spray','fascia','posters','ashlar','relief'])
const paintKeys=new Set(['road','city','props','signs','metal','lights','walk','wheel','fascia','posters','ashlar','relief'])

export function detachReflections(item){
  item.mirror?.removeFromParent()
  item.probe?.removeFromParent()
  item.mirror=item.probe=null
}

// Reflection scenes have much shorter reach than the street camera.
// Only register tiles that can contribute. Keep a small buffer on the
// way out so reversing at the boundary doesn't keep cloning the scene.
export function reflections(tile,weather,finish,decorated=false){
  const near=tile.distance<196
  if(!near&&!tile.linked)return
  if(!near&&tile.distance>248){
    for(const item of tile.meshes)detachReflections(item)
    for(const item of tile.trim??[])if(item.mirror||item.probe)detachReflections(item)
    tile.linked=false
    return
  }
  if(tile.linked&&tile.reflecting===near&&!decorated)return
  function link(item){
    if(!item.mirror&&!item.probe){
      const {mesh,key}=item
      if(reflectedKeys.has(key)){
        item.mirror=mesh.clone(false)
        weather.reflected.add(item.mirror)
      }
      if(finish?.attach&&paintKeys.has(key))item.probe=finish.attach(mesh)
    }
    // The source may already be hidden in the main camera.
    if(item.mirror)item.mirror.visible=near
    if(item.probe)item.probe.visible=near
  }
  for(const item of tile.meshes)link(item)
  // The road tile arrives before the lamp lenses. Share only that small
  // emissive batch with the puddle and bodywork passes. No extra copy of
  // the dense steel, street furniture, signal poles or building detail.
  for(const item of tile.trim??[])if(item.key==='lights')link(item)
  tile.reflecting=near
  tile.linked=true
}
