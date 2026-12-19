import {gravelMap,reliefShader} from './stage-gravel.js'
import { Batch, randomSequence, texture } from './scenery.js'
import { stageLandscape } from './stage-landscape.js'
import { trackInfo } from './tracks.js'

// Packed snow tiles across the road. Fresh powder starts behind the wall.
function snowMap(road, random) {
  const canvas = document.createElement('canvas')
  const n = canvas.width = canvas.height = road ? 1024 : 512
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(n,n), data = pixels.data
  const base = road ? [181,201,220] : [226,238,251]
  const noise = new Float32Array(n*n)
  // Seamless layers of ripples, clumps and grains.
  for (const [size,scale] of [[8,20],[32,14],[128,20],[256,17]]) {
    const tile = Float32Array.from({length:size*size}, () => random()-.5)
    for (let y=0; y<n; y++) {
      const v=y*size/n, j=Math.floor(v), t=v-j
      const top=j*size, bottom=((j+1)%size)*size
      for (let x=0; x<n; x++) {
        const u=x*size/n, i=Math.floor(u), k=(i+1)%size, f=u-i
        const a=tile[top+i]*(1-f)+tile[top+k]*f
        const b=tile[bottom+i]*(1-f)+tile[bottom+k]*f
        noise[y*n+x]+=scale*(a*(1-t)+b*t)
      }
    }
  }
  for (let y=0; y<n; y++) {
    const phase=2*Math.PI*y/n
    const drift=9*Math.sin(phase)+3*Math.cos(phase*3)
    for (let x=0; x<n; x++) {
      const i=y*n+x
      let light=noise[i]+(random()-.5)*45
      if (road) {
        const d=Math.abs(x-n/2+drift)
        for (const rut of [74,110,230,266,374,411]) {
          const offset=Math.abs(d-rut+Math.sin(phase*2+rut)*6)
          light-=Math.max(0,1-offset/39)*14+Math.max(0,1-offset/8)*8
        }
      }
      for (let c=0; c<3; c++) data[4*i+c]=base[c]+light*.62
      data[4*i+3]=255
    }
  }
  ctx.putImageData(pixels,0,0)
  if (road) {
    for(let i=0; i<2700; i++) {
      const x=random()*n, y=random()*n
      ctx.fillStyle=i%2?'#fff4cf1a':'#221d2a1b'
      ctx.fillRect(x,y,.6+random()*2,3+random()**2*72)
    }
  }
  // Partly buried pebbles and broken clods catch a narrow rim of light.
  for(let i=0; i<n*9; i++) {
    const x=random()*n, y=random()*n, size=.6+3.8*random()**3
    ctx.fillStyle='#4f6f922e'
    ctx.fillRect(x,y,size,size*.7)
    ctx.fillStyle='#ffffff7d'
    ctx.fillRect(x-.5,y-.6,size,.85)
  }
  return texture(ctx,8)
}

