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
  for(const {points} of landmarks)polygon(group,points,'#7c7796','#eabffe',8)
}

export function countyRoads(group,layout){
  group.replaceChildren()
  const {streets,highways,ramps}=layout.network
  function layer(lines,stroke,width,border=false){
    const d=lines.map(r=>path(r.line)).join('')
    const style={d,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}
    if(border)element(group,'path',{...style,stroke:'#0a1c30','stroke-width':width+17})
    element(group,'path',{...style,stroke,'stroke-width':width})
  }
  layer(streets.filter(r=>r.kind==='street'),'#647e92',13)
  layer(streets.filter(r=>r.kind==='avenue'),'#a6becc',19)
  layer(streets.filter(r=>r.quay),'#bce1e5',22)
  layer(streets.filter(r=>r.kind==='bridge'),'#96e6ff',24,true)
  layer(highways,'#ffc76e',43,true)
  layer(ramps,'#70e3c6',21)
  for(const {p} of layout.pavement.barricades){
    element(group,'path',{d:'M'+pair(offset(p,-76))+'L'+pair(offset(p,76)),stroke:'#ff655e','stroke-width':51})
  }
}

export function countyLabels(group,exits,layout){
  exits.replaceChildren()
  for(const road of layout.network.ramps){
    if(!road.number)continue
    const {x,z}=road.sample(Math.min(135,road.length*.36))
    const label=element(exits,'g',{transform:'translate('+x+' '+z+')'})
    element(label,'rect',{x:-75,y:-53,width:150,height:106,rx:19,fill:'#134e51',stroke:'#97ffdb','stroke-width':7})
    element(label,'text',{y:25,fill:'#effff7','font-size':75},road.number)
  }
  for(const {name,length,point} of beaches){
    const {x,z}=point(length/2,176)
    const label=element(group,'text',{x,y:z,fill:sand,class:'beachName'},name)
    label.dataset.place=name
  }
  function print(name,x,z,ink,detail=false){
    const p=position(x,z)
    const text=element(group,'text',{x:p.x,y:p.z,fill:ink,class:detail?'local':'major'},name)
    text.dataset.place=name
  }
  const road='#ffd68a',land='#e7f4ff',blue='#97e4ff'
  for(const [name,x,z,color,detail] of [
    ['Somerset',61,369,land],['Goodwin Airport',72,162,land],['Merchants Bridge',261,37,road],
    ['Bristol',452,76,land],['Robert Kane Bridge',626,223,road],['Trigate Bridge',190,281,road],
    ['Amusement Mile',412,159,land],['Robinson Park',324,468,'#afffcd'],
    ['Arkham Asylum',263,347,land],['Cape Carmine',582,456,sand],
    ['Brown Bridge',139,600,road],['Port Adams',585,595,land],
    ['Dixon Docks',167,691,land],['Tricorner Yards',238,793,land],
    ['Blackgate Isle',480,789,land],['Diamond District',394,572,land],
    ['GOTHAM RIVER',174,434,blue],['GOTHAM HARBOR',375,862,blue],
    ['Gotham Parkway',491,414,road,true],['Essen-Gordon Expressway',365,310,road,true],
    ['Botanical Gardens',367,259,land,true],['Rogers Yacht Basin',471,234,blue,true],
    ['Sheldon Park',542,273,land,true],['Robbinsville',532,367,land,true],
    ['West River Drive',202,424,land,true],['Ocean Avenue',435,180,land,true],
    ['Harbor Esplanade',549,645,land,true],['Aparo South',233,493,road,true],['Times Square',359,616,land,true],
    ['Grand Circus',400,560,land,true],['Sullivan Island',409,701,land,true],
    ['Paris Island',355,716,land,true],['Wayne Manor Road',526,48,land,true]
  ])print(name,x,z,color,detail)
  const key=element(group,'g',{class:'countyLegend','text-anchor':'start',fill:'#bad2e4','font-size':302,'stroke-width':0})
  function note(x,z,text,extra={}){
    const p=position(x,z)
    element(key,'text',{x:p.x,y:p.z,...extra},text)
  }
  note(-222,57,'GOTHAM',{fill:'#f4f8ff','font-size':445,'font-weight':900})
  note(-222,79,'COUNTY  /  NIGHT',{fill:'#8ecde6','letter-spacing':33,'font-size':240})
  for(const [i,[title,color]] of [
    ['Expressway','#ffc76e'],['Exit ramp','#70e3c6'],['Bridge','#96e6ff'],
    ['Beach',sand],['Closed end','#ff655e']
  ].entries()){
    const v=127+i*30
    element(key,'path',{d:path([position(-222,v-4),position(-198,v-4)]),stroke:color,'stroke-width':55})
    note(-185,v,title)
  }
  for(let i=0;i<3;i++){
    const p=position(655+i*64,872)
    element(key,'rect',{x:p.x,y:p.z,width:1609.344,height:92,fill:i%2?'#3c657b':'#bedce8'})
  }
  note(655,895,'0')
  note(847,895,'3 MI',{'text-anchor':'end'})
  note(782,60,'N',{'text-anchor':'middle','font-size':318})
  polygon(key,[position(782,69),position(771,98),position(782,91),position(793,98)],'#b9deef','none')
}

// Cache a local section of each layer. No full-county path is tessellated
// per frame, even with multiple levels beneath the player's location.
export function countyMini(layout){
  const {segments}=layout.network
  const areas=[]
  for(const [regions,color] of [[shores,'#1d3445'],[parks,'#155343'],[lakes,sea],
    [beaches,sand],[runways,'#597189'],[landmarks,'#927eab'],[piers,'#648496']]){
    const outline=regions.map(region=>path(region.points??seal(region))+'Z').join('')
    areas.push([new Path2D(outline),color])
  }
  const palette=[
    ['#69809a','#49617a',12],['#aec4d7','#586f8b',17],
    ['#9be4ff','#467489',19],['#ffcd76','#906a3e',27],['#81efce','#436e6b',10]
  ]
  let cell,layers
  return (ctx,car)=>{
    const id=Math.floor(car.x/116)+Math.floor(car.z/116)*65536
    if(id!==cell){
      cell=id
      layers=palette.map(()=>new Path2D())
      for(const {a,b,road,water} of segments.around(car.x,car.z,681)){
        const index=road.kind==='highway'?3:road.kind==='ramp'?4:water?2:road.kind==='avenue'?1:0
        const route=layers[index]
        route.moveTo(a.x,a.z)
        route.lineTo(b.x,b.z)
      }
    }
    ctx.lineJoin=ctx.lineCap='round'
    for(const [p,color] of areas){ctx.fillStyle=color;ctx.fill(p)}
    for(const [i,[line,fill,w]] of palette.entries()){
      ctx.strokeStyle=line
      ctx.lineWidth=w+4
      ctx.stroke(layers[i])
      ctx.strokeStyle=fill
      ctx.lineWidth=w
      ctx.stroke(layers[i])
    }
  }
}
