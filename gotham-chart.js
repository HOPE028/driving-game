// Geographic silhouettes shared by the district picker, overview and
// rotating navigation display. The roads themselves use live layout data.
import {scenicPath,streetPath} from './city-starts.js'

const island='M-851 -883H763V825H380V916H-26V832H-240V964H-790L-1053 779 -1177 544V-181L-903 -382Z'
const waterfront='M-2230 -1825H-397V-1080L-732 -797 -1130 -624 -1461 -307 -2013 -139H-2230Z'+
  'M-2230 491L-1553 474 -1419 1009 -1021 1256H-420V1645L-94 1860V2202H-2230Z'+
  'M408 2202V1867L654 1659 972 1622 1116 1490H1570L1872 1262 2446 1126 2533 297V-1158L2300 -1564 1562 -1654H241V-1825H2750V2202Z'+
  'M282 -1213H748V-1015H282Z'
const eastEnd='M1070 -1093H1823V-917H1591V-66H1070ZM1070 69H1463V256H1070Z'
const channel='M763 -1020H1070V823H763Z'
const knot='M1070 277L1468 267 1811 101Q2113 190 2188 466Q2266 767 1744 1012L1311 1106 1070 827Z'
const park='M-549 -844H573V-597H-549Z'+
  'M-1173 -71L-1120 -214 -860 -362V782L-1069 720 -1173 512Z'+knot+
  'M-308 969Q-244 791 -89 871L-55 997Q-238 1108 -308 969M48 918Q236 855 286 1113Q63 1121 48 918Z'+
  'M-291 1311Q-249 1128 -45 1197L-54 1420Q-251 1503 -291 1311M56 1313Q206 1246 266 1376Q231 1550 93 1464Z'
const areas=[[waterfront,'#1e3145'],[island,'#253749'],[eastEnd,'#314054'],[park,'#1b4c47'],[channel,'#105678']]

export function baseMap(group,layout){
  if(group.childElementCount)return
  function path(d,fill,stroke,width){
    const item=document.createElementNS(group.namespaceURI,'path')
    item.setAttribute('d',d)
    item.setAttribute('fill',fill)
    item.setAttribute('stroke',stroke)
    item.setAttribute('stroke-width',width)
    group.append(item)
  }
  for(const [d,color] of areas)path(d,color,'#426272',7)
  for(const {x,a,b,solid,side} of layout.river.shore){
    const edges=solid?[[a,solid.l],[solid.r,b]]:[[a,b]]
    for(const [u,v] of edges)if(v>u)path('M'+(x+side*17)+' '+u+'V'+v,'none','#ffad54',9)
  }
  for(const {a,b} of layout.river.bridges){
    path('M'+a.x+' '+a.z+'H'+b.x,'none','#9edefb',24)
  }
  // Solid end bars on the map agree with the barricades on the road.
  for(const bridge of layout.bay.bridges){
    const {x,z,nx,nz}=bridge.line.at(-1)
    path('M'+(x-nx*49)+' '+(z-nz*49)+'l'+(98*nx)+' '+(98*nz),'none','#ff786a',31)
  }
  for(const [a,c] of layout.bay.beaches){
    const line=layout.bay.artery.line.filter(p=>p.s>=a&&p.s<=c)
    path(scenicPath([line.map(p=>({x:p.x+p.nx*33,z:p.z+p.nz*33}))]),'none','#ffad54',13)
  }
}

// A ramp's own centreline stops on the shoulder. Include the two tapers
// the navigator follows so the map connects all the way into the lanes.
export function mapLine(road){
  if(!road.from)return road.route
  return [...road.from.path.slice(0,-1),...road.route,...road.to.path.slice(1)]
}

// Draw ramps separately from the through lanes. A route's name can change
// halfway along its length, and multiple ramps can share a destination.
export function highways(group,layout){
  group.replaceChildren()
  if(!layout.bay)return
  const {artery,bridges,ramps}=layout.bay
  function draw(lines,width,color){
    const d=scenicPath(lines)
    for(const [w,ink] of [[width+11,'#0a1e2e'],[width,color]]){
      const path=document.createElementNS(group.namespaceURI,'path')
      path.setAttribute('d',d)
      path.setAttribute('stroke-width',w)
      path.setAttribute('stroke',ink)
      group.append(path)
    }
  }
  draw(bridges.map(d=>d.route),20,'#a7e7ff')
  draw([layout.highway.route,artery.route],24,'#ffca74')
  draw(ramps.map(mapLine),12,'#8cede0')
}

// Keep only the visible part of the network in the minimap path. A
// full-route canvas stroke otherwise tessellates every turn every frame.
export function roadMap(layout){
  const land=areas.map(([d,tint])=>[new Path2D(d),tint])
  const grid=new Path2D(streetPath(layout))
  const xs=layout.nodes.map(p=>p.x),zs=layout.nodes.map(p=>p.z)
  const l=Math.min(...xs)-490,r=Math.max(...xs)+490,a=Math.min(...zs)-490,b=Math.max(...zs)+490
  const bridges=new Path2D(scenicPath(layout.river.bridges.map(({a,b})=>[a,b])))
  const sections=[]
  for(const road of [layout.highway,...layout.bay.roads]){
    const line=mapLine(road)
    for(let i=0;i<line.length-1;i+=32){
      const points=line.slice(i,i+33),x=points.map(p=>p.x),z=points.map(p=>p.z)
      sections.push({x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z),
        width:road.width,level:road.levelAt?.(points[0].s??0)??road.level,path:new Path2D(scenicPath([points]))})
    }
  }
  // Rebuild only on a change of map cell. Simultaneous levels receive
  // separate casings, so crossing roads don't read as an intersection.
  let oldCell
  const layers=new Map()
  return (ctx,car)=>{
    const cell=Math.floor(car.x/100)+1024*Math.floor(car.z/100)
    if(cell!==oldCell){
      layers.clear()
      for(const layer of sections){
        // Allow for the view diagonal at speed and one cell of travel.
        if(layer.x0>car.x+640||layer.x1<car.x-640||layer.z0>car.z+640||layer.z1<car.z-640)continue
        const id=layer.level*32+layer.width
        if(!layers.has(id))layers.set(id,{width:layer.width,path:new Path2D()})
        layers.get(id).path.addPath(layer.path)
      }
      oldCell=cell
    }
    for(const [path,color] of land){
      ctx.fillStyle=color
      ctx.fill(path)
    }
    ctx.lineJoin=ctx.lineCap='round'
    function roads(path,w,color,edge){
      ctx.strokeStyle=edge
      ctx.lineWidth=w+4
      ctx.stroke(path)
      ctx.strokeStyle=color
      ctx.lineWidth=w
      ctx.stroke(path)
    }
    if(car.x>l&&car.x<r&&car.z>a&&car.z<b){
      roads(grid,16,'#546983','#9fb5ce')
      roads(bridges,16,'#67839a','#b1ebff')
    }
    for(const {path,width} of layers.values()){
      if(width>=10)roads(path,Math.max(10,width*2),'#976b39','#ffda8f')
      else roads(path,Math.max(10,width*2),width>4?'#55748b':'#688994',width>4?'#ace2e7':'#b6e4d9')
    }
  }
}
