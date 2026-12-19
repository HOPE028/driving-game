import * as T from 'three'
import {texture} from './scenery.js'
import {grandstand} from './monaco-audio.js'
import {track} from './audio-nodes.js'

// Same cloth artwork for the waving pennants and the flags draped over
// the front rail. Keep the large signage atlas out of these small draws.
export function flagMap(id){
  const canvas=document.createElement('canvas')
  const w=canvas.width=480,h=canvas.height=300
  const ctx=canvas.getContext('2d')
  const fill=(color,x=0,y=0,width=w,height=h)=>{
    ctx.fillStyle=color
    ctx.fillRect(x,y,width,height)
  }
  const red='#da132d',blue='#154887'
  fill('#fffcf6')
  switch(id){
    case 'bahrain':
      ctx.beginPath()
      ctx.moveTo(w,0);ctx.lineTo(w,h);ctx.lineTo(145,h)
      for(let j=5;j>0;j--){
        ctx.lineTo(222,h*(j-.5)/5);ctx.lineTo(145,h*(j-1)/5)
      }
      ctx.fillStyle=red;ctx.fill()
      break
    case 'monza':
      fill('#008550',0,0,w/3)
      fill(red,2*w/3)
      break
    case 'eifel':
      fill('#15171b');fill('#dc0c24',0,100);fill('#ffcf25',0,200)
      break
    case 'kelo':
      fill('#104885',0,107,w,85);fill('#104885',136,0,85)
      break
    case 'mesa':
      for(let j=0;j<13;j+=2)fill('#af112e',0,j*h/13,w,h/13)
      fill('#202e6a',0,0,204,7*h/13)
      for(let j=0;j<9;j++)for(let i=0;i<6-j%2;i++){
        ctx.fillStyle='white'
        ctx.beginPath()
        ctx.arc(17+i*34+(j%2)*17,11+17*j,4.9,0,2*Math.PI);ctx.fill()
      }
      break
    default:
      ctx.fillStyle=red;ctx.beginPath();ctx.arc(w/2,h/2,90,0,2*Math.PI);ctx.fill()
  }
  return texture(ctx,4)
}

// The amount of cheering follows the *placed* spectator groups. A driver
// on the next leg of a hairpin can still hear fans across the infield.
function audience({ctx,channels},groups){
  const source=ctx.createBufferSource(),gain=ctx.createGain()
  source.buffer=grandstand(ctx)
  source.loop=true
  gain.gain.value=0
  source.connect(gain).connect(channels.weather)
  source.start()
  return {
    update(eye,speed){
      let level=0
      for(const {origin:[x,y,z],length} of groups){
        const r=Math.hypot(x-eye.x,z-eye.z,y-eye.y)
        const distance=Math.max(0,r-Math.min(66,length*.42))
        const loud=Math.min(1,.28+length/40)/(1+(distance/29)**2)
        level=Math.max(level,loud)
      }
      track(gain.gain,level*(.066+.22*Math.min(1,Math.abs(speed)/52)),ctx.currentTime,.112)
    },
    dispose(){source.stop();source.disconnect();gain.disconnect()}
  }
}

// A folded petal or leaf falls through a world-aligned repeating volume.
// The camera only moves its wrap boundary, so passing it at speed produces
// parallax and the occasional leaf tumbles across the nose of the car.
function drift(scene,id,random){
  const snow=id==='kelo',petal=id==='tsukuba'
  const palette=snow?[0xe4efff,0xffffff]:petal?[0xffb4c9,0xffe6ed,0xf8abbd]:[0xe69126,0xd3230b,0xb64111,0xf7b420]
  const data=[],color=new T.Color()
  const count=snow?2850:petal?730:395
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,-1,-.64,.05,0,0,.29,.87,.64,0,0,0,-.21,0],3))
  geometry.setIndex([0,1,4,1,2,4,2,3,4,3,0,4])
  for(let j=0;j<count;j++){
    color.setHex(palette[Math.floor(random()*palette.length)])
    data.push(random(),random(),random(),random(),color.r,color.g,color.b)
  }
  const fields=new T.InstancedInterleavedBuffer(new Float32Array(data),7)
  geometry.setAttribute('seed',new T.InterleavedBufferAttribute(fields,4,0))
  geometry.setAttribute('tint',new T.InterleavedBufferAttribute(fields,3,4))
  const uniforms={eye:{value:new T.Vector3()},elapsed:{value:0},
    size:{value:snow?.015:petal?.038:.072},pace:{value:snow?.87:petal?1.57:2.34}}
  const material=new T.ShaderMaterial({side:T.DoubleSide,uniforms,
    vertexShader:`
      attribute vec4 seed;
      attribute vec3 tint;
      uniform vec3 eye;
      uniform float elapsed,pace,size;
      varying vec3 pigment;
      void main(){
        float phase=elapsed*(2.1+seed.z*2.)+seed.x*74.;
        vec3 p=seed.xyz*vec3(68.,22.,68.);
        p+=vec3(elapsed*pace*1.42+sin(phase),-elapsed*pace*(.54+.77*seed.w),elapsed*.71+.54*cos(phase));
        vec3 offset=mod(p-eye+vec3(34.,8.,34.),vec3(68.,22.,68.))-vec3(34.,8.,34.);
        float fade=1.-smoothstep(22.,34.,length(offset.xz));
        vec3 shape=position*size*(.41+.93*seed.w)*fade;
        shape.xz=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*shape.xz;
        phase*=1.41;
        shape.zy=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*shape.zy;
        pigment=tint*(.63+.37*abs(sin(phase)));
        gl_Position=projectionMatrix*viewMatrix*vec4(eye+offset+shape,1.);
      }`,
    fragmentShader:`
      varying vec3 pigment;
      void main(){
        gl_FragColor=vec4(pigment,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name=snow?'Snow flurries':petal?'Cherry petals':'Falling maple leaves'
  mesh.frustumCulled=false
  scene.add(mesh)
  return {
    update(seconds,eye,wet){
      mesh.visible=!wet
      uniforms.elapsed.value=seconds
      uniforms.eye.value.copy(eye)
    },
    dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}
  }
}

export function animation(scene,b,randomSequence){
  const parts=[],groups=b.cheers
  const id=b.track.id
  if(['tsukuba','drift','kelo','monza'].includes(id))parts.push(drift(scene,id,randomSequence(602)))
  let crowd
  return {
    add(part){parts.push(part)},
    update(seconds,eye,wet,sound,speed){
      for(const part of parts)part.update(seconds,eye,wet)
      if(sound?.driving&&sound.ctx&&sound.driveMix&&groups.length){
        crowd??=audience(sound,groups)
        crowd.update(eye,speed)
      }
    },
    dispose(){
      crowd?.dispose()
      for(const part of parts)part.dispose()
    }
  }
}
