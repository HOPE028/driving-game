import {Box3,Vector3} from './vendor/three.core.min.js'

// Sample the support of the exterior in chassis space, once per rig. Sweeping
// both high and shallow rays preserves rooflines, wings and the undersides of
// overhangs as the car turns. Retain indices so dents and repairs stay live.
const profiles=new WeakMap()
const directions=[]
for(const [count,y] of [[12,-4],[16,-.65],[16,0],[16,.75],[12,2],[12,5]]){
  for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count
    directions.push(new Vector3(Math.cos(angle),y,Math.sin(angle)))
  }
}

function tirePoints(hub,profile){
  // The rolling mesh can have asymmetric tread and a tilted spin axis.
  // Measure the tire once, then put its contact points on the steering hub.
  const wheel=hub.getObjectByName('Wheel'+hub.name.slice(3))
  const box=new Box3(),size=new Vector3()
  let radius=0,halfWidth=0
  for(const part of wheel.children){
    if(!part.isMesh)continue
    const g=part.geometry
    const bounds=g.boundingBox??box.setFromBufferAttribute(g.attributes.position)
    bounds.getSize(size)
    // The Silvia's thin backing disc has the same diameter as the tire.
    if(size.y>2*radius||size.y===2*radius&&size.x>2*halfWidth){
      radius=size.y/2
      halfWidth=size.x/2
    }
  }
  const x=Math.sign(hub.position.x)*halfWidth
  for(const side of [-1,1]){
    profile.push({mesh:hub,point:new Vector3(side*x*.8,-radius,0)})
    profile.push({mesh:hub,point:new Vector3(x,-radius*Math.SQRT1_2,side*radius*Math.SQRT1_2)})
  }
}

export function createShadowProfile(view){
  // The same car can start many AI races. Don't rescan its panels.
  if(profiles.has(view.model))return profiles.get(view.model)
  const profile=[],support=directions.map(()=>({distance:-Infinity}))
  view.model.traverse(mesh=>{
    if(/^Hub[FR][LR]$/.test(mesh.name))tirePoints(mesh,profile)
    // Body_ positions share the same baked frame as the damage rig and
    // AI shell. Keep the exterior even when a cockpit LOD hides a panel.
    if(!mesh.isMesh||!mesh.name.startsWith('Body_'))return
    const p=mesh.geometry.attributes.position.array
    for(let i=0;i<directions.length;i++){
      const {x,y,z}=directions[i],best=support[i]
      let max=best.distance,index=-1
      for(let j=0;j<p.length;j+=3){
        const distance=x*p[j]+y*p[j+1]+z*p[j+2]
        if(distance>max){
          max=distance
          index=j/3
        }
      }
      if(index!==-1)support[i]={mesh,index,distance:max}
    }
  })
  for(const {mesh,index} of support){
    if(mesh&&!profile.some(p=>p.mesh===mesh&&p.index===index))profile.push({mesh,index})
  }
  profiles.set(view.model,profile)
  return profile
}
