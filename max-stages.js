import * as T from 'three'
import {Batch} from './scenery.js'
import {beam,steel,alloy} from './max-common.js'
import {edge,sides,tau} from './max-structures.js'
import {shore} from './stage-landscape.js'

const black=0x1b2431,sand=0xce6c43,snow=0xf0f8ff,trim=0xf5e7cd,wood=0x74301f

function windmill(scene,b,{at,point,box,bar},p,x){
  const q=at(p,x)
  for(const a of sides)for(const z of sides){
    bar(q,[2.58*a,-5,2.58*z],[.47*a,14,.47*z],.09,steel,b.props)
    for(let j=0;j<5;j++){
      const height=j*3-1,r=2.14-j*.33
      bar(q,[a*r,height,z*r],[-a*(r-.33),height+3,z*(r-.33)],.045,steel)
      bar(q,[a*r,height,z*r],[a*(r-.33),height+3,-z*(r-.33)],.045,steel)
    }
  }
  for(let k=0;k<32;k++)box(q,.74,1.32+k*.36,.43,.66,.04,.085,alloy,b.relief)
  box(q,0,14,0,1.16,1.14,2.3,0xa02318)
  box(q,0,14.18,-4.36,.071,2.31,3.41,trim)
  box(q,0,14.18,-5.76,.092,2.34,.61,0xbc2723)
  bar(q,[0,14,0],[0,14.18,-4],.08,alloy)
  const rotor=new Batch('Red Mesa · Pump rotor')
  const v=(i,r,z=0)=>[r*Math.cos(i*tau/18),r*Math.sin(i*tau/18),z]
  for(let i=0;i<18;i++){
    beam(rotor,v(i,.15),v(i,1.96),.044,steel)
    for(const [j,tint] of [0xada697,0xeee5d8,0x943528].entries()){
      const r=1.66+j*.84,R=r+(j===2?.43:.84)
      rotor.quad(v(i,r,-.16),v(i+.81,r,.15),v(i+.78,R,.24),v(i,R,-.12),tint,undefined,1.01+.31*Math.sin(i*3.4))
    }
    for(const r of [1.68,3.29])beam(rotor,v(i,r,.22),v(i+1,r,.22),.031,steel)
  }
  const mesh=rotor.finish(scene)
  mesh.matrixWorldAutoUpdate=true
  mesh.position.fromArray(point(q,0,14,1.23))
  b.life.add({
    update(seconds){mesh.rotation.set(0,-Math.atan2(q.nz,q.nx),seconds*.82,'YXZ');mesh.updateMatrix()},
    dispose(){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose()}
  })
}

// The envelope has curved horizontal seams and individually inflated
// gores. Ropes, a wicker basket and a burner move with the cloth.
function balloon(scene,b,{sample,point},s,x,height,scale,index){
  const batch=new Batch('Red Mesa · Balloon '+(index+1))
  const backdrop=[0xffedc7,0x0b765b,0xe04d24,0xc61427,0xef9422,0x206093]
  const palette=[[3,0,4,0],[5,4,0,4],[0,2,3,2],[1,4,0,3]][index%4]
  const p=sample(s),pos=point(p,x,height),segments=24
  const profile=[[0,1.44],[2,2.46],[3,3.23],[5,4.56],[7,6.02],[9,7.07],[11,7.82],[13,8.08],[15,7.87],[17,7.21],[19,5.66],[20.44,3.43],[21.07,1.19],[21.08,0]]
  for(let i=0;i<segments;i++){
    for(let k=0;k<3;k++){
      const side=i+k/3
      const ring=(j,a)=>{
        const angle=tau*a/segments
        const [y,w]=profile[j],r=w*(1+.018*Math.sin(Math.PI*(a%1)))
        return [Math.cos(angle)*r,y,Math.sin(angle)*r]
      }
      const light=.68+.44*Math.cos(side*tau/segments+1.93)
      for(let j=0;j<profile.length-1;j++){
        const band=(i+(j>3&&j<10?(j%2?1:0):0))%4
        const tint=backdrop[palette[j===1||j===10?2:band]]
        batch.quad(ring(j,side),ring(j,side+1/3),ring(j+1,side+1/3),ring(j+1,side),tint,undefined,light*(k===1?1.19:.92)+.26)
      }
      if(!k&&i%3===0)beam(batch,ring(0,i),[.76*Math.cos(i*tau/24),-2.21,.76*Math.sin(i*tau/24)],.028,black)
    }
  }
  for(let i=0;i<8;i++){
    const corner=(j,y,r)=>[r*Math.cos(j*tau/8),y,r*Math.sin(j*tau/8)]
    batch.quad(corner(i,-3.5,.76),corner(i+1,-3.5,.76),corner(i+1,-2.18,1.11),corner(i,-2.18,1.11),0x75361f)
    beam(batch,corner(i,-2.18,1.11),corner(i+1,-2.18,1.11),.085,black)
    beam(batch,corner(i,-2.18,.34),corner(i,-.12,.11),.087,0xffbf35)
  }
  const mesh=batch.finish(scene)
  mesh.matrixWorldAutoUpdate=true
  mesh.scale.setScalar(scale)
  b.life.add({
    update(t,eye,wet){
      const phase=index*.74
      mesh.position.set(pos[0]+9*Math.sin(.07*t+phase),pos[1]+2.9*Math.cos(.19*t+phase),pos[2]+5*Math.sin(.11*t+phase))
      mesh.rotation.set(.035*Math.sin(t*.35+phase),t*.021,0)
      mesh.material.color.setHex(wet?0x93a4b7:0xffffff)
      mesh.updateMatrix()
    },
    dispose(){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose()}
  })
}

