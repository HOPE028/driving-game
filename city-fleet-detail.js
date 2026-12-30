// One draw per model for distant traffic. Bake the transforms of the
// supplied exterior meshes before clustering, keeping every wheel pivot
// and material boundary in the same space as the close-up instance.
import * as T from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'
import {shell} from './vehicle-shell.js'
import {trafficPanels} from './city-panels.js'
import {turnWheels} from './city-wheels.js'
import {lampGlow} from './headlights.js'

export function exterior(node){
  const {geometry,material,matrixWorld}=node
  const {position,normal,wheelHub}=geometry.attributes
  const p=new T.BufferAttribute(new Float32Array(position.count*3),3)
  const n=new T.BufferAttribute(new Float32Array(position.count*3),3)
  const hub=wheelHub&&new T.BufferAttribute(new Float32Array(position.count*4),4)
  const point=new T.Vector3(),transform=new T.Matrix3().getNormalMatrix(matrixWorld)
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(matrixWorld)
    p.setXYZ(i,point.x,point.y,point.z)
    point.fromBufferAttribute(normal,i).applyNormalMatrix(transform)
    n.setXYZ(i,point.x,point.y,point.z)
    if(hub&&wheelHub.getW(i)){
      point.fromBufferAttribute(wheelHub,i).applyMatrix4(matrixWorld)
      hub.setXYZW(i,point.x,point.y,point.z,wheelHub.getW(i))
    }
  }
  return {mesh:{material,geometry:{index:geometry.index,attributes:{position:p,normal:n,wheelHub:hub}}}}
}

export function instanceValues(count,width){
  return new T.InstancedBufferAttribute(new Float32Array(count*width),width).setUsage(T.DynamicDrawUsage)
}

// Blinker is positive for a left turn. The two channels are independent
// so a stranded vehicle can warn approaching drivers from either side.
export function lightState(buffer,i,car,flash,level){
  buffer.setXYZW(i,flash&&(car.signal>0||car.loose)?1:0,flash&&(car.signal<0||car.loose)?1:0,car.braking?1:0,level)
}

const lights=`
  attribute vec4 lightState;
  uniform float runningLights;
  vec3 lensColor(float x){
    bool indicator=x<0.?lightState.x>.5:lightState.y>.5;
    if(indicator&&abs(x)>.44)return vec3(3.,.84,.015);
    return mix(vec3(.30+.56*lightState.w,.006,.009),vec3(2.,.056,.03),lightState.z);
  }
`

export function brakeLens(node,states,running){
  const {geometry,matrixWorld}=node
  const p=geometry.attributes.position,point=new T.Vector3()
  const across=new T.BufferAttribute(new Float32Array(p.count),1)
  for(let i=0;i<p.count;i++)across.setX(i,point.fromBufferAttribute(p,i).applyMatrix4(matrixWorld).x)
  geometry.setAttribute('lightState',states)
  geometry.setAttribute('across',across)
  // Instance colour is evaluated per lens vertex so the brake lights
  // on the other side remain lit while the indicator is flashing.
  const material=new T.MeshBasicMaterial({name:node.material.name,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.runningLights=running
    shader.vertexShader=lights+'attribute float across;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\nvColor.rgb=lensColor(across);')
  }
  return material
}

export function trafficShell(scene){
  const parts=[]
  scene.traverse(node=>{
    if(node.isMesh&&node.material.name!=='LampCover')parts.push(exterior(node))
  })
  const geometry=shell(parts,8,false,true)
  const surface=new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count),1)
  for(const group of geometry.groups){
    for(let j=group.start;j<group.start+group.count;j++)surface.setX(geometry.index.getX(j),group.materialIndex)
  }
  geometry.clearGroups()
  geometry.setAttribute('finish',surface)
  return geometry
}

export function packedFleet(root,shell,spec,capacity,material,label){
  // Main view and puddles need different visible sets but the exact same
  // exterior. Share the index, wheel pivots and all per-vertex buffers.
  const geometry=new T.BufferGeometry()
  geometry.setIndex(shell.index)
  for(const [name,buffer] of Object.entries(shell.attributes))geometry.setAttribute(name,buffer)
  const states=instanceValues(capacity,4),poses=instanceValues(capacity,4)
  geometry.setAttribute('wheelPose',poses)
  geometry.setAttribute('lightState',states)
  const panels=trafficPanels(spec,capacity)
  panels.bind({geometry,material})
  const mesh=new T.InstancedMesh(geometry,material,capacity)
  mesh.name=spec.id+' · '+label
  mesh.instanceColor=instanceValues(capacity,3)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.visible=false
  const glow=lampGlow(spec,{mesh,states,local:new T.Matrix4()})
  mesh.add(glow)
  root.add(mesh)
  let count=0,lit=false
  return {
    dispose(){
      mesh.removeFromParent()
      glow.material.dispose()
      glow.geometry.dispose()
      mesh.dispose()
      material.dispose()
      geometry.dispose()
    },
    write(transform,color,car,spin,flash,level){
      mesh.setMatrixAt(count,transform)
      mesh.setColorAt(count,color)
      lightState(states,count,car,flash,level)
      panels.write(count,car)
      lit||=level>0
      poses.setXYZW(count,Math.cos(spin),Math.sin(spin),Math.cos(car.steering),Math.sin(car.steering))
      count++
    },
    finish(){
      mesh.count=count
      mesh.visible=count>0
      glow.visible=lit
      lit=false
      glow.geometry.instanceCount=count
      if(count){
        replacePrefix(states,count)
        replacePrefix(poses,count)
        replacePrefix(mesh.instanceMatrix,count)
        replacePrefix(mesh.instanceColor,count)
      }
      count=0
    }
  }
}

export function distantFleet(root,shell,spec,capacity,running,reflected=false){
  // The puddle pass has a baked sky but no lights. Keep the brake lenses
  // emissive there and shade each body with the original vertex normals.
  const Surface=reflected?T.MeshBasicMaterial:T.MeshLambertMaterial
  const material=new Surface({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    turnWheels(shader)
    shader.uniforms.runningLights=running
    shader.vertexShader=lights+'attribute float finish;\n'+shader.vertexShader.replace(
      '#include <color_vertex>',`
        #include <color_vertex>
        vColor.rgb=finish<.5?color.rgb:finish<1.5?instanceColor.rgb:lensColor(position.x);
        ${reflected?`
          if(finish<1.5)vColor.rgb*=(.59+.31*normal.y)*mix(vec3(1.),vec3(.11,.16,.24),runningLights);
        `:''}
      `)
  }
  return packedFleet(root,shell,spec,capacity,material,reflected?'wet reflection':'distant traffic')
}
