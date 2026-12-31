import * as T from 'three'
import {replacePrefix} from './buffer-updates.js'
import {animate,bodyPoints,boneCount,boneRows,handsUp,headTurn} from './gotham-skeleton.js'
import {disguise} from './gotham-disguise.js'
import {streetAccessories} from './gotham-accessories.js'
import {patrolLight,searchlight} from './gotham-searchlight.js'

// Each instance points to a row of joint transforms. Main, rear and
// pavement cameras all see the same pose, even when a step is paused.
// Dye only matching cloth fibres, never a horizontal strip across skin,
// hair and sleeves. Neutral tees use a saturation mask.
const fabricColors={
  'woman-in-casual-clothes':0xf8b63b,'man-in-winter-jacket':0xe12529,
  'realistic-young-black-woman':0x16b366,'young-man-in-white-t-shirt':0xffffff,
  'young-woman-in-white-t-shirt':0xffffff,'man-with-afro':0xe85b27,
  'realistic-young-indian-woman':0xe52b83,'athlete-in-tracksuit':0xf51f26
}
function clothing({map,normalMap,roughnessMap},uniforms,coarse,id){
  const dye=new T.Color(fabricColors[id]??0)
  dye.multiplyScalar(1/Math.max(.01,dye.r,dye.g,dye.b))
  return new T.ShaderMaterial({
    vertexColors:id==='hood',side:id==='hood'?T.DoubleSide:T.FrontSide,
    defines:{...(id==='hood'?{HOOD:1}:{}),...(coarse?{DISTANT:1}:roughnessMap?{FABRIC_DETAIL:1}:{}),
      ...(!coarse&&normalMap?{WEAVE:1}:{}),
      ...(id==='athlete-in-tracksuit'?{FULL_SUIT:1}:id.includes('white-t-shirt')?{WHITE_TEE:1}:{})},
    uniforms:{...uniforms,atlas:{value:map},dye:{value:dye},weave:{value:normalMap},surface:{value:roughnessMap}},fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec4 joints;
      attribute vec4 outfit;
      uniform sampler2D bones,atlas;
      varying vec3 worldPos,skinNormal,tint;
      varying vec2 st;
      varying float shirt;
      #ifdef DISTANT
        varying vec3 fabric;
      #endif
      mat3x4 bone(float id){
        ivec2 p=ivec2(int(id)*3,int(outfit.w));
        return mat3x4(texelFetch(bones,p,0),texelFetch(bones,p+ivec2(1,0),0),texelFetch(bones,p+ivec2(2,0),0));
      }
      void main(){
        mat3x4 pose=bone(joints.x)*(1.-joints.z)+bone(joints.y)*joints.z;
        if(joints.w>0.)pose=pose*(1.-joints.w)+bone(0.)*joints.w;
        worldPos=vec4(position,1.)*pose;
        skinNormal=vec4(normal,0.)*pose;
        vec4 mvPosition=modelViewMatrix*vec4(worldPos,1.);
        gl_Position=projectionMatrix*mvPosition;
        st=uv;
        #ifdef HOOD
          tint=color;
        #else
          tint=outfit.xyz;
        #endif
        shirt=1.-smoothstep(1.51,1.553,position.y);
        #ifdef WHITE_TEE
          shirt*=smoothstep(.807,.913,position.y);
        #elif !defined(FULL_SUIT)
          shirt*=smoothstep(.686,.73,position.y);
        #endif
        #ifdef DISTANT
          fabric=textureLod(atlas,uv,2.).rgb;
        #endif
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      ${patrolLight}
      uniform sampler2D atlas,streetMap;
      #ifdef FABRIC_DETAIL
        uniform sampler2D weave,surface;
      #endif
      uniform vec4 walkArea,driver;
      uniform float headlights;
      uniform vec3 dye;
      varying vec3 worldPos,skinNormal,tint;
      varying vec2 st;
      varying float shirt;
      #ifdef DISTANT
        varying vec3 fabric;
      #endif
      void main(){
        #ifdef HOOD
          vec3 albedo=tint*(gl_FrontFacing?1.:.23);
        #else
        #ifndef DISTANT
          vec3 fabric=texture2D(atlas,st).rgb;
        #endif
        vec3 pigment=fabric/max(.001,max(fabric.r,max(fabric.g,fabric.b)));
        float mask=1.-smoothstep(.19,.39,distance(pigment,dye));
        #ifdef WHITE_TEE
          mask*=smoothstep(.058,.18,fabric.g);
        #endif
        vec3 albedo=mix(fabric,dot(fabric,vec3(.27,.58,.15))*tint,mask*shirt);
        #endif
        vec3 n=normalize(skinNormal);
        #ifdef HOOD
          if(!gl_FrontFacing)n=-n;
        #endif
        vec3 eye=normalize(cameraPosition-worldPos);
        #ifdef WEAVE
          // Derive the tangent basis after skinning. The same woven
          // detail follows a bent knee, a waving hand or a tumble.
          vec3 a=cross(dFdy(worldPos),n),b=cross(n,dFdx(worldPos));
          vec3 T=a*dFdx(st.x)+b*dFdy(st.x);
          vec3 B=a*dFdx(st.y)+b*dFdy(st.y);
          float k=inversesqrt(max(1.e-12,max(dot(T,T),dot(B,B))));
          vec3 pattern=texture2D(weave,st).xyz*2.-1.;
          n=normalize(n*max(.35,pattern.z)+k*(T*pattern.x+B*pattern.y));
        #endif
        #ifdef FABRIC_DETAIL
          float rough=clamp(texture2D(surface,st).g,.32,.94);
        #endif
        vec2 uv=(worldPos.xz+walkArea.xy)*walkArea.zw+vec2(0.,1.);
        vec3 lamps=texture2D(streetMap,uv).rgb+searchLight(worldPos);
        vec3 sky=vec3(.174,.223,.345)*(.87+.66*n.y);
        vec3 light=sky+lamps*(.56+.42*n.y);
        vec2 offset=worldPos.xz-driver.xy;
        float d=length(offset);
        float front=dot(offset,driver.zw)/max(.01,d);
        float pool=smoothstep(.8,.979,front)*(1.-smoothstep(7.,45.,d));
        float incident=max(0.,-dot(offset,n.xz)/max(d,.01));
        light+=vec3(1.06,1.19,1.43)*headlights*pool*(.16+.84*incident);
        float rim=pow(clamp(1.-abs(dot(eye,n)),0.,1.),3.);
        vec3 color=albedo*light+(.014+.029*lamps)*rim;
        #ifdef FABRIC_DETAIL
          vec3 key=normalize(vec3(.39,.75,-.44));
          float facing=max(0.,dot(n,key));
          vec3 reflection=reflect(-eye,n);
          float exponent=2./pow(rough,4.)-2.;
          float spec=pow(max(.001,dot(key,reflection)),exponent)*(.007+.00079*exponent);
          color+=facing*(vec3(.34,.42,.56)+lamps*.35)*(albedo*.46+spec);
        #endif
        color/=1.+color*.27;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
}

const charcoal=new T.Color(0x232530)
const palette=[0x273d65,0x8f2520,0xe4e0c9,0x626674,0x145751,0xc98631,0x81555f,0x385884,
  0x8e9558,0xa5c0c3,0xe1552d,0x44444a,0x325a63,0x73628c].map(c=>new T.Color(c))

function crowdBatch(root,actor,shape,mat,limit,level){
  const outfit=new T.InstancedBufferAttribute(new Float32Array(4*limit),4)
  outfit.setUsage(T.DynamicDrawUsage)
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(shape.index)
  for(const [key,a] of Object.entries(shape.attributes))geometry.setAttribute(key,a)
  geometry.setAttribute('outfit',outfit)
  const mesh=new T.Mesh(geometry,mat)
  mesh.name='Gotham · pedestrians '+(level<0?'portrait':level)+' · '+actor.id
  mesh.frustumCulled=false
  mesh.visible=false
  root.add(mesh)
  let count=0
  return {
    add(p,row){
      const color=p.hooded?charcoal:palette[Math.floor(p.coat*palette.length)]
      outfit.setXYZW(count++,color.r*1.54,color.g*1.54,color.b*1.54,row)
    },
    finish(){
      mesh.visible=count>0
      geometry.instanceCount=count
      replacePrefix(outfit,count)
      count=0
    },
    dispose(){
      mesh.removeFromParent()
      geometry.dispose()
    }
  }
}

export function crowdView(root,reflected,characters,lighting,max){
  const limit=512
  const rows=new Float32Array(limit*boneCount*12)
  const bones=new T.DataTexture(rows,boneCount*3,limit,T.RGBAFormat,T.FloatType)
  const driver=new T.Vector4(),headlights={value:0}
  const uniforms={...T.UniformsUtils.clone(T.UniformsLib.fog),...searchlight(lighting.map),driver:{value:driver},headlights,
    streetMap:{value:lighting.map},walkArea:{value:lighting.area},bones:{value:bones}}
  const accessories=streetAccessories(root,reflected,limit)
  const sets=characters.map(character=>{
    const {map,actor,shapes,normalMap,roughnessMap,portrait}=character
    const near=clothing(character,uniforms,false,actor.id),far=clothing(character,uniforms,true,actor.id)
    const groups=shapes.map((shape,i)=>crowdBatch(root,actor,shape,i?far:near,limit,i))
    if(portrait)groups.push(crowdBatch(root,actor,portrait,near,limit,-1))
    // The wet asphalt never resolves clothing seams. Share the middle
    // mesh and bone rows for all reflected walkers, including portraits.
    const reflection=reflected&&crowdBatch(reflected,actor,shapes[1],far,limit,1)
    return {actor,groups,reflection,dispose(){
      for(const g of groups)g.dispose()
      reflection?.dispose()
      near.dispose()
      far.dispose()
      for(const tex of [map,normalMap,roughnessMap])if(tex){
        tex.dispose()
        tex.image.close?.()
      }
    }}
  })
  const standard=sets.filter(s=>!s.actor.detailed),detailed=sets.filter(s=>s.actor.detailed)
  const coat=sets.find(s=>s.actor.id==='man-in-winter-jacket')
  const hood=coat&&clothing({},uniforms,false,'hood')
  const shape=coat&&disguise()
  const mask=coat&&crowdBatch(root,coat.actor,shape,hood,limit,0)
  const echo=mask&&reflected&&crowdBatch(reflected,coat.actor,shape,hood,limit,1)
  function select(p){
    if(coat&&p.hooded)return coat
    const list=detailed.length&&(!standard.length||p.build>1.05)?detailed:standard
    return list[Math.floor(p.style*list.length)]
  }
  const active=Array.from({length:limit},()=>({center:new T.Vector3(),pose:{}}))
  const frustum=new T.Frustum(),clip=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),1.94)
  const levelAt=(d,low)=>d<(low?12:max?31:21)**2?0:d<(low?32:max?78:50)**2?1:2
  let count=0,size=0,warmed=false,mirror=false
  return {
    actor(p){return select(p).actor},
    add(p,pose,time,d,rain,low,fall){
      if(count>=limit)return
      const item=active[count++]
      // The path evaluator reuses its output. Keep a complete sample
      // for the frame and defer the joint solve until a camera needs it.
      Object.assign(item.pose,pose)
      item.pose.y=pose.y??p.y
      if(fall)item.center.copy(fall.points[0])
      else item.center.set(pose.x,item.pose.y+p.height,pose.z)
      item.set=select(p)
      item.person=p
      item.low=low
      item.level=levelAt(d,low)
      item.umbrella=rain&&!p.covered&&!p.crime&&!fall&&p.coat<.83
      item.time=time
      item.fall=fall
      item.solved=false
    },
    finish(car,wet){
      driver.set(car.x,car.z,-Math.sin(car.yaw),-Math.cos(car.yaw))
      headlights.value=car.headlights===false?0:1
      size=count
      mirror=wet
      count=0
    },
    prepare(renderer,camera,props,hidden){
      if(!warmed){
        // The bridge can be several kilometres from the first shop.
        // Upload maps under the load screen, before rounding that corner.
        for(const {map,normalMap,roughnessMap} of characters){
          for(const tex of [map,normalMap,roughnessMap])if(tex)renderer.initTexture(tex)
        }
        warmed=true
      }
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      let changed=false
      for(let i=0;i<size;i++){
        const item=active[i]
        const {center,set,person,pose,low,time,fall,umbrella}=item
        bounds.center.copy(center)
        const d=center.distanceToSquared(camera.position)
        // A released item can still be in shot after the person leaves it.
        const visible=frustum.intersectsSphere(bounds)&&!hidden?.(bounds)&&
          (d<=24**2||!props.hidesCar(camera.position,center,Math.sqrt(d)))
        if(!visible&&!fall)continue
        const {actor}=set,scale=actor.scale*person.height
        if(!item.solved){
          const body=fall?.points??animate(item.points??=bodyPoints(),actor,person,pose,time,umbrella)
          const raised=fall?0:handsUp(person,time)
          const holding=umbrella||!fall&&(person.role==='phone'&&!pose.moving||
            !!person.crime&&(person.crime.kind!=='hold-up'||person.crime.offender===person))
          boneRows(rows,i,actor,body,scale,fall?0:headTurn(person,time),holding,raised)
          item.solved=changed=true
        }
        accessories.add(person,pose,fall?.points??item.points,scale,item.level,umbrella,fall,actor.detailed,time)
        if(!visible)continue
        const level=camera.userData.exterior?Math.max(1,levelAt(d,true)):
          !low&&set.groups[3]&&d<8**2?3:levelAt(d,low)
        set.groups[level].add(person,i)
        if(person.hooded&&mask){
          mask.add(person,i)
          if(mirror&&level!==2)echo?.add(person,i)
        }
        if(mirror&&level!==2)set.reflection?.add(person,i)
      }
      if(changed)bones.needsUpdate=true
      accessories.finish(mirror)
      mask?.finish()
      echo?.finish()
      for(const {groups,reflection} of sets){
        for(const g of groups)g.finish()
        reflection?.finish()
      }
    },
    dispose(){
      bones.dispose()
      mask?.dispose()
      echo?.dispose()
      hood?.dispose()
      for(const set of sets)set.dispose()
      accessories.dispose()
    }
  }
}
