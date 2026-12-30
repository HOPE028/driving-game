import {tactileTile} from './gotham-viaduct.js'
import {Batch,texture} from './scenery.js'
import {offset,vacant} from './gotham-network.js'
import {landAt,beachAt} from './gotham-geography.js'

// Each icon occupies one cell. Sampling the lights never dirties a
// canvas while driving. The signal clock is the one used by traffic.
export function pedestrianSignals(clock){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=384
  const c=canvas.getContext('2d')
  c.fillStyle='#0a1016'
  c.fillRect(0,0,512,384)
  function stroke(color,width,...line){
    c.strokeStyle=color
    c.lineWidth=width
    c.beginPath()
    for(let i=0;i<line.length;i+=2)c.lineTo(line[i],line[i+1])
    c.stroke()
  }
  c.lineCap=c.lineJoin='round'
  const white='#ebfcff',stop='#ff651d'
  stroke(white,22,74,18,74,19)
  stroke(white,17,66,38,57,75)
  stroke(white,11,35,63,41,47,61,38,81,57,96,60)
  stroke(white,14,30,110,55,73,77,86,83,110)
  c.save()
  c.translate(128,0)
  for(let i=0;i<4;i++)stroke(stop,13,43+i*16,22+Math.abs(i-1)*7,43+i*16,74)
  stroke(stop,14,19,57,49,87)
  stroke(stop,49,67,70,67,82)
  stroke(stop,30,53,98,78,98)
  c.restore()
  c.font='bold 109px monospace'
  c.textAlign='center'
  c.fillStyle='#ffac3e'
  for(let i=0;i<10;i++)c.fillText(String(i),((i+2)%4+.5)*128,104+128*Math.floor((i+2)/4))
  return new Batch('Gotham · pedestrian countdowns',texture(c,2),{
    onBeforeCompile(shader){
      shader.uniforms.walkTime=clock
      shader.fragmentShader='uniform float walkTime;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        float phase=mod(walkTime+floor(vMapUv.y),28.);
        bool walking=phase>=14.&&phase<19.;
        bool clearing=phase>=19.&&phase<26.;
        vec2 p=fract(vMapUv);
        float cell=walking?0.:1.;
        if(clearing){
          p.x=2.*p.x;
          if(p.x>=1.){
            cell=2.+ceil(26.-phase);
            p.x-=1.;
          }
          p.y=1.32*(p.y-.5)+.5;
        }else p.x=1.38*(p.x-.5)+.5;
        vec2 origin=vec2(mod(cell,4.),2.-floor(cell/4.));
        vec2 uv=(origin+clamp(p,.014,.986))/vec2(4.,3.);
        vec3 glyph=textureGrad(map,uv,dFdx(vMapUv)*.4,dFdy(vMapUv)/3.).rgb;
        float gap=length(fract(p*29.)-.5);
        float lamp=mix(1.6-.65*smoothstep(.25,.49,gap),1.,smoothstep(.018,.095,fwidth(vMapUv.x)));
        if(clearing&&cell==1.&&fract(phase)>.57)lamp*=.15;
        diffuseColor.rgb=vMapUv.x<0.?vec3(.008):glyph*lamp;
      `)
    }
  })
}

const corners=new WeakMap()
// A countdown only makes sense where the other phase runs along the
// crossing. Keep complex junctions on their own three-plus phase plan.
export function walkSites(network,a){
  if(!a.zebra||a.node.phaseCount!==2||a.node.legs>4)return []
  if(corners.has(a))return corners.get(a)
  const positions=[],{point:p,road,dir}=a
  corners.set(a,positions)
  const cross=a.node.heads.some(h=>h.axis!==a.axis&&Math.abs(h.nx*a.nx+h.nz*a.nz)<.49)
  if(!cross)return positions
  for(const side of [-1,1]){
    // Beyond the blister paving, with a lateral escape route on both
    // the road and building side. Avoid poles in an adjoining slip.
    for(const d of [.65,4.12]){
      const u=side*(road.width+1.19)
      const {x,z}=offset(p,u*dir,d*dir)
      if(!landAt(x,z)||beachAt(x,z)||!vacant(network,x,z,.5,0,3.4))continue
      positions.push({x,z,u,d,side})
      break
    }
  }
  return positions
}

export function walkCorners(b,network,a,p){
  const {width}=a.road,steel=b.hardware,iron=0x303845
  if(!a.zebra)return
  if(b.ultra)for(const side of [-1,1]){
    const u=side*(width+.86)
    const [x,,z]=p.at(u,0,2.39)
    if(!landAt(x,z)||!vacant(network,x,z,.34,0,.08))continue
    p.strip(b.metal,u,2.39,1.61,2.59,.021,0xada799)
    for(let j=0;j<5;j++)p.strip(b.metal,u-.218*side,1.45+j*.47,.601,.467,.033,0xffefdb,tactileTile)
  }
  for(const {x,z,u,d,side} of walkSites(network,a)){
    const {point:q,dir}=a
    const f=b.frame(x,z,-dir*side*q.nz,dir*side*q.nx)
    function draw(){
      f.box(0,1.36,0,.112,2.72,.112,iron,steel)
      f.box(0,.219,0,.27,.437,.27,0x4c5157,steel)
      if(b.ultra){
        f.box(0,1.176,-.11,.157,.243,.112,0xe0a846,steel)
        f.wall(steel,0,1.176,-.174,.074,.092,undefined,iron)
      }
      f.box(0,2.511,0,.789,.614,.213,0xd08632,steel)
      f.box(0,2.823,-.096,.834,.065,.428,iron,steel)
      f.box(0,2.51,-.132,.743,.556,.082,iron,steel)
      const row=(a.node.signalOffset+28-14*a.axis)%28
      f.wall(b.walkLights,0,2.51,-.181,.693,.502,[.005,row+.005,.995,row+.995])
      if(b.ultra)for(const sign of [-1,1])f.box(sign*.309,2.511,.113,.038,.515,.067,iron,steel)
    }
    if(b.post)b.post('crossing',x,z,.28,2.86,[steel,b.walkLights],draw)
    else draw()
    p.strip(b.metal,u,d,.398,.389,.015,0x655f5a)
  }
}
