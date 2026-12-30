import {changed as updateRows} from './buffer-updates.js'

// These are rigid, chassis-space parts of the current rigs. Body_ alone
// also includes mirrors, windows and even some complete cabin assemblies.
// A few material batches include both trim and bodywork. Only their outer
// skin can move (see the rest-position test below).
const exterior = {
  r35: ['Paint','Carbon','Lenses','Exterior','Red','Badge','LED'],
  laferrari: ['Paint','Trim','1','Dark','Tail','5','Silver','LampCover','Metal'],
  countach: ['Paint','1','LampCover','9','2','Silver','5','Tail','12','18'],
  aventador: ['Paint','Headlight','1','Metal','LampCover','Silver','Trim','Tail','RedLens','Dark','20','21'],
  gt3rs: ['Paint','0','1','3','5','13','15','16','Tail','Glass'],
  s13: ['Paint','body_paint2','body_focus','body_chrome','body_plastic','exh_chrome',
    'Headlight','headlight_pl','headlight_chrome','blinker_glass','Tail','logo_panel.005',
    'logo_chrome','number_pl','number_tex'],
  sti: ['Paint','Plastic','LampCover','Tail','BrushedMetal','Headlight','Reflectors','TurnSignal'],
  batmobile: ['Paint','Chasis','Capo','Parachoques','Rejilla','Backside','PlacasLateralesFrontales','JaulaMotor','TuboDeEscape','LuzDelantera','LuzTrasera','TailMounts','Reverse','Running','Ducts'],
  f1: ['Paint','Composite','Brake','Wing','Metal'],
  raptor: ['Paint','Trim','Graphite','Steel','Amber','Headlight','LampCover','Brake','Tail','Steps','Plate']
}

// Half-width to keep clear at the doors, measured against the inside
// trim of each rig. The Countach's side intake is particularly shallow.
const cabin = {r35:.755,laferrari:.71,countach:.89,aventador:.68,gt3rs:.74,s13:.73,sti:.80,raptor:.93,f1:.36,batmobile:.75}

export function isPanel(spec,mesh){
  const position=mesh.geometry.attributes.position
  return mesh.name.startsWith('Body_') && !mesh.isSkinnedMesh &&
    exterior[spec.id]?.includes(mesh.name.slice(5)) &&
    !position.isInterleavedBufferAttribute && position.array instanceof Float32Array &&
    mesh.position.lengthSq()===0 && mesh.quaternion.w===1 &&
    mesh.scale.x===1 && mesh.scale.y===1 && mesh.scale.z===1
}

const clamp = x => Math.max(0, Math.min(1, x))
const smooth = t => t*t*(3-2*t)

// Scaling a wall normal by half the width and length places oblique hits
// inside the car. Project toward the leading corner, with a smooth
// transition to the middle of the panel for a parallel scrape.
function edge(n){
  return n / Math.sqrt(.036 + .964*n*n)
}

// Vehicle axes are right/rear. Model axes are left/forward. The outward
// normal in vehicle coordinates is the push INWARD in model coordinates.
function strike(spec,x,z,energy,contact){
  const w=spec.width/2, l=spec.length/2
  // A point alone (e.g. an older caller) gives a radial fallback.
  const length=Math.hypot(x/w,z/l)
  const {nx,nz,slide=0,wall=false}=contact??{nx:length?x/w/length:0,nz:length?z/l/length:-1}
  if(wall){
    x=w*edge(nx)
    z=l*edge(nz)
    // Map contact at a slick's outer edge to the nearest bodywork.
    // Behind the front wing, the sidepods and rear wing sit inboard.
    if(spec.openWheel && nz>=0)x*=.70
  }
  const end=Math.abs(nz)
  const drag=slide/(Math.abs(slide)+12)
  return {
    x,z,nx,nz,drag,energy,end,
    y:spec.height*.4,
    span:.39+.49*energy+.23*Math.abs(drag),
    vertical:spec.height*(.22+.2*energy),
    reach:.31+.19*energy+.24*end,
    liner:cabin[spec.id]??.78*w,limit:.18+.21*end,depth:energy*(.155+.155*end),
    // The original cabin liners extend farther from the centre on these two rigs.
    doorEnd:spec.id==='sti'?1.12:spec.id==='raptor'?1.2:.84,
    // The single-seater's exposed tires extend beyond its narrow sidepods.
    width:spec.openWheel?.67*w:w,length:l,height:spec.height
  }
}

