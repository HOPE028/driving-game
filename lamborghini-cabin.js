import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {clusterTexture,navigationTexture} from './lamborghini-cluster.js'
import {lamborghiniWheel} from './lamborghini-wheel.js'

// Construction coordinates are millimetres in the unrotated chassis frame.
// Positive X is driver's left, positive Z points toward the windscreen.
const clusterOutline=[[-100,62],[100,62],[158,-13],[133,-62],[-133,-62],[-158,-13]]
function screen(group,name,map,outline,width,height,x,y,z,pitch=0){
  const g=new T.ShapeGeometry(new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y))))
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,.5-p.getX(i)/width,.5+p.getY(i)/height)
  const panel=new T.Mesh(g,new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false}))
  panel.name=name
  panel.position.set(x,y,z)
  panel.rotation.x=pitch
  group.add(panel)
  return panel
}

// A small repeating grain keeps the leather matte in the sun. The adjacent
// carbon panels use a two-over, two-under twill with alternating highlights.
export function upholstery(carbon){
  const size=128,data=new Uint8Array(size*size*4)
  let seed=173
  for(let i=0;i<size*size;i++){
    const x=i%size,y=i>>7
    seed=seed*16807%2147483647
    const warp=((x>>3)+(y>>3))%4<2
    const value=carbon?(warp?183:114)+48*Math.sin(((warp?x:y)%8)*.45):213+27*(seed/1073741824-1)
    data.fill(value,i*4,i*4+3);data[i*4+3]=255
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
  return map
}

function rect(w,h,b=0){
  const u=w/2,v=h/2
  return b?[[-u+b,v],[u-b,v],[u,v-b],[u,-v+b],[u-b,-v],[-u+b,-v],[-u,-v+b],[-u,v-b]]:
    [[-u,v],[u,v],[u,-v],[-u,-v]]
}

// Bake the fixed cabin into one draw per finish. Each section starts at the
// driver-facing surface and extends away from it along the panel normal.
function coachwork(group){
  const grain=upholstery(false),carbon=upholstery(true)
  const finishes={
    black:[0x0a0b0f,.85], suede:[0x1e1e24,.93,0,grain], red:[0x9f2126,.66,0,grain],
    lacquer:[0x14141b,.25,.42], carbon:[0x3c3c41,.43,.23,carbon],
    metal:[0x95969d,.36,.77], thread:[0xb4aba0,.88]
  }
  const batches={}
  function part(finish,g,x,y,z,pitch=0,yaw=0,roll=0){
    g.rotateZ(roll);g.rotateX(pitch);g.rotateY(yaw);g.translate(x,y,z)
    const {position:p,uv}=g.attributes
    const shades=new Float32Array(3*p.count)
    const tile=finish==='carbon'?39:72
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i)
      uv.setXY(i,(a+.64*c)/tile,(b-.74*c)/tile)
      // Shade the footwells and the leather tucked under the dash lip.
      // Surface lighting and reflections still follow the car around a lap.
      let light=T.MathUtils.clamp((b-280)/390,.18,1)
      if(finish==='red'&&c>680&&b<710)light*=T.MathUtils.clamp((710-b)/65,.23,1)
      shades.fill(light,i*3,i*3+3)
    }
    g.setAttribute('color',new T.BufferAttribute(shades,3))
    const batch=batches[finish]??=[]
    batch.push(g)
  }
  function panel(finish,points,depth,bevel,...pose){
    const shape=new T.Shape(points.map(p=>new T.Vector2(...p)))
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2})
    part(finish,g,...pose)
  }
  function block(finish,w,h,d,b,...pose){
    const corner=Math.min(b,.4*(Math.min(w,h)-2*b))
    panel(finish,rect(w-2*b,h-2*b,corner),d,b,...pose)
  }
  function join(){
    for(const [finish,parts] of Object.entries(batches)){
      const [color,roughness,metalness=0,map=null]=finishes[finish]
      const mat=new T.MeshStandardMaterial({color,roughness,metalness,map,vertexColors:true,envMapIntensity:.45})
      const mesh=new T.Mesh(mergeGeometries(parts),mat)
      mesh.name='Cabin_'+finish
      group.add(mesh)
    }
  }
  // Flat strips of topstitching, grouped with the rest of the thread.
  function seam(length,...pose){
    const g=new T.BufferGeometry(),vertices=[]
    for(let x=-length/2;x<length/2-4;x+=6){
      vertices.push(x,0,0,x+4,1,0,x+4,0,0,x,0,0,x,1,0,x+4,1,0)
    }
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('uv',new T.BufferAttribute(new Float32Array(vertices.length/3*2),2))
    g.computeVertexNormals()
    part('thread',g,...pose)
  }
  return {block,panel,join,seam}
}

