import * as T from 'three'
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js'

// Dimensions are in mm in the steering column's frame. The driver looks
// along +Z, so the left paddle is on the positive X side of the column.
const tau=2*Math.PI

function surface(width,height,value,grain){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(width,height)
  let seed=73
  for(let i=0;i<image.data.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const shade=value+grain*(seed/4294967296-.5)
    image.data[i]=shade;image.data[i+1]=shade+1;image.data[i+2]=shade+4;image.data[i+3]=255
  }
  ctx.putImageData(image,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return {ctx,map}
}

function binding(svj){
  const {ctx,map}=surface(2048,256,svj?29:33,svj?38:21)
  const thread='#d6d3c7'
  // Occlusion along the inner lip and a shallow highlight on the shoulders.
  const shade=ctx.createLinearGradient(0,0,0,128)
  shade.addColorStop(0,'#92969f00')
  shade.addColorStop(.25,'#92969f15')
  shade.addColorStop(.5,'#01020400')
  shade.addColorStop(1,'#01020488')
  ctx.fillStyle=shade;ctx.fillRect(0,0,2048,128)
  // A full circumference in U, with the 12 o'clock inlay at its midpoint.
  for(const x of [512,1536]){
    ctx.fillStyle='rgba(0,0,0,.27)';ctx.fillRect(x-240,0,480,256)
    if(!svj){
      // Batch each field of perforations into two passes at load time.
      for(const [color,dy,r] of [['#38393b',1,1.9],['#050608',0,1.8]]){
        ctx.fillStyle=color;ctx.beginPath()
        for(let y=0;y<256;y+=8){
          for(let j=x-235+y%16/2;j<x+238;j+=8){
            ctx.moveTo(j+r,y+dy);ctx.arc(j,y+dy,r,0,tau)
          }
        }
        ctx.fill()
      }
    }
    for(const seam of [x-240,x+240]){
      ctx.fillStyle='#090a0b';ctx.fillRect(seam-3,0,6,256)
      ctx.fillStyle='#404043';ctx.fillRect(seam+3,0,2,256)
    }
  }
  if(svj){
    for(const [y,height] of [[0,104],[148,108]]){
      ctx.fillStyle='#09090a';ctx.fillRect(1010,y,28,height)
      ctx.fillStyle=thread;ctx.fillRect(1013,y,22,height)
    }
  }
  ctx.fillStyle='#0a0a0a';ctx.fillRect(0,103,2048,11)
  ctx.strokeStyle=thread;ctx.lineWidth=1.8
  ctx.beginPath()
  for(let x=0;x<2048;x+=16){
    const offset=Math.min(x,2048-x)
    if(offset<75||(offset>387&&offset<534))continue
    ctx.moveTo(x,103);ctx.lineTo(x+12,114)
    ctx.moveTo(x,114);ctx.lineTo(x+12,103)
  }
  ctx.stroke()
  return map
}

// Sweep a changing oval section around a flattened rim. The palm and
// thumb swells grow inwards to keep the outer grip diameter constant.
function rim(){
  const vertices=[],uv=[],triangles=[]
  const sections=144,sides=20
  for(let i=0;i<=sections;i++){
    const a=tau*(i/sections-.5),x=Math.sin(a),y=Math.cos(a)
    const thumb=Math.exp(-(((Math.abs(a)-1.19)/.18)**2))
    const grip=3*x**6+5*thumb
    const flat=156*y+139
    const dy=.5*(1+flat/Math.hypot(flat,7))
    const scale=Math.hypot(x*dy,y),nx=x*dy/scale,ny=y/scale
    for(let j=0;j<=sides;j++){
      const t=tau*j/sides,d=(18+grip)*Math.cos(t)-grip
      vertices.push(156*x+d*nx,-139+.5*(flat+Math.hypot(flat,7))+d*ny,
        -(20+grip/2)*Math.sin(t)-3*thumb)
      uv.push(i/sections,1-j/sides)
      if(i<sections&&j<sides){
        const k=i*(sides+1)+j,n=k+sides+1
        triangles.push(k,n,k+1,k+1,n,n+1)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(triangles)
  g.computeVertexNormals()
  return g
}

// Shared planar texture for the airbag cover, switches and lower spoke.
function controls(svj){
  const {ctx,map}=surface(1024,640,30,20)
  ctx.translate(512,160);ctx.scale(3.2,3.2)
  const shade=ctx.createRadialGradient(-5,-24,9,0,0,84)
  shade.addColorStop(0,'#63615d42');shade.addColorStop(1,'#05070c55')
  ctx.fillStyle=shade;ctx.fillRect(-82,-46,164,159)
  // The centre of the lower spoke is exposed carbon weave.
  for(let row=0;row<36;row++){
    for(let col=-16;col<16;col++){
      const x=col*2.5,y=81+row*2
      if(y<105-Math.abs(x)*.51)continue
      ctx.fillStyle=((row+col)&2)?'#1a1b1d':'#2a2b2e'
      ctx.fillRect(x,y,2.5,2)
    }
  }
  if(!svj){
    const colors=['#009356','#efeddf','#d62d33']
    colors.forEach((color,i)=>{
      ctx.fillStyle=color;ctx.fillRect((i-1.5)*10,115,10,4)
    })
  }
  ctx.textAlign='center'
  ctx.font='bold 5px Arial'
  ctx.fillStyle='#101113';ctx.fillText('AIRBAG',0,65)
  for(const s of [-1,1]){
    ctx.fillStyle='#101114'
    ctx.fillRect(100*s-16,-3,32,47)
    ctx.fillStyle='#e8ecf0'
    ctx.fillText(s<0?'▲':'+',s*102,6)
    ctx.fillText(s<0?'▼':'−',s*102,24)
    if(s<0)ctx.fillText('MODE',s*102,37)
    else{
      ctx.strokeStyle='#ebedf2';ctx.lineWidth=1
      ctx.stroke(new Path2D('M98 36v-2a3 3 0 0 1 6 0v2h-1v2h-3M99 34v2M106 33q2 2 0 4'))
    }
    ctx.save()
    ctx.translate(s*44,3);ctx.scale(s,1)
    ctx.lineWidth=.7;ctx.strokeStyle='#101113'
    ctx.stroke(new Path2D('M-4 -1h3l3 -2v6l-3 -2h-3zM4 -2q2 2 0 4'))
    ctx.restore()
  }
  // A recessed enamel shield with a small gilt bull.
  const gold=ctx.createLinearGradient(-16,-15,16,16)
  gold.addColorStop(0,'#d49024');gold.addColorStop(.42,'#ffe38a');gold.addColorStop(1,'#bf7919')
  const shield=new Path2D('M-17 -19Q0 -26 17 -19Q19 1 0 17Q-19 1 -17 -19Z')
  ctx.fillStyle='#060608';ctx.fill(shield)
  ctx.strokeStyle='#0d0d0d';ctx.lineWidth=4;ctx.stroke(shield)
  ctx.strokeStyle=gold;ctx.lineWidth=1.6;ctx.stroke(shield)
  ctx.fillStyle=gold;ctx.font='900 4px Arial';ctx.fillText('LAMBORGHINI',0,-15,28)
  ctx.fill(new Path2D('M-11 1L-10 -1L-8 -2Q-8 -10 -3 -10L6 -8Q12 -8 9 -2L8 0L9 3L7 2L6 -2L3 2L1 1L4 -3Q0 -1 -3 -1L-1 3L-4 8H-6L-4 3L-6 0L-7 4L-11 5L-8 0L-8 2L-11 3Z'))
  ctx.lineWidth=1
  ctx.stroke(new Path2D('M-9 -1Q-14 -1 -13 -6M-9 -1Q-5 -2 -5 -5M9 -7Q6 -11 10 -11Q16 -11 12 -4'))
  ctx.strokeStyle='#6b4612'
  ctx.stroke(new Path2D('M-1 -9Q-4 -8 -4 -4L-6 -2M6 -7Q3 -7 3 -4M-7 0L-9 1'))
  return map
}

// Bevelled parts are batched by finish, keeping the fixed paddles separate
// from everything that turns. Faces are defined in the driver's view.
function part(batch,points,z,depth,bevel=1){
  const contour=points.map(([x,y])=>new T.Vector2(-x,y))
  const shape=new T.Shape()
  if(bevel>=2){
    // Ease the larger corners of the castings while preserving sharp trim.
    const n=contour.length
    contour.forEach((p,i)=>{
      const a=p.clone().lerp(contour[(i+n-1)%n],.15)
      const b=p.clone().lerp(contour[(i+1)%n],.15)
      if(i===0)shape.moveTo(a.x,a.y)
      else shape.lineTo(a.x,a.y)
      shape.quadraticCurveTo(p.x,p.y,b.x,b.y)
    })
  }else shape.setFromPoints(contour)
  const g=new T.ExtrudeGeometry(shape,{depth,curveSegments:3,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel})
  g.translate(0,0,z)
  const {position,uv}=g.attributes
  for(let i=0;i<position.count;i++)
    uv.setXY(i,.5-position.getX(i)/320,(position.getY(i)+150)/200)
  batch.push(g)
}

function assemble(group,batch,options){
  group.add(new T.Mesh(mergeGeometries(batch),new T.MeshStandardMaterial(options)))
}

export function lamborghiniWheel(spec){
  const wheel=new T.Group(),paddles=new T.Group(),svj=spec.id==='aventador'
  wheel.scale.setScalar(.001);paddles.scale.setScalar(.001)
  const leather=[],spokes=[],alloy=[],blades=[],mounts=[]
  const metal={color:0xaaa9ad,roughness:.31,metalness:.66}
  const carbon={color:0x1b1e22,roughness:.34,metalness:.44}
  wheel.add(new T.Mesh(rim(),new T.MeshStandardMaterial({
    map:binding(svj),roughness:svj?.93:.69,envMapIntensity:.55
  })))
  const hub=[[0,40],[50,33],[68,15],[62,-39],[46,-70],[0,-98],[-46,-70],[-62,-39],[-68,15],[-50,33]]
  part(spokes,hub,-10,48,6)
  part(leather,hub,-18,8,4)
  part(leather,[[0,34],[46,26],[59,11],[54,-34],[39,-63],[0,-87],[-39,-63],[-54,-34],[-59,11],[-46,26]],-24,7,4)
  part(spokes,[[-48,-60],[48,-60],[28,-143],[-28,-143]],3,21,3)
  part(alloy,[[-40,-73],[0,-97],[40,-73],[24,-140],[0,-133],[-24,-140]],-2,6,1)
  part(leather,[[-34,-81],[0,-100],[34,-81],[21,-137],[0,-130],[-21,-137]],-5,4)
  if(!svj)mounts.push(new T.CylinderGeometry(47,52,108,32).rotateX(Math.PI/2)
    .translate(0,0,86).toNonIndexed())
  for(const s of [-1,1]){
    const side=points=>points.map(([x,y])=>[x*s,y])
    part(spokes,side([[46,16],[143,3],[146,-29],[57,-56]]),1,24,4)
    part(alloy,side([[68,10],[117,3],[127,-10],[119,-39],[64,-51]]),-4,8,1.6)
    part(spokes,side([[67,8],[116,1],[124,-10],[117,-37],[65,-48]]),-7,5)
    part(leather,side([[87,1],[113,0],[119,-8],[112,-26],[86,-26]]),-10,3)
    part(leather,side([[87,-29],[112,-29],[111,-39],[87,-42]]),-10,3)
    part(alloy,side([[90,-10],[114,-10],[114,-17],[90,-17]]),-12,4)
    part(spokes,side([[92,-9],[112,-9],[112,-18],[92,-18]]),-13,2)
    for(let x=94;x<=110;x+=2)
      part(alloy,side([[x,-10],[x+.5,-10],[x+.5,-17],[x,-17]]),-14.4,.6,.1)

    // Fixed mounting arms, paddle blades and raised shift marks.
    part(mounts,side([[7,17],[124,3],[126,-28],[7,-26]]),66,16,2)
    part(blades,side([[106,74],[118,76],[134,42],[140,5],[126,-65],[113,-62],[115,24]]),54,12,1)
    part(mounts,side([[108,73],[117,74],[132,41],[138,5],[125,-63],[115,-61],[117,24]]),52,4)
    part(blades,side([[115,43],[125,43],[125,41],[115,41]]),50,3,.3)
    if(s>0)part(blades,side([[119,48],[121,48],[121,36],[119,36]]),49.8,3,.3)
  }
  assemble(wheel,leather,{map:controls(svj),roughness:.83,envMapIntensity:.48})
  assemble(wheel,spokes,carbon)
  assemble(wheel,alloy,metal)
  assemble(paddles,blades,metal)
  assemble(paddles,mounts,carbon)
  return {wheel,paddles}
}