function upload({position,normal,wear},first,count){
  updateRows(position,first,count)
  if(normal)updateRows(normal,first,count)
  if(wear)updateRows(wear,first,count)
}

// Sample one continuous displacement field on the undeformed shell.
// Shared seams, separate materials and exhaust emitters see the same
// folds. Successive impacts use the remaining travel from the rest pose.
function crumple(panel,hit,changed){
  const {position,wear,lenses}=panel
  const {x,z,nx,nz,drag,span,vertical,reach,energy,end,width,length,height}=hit
  const p=position.array
  let rest=panel.rest??p,first=-1,last=-1
  for(let i=0,j=0;i<position.count;i++,j+=3){
    const ax=rest[j],ay=rest[j+1],az=rest[j+2]
    const dx=ax+x,dz=az+z,dy=ay-hit.y
    if(Math.abs(dy)>=vertical || Math.abs(dx)>1.45 || Math.abs(dz)>1.45)continue
    // Porsche lamp covers share a buffer with the windscreen.
    if(lenses && Math.abs(az)<1.75)continue
    const skin=Math.max((Math.abs(ax)/width-.78)/.13,(Math.abs(az)/length-.69)/.17)
    if(skin<=0 || ay>height*.76)continue
    const inward=nx*dx+nz*dz
    const across=nx*dz-nz*dx
    const u=(across-.13*drag)/span,v=dy/vertical,d=inward/reach
    const r=u*u+v*v+d*d
    if(r>=1)continue
    // Ease the clearance constraint away towards the axles. Repeated
    // strikes must never push the door through an untouched cabin liner.
    const clearance=Math.abs(ax)-hit.liner+Math.max(0,Math.abs(az)-hit.doorEnd)
    if(clearance<=0)continue
    const limit=Math.min(hit.limit,clearance)
    const depth=Math.min(hit.depth,.80*energy*clearance)
    const mask=smooth(clamp(skin))*smooth(clamp((.76-ay/height)/.14))
    const weight=mask*(1-r)*(1-r)
    const ox=p[j]-ax,oy=p[j+1]-ay,oz=p[j+2]-az
    const travel=Math.sqrt(ox*ox+oy*oy+oz*oz)
    const amount=weight*clamp(1-travel/limit)
    if(amount<.0001)continue

    // A pinched crease splits the contact patch. On harder hits the
    // metal gathers into a diagonal fold, lifting the hood or deck lid
    // just behind the crushed face. Drag draws the crease along the hit.
    const seam=v+.24*u+.18*Math.abs(u+.2)-.28*d
    const pinch=clamp(1-3.6*Math.abs(seam))
    const fold=clamp(1-4.2*Math.abs(u-.32*v+.44*d-.2))
    const ridge=clamp(1-3.8*Math.abs(d-.38+.19*u))
    const buckle=energy*(fold-.46*ridge)
    const crush=depth*amount*Math.min(1.09,.64+.39*pinch+.26*buckle)
    const shear=depth*amount*(.21*drag-.08*buckle)
    const lift=depth*amount*(.16*v+.12*buckle+end*energy*(.44*ridge-.09))
    // Until the first actual dent, the original position buffer is
    // already the rest pose. Leave the other panels unallocated.
    if(rest===p)rest=panel.rest=p.slice()
    p[j]+=nx*crush-nz*shear
    p[j+1]+=lift
    p[j+2]+=nz*crush+nx*shear
    if(wear){
      const scuff=weight*energy*(.85+.55*Math.abs(drag)+.38*pinch)
      wear.array[i]=Math.min(255,wear.array[i]+Math.round(255*scuff))
    }
    changed[i]=Math.min(1,amount*energy*10)
    // Nearby edits cost less as a single WebGL write. Skip large gaps
    // between separate pieces of a shared panel (e.g. left/right lamps).
    if(first<0)first=i
    else if(i-last>768){
      upload(panel,first,last-first+1)
      first=i
    }
    last=i
  }
  if(first<0)return false
  upload(panel,first,last-first+1)
  return true
}

