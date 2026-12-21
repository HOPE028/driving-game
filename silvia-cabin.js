// Cockpit from autoNgraphic's 180SX. Mesh IDs refer to the original export
// in CREDITS.md. Load the interior without decoding the body and running gear.
import * as T from 'three'
import {parseModel} from './model-loading.js'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'
import {silviaCluster,slipMeter} from './silvia-cluster.js'
import {cabinNodes,retrimmed} from './silvia-loading.js'

function selectCabin(parser){
  return {name:'SilviaCabin',beforeRoot(){
    const {scenes,materials}=parser.json
    scenes[0].nodes=cabinNodes
    for(const i of retrimmed)delete materials[i].pbrMetallicRoughness.baseColorTexture
  }}
}

// Project a new suede finish and alignment band around the imported rim.
// The spokes, boss, fasteners and grip retain their original geometry.
function wrap(mesh){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  c.translate(512,512)
  c.fillStyle='#302f34';c.fillRect(-512,-512,1024,1024)
  const ring=(radius,width,color)=>{
    c.lineWidth=width;c.strokeStyle=color
    c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke()
  }
  ring(457,182,'#96132a')
  ring(457,36,'#b11a2f')
  c.fillStyle='#331b1b';c.fillRect(-27,-510,54,100)
  c.fillStyle='#ffba33';c.fillRect(-23,-510,46,100)
  c.setLineDash([9,5])
  for(const r of [424,491])ring(r,2.8,'#ff8064')
  const pixels=c.getImageData(0,0,1024,1024)
  let seed=1989
  for(let i=0;i<pixels.data.length;i+=4){
    seed=seed*16807%2147483647
    const d=seed/2147483647*43-21
    for(let j=0;j<3;j++)pixels.data[i+j]+=d
  }
  c.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const {position:p,uv}=mesh.geometry.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,.5-p.getX(i)/.396,.5+p.getY(i)/.396)
  const m=mesh.material
  m.map=map;m.metalness=.02;m.roughness=.86
}

function badge(mesh){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')
  c.translate(128,128)
  c.fillStyle='#222329';c.fillRect(-128,-128,256,256)
  c.beginPath();c.arc(0,0,107,0,2*Math.PI);c.fillStyle='#101115';c.fill()
  c.strokeStyle='#baafb0';c.lineWidth=5;c.stroke()
  c.fillStyle='#fdebc4';c.textAlign='center';c.font='italic 900 44px Arial'
  c.fillText('SILVIA',0,13)
  c.fillStyle='#f23230';c.fillRect(-65,26,126,6)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const {position:p,uv}=mesh.geometry.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,.5-p.getX(i)/.052,.5+p.getY(i)/.052)
  const g=mesh.geometry,m=mesh.material
  m.color.set(0x45464d);m.metalness=.58;m.roughness=.36
  // The cap is the last 252 triangles of the steering insert.
  g.addGroup(0,7984*3,0);g.addGroup(7984*3,252*3,1)
  mesh.material=[m,new T.MeshStandardMaterial({map,roughness:.4,side:T.DoubleSide})]
}

// Move the mirror and its stalk toward the driver, clear of the timing HUD.
const mirrorOffset=.196
function mirrorHousing(g){
  const p=g.attributes.position
  for(const i of new Set(g.index.array.subarray(674*3,1925*3)))p.setX(i,p.getX(i)-mirrorOffset)
}

function mirror(mesh,map){
  const {position:p,uv}=mesh.geometry.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,.5+2.6*p.getX(i),.54+4.6*(p.getZ(i)-.5265))
  mesh.position.x-=mirrorOffset*mesh.scale.x
  mesh.name='Interior_Mirror'
  mesh.material=new T.MeshBasicMaterial({map,color:0xc0cede,side:T.DoubleSide})
}

// Climate labels occupy separate quads on one atlas. Flip each in place
// so the icons and text remain readable after the handedness change.
function switches(g){
  const {uv}=g.attributes,ix=g.index.array
  for(let face=54;face<92;face+=2){
    const verts=new Set(ix.subarray(face*3,face*3+6))
    const u=[...verts].map(i=>uv.getX(i)),center=Math.min(...u)+Math.max(...u)
    for(const i of verts)uv.setX(i,center-uv.getX(i))
  }
  // Omit the static needles in the donor instrument panel.
  g.setDrawRange(0,118*3)
}

