import {aprons,storage} from './gotham-terminal.js'
import {position,shores,lakes,parks,beaches,piers,sandStart,landmarks,runways} from './gotham-geography.js'
import {offset} from './gotham-network.js'

function element(group,tag,attributes,text){
  const item=document.createElementNS(group.namespaceURI,tag)
  for(const [key,value] of Object.entries(attributes))item.setAttribute(key,value)
  if(text)item.textContent=text
  group.append(item)
  return item
}
const pair=p=>Math.round(p.x)+' '+Math.round(p.z)
function path(line){
  const points=[]
  for(let i=0;i<line.length;i++){
    const p=line[i],a=points.at(-1),b=line[i+1]
    if(a&&b&&Math.abs((b.z-a.z)*(p.x-a.x)-(b.x-a.x)*(p.z-a.z))<.01)continue
    points.push(p)
  }
  return 'M'+points.map(pair).join('L')
}
function polygon(group,points,fill,stroke,width=8){
  element(group,'path',{d:path(points)+'Z',fill,stroke,'stroke-width':width})
}
function seal({point,length}){
  return [point(0,0),point(0,sandStart),point(length,sandStart),point(length,0)]
}

const sand='#f3c98b',green='#236552',sea='#0d2b42'
export function countyLand(group){
  group.replaceChildren()
  for(const {points} of shores)polygon(group,points,'#253f53','#307295',145)
  for(const {points} of shores)polygon(group,points,'#25394c','#608ba4',26)
  element(group,'path',{d:piers.map(({points})=>path(points)+'Z').join(''),fill:'#547184',stroke:'#77a1b7','stroke-width':8})
  for(const {points} of parks)polygon(group,points,green,'#48967c',12)
  for(const {points} of lakes)polygon(group,points,sea,'#6da8c0',14)
  for(const beach of beaches)polygon(group,seal(beach),sand,sand,32)
  for(const {points} of runways)polygon(group,points,'#47677f','#88a0b4',9)
  for(const {points} of aprons)polygon(group,points,'#47596a','#8195a9',3)
  element(group,'path',{d:storage.map(({points})=>path(points)+'Z').join(''),fill:'#c99766'})
  for(const {points} of landmarks)polygon(group,points,'#7c7796','#eabffe',8)
}

export function countyRoads(group,layout){
  group.replaceChildren()
  const {streets,highways,ramps,service}=layout.network
  // Preserve the road widths in world units up close. At county and
  // thumbnail scales, keep a minimum stroke in screen pixels.
  function line(d,stroke,width,pixels,cap='round'){
    element(group,'path',{d,fill:'none',stroke,'stroke-width':width,'stroke-linecap':cap,'stroke-linejoin':'round',
      style:'--metres:'+width+'px;--line:'+pixels})
  }
  function layer(lines,stroke,width,pixels,border=false){
    const d=lines.map(r=>path(r.line)).join('')
    if(border)line(d,'#0a1c30',width+12,pixels+1,'butt')
    line(d,stroke,width,pixels)
  }
  layer(service,'#516979',5.4,.14)
  layer(streets.filter(r=>r.oneWay),'#7c99ac',7,.39)
  layer(streets.filter(r=>r.kind==='street'&&!r.oneWay),'#647e92',11,.5)
  layer(streets.filter(r=>r.kind==='avenue'),'#a6becc',19,.75)
  layer(streets.filter(r=>r.quay),'#bce1e5',22,.95)
  layer(streets.filter(r=>r.kind==='bridge'),'#96e6ff',24,1.2,true)
  // Draw successive decks from the bottom up. Keep each continuous
  // run together so an overpass obscures the road beneath it only at
  // the crossing. Group paths by elevation instead of by ramp.
  const tiers=[]
  for(const r of [...ramps,...highways]){
    let run,previous
    for(let i=1;i<r.line.length;i++){
      const a=r.line[i-1],b=r.line[i],tier=Math.round((a.y+b.y)/10)
      if(tier!==previous){
        const bucket=tiers[tier]??=[[],[],[]]
        run={line:[a]}
        bucket[r.kind==='ramp'?r.lanes-1:2].push(run)
        previous=tier
      }
      run.line.push(b)
    }
  }
  for(const tier of tiers)if(tier){
    const [slips,transfers,decks]=tier
    if(slips.length)layer(slips,'#70e3c6',13,1.05,true)
    if(transfers.length)layer(transfers,'#70e3c6',20,1.4,true)
    if(decks.length)layer(decks,'#ffc76e',34,1.8,true)
  }
  for(const {p} of layout.pavement.barricades){
    line('M'+pair(offset(p,-76))+'L'+pair(offset(p,76)),'#ff655e',51,2.5)
  }
}

