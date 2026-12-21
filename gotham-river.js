// Two inhabited banks. Street bridges are part of the signal/traffic grid.
// The expressway only joins this network at the ramp feet and its terminal.
export const riverLevel=-1.65
const streets=8
function nearest(list,v){
  let at=list[0]
  for(let i=1;i<list.length;i++)if(Math.abs(list[i]-v)<=Math.abs(at-v))at=list[i]
  return at
}
const bank=(xs,zs)=>({
  xs,zs,l:xs[0]-streets-2.4,r:xs.at(-1)+streets+5,
  a:zs[0]-streets-5,b:zs.at(-1)+streets+5
})

export function riverfront(rows,nodes,roads){
  const z=j=>rows[j][0].z
  const west=rows[0].at(-1).x+10.4,east=1080-10.4
  const north=bank([1080,1336,1578],[-1080,-930,-757,z(0),z(2),z(3),z(5),z(6)])
  const south=bank([1080,1216,1450],[z(8),z(9),z(10)])
  const banks=[north,south],lots=[],aprons=[],bridges=[],walls=[],gates=[]
  const centre=(z(2)+z(3))/2,mouth=7.5
  const names={1080:'Quay Street',1216:'Dock Street',1336:'Market Street',1450:'Adams Avenue',1578:'Crown Street',1810:'Foundry Road'}
  function connect(a,b,bridge=false){
    const link={a,b,half:streets,bridge}
    a.links++
    b.links++
    roads.push(link)
    if(bridge)bridges.push(link)
  }
  function node(x,z,cross){
    const i=Object.keys(names).indexOf(String(x))
    const source=rows.find(row=>row[0].z===z)
    const n={x,z,cross,i:6+i,j:nodes.length,id:nodes.length,
      name:names[x],links:0,east:true,avenueSign:[6,24,23,25,28,29][i],
      streetSign:source?8+source[0].j:[30,29,31][north.zs.indexOf(z)]}
    nodes.push(n)
    return n
  }
  function block(l,r,a,b){
    if(a===z(2)){
      aprons.push([[l+streets,a+streets],[r-streets,a+streets],
        [r-streets,b-streets],[l+streets,b-streets]])
    }else lots.push({l:l+streets,r:r-streets,a:a+streets,b:b-streets})
  }
  function wall(l,a,r,b){
    walls.push({x:(l+r)/2,z:(a+b)/2,yaw:0,spec:{width:r-l||.46,length:b-a||.46}})
  }
  for(const area of banks){
    const {xs,zs,l,r,a,b}=area
    const grid=area.grid=[]
    for(const [j,y] of zs.entries()){
      const row=[],origin=rows.find(row=>row[0].z===y)
      const cross=origin?.[0].cross??['Shipwright St','Foundry Square','Westport St'][j]
      grid.push(row)
      const columns=[...xs]
      if(area===north&&j<2)columns.push(1810)
      if(area===north&&j>=zs.length-2)columns.splice(2,0,1450)
      for(const [i,x] of columns.entries()){
        const n=node(x,y,cross)
        row.push(n)
        if(i)connect(row[i-1],n)
        const above=grid[j-1]
        const k=above?.findIndex(v=>v.x===x)??-1
        if(k<0)continue
        connect(above[k],n)
        if(k)block(above[k-1].x,x,above[k].z,y)
      }
      if(origin&&[0,5,8,10].includes(origin[0].j))connect(origin.at(-1),row[0],true)
    }
    // The inland edge follows the extra block around the north collector.
    if(area===north){
      wall(l,a,1823,a)
      wall(1823,a,1823,-917)
      wall(r,-917,1802,-917)
      wall(1818,-917,1823,-917)
      wall(r,-917,r,b)
      wall(l,b,1441,b)
      wall(1459,b,r,b)
    }else{
      wall(l,a,1441,a)
      wall(1459,a,r,a)
      wall(r,a,r,b)
      wall(l,b,r,b)
    }
  }
  // Alternate short stone overlooks with an open, striped curb. Break
  // both shorelines at the bridge mouths, including the two older links.
  const shore=[],landings=[
    {x:east,z:-662,side:-1},{x:west,z:374,side:1},{x:east,z:128,side:-1}
  ]
  function promenade(x,side,start,end,openings){
    let a=start
    function span(b){
      if(b-a<1)return
      const landing=landings.find(p=>p.x===x&&p.z>a&&p.z<b)
      // Leave a clear shoulder after the Crosstown flare. The rail and
      // its solid wall share this setback from the River Drive turn.
      const l=landing?landing.z-27:a+(Math.abs(a-centre)<36?7:0)
      const r=landing?landing.z+27:l+13
      const solid=b-a>54
      if(solid)wall(x,l,x,r)
      shore.push({x,side,a,b,solid:solid?{l,r}:null})
    }
    for(const [z,w] of openings){
      if(z<start||z>end)continue
      span(z-w)
      a=z+w
    }
    span(end)
  }
  const crossings=bridges.map(({a})=>[a.z,8.6])
  promenade(west,1,z(0)-8,rows.at(-1)[0].z+8,
    [...crossings,[z(7),10],[z(11),8],[centre-24,mouth],[centre+24,mouth]].sort((a,b)=>a[0]-b[0]))
  for(const {a,b} of banks)promenade(east,-1,a,b,crossings)
  const terminal=north.grid[1].at(-1)
  connect(north.grid.at(-1)[2],south.grid[0].at(-1))
  wall(1441,north.b,1441,south.a)
  wall(1459,north.b,1459,south.a)
  for(const {a} of bridges)for(const s of [-1,1]){
    wall(west,a.z+s*8.6,east,a.z+s*8.6)
  }
  // The central avenue has its own short underpass beneath two flyovers.
  function ground(x,z){
    if(x>=1441&&x<=1459&&z>north.b&&z<south.a)return {dx:x-1450,dz:Infinity}
    for(const area of banks){
      if(x<area.l||z<area.a||z>area.b)continue
      const extension=area===north&&z<=-917
      if(x>(extension?1823:area.r))continue
      let dx=x-nearest(area.xs,x)
      if(extension&&Math.abs(x-1810)<Math.abs(dx))dx=x-1810
      if(area===north&&z>=area.zs.at(-2)-8&&Math.abs(x-1450)<Math.abs(dx))dx=x-1450
      return {dx,dz:z-nearest(area.zs,z)}
    }
  }
  function surface(x,z){
    if(x<west-2.4)return
    for(const {a} of bridges){
      if(x>east+2.4||Math.abs(z-a.z)>9.5)continue
      return {d:8-Math.abs(z-a.z),nx:0,nz:Math.sign(z-a.z)||1,bridge:true}
    }
    const lot=ground(x,z)
    if(lot){
      const {dx,dz}=lot
      return Math.abs(dx)<Math.abs(dz)?{d:8-Math.abs(dx),nx:Math.sign(dx)||1,nz:0}:
        {d:8-Math.abs(dz),nx:0,nz:Math.sign(dz)||1}
    }
    if(x<=east&&z>=north.a&&z<=rows.at(-1)[0].z+14){
      const side=x<(west+east)/2?1:-1
      return {d:-Math.min(2.4,Math.max(0,x-west+2.4)),nx:side,nz:0,
        water:x>west&&x<east,tide:riverLevel}
    }
  }
  function streetBelow(x,z,margin=0){
    if(x<west){
      if(rows[0].some(n=>Math.abs(n.x-x)<(n.i===2||n.i===3?10:8)+margin))return true
      // Diagonal Broadway also passes below the elevated street.
      return Math.abs(x-(-164.4+(z-centre)*.448))<9+margin
    }
    if(x<east)return false
    const road=ground(x,z)
    return !!road&&Math.min(Math.abs(road.dx),Math.abs(road.dz))<8+margin
  }
  function junction(x,side){
    const y=centre-side*24
    let at=gates.find(n=>n.x===x&&n.z===y)
    if(!at){
      at={x,z:y,y:0}
      gates.push(at)
    }
    return at
  }
  return {banks,north,south,west,east,centre,mouth,lots,aprons,bridges,walls,shore,landings,terminal,gates,
    junction,streetBelow,surface,ground}
}
