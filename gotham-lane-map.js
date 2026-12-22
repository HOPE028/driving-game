import {offset} from './gotham-network.js'
import {dividerCount,dividers} from './gotham-lanes.js'

// At driving scale a fixed-width stroke loses the auxiliary lane and
// often swallows a whole on-ramp. Follow the actual parapets instead.
// Round to a decimetre, less than a tenth of a pixel at maximum zoom.
const pair=p=>Math.round(p.x*10)/10+' '+Math.round(p.z*10)/10
const line=points=>'M'+points.map(pair).join('L')
const loop=(left,right)=>line(left)+'L'+right.reverse().map(pair).join('L')+'Z'
const height=(a,b)=>Math.round((a.y+b.y)/10)

function arrow(p,side,dir){
  const pt=(u,v)=>pair(offset(p,side+u,v*dir))
  return 'M'+pt(0,6)+'L'+pt(-3.25,-4)+'L'+pt(0,-1.7)+'L'+pt(3.25,-4)+'Z'
}

function drawRun(layer,road,points,stripes){
  const ramp=road.kind==='ramp'
  const left=points.map(p=>offset(p,-(p.left??road.width)))
  const right=points.map(p=>offset(p,p.right??road.width))
  layer.edges+=line(left)+line(right)
  const middle=line(points)
  if(ramp){
    layer.slips+=loop(left,right)
    if(road.lanes===2)layer.double+=middle
    // Bridge the splayed shoulder and the triangular gore all the
    // way to the nose. The slip and carriageway have a common edge.
    for(const {sign,flare,wedge} of road.forks){
      if(sign>0?points[0].s!==0:points.at(-1).s!==road.length)continue
      for(const rows of [flare,wedge]){
        if(rows.length>1)layer.shoulder+=loop(rows.map(p=>p.a),rows.map(p=>p.b))
      }
    }
  }else{
    layer.decks+=loop(left,right)
    layer.middle+=middle
    if(stripes)for(const dir of [-1,1]){
      let prior=0
      const lines=['','','','']
      for(const p of points){
        const n=dividerCount(dir<0?p.left:p.right)
        for(let j=0;j<n;j++){
          lines[j]+=(j<prior?'L':'M')+pair(offset(p,dir*dividers[j]))
        }
        prior=n
      }
      layer.lanes+=lines.join('')
    }
  }
  // Space the arrows in world metres. They stay put on zoom or pan,
  // with at least one on every short transfer.
  const count=Math.max(1,Math.round(road.length/(ramp?115:216)))
  const step=road.length/count
  for(let i=Math.ceil(points[0].s/step-.5);i<count;i++){
    const s=(i+.5)*step
    if(s>=points.at(-1).s)break
    const p=road.sample(s)
    if(ramp)layer.flow+=arrow(p,0,1)
    else layer.directions+=arrow(p,-p.left/2,-1)+arrow(p,p.right/2,1)
  }
}

export function deckPlan(network,x,z,radius,stripes){
  const selected=[]
  let oneWay=''
  for(const seg of network.segments.around(x,z,radius)){
    if(seg.road.level)selected.push(seg)
    else if(stripes&&seg.road.oneWay){
      const {road,a,b}=seg
      const step=road.length/Math.max(1,Math.round(road.length/120))
      const s=(Math.ceil(a.s/step-.5)+.5)*step
      if(s<b.s)oneWay+=arrow(road.sample(s),0,road.oneWay)
    }
  }
  selected.sort((a,b)=>a.road.id-b.road.id||a.i-b.i)
  const levels=[]
  let road,points,tier
  for(const seg of selected){
    const {a,b}=seg,h=height(a,b)
    if(tier!==h||road!==seg.road||points.at(-1)!==a){
      if(road)drawRun(levels[tier],road,points,stripes)
      tier=h
      road=seg.road
      levels[tier]??={edges:'',decks:'',middle:'',lanes:'',directions:'',slips:'',shoulder:'',double:'',flow:''}
      points=[a]
    }
    points.push(b)
  }
  if(road)drawRun(levels[tier],road,points,stripes)
  return {oneWay,levels:levels.filter(Boolean)}
}

// The static chart remains available for the garage and overview.
// The close layer owns only a small window of surveyed motorway.
// Keep a margin for dragging and release its paths on close.
export function laneMap(chart,network,signal){
  const wide=chart.querySelector('.countyFreeways'),detail=chart.querySelector('.countyLanes')
  const doc=detail.ownerDocument
  let cached
  function clear(){
    if(!cached)return
    cached=null
    detail.replaceChildren()
    wide.removeAttribute('display')
  }
  signal.addEventListener('abort',clear,{once:true})
  return ([left,top,w,h],width)=>{
    if(signal.aborted)return
    const unit=w/width
    if(w>3050||unit>3.55)return clear()
    const stripes=unit<1.93
    const x=left+w/2,z=top+h/2,r=Math.max(w,h)/2
    if(cached&&cached.unit===unit&&Math.max(Math.abs(x-cached.x),Math.abs(z-cached.z))<=cached.r-r)return
    cached={x,z,r:r+260,unit}
    const group=doc.createDocumentFragment()
    function path(d,fill,stroke,weight,dash){
      if(!d)return
      const node=doc.createElementNS(detail.namespaceURI,'path')
      node.setAttribute('d',d)
      node.setAttribute('fill',fill)
      node.setAttribute('stroke',stroke??'none')
      if(stroke){
        node.style.strokeWidth=weight
        if(dash)node.setAttribute('stroke-dasharray',dash)
      }
      group.append(node)
    }
    const {oneWay,levels}=deckPlan(network,x,z,cached.r,stripes)
    path(oneWay,'#264459')
    for(const tier of levels){
      const gold='#ffc76e',green='#70e3c6'
      path(tier.edges,'none','#0a1c30',unit*3.6)
      path(tier.decks,gold,gold,unit*.51)
      path(tier.shoulder,green,green,unit*.51)
      path(tier.slips,green,green,unit*.51)
      path(tier.lanes,'none','#df9a44',unit*.69,'5 7')
      path(tier.double,'none','#217c70',unit,'6 5')
      path(tier.middle,'none','#85562f',unit*1.34)
      if(unit<2.72)path(tier.directions,'#865122')
      path(tier.flow,'#074d49')
    }
    detail.replaceChildren(group)
    wide.setAttribute('display','none')
  }
}
