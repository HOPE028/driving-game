import {Batch,randomSequence,texture} from './scenery.js'
import {AdditiveBlending} from './vendor/three.core.min.js'

// The building fronts share one atlas. Keep the rice paper, wooden signs,
// curtains, tiled roofs and lanterns in separate bands for night lighting.
const shops=[
  ['そば処  楓','そば','#263f58'],['炭火焼鳥','焼鳥','#8a2617'],
  ['御菓子司  雪','和菓子','#8b4853'],['白川茶寮','お茶','#365937'],
  ['割烹  川音','川音','#482941'],['手打うどん','うどん','#814225'],
  ['光寿司','すし','#265357'],['酒蔵  つき','酒蔵','#293044']
]
const slate=[0x818991,0x967e74,0x676d74,0x96968c]
const wood=[0x4c2b20,0x48291a,0x704533,0x38201b]
const plaster=[0xffedcc,0xe6d1ae,0xb99478,0xfff3df]
const sides=[-1,1]
const uv=(x,y,w,h)=>[(x+2)/2048,1-(y+h-2)/2048,(x+w-2)/2048,1-(y+2)/2048]
const tiles=uv(0,1216,1536,512),clapboard=uv(0,1728,1024,320)
const lime=uv(1024,1728,1024,320)
const lanterns=[uv(1536,1216,256,512),uv(1792,1216,256,512)]

