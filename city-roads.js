import {DataTexture,SRGBColorSpace} from './vendor/three.core.min.js'
import {Batch} from './scenery.js'
import {city} from './city-layout.js'
import {exits} from './city-routes.js'
import {signalPhase,signalised,stopLine} from './city-traffic.js'
import {routeSign} from './city-art.js'

const white=0xf7f3e7,amber=0xf7a234,steel=0x777f87
const sides=[-1,1]

// One texel per lamp. Even the opposing approaches at a junction read
// the same three texels. Repaint only on a change of phase.
export function signals(b,layout=city){
  const rows=layout.nodes.reduce((count,n)=>count+(n.phaseCount??2),0)
  const data=new Uint8Array(3*rows*4)
  const map=new DataTexture(data,3,rows)
  map.colorSpace=SRGBColorSpace
  b.signals=new Batch('City · traffic lights',map,{
    onBeforeCompile(shader){
      // Louvered lenses face their own incoming traffic. At diagonal
      // intersections an adjacent green must not look like permission
      // to drive straight through a red.
      const varying='varying vec3 lensView;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlensView=cameraPosition-position;')
      shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 led=fract(vMapUv)*2.-1.;
        float r=length(led);
        float footprint=max(fwidth(led.x),fwidth(led.y));
        float blur=clamp(footprint,.015,.15);
        vec3 facing=cross(dFdx(lensView),dFdy(lensView));
        vec2 index=floor(vMapUv);
        #ifdef COUNTY_SIGNAL
          // The rolled visor shares the texel and phase of its own lamp.
          // Its underside picks up a little spill, the outside stays dark.
          bool visor=index.x>=3.;
          if(visor)index.x-=3.;
        #endif
        vec2 address=(index+.5)/vec2(textureSize(map,0));
        vec3 lamp=vMapUv.x<0.?vec3(.014):texture2D(map,address).rgb;
        #ifdef COUNTY_SIGNAL
          if(visor){
            float inside=gl_FrontFacing?1.:0.;
            float spill=inside*pow(1.-fract(vMapUv.y),1.6);
            diffuseColor.rgb=vec3(.016,.024,.037)+lamp*spill*.37;
          }else{
        #endif
        if(r>1.)discard;
        float angle=abs(dot(normalize(facing.xz),normalize(lensView.xz)));
        lamp=mix(vec3(.022),lamp,smoothstep(.91,.974,angle));
        float hot=smoothstep(.1,.6,max(max(lamp.r,lamp.g),lamp.b));
        #ifdef COUNTY_SIGNAL
          // Small, staggered diode cups below curved glass. Average the
          // lattice away once a diode drops below two screen pixels.
          vec2 cups=led*7.2;
          cups.x+=.5*mod(floor(cups.y),2.);
          float dotRadius=length(fract(cups)-.5);
          float diode=1.-smoothstep(.21,.41,dotRadius);
          float grid=mix(.36+1.95*diode,1.,smoothstep(.024,.076,footprint));
          float rim=1.-smoothstep(.88-blur,.88+blur,r);
          float ridge=exp(-175.*pow(abs(r-.91),2.));
          float glint=exp(-31.*abs(r-.75))*smoothstep(.1,.85,led.y);
          float sky=smoothstep(.15,.69,led.y-.14*led.x);
          vec3 lens=lamp*grid*mix(.45,2.34,hot)*(1.22-.76*r*r);
          lens+=vec3(.036,.05,.061)*(sky*(1.-.73*hot)+glint);
          lens+=hot*vec3(.19,.164,.14)*exp(-5.*r*r);
          vec3 bezel=vec3(.011,.017,.024)+ridge*(vec3(.062,.077,.10)*(.74+.52*led.y)+.24*lamp);
          diffuseColor.rgb=mix(bezel,lens,rim);
          }
        #else
        vec2 dotPos=fract(led*8.)-.5;
        float diode=1.-smoothstep(.24,.41,length(dotPos));
        float grid=mix(.42+1.23*diode,1.,smoothstep(.023,.108,footprint));
        float rim=1.-smoothstep(.89-blur,.89+blur,r);
        vec3 lens=lamp*grid*(1.78-.84*r*r);
        lens+=vec3(.047)*pow(max(0.,led.y),2.)*(1.-hot);
        lens+=.48*hot*lamp*exp(-4.7*r*r);
        vec3 bezel=vec3(.02,.026,.037)*(.95+.6*led.y)+.08*lamp;
        diffuseColor.rgb=mix(bezel,lens,rim);
        #endif
      `)
    }
  })
  if(b.ultra&&b.fabric)b.signals.mat.defines={COUNTY_SIGNAL:1}
  const states=[]
  const colors={
    green:[20,255,186,255,52,45,37,255,57,36,38,255],
    amber:[24,46,46,255,255,179,18,255,57,36,38,255],
    red:[24,46,46,255,52,45,37,255,255,43,21,255]
  }
  return time=>{
    let changed=false
    for(const node of layout.nodes)for(let k=0;k<(node.phaseCount??2);k++){
      const axis=node.phaseCount?k:k===0?'x':'z'
      const i=(node.firstRow??node.id*2)+k
      const phase=signalPhase(node,axis,time)
      if(states[i]===phase)continue
      states[i]=phase
      data.set(colors[phase],i*12)
      changed=true
    }
    if(changed)map.needsUpdate=true
  }
}

function crossing(b,p,node,axis,exit){
  const {box,wall,strip}=p
  for(let j=-7.5;j<8;j++){
    strip(b.paint,j,-10.4,.54,3.44,.006,white)
  }
  strip(b.paint,-4,-stopLine,7.52,.43,.006,white)
  if(!exit)for(const side of sides){
    strip(b.paint,side*8.52,-10.4,.6,3.44,.158,0xf3be41)
  }
  // Japanese horizontal heads face inbound drivers from the far curb.
  // Each approach has its own pole at the left corner of the crossing.
  const pole=(exit?.halfWidth??city.halfWidth)+1
  p.fixture('signal',-pole,pole,.28,.28,6.3,[b.props,b.signals,b.city],joint=>{
    box(-pole,3.85,pole,.19,4.9,.19,steel)
    box(-pole,.425,pole,.28,.55,.28,0x585c5a)
    box(-pole,1.05,pole,.28,.7,.28,0x585c5a)
    joint()
    box(-(pole+4.2)/2,5.91,pole,pole-4,.13,.13,steel)
    box(-4.25,5.63,pole,.11,.56,.12,steel)
    box(-4.25,5.34,pole,1.68,.65,.33,0xced2cd)
    box(-4.25,5.35,pole-.186,1.58,.56,.07,0x1c2631)
    box(-4.25,5.65,pole-.21,1.68,.054,.45,0x3b4344)
    const row=node.id*2+(axis==='z'?1:0)
    for(let i=0;i<3;i++){
      const x=-4.75+i*.5
      wall(b.signals,x,5.35,pole-.23,.44,.44,[i+.01,row+.01,i+.99,row+.99])
    }
    box(-7,5.3,pole,2.94,1.13,.16,0x8898a5)
    wall(b.city,-7,5.3,pole-.09,2.88,1.09,routeSign(node,axis))
  })
}

export function arrow(p,b,lane,straight,turn){
  const {strip,at}=p
  const y=.007,t=-22
  const fill=(a,c,d,e=d)=>b.paint.quad(a,c,d,e,white)
  strip(b.paint,lane,t-.87,.18,2.26,y,white)
  if(straight){
    strip(b.paint,lane,t+.56,.18,1.18,y,white)
    fill(at(lane-.5,y,t+.82),at(lane+.5,y,t+.82),at(lane,y,t+2.25))
  }
  if(turn){
    const q=(x,z)=>at(lane+x*turn,y,t+z)
    fill(q(-.09,.15),q(.09,-.19),q(.91,.29),q(.8,.5))
    fill(q(.48,.6),q(.84,-.04),q(1.38,.72))
  }
}

export function cityRoads(b,frame){
  const light=signals(b)
  const links=city.nodes.map(()=>[])
  const half=city.halfWidth
  for(const {a,b:end} of city.roads){
    const dx=end.x-a.x,dz=end.z-a.z
    const length=Math.hypot(dx,dz)
    const fx=dx/length,fz=dz/length
    const {strip}=frame(a.x,a.z,-fz,fx)
    const span=length-2*half
    links[a.id].push([fx,fz])
    links[end.id].push([-fx,-fz])
    strip(b.road,0,length/2,2*half,span,0,0xf6f5ff,[0,0,1,span/15])
    for(const side of sides){
      strip(b.paint,side*7.54,length/2,.145,span,.005,white)
      strip(b.paint,side*7.9,length/2,.19,span,.004,0x8d8b87)
      strip(b.rubber,side*4,length/2,7.6,span,.002,0xffffff,[0,0,1,span/48])
      for(let d=17;d<length-16;d+=8){
        strip(b.paint,side*4,d,.145,3.8,.005,white)
      }
    }
    strip(b.paint,0,length/2,.2,length-2*stopLine,.005,amber)
  }
  for(const node of city.nodes){
    const roads=links[node.id]
    const exit=exits.find(e=>node.x+e.dx*half===e.x&&node.z+e.dz*half===e.z)
    if(exit)roads.push([exit.dx,exit.dz])
    const ground=frame(node.x,node.z,1,0)
    ground.strip(b.road,0,0,2*half,2*half,0,0xf6f5ff)
    for(const [dx,dz] of roads){
      const p=frame(node.x,node.z,dz,-dx)
      if(signalised(node)){
        crossing(b,p,node,dx?'x':'z',exit)
        const has=(x,z)=>roads.some(([a,c])=>a===x&&c===z)
        const straight=has(-dx,-dz)
        arrow(p,b,-2,straight,has(dz,-dx)?1:0)
        arrow(p,b,-6,straight,has(-dz,dx)?-1:0)
      }
    }
  }
  light(0)
  return light
}
