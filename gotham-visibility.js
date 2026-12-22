// A conservative horizon for the current camera, independent of GPU
// state. Each bin is a narrow vertical slice of the view. A building
// can block a slice only when its opaque walls fill the entire width.
// Partial coverage, gaps between buildings and rooflines remain visible.
const bins=512,scale=bins/(2*Math.PI)
export function streetView(){
  const depth=new Float32Array(bins),ceiling=new Float32Array(bins)
  let x,y,z,near,active
  function begin(eye,clip=.1){
    x=eye.x;y=eye.y;z=eye.z
    near=Math.max(2,clip*3)
    active=false
    depth.fill(Infinity)
  }
  function block(lot){
    const roof=(lot.baseHeight??(lot.crown?lot.height*.72:lot.height))-.2
    if(y<.2||roof<=y)return
    const u=lot.x-x,v=lot.z-z,r2=u*u+v*v
    if(r2>300*300)return
    const radius=Math.sqrt(lot.width**2+lot.depth**2)*.5
    const dist=Math.sqrt(r2)
    if(dist<=radius+near)return
    // The extrema of a convex rectangle are at its four corners.
    // Measure relative angles so a facade can straddle the seam at pi.
    const mid=Math.atan2(v,u)*scale
    const a=lot.width*.5-.12,b=lot.depth*.5-.12
    const p=(u*lot.rx+v*lot.rz)*a,q=(v*lot.rx-u*lot.rz)*b
    const l=(u*lot.rz-v*lot.rx)*a,k=(v*lot.rz+u*lot.rx)*b
    const c0=Math.atan2(l+k,r2+p+q),c1=Math.atan2(l-k,r2+p-q)
    const c2=Math.atan2(k-l,r2-p+q),c3=Math.atan2(-l-k,r2-p-q)
    const left=Math.ceil(mid+scale*Math.min(c0,c1,c2,c3))
    const right=Math.floor(mid+scale*Math.max(c0,c1,c2,c3))
    const far=dist+radius+.3,top=(roof-y)/far
    for(let i=left;i<right;i++){
      const j=i&(bins-1)
      if(depth[j]<=far)continue
      depth[j]=far
      ceiling[j]=top
      active=true
    }
  }
  function hidden(box){
    if(!active)return false
    const {min,max}=box
    const u=(min.x+max.x)*.5-x,v=(min.z+max.z)*.5-z
    const d=Math.sqrt(u*u+v*v),r=Math.sqrt((max.x-min.x)**2+(max.z-min.z)**2)*.5+.15
    const first=d-r
    if(first<near)return false
    const upper=Math.max(0,max.y+.08-y)/first
    // A bridge can expose the underside of a deck below ground level.
    const lower=Math.min(0,min.y-.08-y)/first
    const mid=Math.atan2(v,u)*scale,span=Math.asin(r/d)*scale
    const end=Math.ceil(mid+span)
    for(let i=Math.floor(mid-span);i<end;i++){
      const j=i&(bins-1)
      if(depth[j]>=first||ceiling[j]<=upper||lower*depth[j]<.04-y)return false
    }
    return true
  }
  return {begin,block,hidden}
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
      if(finish&&paintKeys.has(key))item.probe=finish.attach(mesh)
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