// Assign only the four front triangles of the handheld tuner's LCD to
// the live drift-angle readout, leaving the original buttons and case.
function tuner(mesh,map){
  mesh.position.x+=.049
  mesh.position.z-=.012
  const g=mesh.geometry,{uv}=g.attributes
  for(const i of new Set(g.index.array.subarray(1364*3,1368*3))){
    uv.setXY(i,(.7727-uv.getX(i))/.347,(uv.getY(i)-.5394)/.183)
  }
  g.addGroup(0,1364*3,0)
  g.addGroup(1364*3,4*3,1)
  g.addGroup(1368*3,g.index.count-1368*3,0)
  mesh.material=[mesh.material,new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide})]
}

// Shade the footwells, the lower door pockets and the underside of the
// dash. Keep the upper trim responsive to the current track lighting.
function shade(mesh){
  const g=mesh.geometry,p=g.attributes.position
  const color=new T.BufferAttribute(new Float32Array(p.count*3),3)
  for(let i=0;i<p.count;i++){
    const light=.14+.86*T.MathUtils.smoothstep(p.getZ(i),-.32,.18)
    color.setXYZ(i,light,light,light)
  }
  g.setAttribute('color',color)
  mesh.material.vertexColors=true
  mesh.material.envMapIntensity=.48
}

export async function silviaCabin(data,spec,mirrorMap,bitmaps){
  const loader=new GLTFLoader().register(selectCabin)
  const {scene,parser}=await parseModel(loader,data,'')
  const dash=new T.Group(),wheel=new T.Group()
  dash.name='Silvia_Cabin'
  wheel.name='Silvia_Steering'
  const spindle=[-.36,.77,.18,.308]
  const cluster=silviaCluster(spec),meter=slipMeter()
  // The source uses X across, Y forward and Z up. Swap the last two axes
  // for right-hand drive. Keep the wheel artwork in its original handedness.
  for(const mesh of [...scene.children]){
    const id=parser.associations.get(mesh).nodes
    const m=mesh.material
    if(!T.Cache.enabled&&m.map?.image?.close)bitmaps.add(m.map.image)
    mesh.name='Silvia_'+id
    if(id===53||id===54){
      const g=mesh.geometry
      g.translate(.3991,-.21535,-.10815)
      g.rotateX(-Math.PI/2)
      g.rotateY(Math.PI)
      g.rotateX(-spindle[3])
      if(id===53)wrap(mesh)
      else badge(mesh)
      mesh.scale.setScalar(.9)
      wheel.add(mesh)
    }else{
      mesh.rotation.x=-Math.PI/2
      mesh.scale.set(.90,-.90,.90)
      mesh.position.set(0,.658,.006)
      if(id!==45)shade(mesh)
      if(id===22)mesh.position.y-=.012 // steering column shroud
      if(id===27)switches(mesh.geometry)
      if(id===31)tuner(mesh,meter.map)
      if(id>=34&&id<=37)mesh.scale.x*=-1 // stereo and auxiliary dials
      if(id===38)mirrorHousing(mesh.geometry)
      if(id===45)mirror(mesh,mirrorMap)
      if(id===39||id===43)m.color.set(0x0a0b0d)
      if(id===24)m.roughness=.32
      if(id===28)m.color.set(0x949499)
      if(id===65||id===92)m.color.set(0xa53444)
      if(id===41)m.color.set(0x09090a)
      dash.add(mesh)
    }
  }
  const display=new T.Mesh(new T.PlaneGeometry(.252,.095),
    new T.MeshBasicMaterial({map:cluster.map,toneMapped:false,alphaTest:.5}))
  display.name='Interior_Cluster'
  display.position.set(-.36,.773,.50)
  display.rotation.set(.296,Math.PI,0)
  dash.add(display)
  return {dash,wheel,spindle,update(car){
    cluster.update(car)
    meter.update(car)
  }}
}
