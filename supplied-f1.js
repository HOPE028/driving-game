// Formula 1 2022 Car by Luis Adrian V. (CC BY 4.0). See CREDITS.md.
// The GLB stores an entire car under one node. All coordinates below
// identify parts of this specific export, before the model's half-turn.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {sections} from './raptor-mesh.js'
import {wheelFinish,instruments,fabric} from './formula-wheel.js'

const finishes={
  Paint:[0xe7182c,.24,.57], Composite:[0x22242c,.45,.27], Metal:[0x78808c,.35,.72],
  Mirror:[0xdbe3f3,.10,.94], Brake:[0xde0714,.26,.18], Halo:[0x1d1f24,.34,.29],
  Wing:[0xffffff,.35,.28], Wheel:[0x343844,.4,.49], Nut:[0xc8a16e,.27,.63],
  Tire:[0x222329,.79,.03], Sidewall:[0xffffff,.78,.03], Stripe:[0xffc942,.51,.17],
  Control:[0xffffff,.56,.11], Gloves:[0xffffff,.94,0], Sleeves:[0xffffff,.93,0]
}

function artwork(width,height,draw){
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  draw(c.getContext('2d'))
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

function paintwork(){
  const map=artwork(768,1536,c=>{
    c.translate(384,768)
    c.scale(768/2.7,768/2.7)
    const dark='#10151e',gold='#ffbd26'
    c.fillStyle=dark
    c.fillRect(-.119,.74,.238,1.69)
    c.fillRect(-.071,-1.85,.142,1.31)
    c.fillStyle=gold
    c.fillRect(-.01,-1.84,.02,1.29)
    for(const edge of [-1,1]){
      c.save();c.scale(edge,1)
      c.fillStyle=gold
      c.fillRect(.093,.74,.012,1.69)
      c.fillRect(.042,-1.85,.01,1.31)
      c.transform(1,0,.035,1,0,0)
      c.fillStyle=dark
      c.fillRect(.632,-1.28,.276,1.47)
      c.fillStyle=gold
      c.fillRect(.639,-1.28,.012,1.47)
      c.fillRect(.765,-.942,.115,.039)
      c.fillRect(.765,-.875,.115,.039)
      c.translate(.801,-.33);c.rotate(-Math.PI/2);c.scale(edge,1);c.scale(.003,.003)
      c.fillStyle='white';c.textAlign='center';c.font='italic 900 42px Arial'
      c.fillText('VELOCITY',0,15,268)
      c.restore()
    }
    c.scale(.003,.003)
    c.fillStyle='white';c.textAlign='center';c.font='italic 900 73px Arial'
    c.fillText('22',0,676,58)
    c.fillStyle=gold
    c.fillRect(-23,699,46,12);c.fillRect(-23,718,46,12)
  })
  return {map}
}

// Wrap the stripe around the sidepods by unfolding the flanks toward
// the edges of one top projection. UVs follow the panels through impacts.
export function formulaLivery({geometry:g,material:m},layers){
  const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(2*p.count),2)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const side=T.MathUtils.smoothstep(Math.abs(x),.3,.49)
    const across=T.MathUtils.lerp(x,Math.sign(x)*(1.22-y),side)
    uv.setXY(i,.5+across/2.7,.5-z/5.4)
  }
  g.setAttribute('uv',uv)
  m.map=layers(paintwork).map
  const coat=m.onBeforeCompile
  m.onBeforeCompile=shader=>{
    coat(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 marks = texture2D(map,vMapUv);
      diffuseColor.rgb = mix(diffuseColor.rgb, marks.rgb, marks.a);
    `)
  }
}

// Project the markings onto the existing tire sidewalls and rear flap.
// The source has no images. All four tires can share one decal texture.
function lettering(){
  const Sidewall=artwork(512,512,c=>{
    c.translate(256,256)
    c.fillStyle='#23252a';c.fillRect(-256,-256,512,512)
    c.textAlign='center'
    c.strokeStyle=c.fillStyle='#ffbd26'
    c.lineWidth=4
    c.beginPath();c.arc(0,0,225,0,Math.PI*2);c.stroke()
    c.font='italic 900 29px Arial'
    for(const label of ['VELOCITY','V • SPORT']){
      c.save()
      c.rotate(-(label.length-1)*.067)
      for(const letter of label){
        c.fillText(letter,0,-187)
        c.rotate(.134)
      }
      c.restore()
      c.rotate(Math.PI)
    }
  })
  const Wing=artwork(768,144,c=>{
    c.fillStyle='#11161e';c.fillRect(0,0,768,144)
    c.fillStyle='#ffbd26'
    c.transform(1,0,-.28,1,26,0)
    c.fillRect(48,29,21,86);c.fillRect(79,29,21,86)
    c.font='900 114px Arial'
    c.fillStyle='#f8fcff'
    c.fillText('VELOCITY',123,113,586)
  })
  return {Sidewall,Wing,Gloves:fabric(false),Sleeves:fabric(true)}
}

// The front of the imported steering wheel carries a small live dash.
export function formulaDisplay(model,spec){
  const update=instruments(model.getObjectByName('Steer_Control').material.emissiveMap,spec)
  const sleeves=model.getObjectByName('Interior_Sleeves').geometry
  const p=sleeves.attributes.position.setUsage(T.DynamicDrawUsage),rest=p.array.slice()
  const [cx,cy]=model.userData.steering
  let lastSteer
  return (car,cockpit)=>{
    // Keep the shoulders in the seat while the cuffs follow the gloves.
    const turn=car.handAngle??car.steering*spec.steeringRatio
    if(lastSteer!==turn){
      lastSteer=turn
      for(let i=0;i<p.count;i++){
        const x=rest[i*3]-cx,y=rest[i*3+1]-cy
        const a=-turn*T.MathUtils.smoothstep(rest[i*3+2],-.12,.135)
        p.setXY(i,cx+x*Math.cos(a)-y*Math.sin(a),cy+x*Math.sin(a)+y*Math.cos(a))
      }
      p.needsUpdate=true
    }
    if(cockpit)update(car)
  }
}

function group(parent,name){
  const g=new T.Group()
  g.name=name;parent.add(g)
  return g
}

// Project from the driver's eye so the slanted, recessed glass doesn't
// skew the horizon. The visible openings span |x|/depth ≈ .93 to 1.20.
// Put straight back just inside both inner edges for a close follower.
function formulaMirrors(g,[,eyeY,eyeZ]){
  const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(2*p.count),2)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),depth=eyeZ+p.getZ(i)
    // Model +X is driver left, as is increasing U on the rear camera.
    // Keep its horizon (V ≈ .52) level and preserve the feed's aspect.
    const u=x/depth-.975*Math.sign(x),v=(p.getY(i)-eyeY)/depth+.15
    uv.setXY(i,.5+2*u,.52+2*(16/9)*v)
  }
  g.setAttribute('uv',uv)
}

// The source includes the driver's arms and gloves. Complete the seated
// figure separately from the imported car. Bake the neutral pose in chassis
// space for the same batched exterior used by opponents and replays.
function driver(model){
  function part(name,g,color,roughness,metalness){
    const material=new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})
    const mesh=new T.Mesh(g,material)
    mesh.name='Body_Driver'+name
    model.add(mesh)
    return mesh
  }
  const shoulders=new T.SphereGeometry(1,16,10).scale(.177,.18,.122)
    .rotateX(-.23).translate(-.007,.51,-.147)
  const collar=new T.CylinderGeometry(.077,.094,.097,16).translate(0,.661,-.208)
  part('Suit',mergeGeometries([shoulders,collar]),0x252933,.84,.06)

  // Successive horizontal sections of the chin guard, eye port and dome.
  // At the jaw the shell projects farther forward than it does at the brow.
  function profile(rows,arc=Math.PI){
    const points=rows.map(([radius,height])=>new T.Vector2(radius,height))
    const g=new T.LatheGeometry(points,32,-arc,2*arc)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),z=p.getZ(i)
      const jaw=Math.max(0,z)*T.MathUtils.smoothstep(.79-y,0,.075)
      p.setZ(i,1.16*z+.36*jaw-.205)
    }
    g.computeVertexNormals()
    return g
  }
  const helmet=profile([[.079,.667],[.115,.686],[.126,.731],[.129,.792],[.129,.83],
    [.127,.843],[.121,.861],[.11,.88],[.096,.898],[.075,.912],[.05,.924],[.024,.931],[0,.932]])
  const helmetMesh=part('Helmet',helmet,0xffc12e,.24,.22)
  const colors=new T.BufferAttribute(new Float32Array(3*helmet.attributes.position.count),3)
  for(let i=0;i<colors.count;i++){
    const row=i%13
    const stripe=row===0||row===1||row===5||row===9
    colors.setXYZ(i,stripe?.035:1,stripe?.048:1,stripe?.088:1)
  }
  helmet.setAttribute('color',colors)
  helmetMesh.material.vertexColors=true
  const visor=profile([[.13,.761],[.135,.772],[.136,.805],[.135,.829],[.13,.84]],1.44)
  part('Visor',visor,0x14203a,.145,.65)
}

export function prepareFormula(scene,spec,layers){
  const model=new T.Group(),groups=new Map(),maps=layers(lettering)
  // Remove the small yaw in the export. Raw X points forward and Z down.
  const source=i=>scene.getObjectByName('Object_'+i).geometry.rotateZ(.01714).translate(0,-.034,0)
  const axle=spec.wheelbase/18.688
  const frame=new T.Matrix4().set(0,-.195,0,0, 0,0,-.181,.578, axle,0,0,-.38*axle, 0,0,0,1)
  const center=new T.Vector3()
  const corner=b=>(b.min.x>0?'F':'R')+(b.min.y>0?'R':'L')
  function add(name,g){
    if(!groups.has(name))groups.set(name,[])
    groups.get(name).push(g.deleteAttribute('uv'))
  }
  function partition(i,role){
    for(const [name,g] of sections(source(i),role))add(name,g)
  }
  driver(model)
  add('Interior_Sleeves',source(4))
  add('Steer_Gloves',source(5))
  add('Steer_Control',source(12))
  add('Body_Halo',source(6))
  model.userData.steering=[0,.591,.205,.045]
  for(const i of [7,8])partition(i,(_,box)=>{
    // The front wing endplates are just as wide as the center locks.
    if(box.max.x<8 && (box.min.y>4.62||box.max.y< -4.62))return corner(box)+'_Nut'
    return i===8?'Body_Metal':'Body_Composite'
  })
  partition(9,(_,box)=>{
    const {x,y,z}=box.getCenter(center)
    if(x< -12.5&&z< -1.41)return 'Body_Wing'
    // Only the triangles fanning out from the centre of the recessed
    // glass span both axes. Keep the rim and side walls painted.
    if(box.min.x>1.6&&box.max.x<1.94&&Math.abs(y)>2.60&&z<-.63&&
        box.max.y-box.min.y>.30&&box.max.z-box.min.z>.10)return 'Body_Mirror'
    if(x>-.6&&x<2.75&&Math.abs(y)<1.65&&z<-.65)return 'Body_Halo'
    if(x>2.12&&x<4.4&&Math.abs(y)<.3&&z<-.59)return 'Body_Halo'
    if(x>10.25&&Math.abs(y)>1.2&&z>1.68)return 'Body_Composite'
    return 'Body_Paint'
  })
  add('Body_Brake',source(10));add('Body_Brake',source(11))
  for(const [i,finish] of [[13,'Stripe'],[14,'Wheel'],[15,'Tire'],[16,'Sidewall'],[17,'Composite']]){
    partition(i,(_,box)=>corner(box)+'_'+finish)
  }

  const hubs={}
  for(const end of ['FR','FL','RR','RL']){
    const front=end[0]==='F',side=end[1]==='L'?1:-1
    const hub=group(model,'Hub'+end),rim=group(hub,'Wheel'+end)
    const along=front?7.342:-11.346
    hub.position.set(side*(front?.833:.796),spec.wheelRadius,(along-.38)*axle)
    // Use the exported tread's axle for spin. Finish the conversion with
    // equal radial scales, keeping the noticeably wider rear slicks.
    const tire=groups.get(end+'_Tire')[0]
    tire.computeBoundingBox()
    const {x,y,z}=tire.boundingBox.getCenter(new T.Vector3())
    const r=spec.wheelRadius/1.987
    const toRim=new T.Matrix4().set(0,front?-.151:-.14,0,0, 0,0,-r,0, r,0,0,0, 0,0,0,1)
      .multiply(new T.Matrix4().makeTranslation(-x,-y,-z))
    hubs[end]={hub,rim,toRim,side}
  }
  const materials={}
  for(const [name,list] of groups){
    const [part,role]=name.split('_'),wheel=hubs[part]
    const g=list.length===1?list[0]:mergeGeometries(list)
    g.applyMatrix4(wheel?.toRim??frame)
    const [color,roughness,metalness]=finishes[role]
    const material=materials[role]??=new T.MeshStandardMaterial({
      name:role,color,roughness,metalness,map:maps[role]??null,side:T.DoubleSide
    })
    const mesh=new T.Mesh(g,material)
    mesh.name=wheel?'Wheel'+name:name
    if(role==='Brake')material.emissive.setHex(color)
    if(role==='Mirror')formulaMirrors(g,spec.eye)
    if(role==='Wing')material.onBeforeCompile=shader=>{
      // The export uses one double-sided flap for both views.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 wingUV = vec2(gl_FrontFacing ? 1.0-vMapUv.x : vMapUv.x,vMapUv.y);
        diffuseColor *= texture2D(map,wingUV);
      `)
    }
    if(role==='Control')wheelFinish(material,layers)
    if(maps[role]||role==='Control'){
      const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(2*p.count),2)
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        if(role==='Wing')uv.setXY(i,.5-x/1.06,(y-.856)/.113)
        if(role==='Control')uv.setXY(i,.5-(x+.007)/.30,.5+(y-.591+Math.max(0,z-.267)*.6)/.16)
        if(role==='Gloves')uv.setXY(i,Math.abs(x+.007)/.22,.5+(y-.591+.35*(z-.27))/.20)
        if(role==='Sleeves')uv.setXY(i,Math.abs(x)/.22,(z+.16)/.39)
        if(role==='Sidewall')uv.setXY(i,.5-z*wheel.side/.72,.5+y/.72)
      }
      g.setAttribute('uv',uv)
    }
    // Centre the imported wheel on the seat and bring it within reach.
    // Carry the gloves and cuffs with it, leaving both shoulders fixed.
    if(part==='Steer')g.translate(.007,0,-.065)
    if(role==='Sleeves'){
      const p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const z=p.getZ(i),f=T.MathUtils.smoothstep(z,-.12,.20)
        p.setXYZ(i,p.getX(i)+.007*f,p.getY(i),z-.065*f)
      }
    }
    // The small front deflectors steer with the hub but never spin.
    const parent=wheel?(role==='Composite'?wheel.hub:wheel.rim):model
    parent.add(mesh)
  }
  return model
}