export function timberAtlas(max){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=max?2048:1024
  const ctx=canvas.getContext('2d'),rand=randomSequence(89235)
  ctx.scale(canvas.width/2048,canvas.width/2048)
  const rect=(x,y,w,h,color)=>{
    ctx.fillStyle=color
    ctx.fillRect(x,y,w,h)
  }
  const fade=(x,y,w,h,a,b,sideways=false)=>{
    const g=ctx.createLinearGradient(x,y,sideways?x+w:x,sideways?y:y+h)
    g.addColorStop(0,a)
    g.addColorStop(1,b)
    rect(x,y,w,h,g)
  }
  rect(0,0,2048,2048,'#35201b')
  function lattice(x,y,w,h,cols,rows,id){
    const step=w/cols,tall=h/rows
    rect(x,y,w,h,'#341d17')
    for(let col=0;col<cols;col++){
      const a=x+col*step
      const tint=id===3?'#56453e':['#ffdc92','#ffb465','#ffe5bb'][id]
      fade(a+2,y+1,step-3,h-2,'#714128',tint)
      for(let j=0;j<rows;j++)rect(a+2,y+j*tall,step-3,tall,'rgba(53,26,20,'+rand()*.18+')')
      rect(a,y,2,h,'#24110b')
      rect(a+2,y,1,h,'#c28048')
    }
    for(let j=0;j<=rows;j++){
      rect(x,y+tall*j-2,w,4,'#381a10')
      rect(x,y+tall*j-2,w,1,'#845232')
    }
  }
  for(let i=0;i<4;i++){
    const x=i*512
    // A low boarded kick panel, transoms and a pair of recessed doors.
    fade(x,0,512,352,'#22120f','#70492e')
    lattice(x+6,9,500,53,22,2,i)
    for(const k of [0,1]){
      const f=x+6+k*253
      lattice(f,75,246,200,i===1?17:9,i===2?8:4,i)
      for(let j=0;j<9;j++){
        const a=f+j*27
        fade(a,278,26,56,'#392017','#724429',true)
        rect(a+1,280,1,53,'#af7051')
      }
      rect(f,78,3,251,'#965738')
      rect(f+238,78,7,251,'#36190f')
    }
    rect(x+252,69,8,267,'#24100a')
    rect(x,335,512,8,'#988477')
    rect(x,343,512,7,'#413127')
    lattice(x+6,362,500,201,i&1?30:20,5,i)
    for(let j=0;j<=4;j++)rect(x+j*125+4,359,7,207,'#301610')
  }
  const type=' "Hiragino Mincho ProN","Yu Mincho",serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for(const [i,[name,mark,color]] of shops.entries()){
    const x=i%4*512,y=576+(i>>2)*124
    fade(x,y,512,124,'#2e160d','#86522d')
    for(let j=0;j<70;j++)rect(x,y+rand()*119,rand()*512,rand()*2,'#26100739')
    rect(x+7,y+7,498,110,'#deb47c')
    rect(x+10,y+10,492,104,'#34180ebd')
    ctx.font='800 73px'+type
    ctx.fillStyle='#ffe7b3'
    ctx.fillText(name,x+256,y+66,447)
    rect(x+457,y+74,22,22,'#c2321b')
    const top=832+(i>>2)*192
    for(let k=0;k<3;k++){
      const a=x+171*k
      rect(a,top,170,192,color)
      for(let j=0;j<8;j++)fade(a+j*21,top,21,190,'#140e193d','#ffe5bf20',true)
      rect(a,top+10,170,3,'#ffdf9d85')
      rect(a,top+180,170,2,'#ffdf9da3')
    }
    ctx.font='bold 102px'+type
    ctx.fillStyle='#fff1d5'
    if(mark.length===2){
      ctx.fillText(mark[0],x+85,top+98)
      ctx.fillText(mark[1],x+427,top+98)
      ctx.beginPath();ctx.arc(x+256,top+95,46,0,Math.PI*2)
      ctx.strokeStyle='#ffeaaf';ctx.lineWidth=4;ctx.stroke()
      ctx.font='bold 64px'+type
      ctx.fillText('光',x+256,top+99)
    }else for(let j=0;j<3;j++)ctx.fillText(mark[j],x+85+171*j,top+98)
    fade(x,top,512,192,'#160b0b87','#10080600')
  }

  // Individual courses of ceramic tile with a rounded reflective edge.
  for(let j=0;j<16;j++)for(let i=0;i<48;i++){
    const x=i*32,y=1216+j*32
    fade(x,y,32,32,'#737881','#eeeeed')
    fade(x,y,10,31,'#606877','#fffaf1',true)
    rect(x+10,y,4,31,'#484a52')
    rect(x,y,32,29,'rgba(28,31,41,'+.14*rand()+')')
    rect(x,y+29,32,3,'#3f4553')
  }
  for(let i=0;i<2;i++){
    const x=1536+i*256,y=1216
    const glow=ctx.createRadialGradient(x+128,y+256,20,x+128,y+256,295)
    glow.addColorStop(0,i?'#fff2bb':'#ff6838')
    glow.addColorStop(.66,i?'#ffcf77':'#e13319')
    glow.addColorStop(1,i?'#733817':'#6b130a')
    rect(x,y,256,512,glow)
    for(let j=0;j<30;j++)rect(x,y+13+j*17,256,4,'#5118075e')
    ctx.font='bold 140px'+type
    ctx.fillStyle='#491e0e'
    ctx.fillText('白',x+128,y+184)
    ctx.fillText('川',x+128,y+334)
    for(const a of [0,466])rect(x,y+a,256,46,'#1d1314')
  }
  rect(1024,1728,1024,320,'#efeadc')
  for(let i=0;i<32;i++){
    const x=i*32
    fade(x,1728,32,320,i%3?'#c89666':'#95644d','#4e3126',true)
    rect(x,1728,3,320,'#352119')
  }
  for(let i=0;i<2800;i++){
    rect(rand()*1024,1728+rand()*316,rand()*2,rand()*146,'#2b140e43')
    rect(1024+rand()*1024,1728+rand()*320,rand()*5,rand()*2,'#91725232')
  }
  const batch=new Batch('Shirakawa · timber, paper and roof tiles',texture(ctx,max?8:2))
  // Let the free hems of the noren catch the same breeze as the trees.
  // Their top seam and the lettering on the sign above stay fixed.
  const wind=batch.mat.userData.breeze={value:0}
  batch.mat.onBeforeCompile=shader=>{
    shader.uniforms.townBreeze=wind
    shader.vertexShader='uniform float townBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float panelY=(1.-uv.y)*2048.;
      if(panelY>832.&&panelY<1216.){
        float hem=clamp((2.73-position.y)*.95,0.,1.);
        float phase=position.x*.78+position.z*.93+townBreeze*2.;
        transformed.xz+=hem*.039*vec2(sin(phase),cos(phase*1.37));
        transformed.y+=hem*.022*(1.+sin(phase*2.1));
      }
    `)
  }
  batch.mat.userData.nightEmission=`
    vec2 panel=vec2(vMapUv.x,1.-vMapUv.y)*2048.;
    float glow=panel.y<576.?1.04:panel.y<830.?.83:panel.y<1216.?.34:.035;
    if(panel.y>=1216.&&panel.y<1728.&&panel.x>=1536.)glow=1.89;
    outgoingLight+=diffuseColor.rgb*glow;
  `
  return batch
}

export function lanternGlow(){
  const batch=new Batch('Shirakawa · paper lantern glow',null,{
    transparent:true,blending:AdditiveBlending,depthWrite:false,fog:false,
    onBeforeCompile(shader){
      shader.vertexShader='varying vec2 bulb;varying vec3 lightColour;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
          bulb=sign(uv);
          lightColour=color.rgb*(1.-smoothstep(40.,183.,-mvPosition.z))*smoothstep(.5,2.,-mvPosition.z);
          mvPosition.xy+=uv;
          gl_Position=projectionMatrix*mvPosition;
        `)
      shader.fragmentShader=`
        varying vec2 bulb;
        varying vec3 lightColour;
        void main(){
          float r=dot(bulb,bulb);
          gl_FragColor=vec4(sqrt(lightColour),.28*exp(-r*37.)+.112*exp(-r*6.));
        }
      `
    }
  })
  batch.mat.visible=false
  return batch
}

