import {parkingPlan,stallWidth} from './gotham-parking.js'
import {surveyBlock,blockSize as size,truckLane} from './gotham-courts.js'
import {traceBlock} from './gotham-atlas.js'

const colors={garden:'#205648',parking:'#31495a',yard:'#494752',drive:'#615b65',bays:'#465e6b',
  building:'#405c74',tower:'#56718b'}
const point=(x,z)=>Math.round(x)+' '+Math.round(z)

function aisles(sites,layer){
  for(const site of sites){
    const {use,x,z,width}=site
    if(use==='yard'&&site.block){
      layer('drive').rect(x-width/2,z-truckLane,width,truckLane*2)
    }else if(use==='parking'){
      const {rx,rz,rows}=site.parking??parkingPlan(site)
      const plot=layer('bays')
      for(const row of rows){
        const a=row.start-stallWidth/2,b=a+stallWidth*row.count
        const u=row.v-2.6,v=row.v+2.6
        plot.moveTo(x+rx*a+rz*u,z+rz*a-rx*u)
        plot.lineTo(x+rx*b+rz*u,z+rz*b-rx*u)
        plot.lineTo(x+rx*b+rz*v,z+rz*b-rx*v)
        plot.lineTo(x+rx*a+rz*v,z+rz*a-rx*v)
        plot.closePath()
      }
    }
  }
}

// One compound path per colour per block. Keep the SVG in world metres
// so the smallest footprints stay locked to the streets during a drag.
function draw(group,block){
  const paths={}
  function layer(name,height){
    if(height>=54)name='tower'
    return paths[name]??={
      d:'',
      moveTo(x,z){this.d+='M'+point(x,z)},
      lineTo(x,z){this.d+='L'+point(x,z)},
      closePath(){this.d+='Z'},
      rect(x,z,w,h){this.d+='M'+point(x,z)+'h'+w+'v'+h+'h-'+w+'Z'}
    }
  }
  traceBlock(block,layer)
  aisles(block.courts,layer)
  const nodes=[]
  for(const [name,{d}] of Object.entries(paths)){
    const path=group.ownerDocument.createElementNS(group.namespaceURI,'path')
    path.setAttribute('d',d)
    path.setAttribute('fill',colors[name])
    if(name==='building'||name==='tower'){
      path.setAttribute('stroke','#1c3348')
      path.setAttribute('stroke-width',1.35)
    }
    nodes.push(path)
    group.append(path)
  }
  return nodes
}

// At street scale the driver can pan well outside the scenery cache.
// Consult the loaded blocks first. Survey missing blocks a few at a
// time without loading any meshes, collision bodies, or GPU resources.
export function blockMap(group,layout,signal){
  const view=group.ownerDocument.defaultView
  const drawn=new Map(),live=layout.pavement.courtyards.blocks
  const key=(x,z)=>x+','+z
  let frame,queue=[]
  function paint(){
    const stop=view.performance.now()+2.4
    do{
      const {id,x,z,block}=queue.pop()
      drawn.set(id,draw(group,block??surveyBlock(layout.network,x,z)))
    }while(queue.length&&view.performance.now()<stop)
    if(queue.length)frame=view.requestAnimationFrame(paint)
    else{
      frame=undefined
      group.removeAttribute('data-loading')
    }
  }
  function cancel(){
    if(frame!==undefined)view.cancelAnimationFrame(frame)
    frame=undefined
    queue=[]
    group.removeAttribute('data-loading')
  }
  function clear(){
    cancel()
    group.replaceChildren()
    drawn.clear()
  }
  signal.addEventListener('abort',clear,{once:true})
  return ([left,top,w,h],width)=>{
    if(signal.aborted)return
    if(w>3050||w>width*5)return clear()
    cancel()
    const wanted=new Set(),ready=new Map()
    for(const block of live.values())ready.set(key(block.x,block.z),block)
    const margin=48
    for(let i=Math.floor((left-margin)/size);i*size<left+w+margin;i++){
      for(let j=Math.floor((top-margin)/size);j*size<top+h+margin;j++){
        const x=(i+.5)*size,z=(j+.5)*size,id=key(x,z)
        wanted.add(id)
        if(drawn.has(id))continue
        const distance=(x-left-w/2)**2+(z-top-h/2)**2
        queue.push({id,x,z,distance,block:ready.get(id)})
      }
    }
    for(const [id,nodes] of drawn)if(!wanted.has(id)){
      for(const node of nodes)node.remove()
      drawn.delete(id)
    }
    if(!queue.length)return
    queue.sort((a,b)=>b.distance-a.distance)
    group.setAttribute('data-loading','')
    frame=view.requestAnimationFrame(paint)
  }
}