function arch(b,{sample,point,randomSequence},station,high){
  const p=sample(station),random=randomSequence(station)
  // Connect two eroded supports over the course. Inside edges start
  // beyond the barriers and retain at least 15 metres of headroom.
  const R=Math.max(p.left,p.right)+10.7,steps=42,n=25
  let prior
  for(let i=0;i<=steps;i++){
    const t=i/steps,theta=Math.PI*t
    const x=R*Math.cos(theta),height=high*Math.sin(theta)
    const ring=[]
    for(let j=0;j<n;j++){
      const a=tau*j/n
      const d=4.32+2.76*Math.abs(Math.cos(theta))+.91*Math.sin(a*7+1.94*t)+.71*(random()-.29)
      const l=x+Math.cos(theta)*d*Math.cos(a)
      const y=height+Math.sin(theta)*d*Math.cos(a)+(i===0||i===steps?-11:.67*Math.sin(a*4+theta*2))
      ring.push(point(p,l,y,Math.sin(a)*d*1.33+Math.sin(t*8)))
    }
    if(prior)for(let j=0;j<n;j++){
      const k=(j+1)%n
      b.rock.quad(prior[j],ring[j],ring[k],prior[k],j>8&&j<16?0x944330:sand,undefined,.81+.37*Math.cos(tau*j/n))
    }
    prior=ring
  }
}

function desert(scene,b,api){
  const {sample,point,randomSequence}=api
  arch(b,api,227,29)
  arch(b,api,1578,36)
  for(const [i,[s,x,y,k]] of [[279,-63,62,1.45],[407,65,57,1.02],[603,-61,64,.93],
    [957,-112,51,1.54],[1430,102,71,1.72],[2174,147,88,1.15],[2700,-57,58,1.56],[2950,134,56,.94]].entries()){
    balloon(scene,b,api,s,x,y,k,i)
  }
  // Smaller detached blocks and stone scree break up the contact between
  // the large formations and the shoulder of the course.
  const random=randomSequence(6614)
  for(let s=1;s<b.track.length;s+=2.4+random()*4){
    const p=sample(s),side=random()<.5?1:-1
    const d=3.21+random()*3.77,x=side*(edge(p,side)+d)
    const a=tau*s/b.track.length
    const ridge=1.24+1.31*(Math.sin(a*7+side*1.6)+.6*Math.cos(a*15+side))+.31*Math.sin(a*45)
    const r=.13+random()**2*1.12,h=r*(.87+random())
    const pos=point(p,x,.05+ridge*(d-2)/6-.19)
    const ring=(j,u,v)=>[pos[0]+r*u*Math.cos(j*tau/7),pos[1]+v*h,pos[2]+r*u*Math.sin(j*tau/7)]
    const tint=[0xf2a65f,0x944632,0xffc075,0xc96839][Math.floor(random()*4)]
    for(let j=0;j<7;j++){
      b.rock.quad(ring(j,1,-.5),ring(j+1,1,-.5),ring(j+1,.68,.61),ring(j,.68,.61),tint,undefined,.84+.28*Math.cos(j))
      b.rock.quad(ring(j,.68,.61),ring(j+1,.68,.61),ring(j+1,.11,.77),ring(j,.11,.77),tint)
    }
  }
}

