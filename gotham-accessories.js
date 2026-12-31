import * as T from 'three'
import {replacePrefix} from './buffer-updates.js'
import {canopy,heldPoint,propTilt} from './gotham-skeleton.js'

const colors=[0x344562,0xafc4ce,0xda4944,0xf0af32,0x9fb3c4,0x175460,0x253039,0xebded0].map(c=>new T.Color(c))
const axis=new T.Object3D()

function batch(name,root,reflected,geometry,material,limit){
  const pieces=new T.InstancedMesh(geometry,material,limit)
  pieces.name='Gotham · '+name
  pieces.visible=pieces.frustumCulled=false
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(pieces)
  const mirror=reflected?new T.InstancedMesh(geometry,material,0):null
  if(mirror){
    mirror.visible=mirror.frustumCulled=false
    mirror.instanceMatrix=pieces.instanceMatrix
    reflected.add(mirror)
  }
  let count=0
  return {
    add(x,y,z,angle,w,h,d,color,tilt=0){
      axis.position.set(x,y,z)
      axis.rotation.set(tilt,angle,0,'YXZ')
      axis.scale.set(w,h,d)
      axis.updateMatrix()
      pieces.setMatrixAt(count,axis.matrix)
      if(color)pieces.setColorAt(count,color)
      count++
    },
    finish(wet){
      pieces.visible=count>0
      pieces.count=count
      replacePrefix(pieces.instanceMatrix,count)
      if(pieces.instanceColor)replacePrefix(pieces.instanceColor,count)
      if(mirror){
        mirror.count=count
        mirror.visible=wet&&pieces.visible
        mirror.instanceColor=pieces.instanceColor
      }
      count=0
    },
    dispose(){
      geometry.dispose()
      material.dispose()
      for(const item of [pieces,mirror])if(item){
        item.removeFromParent()
        item.dispose()
      }
    }
  }
}