const gold='#ffd68a',ink='#e7f4ff',blue='#97e4ff',lilac='#efcafe'
const districts=[
  ['Somerset',61,369],['Goodwin Airport',72,162],['Merchants Bridge',261,37,gold],
  ['Bristol',452,76],['Robert Kane Bridge',626,223,gold],['Trigate Bridge',190,281,gold],
  ['Amusement Mile',412,159],['Robinson Park',324,468,'#afffcd'],
  ['Arkham Asylum',263,347],['Cape Carmine',582,456,sand],
  ['Brown Bridge',139,600,gold],['Port Adams',585,595],
  ['Dixon Docks',167,691],['Tricorner Yards',238,793],
  ['Blackgate Isle',480,789],['Diamond District',394,572],
  ['GOTHAM RIVER',174,434,blue],['GOTHAM HARBOR',375,862,blue]
]
const badgeWidth=name=>name.length>2?2.88:2.22
const local=[
  ['Gotham Parkway',491,414,gold],['Essen-Gordon Expressway',365,310,gold],
  ['Botanical Gardens',367,259],['Rogers Yacht Basin',471,234,blue],
  ['Sheldon Park',542,273],['Robbinsville',532,367],
  ['West River Drive',202,424],['Ocean Avenue',435,180],
  ['Harbor Esplanade',549,645],['Aparo South',233,493,gold],['Times Square',359,616],
  ['Grand Circus',400,560],['Sullivan Island',409,701],
  ['Paris Island',355,716],['Wayne Manor Road',526,48]
]

// Lay out type in screen pixels. Only recalculate when the map view
// changes, never on the car update path. Reserve space for exits first.
export function countyAnnotations(layout,box,width){
  const [left,top,w,h]=box,zoom=layout.chart[2]/w,unit=w/width
  const items=[],used=new Set(),large=width>=770?13:width>=510?11.5:10.5
  function add(type,name,x,z,size,fill,angle=0,link){
    if(used.has(name))return false
    const dx=Math.abs(Math.cos(angle)),dz=Math.abs(Math.sin(angle))
    const badge=type==='exit',height=size*(badge?1.68:1.29),length=badge?size*badgeWidth(name):size*(name.length*.599+.5)
    const a=unit*(dx*length+dz*height+3)/2,b=unit*(dx*height+dz*length+3)/2
    if(x-a<left||x+a>left+w||z-b<top||z+b>top+h)return false
    if(zoom===1&&x-a<left+w*.04+unit*96&&z-b<top+h*.055+unit*158)return false
    if(items.some(t=>Math.abs(t.x-x)<a+t.a&&Math.abs(t.z-z)<b+t.b))return false
    items.push({type,name,x,z,a,b,size:size*unit,fill,angle,link})
    used.add(name)
    return true
  }
  if(zoom>=2.5){
    // Give priority to the exit the driver centred the view on.
    const cx=left+w/2,cz=top+h/2
    const radius=r=>(r.from.p.x-cx)**2+(r.from.p.z-cz)**2
    const ramps=layout.network.ramps.filter(r=>r.number).sort((a,b)=>radius(a)-radius(b))
    for(const r of ramps){
      const p=r.sample(Math.min(90,r.length*.24))
      if(p.x<left||p.x>left+w||p.z<top||p.z>top+h)continue
      const side=r.from.heading
      const dx=p.nx*side,dz=p.nz*side
      for(const [away,along] of [[19,0],[-19,0],[16,21],[-16,-21],[16,-21],[-16,21],[0,0],[37,0],[-37,0],[0,37],[0,-37]]){
        const x=p.x+unit*(dx*away+dz*along),z=p.z+unit*(dz*away-dx*along)
        if(add('exit',String(r.number),x,z,11,'#effff7',0,p))break
      }
    }
  }
  if(zoom<4){
    for(const [name,u,v,color] of zoom>=2.5?[...districts,...local]:districts){
      const {x,z}=position(u,v)
      add('district',name,x,z,large,color??ink)
    }
    return items
  }
  // At street scale, use actual mapped entrances instead of the label
  // offsets on the county plate. Text stays clear of the point itself.
  function mark(name,p,color){
    if(p.x<left||p.x>left+w||p.z<top||p.z>top+h)return
    for(const y of [-12,13,-25,26]){
      if(add('place',name,p.x,p.z+y*unit,large,color,0,p))break
    }
  }
  for(const beach of beaches)mark(beach.name,beach.point(beach.length/2,12),sand)
  for(const site of landmarks)mark(site.name,site,lilac)
  for(const place of [...layout.starts,...layout.places])if(!used.has(place.name))mark(place.name,place.spawn,ink)
  // Pick the straightest visible stretch near the middle of each road.
  // Keep the lettering upright even on southbound and westbound streets.
  const cx=left+w/2,cz=top+h/2,nearby=new Map()
  for(const {road:r,mid,a,b} of layout.network.segments.around(cx,cz,w/2)){
    if(r.kind==='ramp'||used.has(r.name)||mid.x<left||mid.x>left+w||mid.z<top||mid.z>top+h)continue
    const s=(a.s+b.s)*.5,half=unit*(r.name.length*3.4+4)
    if(Math.min(s,r.length-s)<half)continue
    const dist=(mid.x-cx)**2+(mid.z-cz)**2
    const current=nearby.get(r)
    if(current&&current.dist<=dist)continue
    const start=r.sample(s-half),end=r.sample(s+half)
    if(Math.hypot(start.x+end.x-2*mid.x,start.z+end.z-2*mid.z)>unit*6)continue
    nearby.set(r,{r,s,dist,rank:r.level?0:r.quay?1:r.kind==='bridge'?2:r.width>=8?3:4})
  }
  const candidates=[...nearby.values()].sort((a,b)=>a.rank-b.rank||a.dist-b.dist)
  for(const {r,s,rank} of candidates){
    const p=r.sample(s)
    const angle=Math.atan2(-p.nx,p.nz)
    const upright=angle>Math.PI/2?angle-Math.PI:angle< -Math.PI/2?angle+Math.PI:angle
    const color=[gold,'#bde9f2',blue,'#d9e9ff','#b7cadc'][rank]
    for(const side of [1,-1]){
      const q=offset(p,side*(r.width+unit*7))
      if(add('street',r.name,q.x,q.z,rank<3?11:10,color,upright))break
    }
    if(items.length>=96)break
  }
  return items
}

