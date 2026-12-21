import {randomSequence,texture} from './scenery.js'

const tau=2*Math.PI
const palettes=[
  ['#142827','#203b2e','#335335','#4d6b44','#6c8c4d','#91aa63','#c2c984'],
  ['#1e3021','#29462b','#425d27','#527836','#73993c','#9bb848','#c5d875'],
  ['#462124','#692329','#982c1b','#ae4320','#cc581e','#e97634','#ffa24c'],
  ['#473717','#674e11','#8f6e15','#b68e14','#d8b229','#f8d342','#ffe587']
]

// The atlas stores small sprays, never the outline of a whole tree.
// Deeply shaded leaf clusters sit behind lighter leaves and fine twigs.
export function foliage(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const c=canvas.getContext('2d'),random=randomSequence(89759)
  for(const [type,colors] of palettes.entries()){
    const middle=256*type+128
    const tufts=[]
    for(let i=0;i<83;i++){
      const a=i*2.4,r=94*Math.sqrt(i/83)*(.87+.13*random())
      const x=middle+r*Math.cos(a),y=128+r*Math.sin(a)
      const size=15+15*random()
      tufts.push({x,y,size,shade:random()*1.65+(121-y)*.014})
      c.fillStyle=colors[y<114?1:0]
      c.beginPath()
      c.ellipse(x,y,size*.73,size*.68,a,0,tau)
      c.fill()
    }
    for(const {x,y,size,shade} of tufts.sort((a,b)=>a.shade-b.shade)){
      c.strokeStyle='#473527'
      c.lineWidth=1.6
      c.beginPath()
      c.moveTo(middle,147)
      c.quadraticCurveTo((x+middle)*.5,y+28,x,y)
      c.stroke()
      for(let j=0;j<43;j++){
        const a=random()*tau,r=Math.sqrt(random())
        const u=Math.cos(a)*r,v=Math.sin(a)*r
        const tint=Math.min(6,Math.max(0,Math.floor(1.67+shade-.79*u-2*v+random()*1.66)))
        c.fillStyle=colors[tint]
        c.beginPath()
        c.ellipse(x+u*size,y+v*size,2.2+3.4*random(),1.32+2.68*random(),a,0,tau)
        c.fill()
      }
    }
  }
  return texture(c,2)
}

