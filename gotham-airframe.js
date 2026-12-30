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

function livery(news){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=256
  const g=canvas.getContext('2d')
  g.fillStyle=news?'#af241b':'#0d234a'
  g.fillRect(0,0,1024,256)
  g.fillStyle=news?'#ffae26':'#dfae44'
  g.fillRect(0,19,1024,6)
  g.fillRect(0,220,1024,6)
  g.fillStyle='#fff'
  g.textAlign='center'
  g.font='italic 900 119px Arial, sans-serif'
  g.fillText(news?'GOTHAM  8':'POLICE',511,164,806)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function helicopterBody(geometry,uniforms,news){
  const map=livery(news)
  const material=new T.ShaderMaterial({
    fog:true,side:T.DoubleSide,defines:news?{NEWS:1}:{},
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...uniforms,signMap:{value:map}},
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
      void main(){
        vec3 n=normalize(axis)*(gl_FrontFacing?1.:-1.);
        vec3 base=skin;
        if(panel==1.){
          #ifdef NEWS
            base=local.y<.86?vec3(.72,.064,.024):vec3(.91,.92,.96);
          #else
            base=local.y<.88?vec3(.014,.03,.078):vec3(.79,.83,.88);
          #endif
          vec2 st=vec2(.5-(local.z-.31)*sign(local.x)*.37,(local.y-.87)*2.24);
          if(st.y>0.&&st.y<1.)base=texture2D(signMap,clamp(st,0.,1.)).rgb;
          if(local.y>1.61&&local.z< -1.4&&local.z> -5.9)base*=vec3(.075,.13,.26);
        }
        vec3 eye=normalize(cameraPosition-world);
        float rim=pow(1.-min(1.,max(0.,dot(n,eye))),3.);
        vec3 ray=reflect(-eye,n);
        float edge=smoothstep(.38,.97,dot(ray,normalize(vec3(.37,.71,-.33))));
        vec3 fill=vec3(.26,.346,.515)*(.88+.61*n.y)+vec3(.26,.17,.11)*max(0.,-n.y);
        vec3 c=base*fill+vec3(.49,.69,.99)*(.14*rim+.19*pow(edge,7.));
        if(panel==2.)c+=vec3(.1,.19,.36)*(.35+.65*ray.y+.58*rim);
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
  if(!news)light(0,.55,1.3,1.43,5)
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