function parasol(){
  const positions=[],colors=[]
  const {rim,radius,handle,rise}=canopy
  const tip=[0,rim+rise-.024,0]
  function triangle(a,b,c,k){
    positions.push(...a,...b,...c)
    for(let i=0;i<3;i++)colors.push(k,k,k)
  }
  function at(u,r,y){
    const a=u*Math.PI*.2
    return [Math.sin(a)*r,y,Math.cos(a)*r]
  }
  function quad(a,b,c,d,k){
    triangle(a,b,c,k)
    triangle(c,b,d,k)
  }
  function panel(i){
    const fold=i%1!==0
    return [at(i,.22,rim+(fold?.231:.239)),at(i,.42,rim+(fold?.156:.168)),
      at(i,.54,rim+(fold?.092:.086)),at(i,fold?.58:radius,rim+(fold?.038:0))]
  }
  // Curved ribs, a shallow valley in each cloth panel and a scalloped
  // lower edge. The ferrule and spokes also show from under the canopy.
  for(let i=0;i<10;i+=.5){
    const k=i%1?.92:1,a=panel(i),b=panel(i+.5)
    triangle(tip,b[0],a[0],k)
    for(let j=0;j<3;j++)quad(a[j],b[j],a[j+1],b[j+1],k)
    if(i%1)continue
    const hub=[0,rim+.022,0]
    triangle(a[1],at(i+.025,.42,rim+.167),hub,.16)
    for(const [r,y,top,c] of [[.008,.07,rim+rise,.36],[.017,-handle,.08,.12]]){
      quad(at(i,r,y),at(i+1,r,y),at(i,r,top),at(i+1,r,top),c)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

// Both faces of the handset share a single small, unlit draw. Use a
// dim screen toward the reader and two inset lenses on the dark case.
function handset(){
  const positions=[],colors=[]
  function panel(x,y,z,w,h,color){
    const a=[x-w,y-h,z],b=[x+w,y-h,z],c=[x-w,y+h,z],d=[x+w,y+h,z]
    const tint=new T.Color(color)
    for(const p of [a,b,c,c,b,d]){
      positions.push(...p)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  const shell=new T.BoxGeometry(.08,.159,.012).toNonIndexed()
  const p=shell.attributes.position
  for(let i=0;i<p.count;i++){
    positions.push(p.getX(i),p.getY(i),p.getZ(i))
    const k=shell.attributes.normal.getZ(i)===0?.062:.027
    colors.push(k,k*1.35,k*2.1)
  }
  panel(0,0,-.0062,.035,.074,0x365c84)
  panel(0,.044,-.0064,.026,.009,0x94c8e9)
  panel(.007,.017,-.0064,.019,.008,0x5ca5d8)
  panel(-.003,-.006,-.0064,.023,.008,0xacc4db)
  panel(0,-.06,-.0064,.013,.0015,0xf6f7ff)
  for(const y of [.062,.044]){
    panel(.024,y,.0062,.009,.009,0x394452)
    panel(.024,y,.0065,.006,.006,0x121626)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return g
}

// Small held props use the animated wrist as their origin. A single
// incident can contribute at most one item to either pass.
function prop(parts){
  const cube=new T.BoxGeometry().toNonIndexed()
  const p=cube.attributes.position,n=cube.attributes.normal
  const vertices=[],colors=[]
  for(const [x,y,z,w,h,d,hex] of parts){
    const c=new T.Color(hex)
    for(let i=0;i<p.count;i++){
      const tint=.714+n.getY(i)*.24-n.getX(i)*.083
      vertices.push(x+w*p.getX(i),y+h*p.getY(i),z+d*p.getZ(i))
      colors.push(c.r*tint,c.g*tint,c.b*tint)
    }
  }
  cube.dispose()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return g
}

export function streetAccessories(root,reflected,limit){
  const direction=new T.Vector3(),grip=new T.Vector3()
  const fabric=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.44})
  const covers=batch('umbrellas',root,reflected,parasol(),fabric,limit)
  const phones=batch('phones',root,null,handset(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),limit)
  const item=(name,parts)=>batch(name,root,reflected,prop(parts),new T.MeshBasicMaterial({vertexColors:true}),1)
  const satchel=item('leather satchel',[
    [0,-.246,0,.142,.229,.327,0x804127],[0,-.173,0,.15,.122,.343,0xac6938],
    [0,-.008,0,.024,.027,.179,0x612e20],
    ...[-1,1].flatMap(s=>[[0,-.083,s*.077,.024,.161,.021,0x612e20],
      [s*.079,-.23,0,.015,.054,.044,0xffce77]])
  ])
  const sidearm=item('sidearm',[
    [0,-.023,-.003,.035,.111,.051,0x181d24],[0,-.079,-.009,.039,.012,.057,0x252931],
    [0,.028,.036,.038,.024,.148,0x262b32],[0,.033,.129,.032,.017,.052,0x1d232d],
    [0,.054,.071,.037,.031,.204,0x424750],[0,.071,.071,.028,.005,.2,0x59616f],
    [0,.079,-.018,.025,.011,.015,0x191d21],[0,.077,.162,.006,.008,.009,0x232832],
    [0,.055,.177,.022,.021,.008,0x252934],[0,.055,.182,.013,.013,.003,0x080a10],
    [0,.007,.07,.022,.024,.006,0x16191e],[0,-.005,.048,.023,.006,.043,0x262830],
    ...[-1,1].flatMap(s=>[
      [s*.018,.047,.067,.003,.005,.195,0x20242c],
      [s*.018,.065,.074,.0026,.0017,.189,0x697182],
      ...Array.from({length:7},(_,i)=>[s*.0187,.056,-.021+i*.005,.002,.015,.0021,0x282d33])
    ])
  ])
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 local;
      void main(){
        local=position.xz*2.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      void main(){
        float u=max(0.,1.-dot(local,local));
        gl_FragColor=vec4(.009,.012,.021,u*u*.72);
      }`
  })
  const shadows=batch('pedestrian shadows',root,null,new T.PlaneGeometry().rotateX(-Math.PI*.5),material,limit*3)
  return {
    add(p,pose,points,scale,level,umbrella,fall,detailed,time){
      const hand=heldPoint(grip,points[4],pose,scale,detailed)
      const angle=Math.atan2(pose.dx,pose.dz)
      const scene=p.crime
      if(!fall&&scene?.kind==='snatch'&&(scene.offender===p)===!!scene.report){
        const v=scene.report?hand:points[11]
        satchel.add(v.x,v.y,v.z,angle,scale,scale,scale,null,pose.pace*.26)
      }else if(!fall&&scene?.kind==='hold-up'&&scene.offender===p){
        sidearm.add(hand.x,hand.y,hand.z,angle,scale,scale,scale,null,propTilt(scene,time))
      }else if(fall?.item){
        const item=fall.item,[a,b]=item.points
        direction.subVectors(b,a).normalize()
        grip.copy(a).addScaledVector(direction,item.grip)
        const yaw=Math.atan2(direction.x,direction.z)
        const tilt=Math.atan2(Math.hypot(direction.x,direction.z),direction.y)
        const color=item.umbrella?colors[Math.floor(p.shade*colors.length)]:null
        const group=item.umbrella?covers:phones
        group.add(grip.x,grip.y,grip.z,yaw,scale,scale,scale,color,tilt)
      }else if(umbrella){
        covers.add(hand.x,hand.y,hand.z,angle,scale,scale,scale,colors[Math.floor(p.shade*colors.length)],-.26)
      }else if(!level&&p.role==='phone'&&!fall&&!pose.moving){
        phones.add(hand.x,hand.y+.035,hand.z,angle,scale,scale,scale,null,-.19)
      }
      if(fall){
        // Keep the moving shadow below the body, fading it in flight.
        for(const i of [0,5,13]){
          const v=points[i],y=fall.floors?.[i]??fall.ground
          const size=scale*Math.max(0,1.06-.56*(v.y-y))
          if(size>0)shadows.add(v.x,y+.017,v.z,0,size,1,size)
        }
      }else if(level<2){
        const y=pose.y??p.y
        shadows.add(pose.x,y+.012,pose.z,angle,scale,1,scale*1.24)
        if(!level)for(const i of [7,14]){
          const foot=points[i],toe=points[i+1]
          const size=scale*Math.max(0,1-6*Math.max(0,toe.y-y-.052*scale))
          shadows.add((foot.x+toe.x)*.5,y+.013,(foot.z+toe.z)*.5,angle,.29*size,1,.53*size)
        }
      }
    },
    finish(wet){
      satchel.finish(wet)
      sidearm.finish(wet)
      covers.finish(wet)
      shadows.finish()
      phones.finish()
    },
    dispose(){
      covers.dispose()
      satchel.dispose()
      sidearm.dispose()
      shadows.dispose()
      phones.dispose()
    }
  }
}