function signage(track,snow) {
  const canvas=document.createElement('canvas')
  canvas.width=2048; canvas.height=512
  const ctx=canvas.getContext('2d'), regions={}
  const ink='#142134', accent=snow?'#13add3':'#fb552e'
  function panel(key,x,y,w,h,bg) {
    ctx.fillStyle=bg
    ctx.fillRect(x,y,w,h)
    regions[key]=[(x+2)/2048,1-(y+h-2)/512,(x+w-2)/2048,1-(y+2)/512]
  }
  panel('gate',0,0,2048,256,ink)
  ctx.fillStyle=accent
  ctx.fillRect(0,236,2048,20)
  ctx.textBaseline='middle'
  ctx.textAlign='center'
  ctx.font='italic 900 188px Arial, sans-serif'
  ctx.fillStyle='#fff'
  ctx.fillText(trackInfo(track.id).name.toUpperCase(),1024,130,1350)
  for(const side of [-1,1]) {
    ctx.save()
    ctx.translate(side<0 ? 0 : 2048,0)
    ctx.scale(-side,1)
    for(let j=0;j<3;j++) {
      ctx.fillStyle=j===1?'#fff':accent
      ctx.beginPath()
      const x=24+82*j
      ctx.moveTo(x,28);ctx.lineTo(x+57,28);ctx.lineTo(x+103,118)
      ctx.lineTo(x+57,208);ctx.lineTo(x,208);ctx.lineTo(x+46,118)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.font='900 152px Arial, sans-serif'
  for(let i=0;i<6;i++) {
    const x=i*256, distance=50*(i+1)
    panel(String(distance),x,256,256,256,ink)
    ctx.fillStyle=distance<=100?'#ffae28':'#fff'
    ctx.fillRect(x+11,267,234,234)
    ctx.fillStyle=ink
    ctx.fillText(String(distance),x+128,393,217)
  }
  // Mirror one chevron to leave a square for the jump warning in the atlas.
  panel('bend1',1792,256,256,256,ink)
  const [u,v,U,V]=regions.bend1
  regions['bend-1']=[U,v,u,V]
  ctx.fillStyle='#ffbe2c'
  ctx.beginPath()
  for(const [x,y] of [[78,-105],[-15,-105],[-97,0],[-15,105],[78,105],[-3,0]]) {
    ctx.lineTo(1920+x,384+y)
  }
  ctx.fill()
  if(track.jumps) {
    panel('jump',1536,256,256,256,ink)
    ctx.save()
    ctx.translate(1536,256)
    ctx.fillStyle='#ffbe2c'
    ctx.fillRect(11,11,234,150)
    ctx.fillStyle=ink
    ctx.beginPath()
    ctx.moveTo(24,149);ctx.lineTo(119,102);ctx.lineTo(119,149)
    ctx.moveTo(55,96);ctx.quadraticCurveTo(110,36,168,51)
    ctx.lineTo(166,27);ctx.lineTo(231,75);ctx.lineTo(160,99);ctx.lineTo(165,76)
    ctx.quadraticCurveTo(121,61,55,96)
    ctx.fill()
    ctx.fillStyle='#fff'
    ctx.font='italic 900 74px Arial, sans-serif'
    ctx.fillText('JUMP',128,208,224)
    ctx.restore()
  }
  return {regions, signs:new Batch('Stage boards',texture(ctx))}
}

// Four precast sections per repeat. Recesses, casting seams, a scuffed
// kick plate and a painted marker stay legible from the low cameras.
function barrierMap(snow,random) {
  const canvas=document.createElement('canvas')
  canvas.width=2048; canvas.height=160
  const ctx=canvas.getContext('2d')
  const accent=snow?'#12b5d4':'#f1512c', ink=snow?'#183754':'#292c36'
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  rect(0,0,2048,160,snow?'#a5b8cc':'#d7c3a5')
  rect(0,8,2048,21,ink)
  rect(0,12,2048,9,accent)
  rect(0,135,2048,25,'#43434a')
  rect(0,134,2048,2,'#f4f0df')
  rect(0,0,512,135,ink)
  // A group of contrasting slashes echoes the stage's start gantry.
  for(let i=0;i<3;i++){
    const x=112+i*107
    ctx.fillStyle=i===1?'#fffaf0':accent
    ctx.beginPath()
    ctx.moveTo(x,0);ctx.lineTo(x+76,0);ctx.lineTo(x+12,135);ctx.lineTo(x-64,135)
    ctx.fill()
  }
  for(let x=0;x<2048;x+=512){
    rect(x,0,5,160,'#1b2031bd')
    rect(x+5,0,4,160,'#ffffff63')
    for(const u of [x+32,x+480])for(const v of [46,115]){
      rect(u-4,v-3,8,8,'#ffffff66')
      rect(u-4,v-5,8,8,'#1f2736ab')
    }
  }
  const pixels=ctx.getImageData(0,0,2048,160)
  for(let i=0;i<pixels.data.length;i+=4){
    const y=Math.floor(i/(4*canvas.width))
    const light=22*(random()-.5)-Math.max(0,y-89)*.48
    for(let j=0;j<3;j++)pixels.data[i+j]+=light
  }
  ctx.putImageData(pixels,0,0)
  for(let i=0;i<1200;i++)rect(2048*random(),55+104*random(),1+75*random()**4,
    .5+random()*2,i%2?'#f5f1ec2b':'#27202826')
  return texture(ctx,8)
}

function surface(b,snow,point,random) {
  const {centerline:line,length}=b.track, n=line.length, sun=b.sun
  const tiles=Math.round(length/16), height=1.18
  const bank=line.map(p=>.93+.17*Math.sin(p.s*2*Math.PI*84/length)+random()*.19)
  // Sunlit and shaded faces make the next rise visible even at a distance.
  // Share the light at each cross-section to avoid stripes on short crests.
  const exposure=p=>sun.y-p.grade*(p.nz*sun.x-p.nx*sun.z)
  const roadLight=snow?null:line.map(p=>.4+.6*exposure(p)/(sun.y*Math.hypot(1,p.grade)))
  const shade=(p,side)=>Math.max(.11,side*height*(p.nx*sun.x+p.nz*sun.z)/exposure(p))
  for(let i=0;i<n;i++) {
    const j=(i+1)%n, a=line[i], c=line[j]
    const v=a.s*tiles/length, end=(c.s||length)*tiles/length
    // Hold grain and tire rut size constant as the two walls flare
    // independently. Short diagonals also keep shadows flush on grades.
    const da=(a.left+a.right)/8, dc=(c.left+c.right)/8
    for(let col=0;col<8;col++) {
      const xa=col*da-a.left, xc=col*dc-c.left
      b.road.quad(point(a,xa,0),point(a,xa+da,0),point(c,xc+dc,0),point(c,xc,0),
        0xffffff,[.5+xa/12,v,.5+(xa+da)/12,end],roadLight?.[i])
      if(roadLight)b.road.col.fill(roadLight[j],-6)
      const uv=b.road.uv
      uv[uv.length-4]=.5+(xc+dc)/12
      uv[uv.length-2]=.5+xc/12
    }
    for(const side of [-1,1]) {
      const d=side<0?a.left:a.right, f=side<0?c.left:c.right
      const start=(x,y)=>point(a,side*(d+x),y), finish=(x,y)=>point(c,side*(f+x),y)
      const light=.67+side*.25*(.8*a.nx+.58*a.nz)
      // The vertical inner face shares both endpoints with the collision
      // segment. The bevel, cap and irregular bank all sit behind it.
      b.wall.quad(start(0,0),finish(0,0),finish(0,height),start(0,height),
        0xffffff,[v,0,end,1],light)
      b.props.quad(start(0,height),finish(0,height),finish(.08,height+.08),start(.08,height+.08),
        snow?0xe5f5ff:0xfff1cf,undefined,light+.24)
      b.props.quad(start(.08,height+.08),finish(.08,height+.08),finish(.6,height+.08),start(.6,height+.08),
        snow?0xf1f8ff:0xf4e4c9)
      b.grass.quad(start(.6,height+.08),finish(.6,height+.08),finish(1,bank[j]),start(1,bank[i]),
        0xffffff,[v,.2,end,.25],1.05)
      b.grass.quad(start(1,bank[i]),finish(1,bank[j]),finish(2,.08),start(2,.08),
        0xffffff,[v,.25,end,.39],1.42-light)
      b.shadows.quad(start(0,0),finish(0,0),finish(-shade(c,side),0),start(-shade(a,side),0),
        snow?0x375682:0x301e29)
    }
  }
}

function markers(b,snow,{block,panel,point}) {
  const {sample,length,braking,corners,jumps=[]}=b.track
  const advance=45
  const ink=0x172332, accent=snow?0x079cc6:0xe44221
  const grid=sample(0)
  block(b,grid,0,6.65,0,23,2.65,1,ink)
  for(const side of [-1,1]) {
    panel(b,'gate',grid,0,6.65,side*.51,22.94,2.62,side<0?Math.PI:0)
    block(b,grid,11.56*side,3.97,0,1.07,8,1.13,ink)
    for(let k=0;k<3;k++)block(b,grid,11.56*side,2+k*.87,0,1.1,.58,1.16,accent)
    for(let s=0;s<length;s+=19) {
      if(jumps.some(c=>Math.abs(s-c.s)<3||Math.abs(s-c.s+advance)<3))continue
      const p=sample(s), x=side*((side>0?p.right:p.left)+.45)
      block(b,p,x,1.27,0,.105,1.58,.105,ink)
      block(b,p,x,1.89,0,.145,.42,.145,0xf24023)
      block(b,p,x,1.62,0,.145,.15,.145,0xffffff)
    }
  }
  // Keep grid markers understated on unsealed ground.
  const cell=(grid.left+grid.right)/50
  for(let i=0;i<2;i++)for(let j=0;j<50;j++) {
    const x=j*cell-grid.left, z=(i-1)*cell
    b.paint.quad(point(grid,x,.004,z),point(grid,x+cell,.004,z),
      point(grid,x+cell,.004,z+cell),point(grid,x,.004,z+cell),(i+j)%2?ink:0xfff8e7)
  }
  for(let seat=0;seat<7;seat++) {
    const x=seat%2?-3.42:3.42,z=2.8+8*seat
    b.paint.quad([x-1.3,.005,z],[x+1.3,.005,z],[x+1.3,.005,z+.14],[x-1.3,.005,z+.14],0xe8bd44)
  }
  function board(s,side,key,size,angle=0,setback=.58) {
    const p=sample(s), x=side*((side<0?p.left:p.right)+setback)
    block(b,p,x,1.63,0,.14,2.7,.14,ink)
    panel(b,key,p,x-.2*Math.sin(angle),2.49,.2*Math.cos(angle),size,size,angle)
  }
  for(const [turn,side,warning] of braking) {
    for(let d=warning;d>0;d-=50)board(turn-d,side,String(d),1.76)
  }
  // Keep the skyline open between the two striped poles at takeoff.
  for(const {s} of jumps) {
    const p=sample(s)
    for(const side of [-1,1]) {
      board(s-advance,side,'jump',2.24,side*.18,1.27)
      const x=side*((side<0?p.left:p.right)+.45)
      block(b,p,x,2.44,0,.29,3.3,.29,accent)
      for(let k=0;k<3;k++)block(b,p,x,1.92+k*.8,0,.31,.4,.31,0xfff8e7)
    }
  }
  for(const [s,side] of corners) {
    for(let i=-2;i<=2;i++)board(s+i*6,side,'bend'+side,1.68,side*.85)
  }
}

export function stageBatches(track,helpers) {
  const snow=track.surface==='snow', random=randomSequence(snow?513:87)
  const ground=snow?snowMap:gravelMap
  const detail={value:true}
  const material=snow?{}:{onBeforeCompile:reliefShader(detail)}
  const b={track,detail,occluders:[],sun:helpers.sun,...signage(track,snow),
    road:new Batch(snow?'Packed snow':'Sandy hardpack',ground(true,random),material),
    grass:new Batch(snow?'Powder':'Red sand',ground(false,random),material),
    wall:new Batch('Concrete barriers',barrierMap(snow,random)),
    shadows:new Batch('Barrier shadows',null,{transparent:true,depthWrite:false,opacity:.32,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
    props:new Batch('Stage furniture'),
    paint:new Batch('Timing line',null,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
  }
  surface(b,snow,helpers.point,random)
  markers(b,snow,helpers)
  stageLandscape(b,helpers)
  return b
}
