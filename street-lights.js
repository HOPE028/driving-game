import {AdditiveBlending,DataTexture,InstancedBufferAttribute,InstancedBufferGeometry,LinearFilter,
  Float32BufferAttribute,Mesh,RedFormat,ShaderMaterial} from './vendor/three.core.min.js'

// One billboard draw and a soft footprint atlas for every streetlamp.
// Pool coordinates match the daytime shadow plan, so switching time of
// day reuses the same sampler on asphalt, markings and pavement.
export function streetLights(root,reflected,lamps,props=null,flood=false,span=1600){
  const size=Math.ceil(span*.32),scale=size/span,radius=(flood?47:14)*scale
  const field=new Uint8Array(size*size)
  const map=new DataTexture(field,size,size,RedFormat)
  map.magFilter=map.minFilter=LinearFilter
  const geometry=new InstancedBufferGeometry()
  const centers=new InstancedBufferAttribute(new Float32Array(lamps.length*3),3)
  geometry.setAttribute('center',centers)
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geometry.setIndex([0,1,2,0,2,3])
  const material=new ShaderMaterial({
    transparent:true,blending:AdditiveBlending,depthWrite:false,
    defines:flood?{FLOODLIGHT:1}:{},
    vertexShader:`
      attribute vec3 center;
      varying vec2 offset;
      varying float strength;
      void main(){
        vec4 p=modelViewMatrix*vec4(center,1.);
        strength=1.-smoothstep(155.,370.,-p.z);
        // Sit just in front of the metal housing, still occluded by walls.
        p.xyz-=normalize(p.xyz)*.68;
        offset=position.xy;
        #ifdef FLOODLIGHT
          p.xy+=offset*vec2(6.6,4.1);
        #else
          p.xy+=offset*vec2(1.66,1.34);
        #endif
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying vec2 offset;
      varying float strength;
      void main(){
        float r=dot(offset,offset);
        float glow=2.8*exp2(-94.*r)+.33*exp2(-11.*r)+.12*exp2(-4.*r);
        #ifdef FLOODLIGHT
          gl_FragColor=vec4(1.,.94,.83,strength*min(1.,glow+.76*exp2(-27.*r)));
        #else
          gl_FragColor=vec4(1.,.78,.49,strength*min(1.,glow));
        #endif
        #include <colorspace_fragment>
      }
    `
  })
  const bulbs=new Mesh(geometry,material)
  bulbs.name=flood?'Floodlights':'Streetlights'
  bulbs.frustumCulled=false
  root.add(bulbs)
  const mirror=bulbs.clone()
  reflected.add(mirror)

  // A sheared post loses power immediately. Only rebuild when a fixture
  // breaks or the driver resets the city, never for normal vehicle motion.
  let broken=-1
  function update(){
    const damaged=props?.broken.length??0
    if(!bulbs.visible||broken===damaged)return
    broken=damaged
    illuminate(lamps)
  }
  // The race fly-in switches whole banks together. Keep the bulb draw,
  // its reflection and the pool texture in sync even on an early skip.
  function sequence(bankAt){
    const banks=lamps.map(({position})=>bankAt(position))
    return (count=Infinity)=>illuminate(lamps.filter((_,i)=>banks[i]<count))
  }
  function illuminate(active){
    field.fill(0)
    let count=0
    for(const {position:[x,y,z],fixture} of active){
      if(fixture?.fallen)continue
      centers.setXYZ(count++,x,y,z)
      if(props&&!fixture&&span===1600)continue
      const u=(span*.5+x)*scale-.5,v=(span*.5-z)*scale-.5
      for(let j=Math.max(0,Math.ceil(v-radius));j<=v+radius&&j<size;j++)
        for(let i=Math.max(0,Math.ceil(u-radius));i<=u+radius&&i<size;i++){
          const t=1-((i-u)**2+(j-v)**2)/(radius*radius)
          if(t>0)field[j*size+i]=Math.min(255,field[j*size+i]+255*t*t*t)
        }
    }
    geometry.instanceCount=count
    centers.needsUpdate=map.needsUpdate=true
  }
  return {map,update,sequence,setNight(night){
    bulbs.visible=mirror.visible=night
    if(props)broken=-1
    update()
  },dispose(){
    bulbs.removeFromParent()
    mirror.removeFromParent()
    geometry.dispose()
    material.dispose()
    map.dispose()
  }}
}
