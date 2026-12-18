import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,BoxGeometry,Group,Mesh,Ray,Raycaster,Triangle,Vector3}
  from '../vendor/three.core.min.js'
import {createShadowGround} from '../shadow-ground.js'
import {sunShadow} from '../vehicle-shadow.js'

// The paved base continues below the kerb. A valid shadow on the base alone
// would be hidden on every crown pixel. Test the upper intersection and its
// interpolated edge opacity independently of the cast mesh's triangulation.
test('the visible shadow covers the raised crown above an overlapping asphalt receiver',()=>{
  const floor=-157,crown=floor+.068
  const batch=(a,b,y)=>({pos:[a,y,-6,b,y,-6,b,y,6,a,y,6],idx:[0,1,2,0,2,3]})
  const ground=createShadowGround({road:batch(-8,8,floor),paint:batch(.42,1.08,crown)})
  const root=new Group(),model=new Group(),body=new Mesh(new BoxGeometry(1.8,1.1,4))
  body.name='Body_Paint'
  root.add(model);model.add(body)
  body.position.y=.69;root.position.y=floor;root.rotation.y=.21
  root.updateMatrixWorld(true)
  const sun=sunShadow({root,model}),car={x:0,z:0,suspension:{road:{baseY:floor}}}
  const inverse=body.matrixWorld.clone().invert()
  // Leave the 3.5 cm edge filter outside the opaque reference volume.
  const box=new Box3(new Vector3(-.84,-.49,-1.94),new Vector3(.84,.49,1.94))
  const ray=new Ray(),point=new Vector3(),hit=new Vector3(),bary=new Vector3()
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const elevation of [.85,.44]){
    const light=new Vector3(-.75,elevation,-.55).normalize()
    sun.pose(car,{shadowGround:ground,sunDirection:light})
    sun.mesh.updateMatrixWorld(true)
    const {position,color}=sun.mesh.geometry.attributes
    let expected=0
    for(let x=.46;x<1.06;x+=.08)for(let z=-3;z<=3;z+=.08){
      point.set(x,crown,z)
      ray.set(point,light).applyMatrix4(inverse)
      if(!ray.intersectBox(box,hit))continue
      expected++
      down.ray.origin.set(x,crown+2,z)
      const intersections=down.intersectObject(sun.mesh,false)
      const covered=intersections.some(({point,face})=>{
        if(Math.abs(point.y-crown)>.002)return false
        const local=sun.mesh.worldToLocal(hit.copy(point))
        Triangle.getBarycoord(local,a.fromBufferAttribute(position,face.a),
          b.fromBufferAttribute(position,face.b),c.fromBufferAttribute(position,face.c),bary)
        return bary.x*color.getW(face.a)+bary.y*color.getW(face.b)+bary.z*color.getW(face.c)>.5
      })
      assert.ok(covered,'missing shadow on the crown at '+[x,z]+' with sun elevation '+elevation)
    }
    assert.ok(expected>150)
  }
  sun.dispose()
  body.geometry.dispose();body.material.dispose()
})
