import * as T from 'three'
import {exterior} from './city-fleet-detail.js'

// Bake the source hierarchy once. Keep the two rotating assemblies
// separate in the shader so even a close pass costs one airframe draw.
const finishes=['metal','skin','glass_dark','beacon_red','nav_red','nav_green','lamp_lens','strobe_white','blade']
export function airframe(scene){
  const points=[],normals=[],colors=[],parts=[],indices=[]
  scene.updateMatrixWorld(true)
  scene.traverse(node=>{
    if(!node.isMesh)return
    let hub=0
    for(let n=node;n;n=n.parent){
      if(n.name==='main_rotor')hub=1
      if(n.name==='tail_rotor')hub=2
    }
    const {material,geometry}=exterior(node).mesh
    const panel=Math.max(0,finishes.indexOf(material.name))
    const {position,normal}=geometry.attributes
    const base=points.length/3
    for(const i of geometry.index.array)indices.push(base+i)
    points.push(...position.array)
    normals.push(...normal.array)
    for(let i=0;i<position.count;i++){
      colors.push(material.color.r,material.color.g,material.color.b)
      parts.push(hub,panel)
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('part',new T.Float32BufferAttribute(parts,2))
  return geometry
}

// A common scale for the tail boom, engine cover and doors. Paint the
// lettering on both sides so the registration reads in either direction.
function livery(news){
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=960
  const g=canvas.getContext('2d')
  const navy=news?'#971b16':'#0b1c38',gold=news?'#ffb638':'#ecbc57'
  for(const dir of [1,-1]){
    g.save()
    g.translate(408,dir>0?480:960)
    g.scale(150,-150)
    function box(x,y,w,h,fill){
      g.fillStyle=fill
      g.fillRect(x,y,w,h)
    }
    function label(text,x,y,h,w,color){
      g.save()
      g.translate(x,y)
      g.scale(dir/150,-1/150)
      g.textAlign='center'
      g.textBaseline='middle'
      g.fillStyle=color
      g.font='900 '+Math.round(h*150)+'px Arial, sans-serif'
      g.fillText(text,0,0,w*150)
      g.restore()
    }
    box(-2.72,0,10.24,3.2,'#d6dce5')
    box(-2.72,0,10.24,1.31,navy)
    box(-2.72,.64,10.24,.024,gold)
    box(-2.72,1.275,10.24,.018,gold)
    box(-2.72,.69,10.24,.017,'#70839e')
    box(-2.72,0,10.24,.62,'#141c27')
    box(1.73,1.835,5.91,1.365,navy)
    for(const x of [-1.297,-.462,.517,1.36]){
      box(x,.733,.012,1.35,'#364354')
      box(x+.012,.741,.009,1.31,'#8995a4')
      for(let i=0;i<5;i++)box(x-.03,.823+i*.282,.013,.013,'#a8b1c1')
    }
    for(const x of [-.703,.283]){
      box(x-.115,1.172,.218,.05,'#050c14')
      box(x-.102,1.2,.166,.023,'#a2adba')
    }
    for(let i=0;i<12;i++){
      const x=.754+i*.051
      box(x,2.206,.033,.168,'#1b2733')
      box(x,2.2,.012,.177,'#617181')
    }
    label(news?'GOTHAM 8':'POLICE',-.015,.965,.34,1.49,'#fff')
    label(news?'LIVE':'AIR UNIT',-.925,1.034,.093,.525,'#fff')
    label(news?'08':'03',-.925,.892,.175,.45,gold)
    box(2.02,1.49,5.6,.26,navy)
    box(2.02,1.75,5.6,.024,gold)
    label(news?'CH 8':'GCPD',3.19,1.63,.194,.78,'#fff')
    g.transform(1,0,.26,1,0,0)
    for(const x of [3.77,3.94,4.11,5.98])box(x,1.28,.097,1.42,gold)
    g.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.flipY=false
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function helicopterBody(geometry,uniforms,news,probe){
  const map=livery(news)
  const material=new T.ShaderMaterial({
    fog:true,side:T.DoubleSide,defines:probe?{STREET_CAPTURE:1}:{},
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...uniforms,signMap:{value:map},skyline:{value:probe}},
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 tint;
      attribute vec2 part;
      uniform float revolution;
      varying vec3 local,skin,axis,world;
      flat varying float panel;
      mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        vec3 p=position,n=normal;
        if(part.x==1.){
          mat2 r=spin(revolution);
          vec2 c=vec2(0.,-.12);
          p.xz=r*(p.xz-c)+c;
          n.xz=r*n.xz;
        }else if(part.x==2.){
          mat2 r=spin(-5.3*revolution);
          vec2 c=vec2(2.08,-6.68);
          p.yz=r*(p.yz-c)+c;
          n.yz=r*n.yz;
        }
        local=p;
        axis=mat3(modelMatrix)*n;
        skin=tint;
        panel=part.y;
        world=(modelMatrix*vec4(p,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 local,skin,axis,world;
      flat varying float panel;
      uniform float beacon,flash;
      uniform sampler2D signMap;
      uniform samplerCube skyline;
      void main(){
        vec3 n=normalize(axis)*(gl_FrontFacing?1.:-1.);
        vec3 base=skin;
        if(panel==1.){
          vec2 st=vec2((2.72-local.z)/10.24,.5-local.y/6.4+(local.x<0.?.5:0.));
          base=texture2D(signMap,st).rgb;
        }
        vec3 eye=normalize(cameraPosition-world);
        float rim=pow(1.-min(1.,max(0.,dot(n,eye))),3.);
        vec3 ray=reflect(-eye,n);
        float edge=smoothstep(.38,.97,dot(ray,normalize(vec3(.37,.71,-.33))));
        vec3 fill=vec3(.26,.346,.515)*(.88+.61*n.y)+vec3(.26,.17,.11)*max(0.,-n.y);
        vec3 c=base*fill+vec3(.49,.69,.99)*(.076*rim+.17*pow(edge,7.));
        if(panel==1.||panel==2.){
          // The canopy reflects the same local skyline as the traffic.
          // Keep the dark interior visible through the centre of a pane.
          float glass=panel==2.?1.:0.;
          float strip=pow(max(0.,1.-abs(ray.y-.13)),17.);
          vec3 city=vec3(.055,.11,.23)*smoothstep(-.29,.97,ray.y)+vec3(.19,.24,.32)*strip;
          #ifdef STREET_CAPTURE
            city+=textureLod(skyline,ray,2.6-1.62*glass).rgb*1.12;
          #else
            // A narrow band of warm windows crossing the cool horizon.
            vec2 pane=fract(vec2(atan(ray.z,ray.x)*6.,ray.y*14.));
            float light=smoothstep(.11,.18,pane.x)*(1.-smoothstep(.72,.82,pane.x));
            city+=vec3(.17,.127,.079)*light*strip*smoothstep(.5,.69,pane.y);
          #endif
          if(glass>0.){
            float frame=1.-smoothstep(.012,.032,abs(local.x));
            c=mix(vec3(.005,.014,.027)+city*(.213+.52*rim),vec3(.009,.012,.015),frame);
          }else{
            c+=city*(.063+.32*rim);
            vec3 lamp=local-vec3(0.,2.54,-1.94);
            c+=vec3(.51,.007,.002)*beacon/(1.+41.*dot(lamp,lamp));
          }
        }
        if(panel==3.)c+=vec3(2.9,.048,.009)*beacon;
        if(panel==4.||panel==5.)c+=skin*2.4;
        if(panel==6.)c+=vec3(2.5,3.4,4.3);
        if(panel==7.)c+=vec3(3.6)*flash;
        if(panel==8.&&length(local.xz)>4.23&&local.y>2.86)c+=vec3(.36,.26,.08);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
  material.addEventListener('dispose',()=>map.dispose())
  return new T.Mesh(geometry,material)
}

// Red on port, green on starboard, a pulsing beacon above and below,
// a tail strobe and the belly lamp share a single billboard batch.
export function positionLights(uniforms,news){
  const points=[],quads=[],lamps=[],indices=[]
  function light(x,y,z,size,channel){
    const b=points.length/3
    for(const i of [-1,1])for(const j of [-1,1]){
      points.push(x,y,z)
      quads.push(i,j)
      lamps.push(size,channel)
    }
    indices.push(b,b+2,b+1,b+1,b+2,b+3)
  }
  light(1.08,1.63,-5.42,.66,1)
  light(-1.08,1.63,-5.42,.66,2)
  light(0,2.58,-1.07,1.01,3)
  light(0,.59,-2.02,.91,3)
  light(0,1.4,-7.35,.81,4)
  if(!news)light(0,.283,1.3,1.29,5)
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(quads,2))
  geometry.setAttribute('lamp',new T.Float32BufferAttribute(lamps,2))
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms,
    vertexShader:`
      uniform float beacon,flash;
      attribute vec2 lamp;
      varying vec2 corner;
      varying vec3 power;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        corner=uv;
        float d=max(-p.z,0.);
        power=lamp.y==1.?vec3(1.,.026,.006):lamp.y==2.?vec3(.03,1.,.17):
          lamp.y==3.?vec3(2.,.031,.008)*beacon:lamp.y==4.?vec3(1.4)*flash:vec3(.74,.88,1.);
        power*=1.-smoothstep(167.,515.,d);
        p.xy+=uv*lamp.x*(1.+.014*d);
        p.z+=.073;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 corner;
      varying vec3 power;
      void main(){
        float r=dot(corner,corner);
        float glow=exp(-r*155.)+.25*exp(-r*25.)+.081*exp(-r*5.);
        gl_FragColor=vec4(power*glow,1.);
        #include <colorspace_fragment>
      }`
  })
  return new T.Mesh(geometry,material)
}
