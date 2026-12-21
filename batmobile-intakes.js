import * as T from 'three'

// Both outer light pairs and the nine bars of the intake share one red
// emissive map. Tag the original vertices once, before the car can dent.
export function frontLighting(mesh,toBody){
  const {geometry,material}=mesh
  const pos=geometry.attributes.position,light=new Uint8Array(pos.count)
  const point=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i)
    if(toBody)point.applyMatrix4(toBody)
    light[i]=Math.abs(point.x)>.46?1:0
  }
  geometry.setAttribute('drivingLight',new T.BufferAttribute(light,1))
  material.color.set(0x272d35)
  material.emissive.set(0xffffff)
  material.emissiveIntensity=2.65
  const heat={value:0}
  material.onBeforeCompile=shader=>{
    shader.uniforms.intakeHeat=heat
    shader.vertexShader='attribute float drivingLight; varying float lens;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlens=drivingLight;')
    shader.fragmentShader='uniform float intakeHeat; varying float lens;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float mask=totalEmissiveRadiance.r/max(.01,emissive.r);
        totalEmissiveRadiance=mask*mix(vec3(1.,.006,.002)*intakeHeat,
          vec3(.73,.88,1.)*emissive.r,lens);
      `)
  }
  return car=>{
    const revs=T.MathUtils.smoothstep(car.rpm??0,1250,4650)
    heat.value=car.rocketBurn>0?5:4*revs*(car.throttle??0)
  }
}

// The rear fender is wider than the door. Close the view into the
// drivetrain with recessed, tapered air boxes and folded metal vanes.
// Both sides use one mesh in the same metre-scale frame as the body.
export function sideDucts(){
  const vertices=[],colors=[],indices=[]
  function panel(a,b,c,d,shade){
    const color=new T.Color(shade)
    const i=vertices.length/3
    indices.push(i,i+1,i+2,i+2,i+3,i)
    for(const p of [a,b,c,d]){
      vertices.push(...p)
      colors.push(color.r,color.g,color.b)
    }
  }
  for(const side of [-1,1]){
    const pt=(y,u,z)=>[side*(.876+.205*(y-.3)+u),y,z]
    const a=.303,b=.815
    const wall=(y,v,u,z)=>panel(pt(y,-.157,z),pt(y,u,z),pt(v,u,z),pt(v,-.157,z),0x0a111e)
    wall(a,b,-.016,-.53)
    panel(pt(a,-.157,-.38),pt(b,-.157,-.38),pt(b,-.157,-.54),pt(a,-.157,-.54),0x10161e)
    for(const y of [a,b])panel(pt(y,-.157,-.38),pt(y,0,-.41),pt(y,0,-.54),pt(y,-.157,-.54),0x1b212c)
    for(let j=0;j<10;j++){
      const h=.338+j*.048
      panel(pt(h,-.144,-.448),pt(h,-.012,-.448),pt(h+.029,-.012,-.522),pt(h+.029,-.144,-.522),0x252d39)
      panel(pt(h,-.144,-.448),pt(h,-.012,-.448),pt(h-.006,-.012,-.448),pt(h-.006,-.144,-.448),0x596170)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const ducts=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,metalness:.33,roughness:.74,envMapIntensity:.32,side:T.DoubleSide
  }))
  ducts.name='Body_Ducts'
  return ducts
}