export function countyLabels(group,exits,layout,box=layout.chart,width=990){
  group.replaceChildren()
  exits.replaceChildren()
  for(const {type,name,x,z,size,fill,angle,link} of countyAnnotations(layout,box,width)){
    if(type==='exit'){
      const g=element(exits,'g',{transform:'translate('+x+' '+z+') scale('+size+')'})
      element(g,'path',{d:'M0 0L'+(link.x-x)/size+' '+(link.z-z)/size,stroke:'#97ffdb','stroke-width':.11})
      const sign=element(g,'g',{class:'countyExit'})
      sign.dataset.exit=name
      element(sign,'title',{},'Route to Exit '+name)
      const width=badgeWidth(name)
      element(sign,'rect',{x:-width/2,y:-.84,width,height:1.68,rx:.31,fill:'#104d46',stroke:'#91f9d6','stroke-width':.1})
      element(sign,'text',{y:.34,fill,'font-size':1},name)
      continue
    }
    if(link)element(group,'circle',{cx:link.x,cy:link.z,r:size*.27,fill,stroke:'#0c1c2b','stroke-width':size*.13})
    const text=element(group,'text',{transform:'translate('+x+' '+z+') rotate('+(angle*180/Math.PI)+')',
      y:size*.34,fill,'font-size':size,'stroke-width':size*.2,class:type},name)
    if(type!=='street'&&!name.startsWith('GOTHAM '))text.dataset.place=name
  }
  if(box[2]<layout.chart[2])return
  const unit=box[2]/width
  const key=element(group,'g',{class:'countyLegend','text-anchor':'start',fill:'#bad2e4','font-size':11*unit,'stroke-width':0})
  function note(x,z,text,extra={}){
    const p=position(x,z)
    element(key,'text',{x:p.x,y:p.z,...extra},text)
  }
  const p=position(width<510?-239:-222,44),scale=width<510?.88:1
  const title=element(key,'g',{transform:'translate('+p.x+' '+p.z+') scale('+unit*scale+')','font-size':11})
  element(title,'text',{y:12,fill:'#f4f8ff','font-size':16,'font-weight':900},'GOTHAM')
  element(title,'text',{y:29,fill:'#8ecde6','letter-spacing':1,'font-size':9},'COUNTY  /  NIGHT')
  for(const [i,[label,color]] of [
    ['Expressway','#ffc76e'],['Exit ramp','#70e3c6'],['Bridge','#96e6ff'],
    ['Beach',sand],['Closed end','#ff655e']
  ].entries()){
    const z=52+i*20
    element(title,'path',{d:'M0 '+(z-4)+'h17',stroke:color,'stroke-width':2.5})
    element(title,'text',{x:24,y:z},label)
  }
  element(title,'text',{y:155,fill:'#95efe1','font-size':10},'Zoom for exits')
  for(let i=0;i<3;i++){
    const p=position(655+i*64,872)
    element(key,'rect',{x:p.x,y:p.z,width:1609.344,height:92,fill:i%2?'#3c657b':'#bedce8'})
  }
  note(655,872,'0',{dy:unit*14+92})
  note(847,872,'3 MI',{dy:unit*14+92,'text-anchor':'end'})
  note(782,60,'N',{'text-anchor':'middle'})
  polygon(key,[position(782,69),position(771,98),position(782,91),position(793,98)],'#b9deef','none')
}