// A little movement in the outer leaves, stronger in rain. Resting leaves
// on the ground stay still. The mirror shares the main view's uniform.
export function rustle(material,wet){
  const time={value:0},base=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-hikari-foliage-1'
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    Object.assign(shader.uniforms,{breeze:time,gusts:wet})
    shader.vertexShader='uniform float breeze,gusts;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=dot(position.xz,vec2(.31,.62))+breeze*1.9;
      float sway=sin(phase)+.37*sin(2.8*phase+position.y*1.1);
      transformed.xz+=smoothstep(.45,5.7,position.y)*(.024+.045*gusts)*sway*vec2(.81,.57);
    `)
  }
  return time
}

function circumference(x,y,z,r,n,phase,split){
  const points=[]
  for(let i=0;i<n;i++){
    const a=phase+tau*i/n
    points.push([x+r*Math.cos(a),y+(split?split[i]:0),z+r*Math.sin(a)])
  }
  return points
}

function bark(batch,bottom,top,color,brightness=1){
  for(let i=0;i<bottom.length;i++){
    const j=(i+1)%bottom.length
    const nx=bottom[j][2]-bottom[i][2],nz=bottom[i][0]-bottom[j][0]
    const light=.76-.31*(nx*.81+nz*.59)/Math.hypot(nx,nz)
    batch.quad(bottom[i],bottom[j],top[j],top[i],color,undefined,light*brightness)
  }
}

// Each branch reaches its own cluster. Three differently inclined sprays
// give the branch depth from below, above and after a fall. Keep a small
// collision envelope around each cluster for the contact solver.
function cluster(b,wood,tint,x,z,u,y,v,r,phase,light){
  const half=.25*tint
  wood.crowns.push({x:u,y,z:v,r:r*.84})
  for(let i=0;i<3;i++){
    const a=phase+i*2.16,c=Math.cos(a),s=Math.sin(a)
    const elevation=i===2?.21:i?.99:1.31
    const h=Math.sin(elevation)*r,d=Math.cos(elevation)*r
    function point(k,j){
      const fold=(1-k*k)*(.22+.095*j)
      return [x+u+k*c*r-s*(j*d+h*fold),y+j*h-d*fold,z+v+k*s*r+c*(j*d+h*fold)]
    }
    const n=b.detailed?2:1
    for(let j=0;j<n;j++){
      const lo=2*j/n-1,hi=2*(j+1)/n-1
      b.crowns.quad(point(lo,-1),point(hi,-1),point(hi,1),point(lo,1),
        0xfff8ee,[half+.125+lo*.122,.012,half+.125+hi*.122,.988],light*(i===2?1.14:.97))
    }
  }
}

export function plant(b,x,z,h,type){
  const random=randomSequence(Math.round(x*10751+z*7547+h*65521))
  const phase=tau*random(),tall=type===0||type===1
  const tint=tall?0:random()<.27?type:random()<.43?0:1
  const w=h*.045*(.9+random()*.2),r=w*.5,n=b.detailed?7:5
  const cut=.28+random()*.32
  const wood={cut,tint,crowns:[],strength:.8+random()*.43}
  const color=tall?0x644b3c:0x796350
  const obj=b.solids.fixture('tree',x,z,w,w,h,[b.props,b.relief,b.crowns],()=>{
    const jagged=Array.from({length:7},()=>r*(random()-.5)*1.27)
    const base=circumference(x,.15,z,r*1.24,n,phase)
    const breakAt=circumference(x,.15+cut,z,r,n,phase,jagged)
    const fork=circumference(x,.42*h,z,r*.69,n,phase)
    const tip=circumference(x,.86*h,z,r*.17,n,phase)
    bark(b.props,base,breakAt,color)
    bark(b.relief,breakAt,fork,color)
    bark(b.relief,fork,tip,color,.86)
    for(let i=0;i<n;i++){
      const j=(i+1)%n,a=breakAt[i],c=breakAt[j]
      const core=[x,cut+.15,z]
      // Both sides of the splintered break are closed. The middle of
      // the upper face is recessed to keep the two caps separate.
      b.props.quad(a,c,core,core,i%2?0xd4a369:0xe5b876)
      const inner=[x,cut+.19,z]
      b.relief.quad(c,a,inner,inner,0xbb844b)
      // Wood fibres run past the break. They are inside the intact
      // trunk until the crown actually separates from the stump.
      if(i%2===0){
        const edge=p=>[x+.67*(p[0]-x),p[1]-.046,z+.67*(p[2]-z)]
        const fibre=[x+.41*(a[0]-x),a[1]+r*(i%3?.93:1.59),z+.41*(a[2]-z)]
        b.props.quad(edge(a),edge(c),fibre,fibre,i%3?0xbc8743:0xe4b977)
        b.props.quad(edge(c),core,fibre,fibre,0x966436)
      }
    }
    const spread=(tall?.17:.226)*(.86+.28*random())*h
    const count=tall?6:5
    for(let i=0;i<count;i++){
      const t=i/(count-1),a=phase+2.4*i+random()*.3
      const radius=spread*(1-t*(tall?.66:.32))*(.71+.29*random())
      const u=radius*Math.cos(a),v=radius*Math.sin(a)
      const y=h*((tall?.448:.56)+t*(tall?.354:.206)+random()*.042)
      const low=y-h*(.13+.11*random())
      const root=circumference(x,low,z,r*.53,4,a)
      const twig=circumference(x+u,y,z+v,r*.16,4,a)
      if(b.detailed){
        const elbow=circumference(x+u*.72,low+.38*(y-low),z+v*.72,r*.37,4,a)
        bark(b.relief,root,elbow,color)
        bark(b.relief,elbow,twig,color,.86)
      }else bark(b.relief,root,twig,color)
      cluster(b,wood,tint,x,z,u,y,v,h*(tall?.164-.065*t:.168)*(.88+.22*random()),a,
        .77+.31*t-.17*Math.cos(a-.62))
    }
    const cap=h*(tall?.125:.18)
    cluster(b,wood,tint,x,z,0,h-cap,0,cap,phase,1.2)
  })
  obj.wood=wood
  return obj
}