function binnacle({panel,block},countach,x,y,z,pitch){
  const bezel=(finish,margin,offset,depth,bevel)=>{
    const outline=clusterOutline.map(([u,v])=>[u*(1+margin/140),v*(1+margin/62)])
    panel(finish,outline,depth,bevel,x,y-offset*Math.sin(pitch),z+offset*Math.cos(pitch),pitch)
  }
  if(countach){
    // Stepped shoulders taper into the top pad under the windscreen.
    const hood=[[-193,-12],[-140,72],[-100,90],[0,98],[100,90],[140,72],[193,-12],
      [174,-12],[111,66],[-111,66],[-174,-12]]
    panel('red',hood,151,4,x,y,z-25,.13)
    panel('carbon',hood.map(([u,v])=>[u*.987,v*.963]),17,2,x,y,z-28,.13)
    bezel('red',22,15,138,6)
    bezel('carbon',18,10,120,4)
  }
  bezel('black',15,7,35,3)
  bezel('metal',11,5,14,2)
  bezel('lacquer',9,3,12,1.4)
  bezel('black',4,1,9,.5)
  for(const s of [-1,1]){
    block('black',32,9,4,1.5,x+46*s,y-65,z-65*pitch-2,pitch)
    block('metal',20,1.6,2,0,x+46*s,y-65,z-65*pitch-5,pitch)
  }
}

function countachDash({block,panel,seam}){
  // The upper crash pad rolls down over a narrow red leather lip. The
  // lower fascia and the tunnel intersect behind the navigation surround.
  block('suede',174,92,243,26,331,626,493,.21)
  block('black',1650,413,470,22,0,389,754)
  block('red',1640,148,212,16,0,628,720,.18)
  block('black',1600,42,173,6,0,708,717)
  block('red',1560,26,173,7,0,730,706)
  block('suede',1590,59,493,15,0,752,729,.033)
  block('suede',1500,44,201,8,0,760,1114,.10)
  seam(1460,0,736,698)
  for(const sign of [-1,1]){
    block('black',466,10,34,3,sign*378,787,1031,.034)
    block('carbon',355,10,4,2,sign*385,549,698,.18)
    seam(345,sign*385,562,690,.18)
  }
  // Recessed twin centre outlets with separate silver inner and outer lips.
  for(const x of [-604,-62,62,604]){
    const vent=[[-43,24],[42,24],[60,8],[60,-8],[42,-24],[-43,-24],[-58,-9],[-58,9]]
    const layer=(finish,scale,z,depth,bevel)=>panel(finish,vent.map(([a,b])=>[a*scale,b*scale]),depth,bevel,x,681,z,.15)
    layer('carbon',1.09,673,66,2)
    layer('metal',1,670,6,1)
    layer('lacquer',.944,668,6,1)
    layer('metal',.62,666,5,1)
    layer('black',.57,664,4,1)
    for(let i=-2;i<=2;i++)block('suede',1.6,21,2,0,x+i*11,681,662,.15)
    block('lacquer',60,2,3,.3,x,681,661)
  }
  block('metal',18,4,4,1,0,681,665)
}

