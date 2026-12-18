// iammoney45's 2006 Impreza WRX STI, CC BY 4.0. See CREDITS.md.
// Keep the original GLB and its credits intact. All changes are in memory.
import * as T from 'three'
import {mirrorUV} from './optics.js'
import {driverCabin} from './driver-cabin.js'

export function prepareSTI(scene,spec) {
  const model=new T.Group()
  scene.updateMatrixWorld(true)
  // The source has wider rear wheels. Fit both axles to 225/45 R17,
  // rotating about the rim centers, with the tire resting at y=0.
  const radius=.317
  for(const [end,front] of [['Front',true],['Back',false]]){
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1,corner=(front?'F':'R')+side
      const hub=new T.Group(),wheel=new T.Group()
      hub.name='Hub'+corner
      wheel.name='Wheel'+corner
      hub.position.set(sign*(front?.7455:.748),radius,(front?1:-1)*spec.wheelbase/2)
      model.add(hub)
      hub.add(wheel)
      for(const role of ['Gold','Tire']){
        const item=scene.getObjectByName(end+side+'_'+role+'_0')
        const g=item.geometry.applyMatrix4(item.matrixWorld)
        g.translate(-sign*(front?3.1454:2.9632),-1.4319,front?-5.2813:5.4165)
        g.scale(.225/(front?.954:1.39),radius/1.432,radius/1.432)
        const m=item.material
        m.color.set(role==='Gold'?0xc99b47:0x242428)
        m.metalness=role==='Gold'?.72:.02
        m.roughness=role==='Gold'?.31:.85
        const mesh=new T.Mesh(g,m)
        mesh.name=wheel.name+'_'+role
        wheel.add(mesh)
      }
      const disc=new T.Mesh(new T.CylinderGeometry(.156,.156,.018,32).rotateZ(Math.PI/2).translate(sign*.057,0,0),
        new T.MeshStandardMaterial({color:0x676973,metalness:.55}))
      disc.name=wheel.name+'_Disc'
      wheel.add(disc)
      const caliper=new T.Mesh(new T.BoxGeometry(.052,.135,.061),
        new T.MeshStandardMaterial({color:0xb87c29,metalness:.48}))
      caliper.position.set(sign*.063,0,front?-.121:.121)
      hub.add(caliper)
    }
  }

  scene.getObjectByName('ImprezaBody').traverse(item=>{
    if(!item.isMesh)return
    const g=item.geometry.applyMatrix4(item.matrixWorld)
    // Fit the shell independently of the mirrors. Center between axles.
    g.translate(0,0,.0676).scale(spec.width/7.6672,spec.height/6.1219,spec.length/18.5955)
    const m=item.material.clone(),mesh=new T.Mesh(g,m)
    switch(m.name){
      case 'CarPaint': m.name='Paint'; break
      case 'Glass': m.transparent=true; break
      case 'Mirror': mirrorUV(mesh,true,.902); break
      case 'Plastic': m.color.set(0x24262c);m.roughness=.6;break
      case 'Taillight':
        m.name='Tail'
        m.emissive.set(0xdb0712)
        m.emissiveIntensity=.42
        m.opacity=.89
        m.depthWrite=false
        break
      case 'Headlight':
        m.name='LampCover'
        break
      case 'HeadlightInside':
        m.name=item.parent.name==='polySurface31'?'Headlight':'Reflectors'
        m.metalness=.67
        m.roughness=.25
        if(m.name==='Headlight')m.emissive.set(0x91a8c2)
        break
    }
    mesh.name='Body_'+m.name
    model.add(mesh)
  })
  driverCabin(model,spec)
  return model
}
