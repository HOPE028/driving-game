import {Box3,BufferAttribute,Color,DynamicDrawUsage,InstancedMesh,Matrix4,Vector3} from 'three'
import {parked,parkedColor,parkedType,parkedStyles} from './gotham-parked.js'
import {finishType} from './gotham-bodywork.js'
import {trimBatch} from './gotham-trim.js'

// Share normals across the folded edges of painted panels, keeping
// shut lines, tyres and glass separate. The winding can be reversed on
// opposite sides, so align neighbours to each face before averaging.
function paintNormals(g,flags){
  g.computeVertexNormals()
  const {normal,position}=g.attributes
  const byCorner=new Map(),adjacent=[]
  for(let i=0;i<normal.count;i++){
    if(flags[i]!==1)continue
    const x=Math.round(500*position.getX(i)),y=Math.round(500*position.getY(i)),z=Math.round(500*position.getZ(i))
    const id=(x*2048+y)*4096+z
    let at=byCorner.get(id)
    if(!at)byCorner.set(id,at=[])
    at.push(i)
    adjacent[i]=at
  }
  const bytes=new Int8Array(normal.count*3)
  const here=new Vector3(),other=new Vector3(),sum=new Vector3()
  for(let i=0;i<normal.count;i++){
    here.fromBufferAttribute(normal,i)
    sum.copy(here)
    if(adjacent[i])for(const j of adjacent[i]){
      if(i===j)continue
      other.fromBufferAttribute(normal,j)
      const dot=here.dot(other)
      if(Math.abs(dot)>.59)sum.addScaledVector(other,Math.sign(dot))
    }
    sum.normalize().multiplyScalar(127)
    bytes[i*3]=Math.round(sum.x)
    bytes[i*3+1]=Math.round(sum.y)
    bytes[i*3+2]=Math.round(sum.z)
  }
  g.setAttribute('normal',new BufferAttribute(bytes,3,true))
}

// Wheels and panels repeat across thousands of parking stalls. Make one
// local model per shape and distance. The glass, plates, door furniture
// and contact shadows remain part of each individually lit street.
function body(root,b,type,fine,detail){
  const batch=trimBatch(b.coachwork)
  const flags=[],draw=batch.quad
  batch.quad=(a,b,c,d,tint,uv,gain)=>{
    const paint=finishType(tint)
    flags.push(paint,paint,paint,paint)
    draw(a,b,c,d,tint,uv,gain)
  }
  parked({props:batch,relief:batch},b.frame(0,0,1,0),type<<17,fine,detail)
  const model=batch.finish(root)
  model.removeFromParent()
  paintNormals(model.geometry,flags)
  model.geometry.setAttribute('bodyPaint',new BufferAttribute(new Uint8Array(flags),1))
  return model.geometry
}

const capacity=128

// Gather only visible, ready rows per camera. An unusually long view can
// grow a second page without dropping a vehicle or reallocating a live one.
export function parkedFleet(root,b,ranges,finishes){
  const matrix=new Matrix4(),color=new Color(),box=new Box3()
  const buffers=[]
  function family(type,layer,detail,model=null){
    const geometry=model?model.bodies[detail==='distant'?1:0]:body(root,b,type,layer===ranges.fine,detail)
    const pages=[]
    function page(){
      const mesh=new InstancedMesh(geometry,b.coachwork.mat,capacity)
      mesh.name=b.coachwork.name
      mesh.frustumCulled=false
      mesh.setColorAt(0,color)
      mesh.count=0
      mesh.visible=false
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.instanceColor.setUsage(DynamicDrawUsage)
      finishes.apply(mesh,layer)
      root.add(mesh)
      pages.push(mesh)
      buffers.push(mesh)
      return mesh
    }
    page()
    return (x,z,rx,rz,k)=>{
      let i=0
      while(pages[i]?.count===capacity)i++
      const mesh=pages[i]??page()
      matrix.set(rx,0,-rz,x, 0,1,0,0, rz,0,rx,z, 0,0,0,1)
      mesh.setMatrixAt(mesh.count,matrix)
      const palette=model?.palette
      mesh.setColorAt(mesh.count,palette?palette[(k>>>11)%palette.length]:color.setHex(parkedColor(k)))
      mesh.count++
    }
  }
  const shapes=(layer,detail='close')=>Array.from({length:parkedStyles},(_,i)=>family(i,layer,detail))
  const imported=(b.parked??[]).map(model=>['close','distant'].map(detail=>family(model.type,ranges.form,detail,model)))
  const base=shapes(ranges.form,b.ultra?'close':'middle')
  const far=shapes(ranges.form,'distant')
  const middle=shapes(ranges.fine,'middle')
  // On Max, keep the same wheels as the middle distance and add seats
  // before the glass clears at 36 m. Plus also models brakes and spokes.
  // Performance needs only one set of wheels behind its tinted windows.
  const rims=b.ultra?shapes(ranges.fine):b.max?shapes(ranges.fine,'cabin'):middle
  // Start the full shell before the first lamp and plate decals appear.
  const full=(ranges.fine.outer+3)**2,inside=(b.ultra?65:42)**2
  return {
    begin(){
      for(const mesh of buffers)mesh.count=0
    },
    collect(row,eye,frustum,view){
      const layer=row.layer
      if(!row.courts.length||layer===ranges.street)return
      const limit=(layer.outer+3)**2
      if(row.left!==undefined){
        box.min.set(row.left,0,row.top)
        box.max.set(row.right,2.3,row.bottom)
        if(!frustum.intersectsBox(box)||view.hidden(box))return
      }
      for(const site of row.courts){
        if(!site.fleet?.length)continue
        const {rx,rz}=site.parking??site
        for(const {x,z,k,dir,coach} of site.fleet){
          if(coach!=null&&layer!==ranges.form)continue
          const d=(eye.x-x)**2+(eye.z-z)**2
          if(d>limit)continue
          box.min.set(x-2.7,0,z-2.7)
          box.max.set(x+2.7,2.25,z+2.7)
          if(!frustum.intersectsBox(box)||view.hidden(box))continue
          if(coach!=null){
            imported[coach][d>full?1:0](x,z,rx*dir,rz*dir,k)
            continue
          }
          const group=layer===ranges.form?(d>full?far:base):(d>inside?middle:rims)
          group[parkedType(k)](x,z,rx*dir,rz*dir,k)
        }
      }
    },
    end(){
      for(const mesh of buffers){
        mesh.visible=mesh.count>0
        if(!mesh.visible)continue
        for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
          attr.clearUpdateRanges()
          attr.addUpdateRange(0,mesh.count*attr.itemSize)
          attr.needsUpdate=true
        }
      }
    }
  }
}