function doors({block,panel,seam}){
  for(const s of [-1,1]){
    const yaw=s*Math.PI/2
    block('black',1570,496,180,19,705*s,499,130,0,yaw)
    block('carbon',1420,73,113,12,687*s,711,196,0,yaw)
    block('red',1430,63,92,11,678*s,710,188,0,yaw)
    seam(1170,665*s,690,114,0,yaw)
    seam(1170,665*s,733,114,0,yaw)
    block('black',1400,15,64,5,784*s,755,213,0,yaw)
    const shape=[[-565,-83],[-438,75],[305,75],[480,-83]]
    panel('red',shape.map(([x,y])=>[x*s,y]),43,8,s*684,572,120,0,yaw)
    for(let j=-2;j<=2;j++){
      block('suede',1.6,184,3,0,s*675,573,115+128*j,0,yaw,-.64*s)
      seam(175,s*674,573,108+128*j,0,yaw,.93*s)
      seam(175,s*674,573,122+128*j,0,yaw,.93*s)
    }
    block('carbon',820,86,103,14,627*s,453,94,0,yaw)
    block('red',812,36,98,10,616*s,482,88,0,yaw)
    block('carbon',216,48,35,6,664*s,587,498,0,yaw)
    block('metal',163,10,19,3,651*s,591,496,0,yaw)
    block('black',131,12,5,2,658*s,576,482,0,yaw)
    // Raked A-pillar linings follow the sides of the existing glass.
    block('suede',140,95,795,31,577*s,1042,452,.37,.292*s)
    block('black',96,109,655,22,556*s,1045,512,.372,.293*s)
    block('suede',143,97,668,30,554*s,1054,-81,.021,.096*s)
    block('black',402,28,149,11,346*s,1056,309,.068)
    block('suede',389,19,140,8,346*s,1050,312,.068)
  }
  block('black',1630,120,1700,8,0,178,-700)
  block('suede',1270,54,952,15,0,1084,-451)
  block('black',1245,18,95,7,0,1055,425)
  block('suede',250,36,265,13,0,1050,262)
  block('carbon',157,15,82,4,0,1032,402)
  for(const x of [-49,49])block('metal',36,6,39,2,x,1025,424)
}

function mirror(group,{block},map){
  block('black',49,28,80,7,0,1055,495,.73)
  block('suede',209,64,39,10,0,986,499,0,-.23)
  block('black',206,60,9,5,0,986,487,0,-.23)
  const glass=screen(group,'Interior_Mirror',map,rect(193,49,8),193,49,1,986,480)
  glass.rotation.y=-.23
  glass.material.color.setHex(0xc0cede)
  // Sample the middle of the shared rear feed, reflected horizontally.
  const uv=glass.geometry.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,.825-.65*uv.getX(i),.4+.30*uv.getY(i))
}

function tunnel({block,panel}){
  block('black',300,290,850,25,0,314,-98)
  block('red',276,110,777,18,0,431,12,.046)
  block('carbon',235,35,588,11,0,474,46,.04)
  block('red',240,244,155,14,0,540,644,.63)
  block('carbon',213,219,82,9,0,549,610,.63)
  block('black',144,184,14,5,0,543,593,.63)
  block('carbon',225,37,64,4,0,462,461,1.05)
  block('black',196,34,22,8,0,470,354,1.47)
  block('metal',41,34,18,8,0,490,355,1.47)
  panel('red',rect(53,76,13),22,4,0,494,223,1.5)
}

// The SVJ dash and switches already have a shell in the GLB. Give the
// recessed vents, carbon console rails and door caps actual depth.
function aventadorTrim({block,panel,seam}){
  const vent=[[-118,23],[118,23],[114,-9],[104,-23],[-104,-23],[-114,-9]]
  panel('carbon',vent,31,4,0,638,735,.32)
  panel('black',vent.map(([x,y])=>[x*.959,y*.92]),12,2,0,638,730,.32)
  for(const s of [-1,1]){
    const yaw=s*Math.PI/2
    for(let i=-2;i<=2;i++){
      block('lacquer',86,4,6,1,s*55,638+7*i,724+2.2*i,.32)
      block('metal',83,1,2,0,s*55,640+7*i,723+2.2*i,.32)
    }
    block('metal',26,7,5,1,s*54,638,718,.32)
    block('carbon',20,126,40,4,s*104,559,598,.69)
    block('metal',2,122,5,.5,s*97,561,592,.69)
    block('carbon',721,39,43,7,669*s,665,247,0,yaw)
    seam(695,661*s,654,247,0,yaw)
    block('red',689,3,4,.6,662*s,678,247,0,yaw)
  }
  block('suede',130,27,23,3,-257,596,695,.70)
  block('carbon',10,49,9,2,0,638,723,.32)
  block('carbon',222,38,27,4,0,539,550,1.05)
}

