import {DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,RedFormat} from './vendor/three.core.min.js'
import {randomSequence} from './scenery.js'

// The surface grain runs through a whole junction in world coordinates.
// The second set of coordinates follows the road, in metres. All four
// corners carry their true offsets, even during a five to two lane taper.
// UVs on unmarked aprons are left in band zero. Each carriageway has 17
// bands for fading the wheel paths out at its junctions, before interpolation.
const lanes=4,pitch=64,levels=16
const clamp=x=>Math.max(0,Math.min(1,x))
const point=(p,w)=>[p.x+p.nx*w,p.y,p.z+p.nz*w]
const mix=(a,b,t)=>a+(b-a)*t
const edge=(a,b,t)=>t===0?a:t===1?b:a.map((x,i)=>mix(x,b[i],t))

export function wearingCourse(batch,seg,edges){
  const {a,b,road}=seg,{width:w,kind}=road
  const deck=kind==='highway',ramp=kind==='ramp'
  const single=ramp?road.lanes===1:road.oneWay||road.service
  const shift=single?2:0
  const l=-(a.left??w),r=a.right??w,L=-(b.left??w),R=b.right??w
  const A=point(a,l),B=point(a,r),C=point(b,R),D=point(b,L)
  const band=power=>pitch*(1+(deck?levels+1:0)+Math.round(power*levels))+shift
  let startWeight,endWeight
  function lay(start,stop,power,finish){
    if(start===0&&startWeight!==undefined)power=startWeight
    if(stop===1&&endWeight!==undefined)finish=endWeight
    const m=band(power),n=band(finish)
    const lo=mix(a.s,b.s,start),hi=mix(a.s,b.s,stop)
    batch.quad(edge(A,D,start),edge(B,C,start),edge(B,C,stop),edge(A,D,stop),0xffffff,
      [m+mix(l,L,start),lo,m+mix(r,R,start),hi])
    if(m!==n||l!==L||r!==R){
      const uv=batch.uv
      uv[uv.length-4]=n+mix(r,R,stop)
      uv[uv.length-2]=n+mix(l,L,stop)
    }
  }
  if(deck)return lay(0,1,1,1)
  if(ramp){
    // Hold the original two triangles on a hill so a wheel can never
    // float above a split face. Stop short of the shared fork pavement.
    const strength=s=>clamp((Math.min(s,road.length-s)-16)/21)
    return lay(0,1,strength(a.s),strength(b.s))
  }
  if(!edges)return lay(0,1,1,1)
  // Carry the road colour across a crossing. Derive the actual limits
  // of the wheel paths from the same polygons that interrupt the kerbs.
  // Extend the clear test past both ends so the 8 m fade continues
  // when the neighbouring segment owns one end of the crossing.
  // Both segments that share a bend must agree on the wear at the join.
  // Use the common tangent, even when the adjacent chords have different
  // directions. A separate tile can reproduce the same boundary alone.
  function weight(p){
    const along=d=>({x:p.x+p.nz*d,z:p.z-p.nx*d,s:p.s+d,nx:p.nx,nz:p.nz})
    const visible=edges(along(-8),along(8),0,w+.24)
    for(let i=0;i<visible.length;i+=2){
      if(visible[i]<=.5&&visible[i+1]>=.5)return 2*Math.min(.5-visible[i],visible[i+1]-.5)
    }
    return 0
  }
  startWeight=weight(a)
  endWeight=weight(b)
  const length=b.s-a.s,pad=8/length
  const ext=t=>({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),nx:a.nx,nz:a.nz,s:a.s+t*length})
  const visible=edges(ext(-pad),ext(1+pad),0,w+.24)
  function slice(x,y,p,q){
    const s=clamp(x),t=clamp(y)
    if(t<=s)return
    lay(s,t,mix(p,q,(s-x)/(y-x)),mix(p,q,(t-x)/(y-x)))
  }
  let end=0
  for(let i=0;i<visible.length;i+=2){
    const s=mix(-pad,1+pad,visible[i]),t=mix(-pad,1+pad,visible[i+1])
    slice(end,s,0,0)
    const first=visible[i]===0?s:Math.min(s+pad,t)
    const last=visible[i+1]===1?t:Math.max(s,t-pad)
    const mid=(s+t)/2,intensity=Math.min(1,(t-s)/(2*pad))
    if(first>last){
      slice(s,mid,0,intensity)
      slice(mid,t,intensity,0)
    }else{
      slice(s,first,0,1)
      slice(first,last,1,1)
      slice(last,t,1,0)
    }
    end=t
  }
  slice(end,1,0,0)
}

