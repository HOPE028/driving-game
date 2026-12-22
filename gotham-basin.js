import {Batch} from './scenery.js'
import {moorings,vessel} from './monaco-yachts.js'
import {piers,tide} from './gotham-geography.js'

const deck=0xa27855,rail=0xb9c3c9,rubber=0x1d2630,ivory=0xf2ecd7
const colors=[0xfff6e0,0x2b6063,0xd0d4da,0xb76442]

// Use the Port Hercule hulls, superstructures and rigging. Their window
// UVs run from -3 to -2 and teak coordinates are in local deck metres.
// Keep these lights on their own hull even as the boat rolls in the rain.
function marineBatch(name){
  const batch=new Batch(name)
  batch.mat.defines={USE_UV:1}
  batch.mat.onBeforeCompile=shader=>{
    const vary='varying float boat;varying vec3 hullView;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nboat=craft;').replace('#include <project_vertex>',
        '#include <project_vertex>\nhullView=mvPosition.xyz*mat3(viewMatrix);')
    shader.fragmentShader=vary+shader.fragmentShader
  }
  batch.mat.userData.nightEmission=`
    vec3 local=hullView;
    vec3 normal=normalize(cross(dFdx(local),dFdy(local)));
    vec3 view=-normalize(local);
    float rim=pow(1.-clamp(abs(dot(normal,view)),0.,1.),3.);
    float gloss=pow(max(0.,dot(reflect(-view,normal),normalize(vec3(-.24,.275,-1.)))),54.);
    float side=clamp(.57+.43*dot(normal,vec3(.53,.76,-.36)),0.,1.);
    float ao=.48+.52*smoothstep(-1.35,-.32,nightPosition.y);
    float lightSide=.45+.55*smoothstep(-.9,.86,normal.x+.4*normal.z);
    float lampWind=fract(boat*.419);
    vec3 fill=mix(vec3(.177,.215,.349),vec3(.46,.344,.203),lampWind*.58);
    vec3 reflected=reflect(-view,normal);
    outgoingLight=daylightColor*mix(vec3(.042,.066,.097),fill,side)*ao*(.7+.48*lightSide);
    outgoingLight+=vec3(.48,.67,.95)*(.069*rim+.41*gloss)*ao;
    if(vUv.y< -4.){
      outgoingLight+=vec3(.043,.024,.015);
    }else if(vUv.y<-.5){
      float cabin=fract(floor(vUv.x)*.54123+boat*.1877);
      float angle=dot(reflected.xz,vec2(37.,-27.));
      float horizon=.24+.26*fract(floor(angle*.29)*.832);
      float sky=smoothstep(horizon-.06,horizon+.06,reflected.y);
      float line=step(.62,fract(floor(angle)*.41+floor(reflected.y*25.)*.638));
      vec2 bay=fract(vec2(angle,reflected.y*25.));
      float glaze=line*smoothstep(.11,.23,min(bay.x,bay.y))*step(bay.x,.83)*step(bay.y,.85);
      outgoingLight+=mix(vec3(.1,.128,.19)*glaze,vec3(.064,.138,.193),sky)*(.23+rim*.36);
      float level=vUv.y+3.;
      float frame=smoothstep(.018,.082,.5-abs(fract(vUv.x)-.5));
      float wash=smoothstep(.28,.96,level);
      float light=frame*smoothstep(.038,.141,min(level,1.-level));
      vec3 warmth=mix(vec3(1.,.36,.097),vec3(1.,.713,.42),lampWind);
      float trim=1.-.8*step(.954,fract(vUv.x*4.))*step(.52,cabin);
      float blind=1.-.3*step(.8,fract(level*13.))*step(.69,cabin);
      float ceiling=1.-smoothstep(.015,.075,abs(level-.81));
      outgoingLight+=warmth*light*(.079+wash*.40+.49*ceiling)*trim*blind*smoothstep(.265,.93,cabin);
      outgoingLight+=vec3(.25,.4,.65)*smoothstep(.39,1.,level)*(.09+rim);
    }else if(vUv.y>32.){
      float plank=fract(vUv.x*6.1);
      float joint=fract(vUv.y*.35+floor(vUv.x*6.1)*.618);
      float edge=min(min(plank,1.-plank),min(joint,1.-joint)*6.);
      outgoingLight*=.54+.46*smoothstep(.018,.071,edge+fwidth(vUv.x)*.57);
    }else if(vUv.y>3.){
      outgoingLight=daylightColor*2.4;
    }
  `
  return batch
}

// Port Hercule uses local metres with the bow towards -Z. The launch
// pier is 12 metres wide. Leave room for both fenders and peak roll.
const point=(p,x,y,z)=>[p.x-p.nz*x-p.nx*z,p.baseY+y,p.z+p.nx*x-p.nz*z]