// The two consoles have the same bank of aircraft-style rockers. One
// transparent strip carries the switch legends across the seven caps.
function rockers(trim,{block},countach){
  const [y,z]=countach?[485,465]:[549,534]
  const canvas=document.createElement('canvas')
  canvas.width=840;canvas.height=40
  const ctx=canvas.getContext('2d')
  ctx.scale(4,4);ctx.lineWidth=.85;ctx.lineJoin='round'
  for(let i=-3;i<=3;i++){
    block('black',26,29,26,2,30*i,y-8,z+12,1.04)
    block('metal',18,14,7,2,30*i,y-2,z+5,1.04)
    block('lacquer',16,11,4,1,30*i,y,z,1.04)
    ctx.save()
    ctx.translate(105+30*i,5)
    ctx.strokeStyle=i?'#ebedf3':'#ff3838'
    if(i===0)ctx.stroke(new Path2D('M0 -4L5 3H-5Z M0 -1L2 2H-2Z'))
    else if(Math.abs(i)===1)ctx.stroke(new Path2D('M-3 0V-3H3V0 M-4 0H4V3H-4Z'))
    else if(Math.abs(i)===2)ctx.stroke(new Path2D('M-5 1L-3 -2H3L5 1H-5 M-3 2V3 M3 2V3'))
    else{
      ctx.scale(-Math.sign(i),1)
      ctx.stroke(new Path2D('M-5 -3H1L5 2H-5Z M0 0V4'))
    }
    ctx.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const icons=screen(trim,'Cabin_Switches',map,rect(210,10),210,10,0,y+1.8,z-1.1,1.04)
  icons.material.transparent=true
  icons.material.depthWrite=false
}

// Lettering sits on the fascia, separate from the navigation panel.
function scriptBadge(trim,countach){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=96
  const ctx=canvas.getContext('2d')
  ctx.font='italic bold 82px "Brush Script MT", "URW Chancery L", cursive'
  ctx.textAlign='center'
  const chrome=ctx.createLinearGradient(0,8,0,86)
  chrome.addColorStop(0,'#eef0f4');chrome.addColorStop(.5,'#aaafbb');chrome.addColorStop(.7,'#ffffff');chrome.addColorStop(1,'#949ba6')
  ctx.shadowColor='#020207';ctx.shadowBlur=4;ctx.shadowOffsetY=6
  ctx.fillStyle=chrome;ctx.fillText('Lamborghini',256,70,503)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const pose=countach?[0,628,650,.63]:[-256,599,690,.70]
  const badge=screen(trim,'Cabin_Script',map,rect(120,23),120,23,...pose)
  badge.material.transparent=true
  badge.material.depthWrite=false
}

export function lamborghiniCabin(spec,spindle,mirrorMap){
  const countach=spec.id==='countach'
  const dash=new T.Group(),trim=new T.Group()
  trim.scale.setScalar(.001)
  const {wheel,paddles}=lamborghiniWheel(spec)
  wheel.name='Lamborghini_Rim'
  paddles.name='Lamborghini_Paddles'
  paddles.position.fromArray(spindle)
  paddles.rotation.x=spindle[3]
  dash.add(trim,paddles)
  const cluster=clusterTexture(spec)
  const [x,y,z,pitch]=countach?[331,705,685,.18]:[362,693,700,.093]
  screen(trim,'Interior_Cluster',cluster.map,clusterOutline,316,124,x,y,z,pitch)
  const panels=coachwork(trim)
  binnacle(panels,countach,x,y,z,pitch)
  if(countach){
    countachDash(panels)
    doors(panels)
    mirror(trim,panels,mirrorMap)
    tunnel(panels)
  }else aventadorTrim(panels)
  rockers(trim,panels,countach)
  panels.join()
  scriptBadge(trim,countach)
  const nav=navigationTexture(spec)
  const [w,h,cy,cz,angle]=countach?[126,166,543,584,.63]:[166,54,534,655,.419]
  const console=screen(trim,'Interior_Navigation',nav.map,rect(w,h,3),w,h,0,cy,cz,angle)
  console.geometry.userData.screen={width:w,height:h,inset:spec.id==='aventador'?[.1,.02,.03,.04]:null}
  return {dash,wheel,console,navigate:nav.update,update:cluster.update}
}