// A folded paper shell with a continuous printed shade on each side.
// The transverse ropes attach to shop rafters, clear of traffic signals
// and independent of any breakable lighting on the pavement.
function lantern(b,p,u,y,d,r,cream,max){
  if(b.bloom){
    const a=p.at(u,y,d),s=6.5*r
    b.bloom.quad(a,a,a,a,cream?0xffaa4c:0xff340e,[-s,-s,s,s])
  }
  const [x0,y0,x1,y1]=lanterns[Number(cream)]
  const shape=max?[.5,.93,1,.93,.5]:[.52,1,.52]
  const n=max?5:3
  for(let k=0;k<2*n;k++){
    const t=k%n/n,a=k*Math.PI/n
    const point=(theta,j)=>{
      const radius=r*shape[j]
      return p.at(u+Math.cos(theta)*radius,y+r*2.94*(j/(shape.length-1)-.5),d-Math.sin(theta)*radius)
    }
    for(let j=0;j<shape.length-1;j++){
      const v=i=>y0+(y1-y0)*i/(shape.length-1),c=a+Math.PI/n
      const region=[x0+(x1-x0)*t,v(j),x0+(x1-x0)*(t+1/n),v(j+1)]
      b.timber.quad(point(a,j),point(c,j),point(c,j+1),point(a,j+1),0xffffff,region,.79+.24*Math.sin(a))
    }
  }
  p.strip(b.props,u,d,r,r,y-r*1.47,0x211318)
}

export function festival(b,frame,max){
  const p=frame(0,0,1,0)
  for(const z of [-420,-474,-569,-610,-648]){
    // Read the actual wall faces, including the setback on each side.
    const anchors=[]
    b.solids.query(-15,z,15,z,box=>{
      if(box.kind==='building'&&box.height>6.6)anchors[box.x<0?0:1]=box.x<0?box.maxX:box.minX
    })
    const [l,r]=anchors
    if(l==null||r==null)continue
    for(const x of anchors)p.box(x,6.28,-z,.35,.6,.23,0x422519)
    const sag=u=>5.78+.6*(u/13)**2
    const count=12
    for(let i=0;i<count;i++){
      const u=l+(r-l)*i/count,v=l+(r-l)*(i+1)/count
      const link=(x,h)=>p.at(x,sag(x)+h,-z)
      b.props.quad(link(u,0),link(v,0),link(v,.043),link(u,.043),0x2a1921)
      if(i===0||i===1||i===count-1)continue
      lantern(b,p,u,sag(u)-.4,-z,.27,i%2===1,max)
    }
  }
}

function roof(b,p,u,d,w,depth,h,rise,tint,gable){
  const {at,box}=p,l=u-w/2,r=u+w/2,y=h-rise,z=d+depth*.5
  if(gable){
    // Turn the roof ridge through ninety degrees. The shop faces the
    // street with a white plaster gable, a king post and dark bargeboards.
    const a=d-.88,c=d+depth+.45
    for(const k of sides){
      const x=u+k*w*.5
      b.timber.quad(at(x,y,a),at(x,y,c),at(u,h,c),at(u,h,a),tint,tiles,k>0?.73:1.1)
      for(const v of [a,c]){
        b.props.quad(at(x,y-.2,v),at(u,h-.2,v),at(u,h+.06,v),at(x,y+.06,v),0x49332a)
      }
    }
    for(const v of [d,d+depth]){
      b.props.quad(at(l,y,v),at(r,y,v),at(u,h,v),at(u,h,v),0xe5ceac)
      for(let j=-2;j<=2;j++){
        const s=rise*(1-Math.abs(j)*.16)
        box(u+j*w*.08,y+s/2,v,.143,s,.24,0x553524)
      }
      box(u,y,v,w,.24,.34,0x40261d)
    }
    box(u,h,z,w*.048,.26,depth+2.32,0x464349)
    return
  }
  const middle=at(l,h,z),peak=at(r,h,z)
  for(const k of sides){
    const e=z+(depth*.5+.64)*k
    b.timber.quad(at(l,y,e),at(r,y,e),peak,middle,tint,tiles,k===1?1.03:.81)
    box(u,y-.084,e,w,.17,.22,0x4b4547)
    const x=u+k*(w*.5-.08)
    b.props.quad(at(x,y,d-.62),at(x,y,d+depth+.62),at(x,h,z),at(x,h,z),0xc4a687,undefined,.52)
  }
  box(u,h,z,w+.17,.28,.31,0x4c4d51)
}