// Cache a local section of each layer. No full-county path is tessellated
// per frame, even with multiple levels beneath the player's location.
export function countyMini(layout){
  const {segments}=layout.network
  const areas=[]
  for(const [regions,color] of [[shores,'#1d3445'],[parks,'#155343'],[lakes,sea],
    [beaches,sand],[runways,'#597189'],[landmarks,'#927eab'],[piers,'#648496'],[aprons,'#394f60'],[storage,'#bc8b61']]){
    const outline=regions.map(region=>path(region.points??seal(region))+'Z').join('')
    areas.push([new Path2D(outline),color])
  }
  const palette=[
    ['#69809a','#49617a',12],['#aec4d7','#586f8b',17],
    ['#9be4ff','#467489',19],['#ffcd76','#906a3e',27],['#81efce','#436e6b',10],
    ['#527689','#344d68',5.3],['#86aabc','#425774',7],['#81efce','#436e6b',16]
  ]
  // Cache only local geometry. At a stack, ghost the higher decks and
  // draw the road under the tyres last, even under a parallel motorway.
  const layers=()=>palette.map(()=>new Path2D())
  function layer({road,water}){
    if(road.lanes===2)return 7
    if(road.service||road.oneWay)return road.service?5:6
    return road.kind==='highway'?3:road.kind==='ramp'?4:water?2:road.kind==='avenue'?1:0
  }
  function add(path,{a,b,road},arrows){
    path.moveTo(a.x,a.z)
    path.lineTo(b.x,b.z)
    if(!arrows||Math.floor(a.s/95)===Math.floor(b.s/95))return
    const dir=road.oneWay||1
    const tip=offset(a,0,6*dir),l=offset(a,-3.6,-4*dir),r=offset(a,3.6,-4*dir)
    arrows.moveTo(tip.x,tip.z)
    arrows.lineTo(l.x,l.z)
    arrows.lineTo(r.x,r.z)
    arrows.closePath()
  }
  function stroke(ctx,route,i){
    const [line,fill,w]=palette[i]
    ctx.strokeStyle=line
    ctx.lineWidth=w+4
    ctx.stroke(route)
    ctx.strokeStyle=fill
    ctx.lineWidth=w
    ctx.stroke(route)
  }
  let cell,level,active,nearby,below,above,arrows,focus
  return (ctx,car)=>{
    const id=Math.floor(car.x/116)+Math.floor(car.z/116)*65536
    const patch=car.suspension?.road
    const deck=Math.round((patch?.baseY??car.groundY??0)/5)
    if(id!==cell){
      cell=id
      nearby=segments.around(car.x,car.z,681)
      level=active=undefined
      focus=null
    }
    if(deck!==level){
      level=deck
      below=layers()
      above=layers()
      arrows=new Path2D()
      for(const seg of nearby){
        const index=layer(seg)
        const over=Math.round((seg.a.y+seg.b.y)/10)>deck
        add((over?above:below)[index],seg,(index===4||index===6||index===7)&&!over?arrows:null)
      }
    }
    if(active!==patch?.roadId){
      active=patch?.roadId
      focus=null
      if(active!=null)for(const seg of nearby)if(seg.road.id===active){
        focus??={path:new Path2D(),index:layer(seg),arrows:seg.road.kind==='ramp'||seg.road.oneWay?new Path2D():null}
        add(focus.path,seg,focus.arrows)
      }
    }
    ctx.lineJoin=ctx.lineCap='round'
    for(const [p,color] of areas){ctx.fillStyle=color;ctx.fill(p)}
    for(const i of [5,6,0,1,2,3,4,7])stroke(ctx,below[i],i)
    ctx.save()
    ctx.globalAlpha=.34
    for(const i of [3,4,7])stroke(ctx,above[i],i)
    ctx.restore()
    ctx.fillStyle='#cefff0'
    ctx.fill(arrows)
    if(focus){
      stroke(ctx,focus.path,focus.index)
      if(focus.arrows)ctx.fill(focus.arrows)
    }
  }
}
