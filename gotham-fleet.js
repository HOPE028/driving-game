import {Box3,BufferAttribute,Color,DynamicDrawUsage,InstancedMesh,Matrix4} from 'three'
import {parked,parkedColor,parkedType,parkedStyles} from './gotham-parked.js'
import {trimBatch} from './gotham-trim.js'

// Wheels and panels repeat across thousands of parking stalls. Make one
// local model per shape and distance. The glass, plates, door furniture
// and contact shadows remain part of each individually lit street.
function body(root,b,type,fine){
  const batch=trimBatch(b.coachwork)
  const flags=[],draw=batch.quad
  batch.quad=(a,b,c,d,tint,uv,gain)=>{
    const paint=tint===0xffffff?1:0
    flags.push(paint,paint,paint,paint)
    draw(a,b,c,d,tint,uv,gain)
  }
  parked({props:batch,relief:batch},b.frame(0,0,1,0),type<<17,fine,true)
  const model=batch.finish(root)
  model.removeFromParent()
  model.geometry.setAttribute('bodyPaint',new BufferAttribute(new Uint8Array(flags),1))
  return model.geometry
}

const capacity=128

// Gather only visible, ready rows per camera. An unusually long view can
// grow a second page without dropping a vehicle or reallocating a live one.
export function parkedFleet(root,b,ranges,finishes){
  const matrix=new Matrix4(),color=new Color(),box=new Box3()
  const buffers=[]
  function family(type,layer){
    const geometry=body(root,b,type,layer===ranges.fine)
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
      mesh.setColorAt(mesh.count,color.setHex(parkedColor(k)))
      mesh.count++
    }
  }
  const shapes=layer=>Array.from({length:parkedStyles},(_,i)=>family(i,layer))
  const base=shapes(ranges.form),rims=shapes(ranges.fine)
  return {
    begin(){
      for(const mesh of buffers)mesh.count=0
    },
    collect(row,eye,frustum,view){
      const layer=row.layer
      if(!row.courts.length||layer===ranges.street)return
      const limit=(layer.outer+3)**2
      const group=layer===ranges.form?base:rims
      for(const site of row.courts){
        if(!site.fleet?.length)continue
        for(const {x,z,k,dir} of site.fleet){
          if((eye.x-x)**2+(eye.z-z)**2>limit)continue
          box.min.set(x-2.7,0,z-2.7)
          box.max.set(x+2.7,2.1,z+2.7)
          if(!frustum.intersectsBox(box)||view.hidden(box))continue
          group[parkedType(k)](x,z,site.rx*dir,site.rz*dir,k)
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