// Set the counter back behind the sign. Bottle silhouettes and a shelf
// interrupt the light coming through the small kitchen window.
function kitchen(b,p,x,d,w,max){
  p.wall(b.props,x,1.49,d-.07,w-.17,2.61,undefined,0x241213)
  p.wall(b.timber,x,1.84,d-.085,w*.87,1.31,uv(516,356,504,206),0xffdebc,.56)
  p.wall(b.timber,x,.67,d-.16,w-.21,1.01,clapboard,0xe9a677)
  p.box(x,1.16,d-.25,w-.11,.11,.55,0xa9703c)
  p.box(x,2.57,d-.25,w-.13,.13,.55,0x402317)
  if(!max)return
  for(let i=0;i<6;i++){
    const a=x+w*.27+i*.09,h=i%2?.28:.19,tint=[0x3a2b17,0x143b27,0x904932][i%3]
    p.box(a,1.21+h*.5,d-.3,.083,h,.083,tint,b.relief)
    p.box(a,1.24+h,d-.3,.044,.13,.044,tint,b.relief)
    p.wall(b.relief,a,1.32,d-.35,.079,.085,undefined,0xf4d8ad)
  }
}

function flowers(b,p,u,d,max){
  p.fixture('planter',u,d,.86,.7,1.12,[b.props,b.relief],()=>{
    p.box(u,.44,d,.78,.58,.61,0x955d3a)
    p.box(u,.71,d,.86,.11,.7,0x4a3932)
    p.box(u,.81,d,.8,.16,.63,0x384e2b)
    if(!max)return
    for(let i=0;i<14;i++){
      const a=i*2.4,x=u+.31*Math.cos(a),z=d+.25*Math.sin(a),h=.92+Math.cos(7*a)*.21
      const tip=p.at(x,h+.14,z)
      b.relief.quad(p.at(u,.82,d),p.at(x-.1,h,z),tip,p.at(x+.083,h,z),i%2?0x70983e:0x4a7d3d)
      if(i%3===0)p.box(x,h+.11,z,.126,.092,.13,i%2?0xec955b:0xffbfab,b.relief)
    }
  })
}