function rig(b,p,scale,sail){
  const lamp=(x,y,z,w,h,d,c)=>{
    const at=(X,Y,Z)=>point(p,X*scale,Y*scale,Z*scale)
    const a=at(x-w,y-h,z-d),e=at(x+w,y-h,z-d),g=at(x+w,y+h,z-d),i=at(x-w,y+h,z-d)
    const j=at(x-w,y-h,z+d),k=at(x+w,y-h,z+d),m=at(x+w,y+h,z+d),n=at(x-w,y+h,z+d)
    const glow=[0,5,1,6]
    for(const quad of [[a,e,g,i],[j,k,m,n],[a,j,n,i],[e,k,m,g],[i,g,m,n]]){
      b.quay.quad(...quad,c,glow)
    }
  }
  const y=sail?1.88:2.53,w=sail?3.71:4.38
  if(sail)lamp(0,26.62,0,.13,.17,.13,0xdceaff)
  for(const k of [-1,1]){
    lamp(k*w*.78,y+.61,-8,.13,.12,.16,k>0?0x38ffbf:0xff593b)
    lamp(k*2.32,y-.27,12.29,.66,.056,.08,0x90e9ff)
    for(const t of [-.6,5.3]){
      const end=(a,h,r)=>point(p,k*(w+.13+Math.cos(a)*r)*scale,(y+h)*scale,(t+Math.sin(a)*r)*scale)
      for(let j=0;j<8;j++){
        const a=Math.PI*j/4,d=a+Math.PI/4
        for(const [y,r,Y,R,c] of [[-1.25,.13,-1,.28,rubber],[-1,.28,-.13,.28,ivory],[-.13,.28,.1,.12,rubber],[.1,.05,.73,.05,deck]]){
          b.pier.quad(end(a,y,r),end(d,y,r),end(d,Y,R),end(a,Y,R),c)
        }
      }
    }
  }
}

// The two outer pontoons are floating walkways, with a short sloping
// gangway at each bank. The wide centre landing remains a driving pier.
function finger(b,f,u){
  const h=tide+.68
  f.box(u,h-.42,44,2.28,.76,76,rubber,b.props)
  for(let j=0;j<38;j++)f.box(u,h-.054,7+j*2,2.23,.113,1.979,j%3?deck:0x815e42,b.props)
  const at=(x,v)=>f.at(u+x,v*h/6,v)
  b.props.quad(at(-1.09,0),at(1.09,0),at(1.09,6),at(-1.09,6),rail)
  for(const k of [-1,1]){
    for(let j=0;j<=6;j++)f.box(u+k*1.09,h*j/6+.51,j,.073,1.02,.073,rail,b.hardware)
    const tip=(v,y)=>f.at(u+1.09*k,v*h/6+y,v)
    b.hardware.quad(tip(0,1),tip(6,1),tip(6,1.07),tip(0,1.07),rail)
  }
  for(let j=0;j<7;j++){
    const v=7.4+j*12.18,x=u+(j%2?.89:-.89)
    f.box(x,h-.52,v,.37,3.33,.37,rubber,b.metal)
    f.box(x,h+.98,v,.44,.27,.44,ivory,b.metal)
    f.box(x,h+1.19,v,.33,.21,.32,0xffcd7a,b.lights)
    b.halo(f.at(x,h+1.21,v),2.81,0xffc16d,.71)
  }
}

export function yachtBasin(b){
  const landing=piers.find(p=>p.berth==='sail')
  const {x,z,nx,nz}=landing
  const f=b.frame(x,z,-nz,nx)
  const berths=moorings(),fixed=[]
  b.quay=marineBatch('Rogers Basin · cabins and hulls')
  b.pier=marineBatch('Rogers Basin · deck furniture')
  function berth(u,v,dir,scale,sail,style,guests){
    const [x,,z]=f.at(u,0,v)
    const anchor={x,z,nx:dir*nx,nz:dir*nz,baseY:tide}
    berths.place(b,anchor,scale,p=>{
      vessel(b,p,scale,{point,guests,sail,style,paint:colors[style],lines:false})
      // Each line starts at the deck cleat and ends on a specific
      // bollard. Pin its last two corners to the fixed pier pose.
      if(guests)for(const station of [-7.1,9.75]){
        const k=Math.sign(u),beam=sail?3.61:4.28
        const start=point(p,-dir*k*beam*.858*scale,((sail?1.88:2.53)+.27)*scale,station*scale)
        const row=v<26?(station<0?23.5:8.5):(station<0?31:46)
        const end=f.at(k*(landing.width/2-.73),.36,row)
        const at=(t,a)=>[
          start[0]+(end[0]-start[0])*t+p.nx*.024*Math.cos(a),
          start[1]+(end[1]-start[1])*t-.74*t*(1-t)+.024*Math.sin(a),
          start[2]+(end[2]-start[2])*t+p.nz*.024*Math.cos(a)
        ]
        for(let n=0;n<4;n++)for(let j=0;j<5;j++){
          const a=j*Math.PI*.4,c=a+Math.PI*.4
          const t=n/4,h=(n+1)/4
          if(n===3)fixed.push(b.pier.pos.length/3+2)
          b.pier.quad(at(t,a),at(t,c),at(h,c),at(h,a),0xc19767,[0,-6,1,-5])
        }
      }
      rig(b,p,scale,sail)
    })
  }
  for(const k of [-1,1]){
    berth(k*9.43,16.55,1,.565,k<0,k<0?0:2,true)
    berth(k*9.16,38.68,-1,.53,k>0,k>0?1:3,true)
    const u=k*39.8
    finger(b,f,u)
    for(const side of [-1,1])for(let i=0;i<3;i++){
      if(i===1&&k===side)continue
      const style=(i+(side>0?1:0)+(k>0?2:0))%4
      berth(u+side*5.34,16.5+i*25,side*k,[.67,.71,.646,.73][style],style===0,style,false)
    }
  }
  berths.identify(b)
  for(const i of fixed)b.pier.parts.ids.fill(0,i,i+2)
  return {
    prepare(meshes,lighting){
      berths.prepare(meshes)
      for(const key of ['quay','pier'])lighting.bind(meshes[key].material)
    },
    update(time,u,v,wet,meshes){
      const near=(x-u)**2+(z-v)**2
      meshes.pier.visible=near<390**2
      if(near<1450**2)berths.update(time,wet)
    },
    dispose:berths.dispose
  }
}