// Accumulate area-weighted face normals only around moved vertices.
// Preserve authored highlights at the edge and handle packed, normalized
// interleaved normals through Three's attribute accessors.
function shade({position,normal,index},changed,sums){
  const p=position.array
  sums.fill(0,0,p.length)
  const size=index?.length??position.count
  for(let i=0;i<size;i+=3){
    const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2
    if(!changed[a]&&!changed[b]&&!changed[c])continue
    const j=a*3,k=b*3,l=c*3
    const x=p[k]-p[j],y=p[k+1]-p[j+1],z=p[k+2]-p[j+2]
    const u=p[l]-p[j],v=p[l+1]-p[j+1],w=p[l+2]-p[j+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    sums[j]+=nx;sums[j+1]+=ny;sums[j+2]+=nz
    sums[k]+=nx;sums[k+1]+=ny;sums[k+2]+=nz
    sums[l]+=nx;sums[l+1]+=ny;sums[l+2]+=nz
  }
  for(let i=0;i<position.count;i++){
    const t=changed[i]
    if(!t)continue
    const j=3*i,x=sums[j],y=sums[j+1],z=sums[j+2]
    const length=Math.sqrt(x*x+y*y+z*z)
    if(length<1e-10)continue
    const u=x*t/length+normal.getX(i)*(1-t)
    const v=y*t/length+normal.getY(i)*(1-t)
    const w=z*t/length+normal.getZ(i)*(1-t)
    const norm=Math.sqrt(u*u+v*v+w*w)
    if(norm>1e-6)normal.setXYZ(i,u/norm,v/norm,w/norm)
  }
}

let warmed=false
export function bodyDamage(spec,meshes,exhaust){
  const panels=meshes.map(({geometry,name})=>{
    const {position,normal,wear}=geometry.attributes
    return {position,normal,wear,index:geometry.index?.array,lenses:name==='Body_Glass',
      rest:null,normals:null,dirty:false}
  })
  // Compile the vertex and normal loops while loading the first rig.
  // Exercise both ends on disposable attributes, with no live mesh
  // writes, exhaust motion, GPU uploads or retained damage snapshots.
  if(!warmed&&panels.length){
    const scratch=panels.map(p=>({...p,
      position:p.position.clone(),rest:p.position.array,
      normal:p.normal?.clone({}),normals:p.normal?.array,wear:p.wear?.clone()
    }))
    const preview=deformation(spec,scratch)
    preview.dent(0,0,.55,{nx:.28,nz:-.96,slide:17,wall:true})
    preview.dent(0,0,.55,{nx:0,nz:1,slide:17,wall:true})
    warmed=true
  }
  if(exhaust&&panels.length)panels.push({position:exhaust.tips})
  return deformation(spec,panels,exhaust)
}

function deformation(spec,panels,exhaust){
  // No work on ordinary driving frames. Only a car that takes a hit
  // needs rest copies or scratch buffers. Reuse them after repair.
  let changed,sums
  function dent(x,z,energy,contact){
    if(!(energy>0))return
    if(!changed){
      const count=Math.max(0,...panels.map(p=>p.position.count))
      changed=new Float32Array(count)
      sums=new Float32Array(count*3)
    }
    const hit=strike(spec,x,z,energy,contact)
    for(const panel of panels){
      const {position,normal}=panel
      changed.fill(0,0,position.count)
      if(!crumple(panel,hit,changed))continue
      panel.dirty=true
      if(normal){
        panel.normals??=normal.array.slice()
        shade(panel,changed,sums)
      }
      if(position===exhaust?.tips)exhaust.align()
    }
  }
  function repair(){
    for(const panel of panels){
      if(!panel.dirty)continue
      const {position,normal,wear}=panel
      position.array.set(panel.rest)
      if(normal)normal.array.set(panel.normals)
      if(wear)wear.array.fill(0)
      // Keep the full restore pending even if another hit arrives
      // before the repaired car is rendered.
      upload(panel,0,position.count)
      if(position===exhaust?.tips)exhaust.align()
      panel.dirty=false
    }
  }
  return {dent,repair,get damaged(){return panels.some(panel=>panel.dirty)}}
}