// Match the modern lot footprints exactly. Narrow machiya and their
// deeper storehouses share party walls, with no new curb colliders.
export function townHouse(b,p,u,d,w,depth,shopsOpen,max){
  const {at,box,wall}=p
  const [x,,z]=at(u,0,d)
  const rand=randomSequence(Math.round(x*7113+z*37239))
  const n=shopsOpen&&w>12.6?2:1
  const divide=n===2?w*(.42+.16*rand()):w
  const front=Math.abs(x)<15&&Math.abs(at(u+1,0,d)[2]-z)>.95
  const seed=Math.floor((front?-z:x+z)/8)+(x>0?3:0)
  let l=u-w*.5,height=0
  for(let i=0;i<n;i++){
    const span=i===0?divide:w-divide,f=l+span/2,r=l+span
    const style=rand()*4|0,cedar=wood[style]
    const one=shopsOpen&&!front&&rand()<.24
    const top=one?3.74:shopsOpen?6.28+rand()*1.28:8+rand()*3
    const rise=1.73+rand()*1.34
    const roofHeight=top+rise
    height=Math.max(height,roofHeight)
    const color=plaster[rand()*4|0],grain=rand()<.4
    const face=(a,t,c,v,lit)=>{
      b.timber.quad(at(a,.15,t),at(c,.15,v),at(c,top,v),at(a,top,t),
        color,grain?clapboard:lime,lit)
    }
    face(l,d,r,d,.91)
    face(r,d,r,d+depth,.48)
    face(r,d+depth,l,d+depth,.55)
    face(l,d+depth,l,d,.77)
    roof(b,p,f,d,span+.12,depth,roofHeight,rise,slate[rand()*4|0],shopsOpen&&style===2)
    if(shopsOpen){
      // Keep waiting customers at a real entrance, clear of flower boxes
      // where the two shop fronts meet.
      b.sidewalks.shop(p,f,d,span,1,true)
      const shop=b.craft(p,f,(seed+i*5+Math.floor(rand()*3))&7)
      const [a,,c]=at(f,0,d-1.55)
      b.tenants?.add([a,0,c],shop%2?3:4)
      const sign=uv(shop%4*512,576+(shop>>2)*124,512,124)
      const curtains=uv(shop%4*512,832+(shop>>2)*192,512,192)
      const entrance=uv(512*(shop%3),0,512,352)
      const panes=Math.max(1,Math.round(span/4.2))
      const hand=rand()<.5?-1:1,shade=rand(),shutters=rand()<.42
      for(let j=0;j<panes;j++){
        const m=span/panes,center=l+m*(j+.5)
        const display=panes>1&&j===(hand>0?0:panes-1)
        if(display&&shop%2)kitchen(b,p,center,d,m,max)
        else if(display&&shop!==0){
          wall(b.timber,center,1.51,d-.063,m-.22,2.72,clapboard,color,.6)
          const screen=uv(1024,352,512,224)
          wall(b.timber,center,1.89,d-.08,m*.78,1.08,screen,color,.59)
          box(center,1.28,d-.16,m*.89,.13,.36,cedar)
        }else wall(b.timber,center,1.51,d-.063,m-.22,2.72,entrance,0xffffff,.32+.7*shade)
        if(!one){
          const window=uv((rand()<.56?3:shop%3)*512,352,512,224)
          const high=shutters?1.05:1.73
          wall(b.timber,center,top-1.45,d-.054,m-.44,high,window,0xffffff,.45+.68*shade)
          if(shutters)for(const k of sides)wall(b.timber,center+k*(m*.37-.19),top-1.45,d-.09,
            m*.26,high+.14,clapboard,0xc59363)
          if(max)for(const y of [top-2.33,top-.58])box(center,y,d-.12,m-.23,.12,.18,cedar,b.relief)
        }
        for(const v of j===0?[l,l+m]:[l+(j+1)*m])box(v,top/2,d-.11,.167,top,.22,cedar)
      }
      if(!one&&rand()<.56){
        const floor=top-2.44
        box(f,floor,d-.35,span-.22,.22,.76,cedar)
        box(f,floor+.74,d-.68,span-.28,.086,.12,cedar)
        if(max)for(let v=l+.22;v<r-.15;v+=.265)wall(b.relief,v,floor+.39,d-.68,.057,.72,undefined,cedar)
      }
      // Several hanging fabric panels, each with a slightly different hem.
      const awning=d-1.53
      b.timber.quad(at(l,3.19,awning),at(r,3.19,awning),at(r,3.74,d),at(l,3.74,d),
        slate[style],tiles,.86)
      box(f,3.13,awning,span,.19,.2,cedar)
      const door=f+hand*span*(panes>1?.217:.08),size=Math.min(3.76,span*.48)
      for(let j=0;j<3;j++){
        const [a,v,c,t]=curtains
        const panel=[a+(c-a)*j/3,v,a+(c-a)*(j+1)/3,t]
        const px=door+(j-1)*size/3
        const bottom=1.58+rand()*.09,edge=d-.56-rand()*.08
        const off=size/6-.025
        b.timber.quad(at(px-off,bottom,edge),at(px+off,bottom,edge-.021),
          at(px+off,2.75,d-.5),at(px-off,2.75,d-.5),0xffffff,panel)
      }
      box(door,2.79,d-.51,size+.23,.072,.074,cedar)
      const sw=Math.min(3.41,span*.54),sx=style%2?f:door
      box(sx,3.24,awning-.034,sw+.16,.94,.25,cedar)
      wall(b.timber,sx,3.24,awning-.176,sw,.8,sign)
      const lanternX=f-hand*(span*.5-.66)
      if(max||shop%2===0)lantern(b,p,lanternX,2.58,awning,.337,shop%3===1,max)
      if(max&&shop%3===1)lantern(b,p,2*f-lanternX,2.58,awning,.337,true,max)
      if(shop%2===0&&span>6.2)flowers(b,p,lanternX,d-.63,max)
    }
    l=r
  }
  return height
}