function smoke(scene,b,position){
  const geo=new T.IcosahedronGeometry(1,1)
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying float density;
      void main(){
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        float facing=max(0.,dot(normalMatrix*normal,normalize(-p.xyz)));
        density=pow(facing,1.71)*instanceColor.r;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float density;
      void main(){
        gl_FragColor=vec4(.84,.87,.91,density);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.InstancedMesh(geo,mat,28),transform=new T.Matrix4(),fade=new T.Color()
  mesh.name='Kelo · Chimney smoke'
  mesh.position.fromArray(position)
  mesh.boundingSphere=new T.Sphere(new T.Vector3(2,5,0),12)
  const phase=position[0]-.32*position[2]
  for(let i=0;i<mesh.count;i++)mesh.setColorAt(i,fade)
  scene.add(mesh)
  b.life.add({
    update(seconds,eye){
      mesh.visible=eye.distanceToSquared(mesh.position)<205**2
      if(!mesh.visible)return
      for(let i=0;i<mesh.count;i++){
        const t=(seconds*.146+i/mesh.count)%1
        const curl=phase+.72*seconds+8*t
        const w=(.24+1.67*t)*(.87+.26*Math.sin(i*3.7+curl))
        transform.makeScale(w,w*.97,w*.92)
        transform.setPosition(6.8*t*t+t*(Math.sin(curl)+.62*Math.cos(5*i)),8*t,
          t*(.87*Math.sin(curl+.76*i)+1.32*Math.cos(curl)))
        mesh.setMatrixAt(i,transform)
        mesh.setColorAt(i,fade.setScalar(.22*(1-t)**1.55))
      }
      mesh.instanceColor.needsUpdate=true
      mesh.instanceMatrix.needsUpdate=true
    },
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();mesh.dispose()}
  })
}

function lodge(scene,b,{at,point,box,bar,railing,cylinder,lathe,cable},p,x,index){
  const q=at(p,x,.57,0,Math.sign(x)*.31)
  const hue=[0xac3024,0x8c3522,0xb54327,0x21515a][index%4]
  const w=4.36,d=6.38,h=4.84
  box(q,0,-2.43,0,w*2,6.23,d*2,0x737676,b.masonry)
  box(q,0,h*.5,0,w*2,h,d*2,hue,b.timber)
  for(const side of sides){
    const gable=(x,y,z=0)=>point(q,x,y,side*(d+z))
    b.timber.quad(gable(-w,h),gable(w,h),gable(0,h+3),gable(0,h+3),hue)
    // Overlapping log ends, lintels and the narrow shadow lines between courses.
    for(let j=0;j<16;j++){
      const y=.19+j*.295
      box(q,0,y,side*d,2*w+.32,.068,.108,wood,b.timber)
      box(q,side*w,y,0,.105,.068,2*d+.29,wood,b.timber)
      for(const s of sides){
        box(q,s*w,y,side*d,j%2?.71:.29,.247,j%2?.29:.71,trim,b.timber)
      }
    }
    box(q,0,h-.05,side*(d+.21),9.6,.28,.43,wood,b.timber)
    box(q,0,h+.14,side*(d+.31),9.63,.12,.59,snow)
    box(q,0,h+1.03,side*(d+.08),1.47,1.64,.27,trim)
    box(q,0,h+1.03,side*(d+.24),1.17,1.31,.08,0xdea055,b.lights)
    box(q,0,h+1.03,side*(d+.31),.067,1.31,.14,trim,b.relief)
    for(const s of sides){
      bar(q,[s*.81,5.12,side*6.65],[s*2.28,6.34,side*6.65],.083,wood,b.timber)
      box(q,s*2.43,3.74,side*(d+.22),2.27,.12,.46,trim)
      box(q,s*2.43,3.86,side*(d+.22),2.36,.15,.49,snow)
      box(q,s*2.43,2.61,side*(d+.08),2.01,2,.14,trim)
      box(q,s*2.43,2.61,side*(d+.19),1.72,1.64,.13,0xf9a249,b.lights)
      box(q,s*2.43,2.61,side*(d+.28),1.74,.09,.068,wood,b.relief)
      box(q,s*2.43,2.61,side*(d+.28),.082,1.7,.073,wood,b.relief)
      box(q,s*2.43,1.68,side*(d+.23),2.21,.21,.46,snow)
    }
    const roof=(x,y,z)=>point(q,side*x,y,z)
    for(let k=0;k<16;k++){
      const a=(k-8)*.92,c=a+.932
      const lip=k%3===1?.086:0
      b.props.quad(roof(0,8.48,a),roof(0,8.48,c),roof(5.39,5.12+lip,c),roof(5.39,5.12,a),snow,undefined,side<0?1.11:.89)
      b.props.quad(roof(5.39,5.12,a),roof(5.39,5.12+lip,c),roof(5.39,4.72,c),roof(5.39,4.72,a),0xdbe5ed)
      const len=.21+.089*((k*3+index)%5)
      lathe(q,side*5.31,4.82,a+.18,[[-len,0],[0,.074,0xc1dded]],5,b.relief)
    }
    for(const k of sides){
      bar(q,[0,8.3,k*7.31],[side*5.4,4.89,k*7.31],.24,snow,b.props)
      bar(q,[0,7.91,k*7.29],[side*5.32,4.6,k*7.29],.128,trim,b.timber)
    }
    for(const z of [-4.2,0,4.2]){
      box(q,side*4.41,2.85,z,.17,2.17,2.42,trim)
      box(q,side*4.58,2.85,z,.18,1.94,2.11,0xffad50,b.lights)
      for(const dz of [-.53,.53])box(q,side*4.69,2.85,z+dz,.13,1.97,.069,trim,b.relief)
      box(q,side*4.69,3.23,z,.13,.081,2.14,trim,b.relief)
      box(q,side*4.71,1.78,z,.54,.25,2.69,snow)
    }
  }
  box(q,0,8.45,0,.29,.13,14.74,snow)
  box(q,0,2.2,6.51,1.91,3.31,.26,trim)
  box(q,0,2.2,6.57,1.72,3.12,.15,0x42291f,b.timber)
  box(q,.63,2.07,6.74,.22,.084,.11,alloy,b.relief)
  box(q,0,3.85,7.03,2.74,.17,1.53,wood,b.timber)
  box(q,0,4.06,7.03,2.83,.27,1.6,snow)
  for(const s of sides){
    bar(q,[s*1.18,.21,7.61],[s*1.18,3.89,7.61],.107,trim,b.timber)
    bar(q,[s*1.18,3.19,7.59],[s*1.18,3.81,6.91],.075,wood,b.timber)
    bar(q,[s*1.18,1.46,7.63],[s*1.18,.61,9.03],.066,trim,b.timber)
    cylinder(q,s*1.17,2.84,7.79,.13,.42,0xffb957,8,b.lights)
    for(const y of [2.8,3.28])cylinder(q,s*1.17,y,7.79,.181,.06,black,8,b.relief)
  }
  box(q,0,3,6.67,.83,.82,.13,0xffc376,b.lights)
  for(let j=0;j<5;j++)box(q,0,.56-j*.22,7.25+j*.41,2.12,.25,1.11,trim,b.timber)
  const side=-Math.sign(x)
  box(q,side*5.87,.63,0,3.04,.34,13.55,wood,b.timber)
  for(let j=-1;j<=1;j++)box(q,side*7.18,1.5,j*6.36,.16,5.67,.16,wood,b.timber)
  for(const s of sides){
    const start=point(q,side*7.18,4.3),end=point(q,side*7.18,4.3,s*6.36)
    cable(start,end,.54,.019,black)
    for(let i=0;i<11;i++){
      const t=(i+.5)/11,z=s*6.36*t
      cylinder(q,side*7.18,4.1-2.16*t*(1-t),z,.069,.162,0xffbe62,6,b.lights)
    }
  }
  railing(q,side*7.26,.77,0,13.46,1.03,trim)
  b.crowd.row(q,side,6.58,.83,7.11)
  b.crowd.flag(q,side*6.75,.91,6.23)
  for(const k of sides)box(q,side*7.13,-1.73,k*6.23,.26,4.59,.24,wood,b.timber)
  box(q,-2.03,7.41,-2.32,1.24,3.92,1.02,0x8f6253,b.masonry)
  box(q,-2.03,9.35,-2.32,1.53,.24,1.42,black)
  cylinder(q,-2.03,9.48,-2.32,.32,.69,black)
  smoke(scene,b,point(q,-2.03,10.15,-2.32))
}

// Open switchback stairs turn on snow-dusted landings below the fire
// lookout. The walkway and the observers face the passing rally cars.
function lookout(b,{site,reserve,box,point,bar,cylinder,railing},s,side){
  const q=site(s,side,12)
  reserve(q,9,9)
  const dark=0x543730
  for(const a of sides)for(const k of sides){
    box(q,a*2.53,3.56,k*2.53,.43,20.83,.43,dark,b.timber)
    box(q,a*2.53,.19,k*2.53,.82,1.6,.82,0x737780,b.masonry)
    bar(q,[a*2.53,11.57,k*2.53],[a*3.89,13.81,k*3.89],.14,dark,b.timber)
    box(q,a*2.53,16.3,k*2.53,.19,4.01,.19,trim)
  }
  for(let j=0;j<6;j++){
    const from=j%2?1:-1,y=2.3*j
    box(q,0,y-.1,from*2.1,4.87,.2,1.38,dark,b.timber)
    box(q,0,y+.037,from*2.1,4.91,.096,1.42,snow)
    for(let k=0;k<12;k++){
      box(q,from*.89,y+2.3*(k+1)/12,from*(1.57-.282*k),1.63,.14,.353,wood,b.timber)
    }
    for(const a of sides){
      const x=from*.89+a*.73
      for(const h of [0,1])bar(q,[x,y+h,from*1.73],[x,y+2.3+h,-from*1.73],.063,steel)
      for(const z of [-1,0,1])box(q,x,y+1.66-1.13*z,from*1.66*z,.064,1,.064,alloy,b.relief)
      if(j%2===0){
        bar(q,[a*2.57,y,-2.55],[a*2.57,y+4.6,2.55],.119,dark,b.timber)
        bar(q,[-2.55,y,a*2.57],[2.55,y+4.6,a*2.57],.119,dark,b.timber)
      }
    }
  }
  box(q,0,13.83,0,8.42,.39,8.42,dark,b.timber)
  box(q,0,14.1,0,8.45,.19,8.45,snow)
  box(q,0,14.85,0,5.28,1.33,5.28,0x94231a,b.timber)
  box(q,0,16.63,0,5.22,2.39,5.22,0xdea463,b.glass)
  box(q,0,17.74,0,7.56,.49,7.56,dark,b.timber)
  for(const a of sides){
    railing(q,a*4.11,14.19,0,8.24,1.18,trim)
    railing(q,0,14.19,a*4.11,8.24,1.18,trim,true)
    for(let i=-2;i<=2;i++){
      box(q,i*1.26,16.51,a*2.66,.13,2.11,.136,trim,b.relief)
      box(q,a*2.66,16.51,i*1.26,.136,2.11,.13,trim,b.relief)
      box(q,i*1.26,17.26,a*2.68,1.14,.21,.089,0xffca75,b.lights)
      box(q,a*2.68,17.26,i*1.26,.089,.21,1.14,0xffca75,b.lights)
    }
    for(const [u,v] of [[a,0],[0,a]]){
      const roof=(k,h,w)=>point(q,w*(u-k*v),h,w*(v+k*u))
      b.props.quad(roof(-1,17.97,3.93),roof(1,17.97,3.93),roof(1,20.63,.43),roof(-1,20.63,.43),snow,
        undefined,.88+.2*(u+v))
      beam(b.relief,roof(-1,18,3.97),roof(-1,20.66,.42),.057,trim)
    }
  }
  b.crowd.row(q,side,-3.41,14.21,4.76)
  b.crowd.flag(q,-side*3.92,14.2,3.97)
  box(q,0,20.65,0,1.02,.24,1.02,black)
  cylinder(q,0,20.74,0,.066,2.53,steel)
  cylinder(q,0,23.26,0,.14,.31,0xff3823,10,b.lights)
}

function lake(b,{box,bar,cylinder,railing,randomSequence}){
  const {x,z,w,d,level}=shore,random=randomSequence(314)
  b.ice=new Batch('Kelo · Frozen lake')
  const rim=(i,k)=>[x+Math.sin(i*tau/72)*w*k,level,z+Math.cos(i*tau/72)*d*k]
  for(let j=0;j<72;j++){
    const color=[0x5d8d9e,0x7597a3,0x8da4b3,0x749eac][Math.floor(random()*4)]
    b.ice.quad([x,level,z],[x,level,z],rim(j,.97),rim(j+1,.97),0x6da4bb)
    b.ice.quad(rim(j,.97),rim(j,1.07),rim(j+1,1.07),rim(j+1,.97),color)
    if(j%3===1){
      const start=rim(j,.98)
      let last=start
      for(let k=0;k<9;k++){
        const next=[last[0]+random()*4-2,level+.016,last[2]+random()*8-4]
        beam(b.relief,last,next,.016+random()*.02,snow)
        last=next
      }
    }
  }
  const q={x:21,z:-269,nx:1,nz:0,baseY:level}
  box(q,13,1.46,0,30,.37,3.81,wood,b.timber)
  box(q,13,1.7,0,30,.18,3.78,snow)
  for(let j=0;j<9;j++){
    for(const side of sides)cylinder(q,j*3.46,-2,side*1.87,.14,4.69,wood,9,b.timber)
  }
  railing(q,13,1.81,-1.84,29.64,.84,wood,true)
  for(const j of [10.6,19.7,25.12])b.crowd.marshal({...q,baseY:level+1.81},1,j)
  for(const [j,k] of [[.36,.29],[-.21,-.19],[.14,.54]]){
    const hut={x:x+j*w,z:z+k*d,nx:1,nz:0,baseY:level}
    box(hut,0,1.25,0,2.81,2.5,2.97,0x90382e,b.timber)
    box(hut,0,2.56,0,3.21,.36,3.34,snow)
    box(hut,-1.4,1.71,0,.17,.72,1.35,0xfeb451,b.lights)
    bar(hut,[0,2.74,0],[0,4.2,0])
  }
}

function rally(scene,b,api,winter){
  const {sample,site,point,box,truss,clear,tent,bar,railing,cylinder}=api
  const p=sample(0)
  truss(p,0,8.41,0,23.98,.79,1.34)
  for(let i=-8;i<=8;i+=2)box(p,i,8.63,.71,1.62,.27,.112,0xffdd99,b.lights)
  for(const a of sides){
    b.crowd.flag(p,a*11.75,8.82,0)
    for(let k=0;k<13;k++)box(p,12.15*a,.64*k,0,.14,.17,1.13,alloy,b.relief)
    for(const y of [3.79,4.61])cylinder(p,a*11.43,y,.78,.16,.41,winter?0x56d3ff:0xff3922,8,b.lights)
  }
  const stands=winter?[[28,1],[-41,-1],[143,1],[712,-1],[946,-1],[1530,1],[1780,-1],[2314,-1],[2920,-1],[3510,-1],[3820,1]]:
    [[38,-1],[81,1],[-62,1],[261,-1],[787,-1],[1042,1],[1446,1],[1480,-1],[1850,1],
      [2260,1],[2583,-1],[2624,1],[3096,1],[3135,-1]]
  for(const [i,[s,side]] of stands.entries()){
    const q=site(s,side,6,1.29)
    if(!clear(q,7.2,18,.51))continue
    api.reserve(q,7.5,18)
    const tint=winter?i%2?0x1483bb:0x244f75:i%2?0xe9462a:0xffa122
    box(q,0,.14,0,7.22,.38,17.98,winter?snow:0x8f6244,b.timber)
    box(q,0,-2.46,0,6.99,5.24,17.27,0x57402f,b.timber)
    for(const k of sides){
      b.crowd.flag(q,-side*3.32,.33,k*8.73)
      for(let j=0;j<3;j++)box(q,-side*3.64,.57+.28*j,k*6.12,.17,.124,4.67,j===1?tint:trim,b.relief)
    }
    railing(q,-side*3.61,.36,0,17.87,1.17,steel)
    b.crowd.row(q,side,-2.88,.37,15.75)
    b.crowd.row(q,side,-1.61,.37,15.39)
    b.crowd.walk(point(q,-side*.56,.38),point(q,-side*.56,.38,5.1))
    if(i%2===0){
      tent({...q,x:q.x+side*1.74*q.nx,z:q.z+side*1.74*q.nz},3.28,9.41,3.31,tint,1.28)
      b.crowd.row(q,side,1.45,.37,7.97)
    }else{
      for(const y of [1,1.56,2.12])box(q,side*1.87,y,0,3.41,.53,14.39,tint,b.timber)
      b.crowd.row(q,side,1.86,2.39,12.91)
    }
    for(const z of [-6.44,5.43])bar(q,[-3.6,-1,z],[3.6,.31,z],.145,wood)
  }
}

export function build(scene,b,tools,sites){
  const winter=b.track.id==='kelo'
  rally(scene,b,tools,winter)
  for(const [i,{p,x}] of sites.entries()){
    tools.reserve(tools.at(p,x+Math.sign(x)*(winter?3.2:0)),winter?12:6,winter?16:9)
    if(winter)lodge(scene,b,tools,p,x+Math.sign(x)*3.2,i)
    else windmill(scene,b,tools,p,x)
  }
  if(winter){
    lookout(b,tools,143,-1)
    lookout(b,tools,2350,1)
    lake(b,tools)
  }else desert(scene,b,tools)
}
