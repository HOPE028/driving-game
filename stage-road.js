import {gravelMap,reliefShader} from './stage-gravel.js'
import { Batch, randomSequence, texture } from './scenery.js'
import { stageLandscape } from './stage-landscape.js'
import { trackInfo } from './tracks.js'

// Both roads are compacted granular material. A broad, scuffed centre and
// several overlapping pairs of ruts follow the road UVs through each bend.
// Loose shoulders and terrain use a separate, untracked version of the tile.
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
        light+=Math.max(0,(d-368)/7)
        for (const rut of [74,110,230,266]) {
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
  for(const side of [-1,1]) {
    const x=side<0 ? 1536 : 1792
    panel('bend'+side,x,256,256,256,ink)
    ctx.fillStyle='#ffbe2c'
    ctx.beginPath()
    for(const [u,v] of [[78,-105],[-15,-105],[-97,0],[-15,105],[78,105],[-3,0]]) {
      ctx.lineTo(x+128+side*u,384+v)
    }
    ctx.fill()
  }
  return {regions, signs:new Batch('Stage boards',texture(ctx))}
}

function surface(b,snow,point,random) {
  const {centerline:line,length}=b.track, n=line.length
  const tiles=Math.round(length/16)
  const bank=line.map(p=>1.03+.15*Math.sin(p.s*2*Math.PI*84/length)+random()*.21)
  for(let i=0;i<n;i++) {
    const j=(i+1)%n, a=line[i], c=line[j]
    const v=a.s*tiles/length, end=(c.s||length)*tiles/length
    // Subdivide the graded road laterally to keep the contact shadows flush.
    for(let col=0;col<4;col++) {
      const l=col/4,r=(col+1)/4
      b.road.quad(point(a,a.halfWidth*(l*2-1),0),point(a,a.halfWidth*(r*2-1),0),
        point(c,c.halfWidth*(r*2-1),0),point(c,c.halfWidth*(l*2-1),0),0xffffff,[l,v,r,end])
    }
    for(const side of [-1,1]) {
      const d=side<0?a.left:a.right, f=side<0?c.left:c.right
      const toe=point(a,side*d,0), next=point(c,side*f,0)
      const inner=point(a,side*(d+.34),bank[i]), outer=point(c,side*(f+.34),bank[j])
      const light=.66+side*.17*(.8*a.nx+.58*a.nz)
      // Match the UV at each cross section as the runoff changes width.
      b.grass.quad(point(a,side*a.halfWidth,0),point(c,side*c.halfWidth,0),next,toe,
        0xffffff,[v,0,end,(f-c.halfWidth)/10],snow?.94:.87)
      b.grass.uv[b.grass.uv.length-1]=(d-a.halfWidth)/10
      // The foot of the bank is the collision plane. A dark toe and a
      // scalloped sunlit crown make the limits legible even in the rain.
      b.grass.quad(toe,next,outer,inner,snow?0xb0c8df:0xc7906c,[v,.1,end,.2],light)
      const top=point(a,side*(d+.96),bank[i]+.07), far=point(c,side*(f+.96),bank[j]+.07)
      b.grass.quad(inner,outer,far,top,0xffffff,[v,.2,end,.25],1.1)
      b.grass.quad(top,far,point(c,side*(f+2),.08),point(a,side*(d+2),.08),
        0xffffff,[v,.25,end,.39],1.3-light)
    }
  }
}

function markers(b,snow,{block,panel,point}) {
  const {sample,length,braking,corners}=b.track
  const ink=0x172332, accent=snow?0x079cc6:0xe44221
  const grid=sample(0)
  block(b,grid,0,6.65,0,23,2.65,1,ink)
  for(const side of [-1,1]) {
    panel(b,'gate',grid,0,6.65,side*.51,22.94,2.62,side<0?Math.PI:0)
    block(b,grid,11.44*side,3.97,0,1.07,8,1.13,ink)
    for(let k=0;k<3;k++)block(b,grid,11.44*side,2+k*.87,0,1.1,.58,1.16,accent)
    for(let s=0;s<length;s+=19) {
      const p=sample(s), x=side*((side>0?p.right:p.left)+.45)
      block(b,p,x,1.27,0,.105,1.58,.105,ink)
      block(b,p,x,1.89,0,.145,.42,.145,0xf24023)
      block(b,p,x,1.62,0,.145,.15,.145,0xffffff)
    }
  }
  // Keep grid markers understated on unsealed ground.
  for(let i=0;i<2;i++)for(let j=0;j<32;j++) {
    const x=(j-16)*.4375, z=(i-1)*.43
    b.paint.quad(point(grid,x,.004,z),point(grid,x+.438,.004,z),
      point(grid,x+.438,.004,z+.43),point(grid,x,.004,z+.43),(i+j)%2?ink:0xfff8e7)
  }
  for(let seat=0;seat<7;seat++) {
    const x=seat%2?-3.42:3.42,z=2.8+8*seat
    b.paint.quad([x-1.3,.005,z],[x+1.3,.005,z],[x+1.3,.005,z+.14],[x-1.3,.005,z+.14],0xe8bd44)
  }
  function board(s,side,key,size,angle=0) {
    const p=sample(s), x=side*((side<0?p.left:p.right)+.58)
    block(b,p,x,1.63,0,.14,2.7,.14,ink)
    panel(b,key,p,x-.2*Math.sin(angle),2.49,.2*Math.cos(angle),size,size,angle)
  }
  for(const [turn,side,warning] of braking) {
    for(let d=warning;d>0;d-=50)board(turn-d,side,String(d),1.76)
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
    props:new Batch('Stage furniture'),
    paint:new Batch('Timing line',null,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
  }
  surface(b,snow,helpers.point,random)
  markers(b,snow,helpers)
  stageLandscape(b,helpers)
  return b
}