// Four lanes of rolled asphalt in one single-channel mask. Two wide
// wheel paths share fine longitudinal scoring, tar repairs and patches.
// The greys are relative reflectance about a neutral value of 192.
export function trafficFilm(){
  const width=1024,height=2048
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const random=randomSequence(7259),span=width/lanes
  c.fillStyle='#c0c0c0'
  c.fillRect(0,0,width,height)
  function mark(x,y,W,H,colour,halo=0){
    if(halo){
      c.shadowBlur=halo
      c.shadowColor=colour
    }
    c.fillStyle=colour
    for(const j of y+H+halo>height?[0,-height]:[0])c.fillRect(x,y+j,W,H)
    c.shadowBlur=0
  }
  function crack(x,y,dx,dy,n,spread,patch){
    c.beginPath()
    c.moveTo(x,y)
    for(let j=1;j<=n;j++){
      const noise=random()-.5
      c.lineTo(x+j*dx+dy*noise*spread,y+j*dy-dx*noise*spread)
    }
    c.lineWidth=patch?4.7:2.82
    c.strokeStyle=patch?'#18181834':'#1818181f'
    c.stroke()
    c.lineWidth=patch?2.1:.91
    c.strokeStyle='#18181866'
    c.stroke()
    for(let i=0;i<n;i+=3){
      const h=8+random()*31
      c.fillStyle='#20202021'
      c.fillRect(x+i*dx-1,y+i*dy,1.47,h)
    }
  }
  for(let j=0;j<lanes;j++){
    const centre=span*(j+.5)
    // A narrow construction joint and the ribbon left by a paving pass.
    c.fillStyle=['#bcbcbc','#c6c6c6','#bebebe','#c3c3c3'][j]
    c.fillRect(j*span,0,span,height)
    crack(j*span+6.5,0,0,8,256,.33,false)
    for(const dir of [-1,1]){
      const x=centre+dir*51
      const shadow=c.createLinearGradient(x-49,0,x+49,0)
      for(const [s,a] of [[0,0],[.22,.059],[.39,.149],[.57,.166],[.81,.035],[1,0]]){
        shadow.addColorStop(s,'rgba(17,17,17,'+a+')')
      }
      mark(x-49,0,98,height,shadow)
      for(let i=0;i<97;i++){
        const x0=x+(random()+random()-1)*38,y=random()*height
        const light=random()<.23
        mark(x0,y,.65+random()*3,34+random()*374,light?'#f5f5f519':'#15151511')
      }
    }
    for(let i=0;i<10;i++){
      const x=centre+(random()-.5)*61,y=random()*height
      const h=16+random()*321
      mark(x,y,random()*5+1,h,'#2727270a',2)
    }
    for(let i=0;i<17;i++){
      const x=centre+85*(i%2?1:-1)+(random()-.5)*34
      const y=22+random()*(height-158)
      crack(x,y,(random()-.4)*2,4.1,5+Math.floor(18*random()),1.07,i%6===0)
      if(i%9===0)crack(x,y,-4.6*Math.sign(x-centre),1.32,14+Math.floor(29*random()),1.77,false)
    }
    if(j===1||j===3){
      const x=centre-104+random()*97,y=j===1?213:1084
      const w=58+random()*63,h=42+random()*86
      mark(x,y,w,h,j===1?'#20202028':'#39393933')
      for(const s of [0,1]){
        crack(x,y+s*h,w/21,0,21,.46,true)
        crack(x+s*w,y,0,h/26,26,.49,true)
      }
    }
  }
  const rgba=c.getImageData(0,0,width,height).data
  const film=new Uint8Array(width*height)
  for(let i=0,j=0;i<film.length;i++,j+=4)film[i]=rgba[j]
  canvas.width=canvas.height=1
  const tex=new DataTexture(film,width,height,RedFormat)
  tex.wrapS=tex.wrapT=RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=LinearMipmapLinearFilter
  tex.magFilter=LinearFilter
  tex.anisotropy=4
  tex.needsUpdate=true
  return tex
}

export const trafficCoordinates=`
  float band=floor(uv.x/${pitch}.+.5);
  float freeway=step(${levels+2}.,band);
  float power=clamp((band-1.-freeway*${levels+1}.)/${levels}.,0.,1.);
  wheelPath=vec4(uv.x-band*${pitch}.,uv.y,freeway*.49,power);
`
export const asphaltFilm=`
  // A single texture read for both tyre tracks, including on the long
  // curves over the water. Keep reflections visible in the low spots.
  float lateral=wheelPath.x-sign(wheelPath.x)*wheelPath.z;
  float along=wheelPath.y+street.x*.081-street.z*.064;
  float patina=texture2D(trafficMap,vec2(lateral/16.,along/64.)).r;
  float strength=wheelPath.w*(1.-smoothstep(48.,157.,length(localSurface)));
  float tyre=clamp((patina-.753)*1.46,-.68,.16);
  outgoingLight*=1.+strength*tyre;
`

export const markingFilm=`
  // Pebbles showing through the thermoplastic are much smaller than a
  // stop stripe. Preserve the lettering contrast as pixels get wider.
  float grit=texture2D(asphaltMap,street.xz*.486).r;
  float spots=texture2D(concreteMap,street.xz*.41).g;
  float loss=1.-smoothstep(.031,.081,grit+spots*.053);
  float coat=clamp(.864+grit*1.24+.16*spots-.7*loss,.22,1.23);
  outgoingLight*=mix(.941,coat,1.-smoothstep(11.,72.,length(localSurface)));
`
