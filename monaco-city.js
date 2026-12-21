import { Batch, texture } from './scenery.js'

// A shared 4 × 4 atlas. Repeating a patch on the GPU lets the hillside
// apartments use just one quad per elevation, independent of floor count.
function facadeShader(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 cell = floor(vMapUv / 32.);
    vec2 uv = (cell + .004 + fract(vMapUv)*.992) * .25;
    // Take derivatives of the continuous coordinates across repeat seams.
    diffuseColor *= textureGrad(map, uv, dFdx(vMapUv)*.248, dFdy(vMapUv)*.248);
  `)
}

// Work in the atlas's unwrapped addresses so occupancy varies from one
// storey to the next. Keep the painted blinds and shadows inside the glass.
const windows=`
  if(cell.y>=1.){
    bool apartment=cell.y>=2.;
    bool loggia=cell.y==2.;
    vec2 room=vMapUv*(apartment?4.:2.);
    vec2 local=fract(room);
    vec2 pixel=max(.5*fwidth(room),vec2(.012));
    vec2 lo=apartment?(loggia?vec2(.05,.40):vec2(.31,.18)):vec2(.09,.038);
    vec2 hi=apartment?(loggia?vec2(.95,.94):vec2(.69,.82)):vec2(.91,.73);
    bool arch=!apartment&&cell.x==2.;
    if(arch){lo=vec2(.2,.08);hi=vec2(.8,.57);}
    vec2 edge=smoothstep(-pixel,pixel,min(local-lo,hi-local));
    float pane=edge.x*edge.y;
    if(arch&&local.y>.57) pane=1.-smoothstep(.29,.31,length(local-vec2(.5,.57)));
    float seed=fract(sin(dot(floor(room),vec2(1.715,2.77))+floor(vColor.r*173.+.5))*298.51);
    float level=apartment?smoothstep(.42,.94,seed):.96;
    vec3 tint=mix(vec3(1.,.53,.21),vec3(1.,.81,.57),fract(3.7*seed));
    vec3 ink=diffuseColor.rgb/max(.1,vColor.r);
    if(!apartment&&cell.x==3.){
      // Clock and gilded lettering.
      outgoingLight+=ink*vec3(.8,.57,.31);
    }else if(!apartment&&cell.x<2.&&local.y>.78){
      outgoingLight+=ink*vec3(.91,.71,.53);
    }else{
      float light=.074+.73*dot(ink,vec3(.26,.57,.17));
      outgoingLight+=tint*level*light*pane;
    }
  }
`

function tile(id,u=1,v=1,x=0,y=0){
  const a=(id%4)*32+x, b=(3-(id>>2))*32+y
  return [a,b,a+u,b+v]
}

function facades(random,ultra){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=ultra?3072:2048
  const c=canvas.getContext('2d')
  if(ultra)c.scale(1.5,1.5)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const disk=(x,y,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
  }
  function text(label,x,y,width,size,color){
    c.font='bold '+size+'px Georgia,serif'
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle=color;c.fillText(label,x,y,width)
  }
  function planter(x,y,width,petals){
    rect(x,y,width,width*.19,'#8c4526')
    rect(x-2,y,width+4,width*.06,'#cd7345')
    for(let j=0;j<width*1.7;j++){
      const t=random(),v=random()
      const tint=j>width*1.4?petals:v<.45?'#81a044':'#446030'
      disk(x+t*width,y+width*(.15*v-.11+.025*Math.sin(22*t)),width*(.018+.03*random()),tint)
    }
  }
  function patch(id,draw){
    c.save()
    c.translate(id%4*512,(id>>2)*512)
    c.beginPath();c.rect(0,0,512,512);c.clip()
    draw()
    c.restore()
  }
  function repeat(w,h,draw){
    for(let y=0;y<512;y+=h)for(let x=0;x<512;x+=w){
      c.save();c.translate(x,y);draw();c.restore()
    }
  }

  // Cool sea and skyline reflections with occasional lit rooms or blinds.
  function panes(x,y,w,h,n,frame){
    const sky=c.createLinearGradient(0,y,0,y+h)
    const lit=random()<.09
    sky.addColorStop(0,lit?'#896745':'#284356')
    sky.addColorStop(.53,lit?'#f9d795':'#91b3bd')
    sky.addColorStop(1,lit?'#977451':'#263747')
    rect(x,y,w,h,sky)
    for(let i=0;i<n*3;i++){
      const t=h*(.26+random()*.34)
      rect(x+i*w/(n*3),y+h-t,w/(n*3)+.1,t,'#0d202e88')
    }
    for(let i=0;i<n;i++){
      const u=x+w*i/n
      const shade=random()
      rect(u,y,w/n,h,shade<.18?'#ffecd5bd':shade>.62?'#07172d70':'#41545e14')
      rect(u,y,w/n,h*(random()<.3?random()*.75:.04),'#c7baa8bf')
      rect(u,y,3,h,frame);rect(u+3,y,1,h,'#0a141e70')
    }
    rect(x+w-2,y,2,h,frame);rect(x,y+h*.24,w,3,frame)
    rect(x,y,w,6,'#13233591')
  }

  // Shuttered town houses and Belle Époque hotels.
  const plaster=['#efb18d','#f6d592','#f6ddbb','#ffeeda']
  const shutters=['#305b55','#465f71','#497679','#6f4738']
  const cream='#fff3d9',gold='#dfb25b',oak='#674e33',iron='#253336'
  plaster.forEach((wall,i)=>patch(i,()=>repeat(128,128,()=>{
    rect(0,0,128,128,wall)
    for(let j=0;j<8;j++)rect(0,j*16,128,1,'#51303822')
    rect(34,18,69,95,'#73503486');rect(32,15,64,97,cream)
    rect(37,20,54,89,oak)
    panes(39,22,50,84,2,cream)
    for(const x of [9,96]){
      rect(x+3,25,24,91,'#271a1855')
      rect(x,21,23,87,shutters[i])
      for(let y=25;y<107;y+=4)rect(x+3,y,17,1,'#f2f2d04c')
    }
    if(i>=2){
      disk(64,22,22,cream);disk(64,22,17,oak)
      disk(64,22,14,'#5b7e86');rect(47,21,34,3,cream)
      rect(61,3,6,21,cream)
    }else{
      rect(27,13,79,7,'#3e211c66');rect(24,10,80,5,cream)
    }
    rect(25,113,85,6,'#3e211c67');rect(23,107,82,7,cream)
    rect(0,0,128,6,'#56443832')
    rect(0,121,128,7,cream)
    if(i===0&&random()<.22){
      const x=random()<.5?39:64
      rect(x,21,26,85,shutters[i])
      for(let j=25;j<105;j+=4)rect(x+2,j,21,1,'#f2f2d04c')
    }
    if(random()<.22)planter(36,98,56,i%2?'#e84254':'#fff1bb')
  })))

  // Recessed loggias in the newer seafront apartment towers.
  for(let i=4;i<8;i++)patch(i,()=>repeat(128,128,()=>{
    const white=['#e4e5dd','#faead8','#fdf9ef','#efb995'][i-4]
    rect(0,0,128,128,white)
    panes(5,6,120,103,i===4?3:4,i%2?white:iron)
    rect(3,0,122,26,'#1e262d48')
    if(random()<.32){
      const h=20+random()*45
      rect(5,4,118,h,i===6?'#e1a045':'#ede1c5')
      for(let x=7;x<121;x+=15)rect(x,4,7,h,'#ffffff6a')
      rect(5,h+3,118,3,'#3b292a8d')
    }
    rect(0,79,128,32,i===5?'#faf2dd':'#24445189')
    rect(0,77,128,3,iron);rect(0,78,128,1,'#b6d2da')
    for(let x=0;x<128;x+=32)rect(x,79,2,32,'#d1cabc')
    rect(0,110,128,5,'#aaa294');rect(0,119,128,9,'#1b1d2555')
  }))

  const names=['CAFÉ DE LA MER','MAISON AZUR','LE ROCHER','RIVIERA',
    'LA TERRASSE','FLEURS','BRASSERIE DU PORT','BELLEVUE']
  for(let i=8;i<=9;i++)patch(i,()=>{
    let index=(i-8)*4
    repeat(256,256,()=>{
      rect(0,0,256,256,'#eddcc4')
      for(let y=0;y<256;y+=24)rect(0,y,256,2,'#bda481')
      rect(15,62,226,194,iron);panes(21,68,214,179,4,iron)
      for(let x=39;x<245;x+=53){
        rect(x,60,2,40,iron);disk(x+1,102,7,'#ffe18c')
      }
      rect(9,4,238,52,['#204c49','#552e31','#212d43','#784733'][index%4])
      rect(9,51,238,2,gold);text(names[index++],128,30,222,22,cream)
    })
  })

  // Paired round-headed windows with a carved fanlight and keystone.
  patch(10,()=>repeat(256,256,()=>{
    rect(0,0,256,256,'#f3d8ad')
    for(let y=0;y<256;y+=16)rect(0,y,256,1,'#bda57a')
    disk(128,106,99,'#ac8558');disk(128,103,99,cream)
    disk(128,103,86,oak);disk(128,103,79,'#395665')
    for(let j=-4;j<=4;j++){
      c.save();c.translate(128,104);c.rotate(j*Math.PI/8)
      rect(-2,-82,4,84,gold);rect(-9,-99,18,11,'#d1af82')
      c.restore()
    }
    rect(116,0,24,29,cream);rect(30,104,196,143,cream)
    rect(42,104,172,139,oak);panes(50,112,156,125,4,oak)
    rect(0,246,256,10,cream);rect(0,0,256,5,'#482a204c')
  }))
  patch(11,()=>{
    rect(0,0,512,512,'#225452')
    for(const y of [8,87])rect(0,y,512,3,gold)
    text('CASINO DE MONTE-CARLO',256,50,486,34,'#ffdf93')
    for(const [i,letter] of [...'HÔTEL'].entries())text(letter,23,179+i*69,33,42,cream)
    for(const x of [4,41])rect(x,134,2,362,gold)
    disk(256,304,207,gold);disk(256,304,192,iron);disk(256,304,178,cream)
    c.translate(256,304)
    for(let i=0;i<60;i++){
      rect(-3,-173,6,i%5?10:31,iron)
      c.rotate(Math.PI/30)
    }
    c.rotate(-1.03);rect(-9,-102,18,117,iron)
    c.rotate(2.06);rect(-6,-137,12,147,iron);disk(0,0,16,oak)
  })
  // Cut-out black ironwork, stone balusters and glass share one material.
  patch(12,()=>{
    for(let x=0;x<512;x+=16){
      rect(x,1,3,126,iron)
      if(x%32===0){
        c.beginPath();c.ellipse(x+16,82,13,30,0,0,2*Math.PI)
        c.lineWidth=3;c.strokeStyle=iron;c.stroke()
        rect(x+4,144,22,18,cream);rect(x+10,162,10,78,cream)
        disk(x+15,208,12,cream);rect(x+3,234,25,12,cream)
      }
    }
    for(const y of [2,38,116])rect(0,y,512,7,iron)
    for(const y of [128,240])rect(0,y,512,16,cream)
    planter(152,47,135,'#eb4766')
    planter(295,171,145,'#cd302a')
    rect(0,275,512,103,'#6896a6ae');rect(0,268,512,6,iron)
    for(let x=0;x<512;x+=128)rect(x,271,5,111,'#dde6e8')
    for(let x=0;x<512;x+=64){
      rect(x,384,64,128,'#eee1c5')
      rect(x,384,32,64,'#bc3842');rect(x,448,32,64,'#245857')
    }
  })
  patch(13,()=>{
    rect(0,0,512,512,'#578682')
    for(let x=0;x<512;x+=32){
      rect(x,0,5,512,'#214346');rect(x,0,512,5,'#214346')
      rect(x+4,0,2,512,'#d1b268')
    }
  })
  patch(14,()=>repeat(16,32,()=>{
    rect(0,0,16,32,random()<.3?'#bd5a39':'#ca6840')
    rect(0,0,4,32,'#994229');rect(10,0,3,32,'#df8c5a');rect(0,29,16,3,'#933f2a')
  }))
  patch(15,()=>repeat(128,64,()=>{
    rect(0,0,128,64,random()<.4?'#b6a493':'#b4a396')
    rect(0,0,128,3,'#655955');rect(0,0,3,64,'#756666');rect(3,3,125,2,'#ddcbb8')
  }))
  return texture(c,ultra?8:4)
}

const ivory=0xfff0d4, limestone=0xe9d0ab, gilt=0xe1ad54, copper=0x407976
const ends=[-1,1]

export function createCity(b,{point,block,randomSequence,crowd,gardens,createArchitecture},ultra=false){
  const random=randomSequence(5741)
  b.city=new Batch('Monte Carlo façades',facades(randomSequence(349),ultra),{
    alphaTest:.38,onBeforeCompile:facadeShader
  })
  b.city.mat.userData.nightEmission=windows
  const details=ultra?createArchitecture(b,{tile,randomSequence,gardens,crowd}):null

  // Local u runs right when facing the building. Depth increases away from
  // the road. This keeps storefront lettering legible on both sides.
  function plot(p,side,offset){
    const at=(u,y,d)=>point(p,side*(offset+d),y,side*u)
    const box=(u,y,d,w,h,depth,tint)=>block(b,p,side*(offset+d),y,side*u,depth,h,w,tint)
    const front=side*(.75*p.nx+.55*p.nz), right=side*(.75*p.nz-.55*p.nx)
    function wall(a,d,z,e,y,h,uv,tint=0xffffff){
      const light=((z-a)*front+(e-d)*right)/Math.hypot(z-a,e-d)
      b.city.quad(at(a,y,d),at(z,y,e),at(z,y+h,e),at(a,y+h,d),tint,uv,.57+.66*Math.max(0,light))
    }
    // Hipped roofs with a short ridge, including the triangular end faces.
    function roof(u,y,d,width,depth,rise,id=14){
      const w=width/2, t=depth/2, r=Math.max(0,w-t*.76)
      const ridge=s=>at(u+s*r,y+rise,d)
      for(const s of ends){
        const corner=k=>at(u+s*k*w,y,d+s*t)
        b.city.quad(corner(-1),corner(1),ridge(s),ridge(-s),0xffffff,
          tile(id,width/9,depth/7),.9-.31*s*front)
        b.city.quad(corner(1),at(u+s*w,y,d-s*t),ridge(s),ridge(s),0xffffff,
          tile(id,depth/9,depth/7),.83+.26*s*right)
      }
    }
    return {at,box,wall,roof,frontLight:front,rightLight:right}
  }

  function building(p,side,offset,length,depth,floors,style='apartment'){
    const site=plot(p,side,offset), {at,box,wall,roof}=site
    const far=style==='distant', hotel=style==='hotel'
    const kind=hotel?2+Math.floor(random()*2):Math.floor(random()*8)
    const modern=kind>=4, pitch=modern?3.17:3.46
    // Keep all projecting cornices and bays within the surveyed footprint.
    const w=length*.5-(ultra?1.1:.23), back=depth-(ultra?1.1:.22)
    const front=far?(ultra?1.1:.22):Math.min(2.1,depth*.32)
    const mid=(back+front)/2, span=back-front
    const height=4.35+(Math.max(floors,1)-1)*pitch
    const tint=[0xfffaf3,0xf0f8ff,0xffeee9,0xffffff][Math.floor(random()*4)]
    const bays=metres=>Math.max(1,Math.round(metres/(modern?4.15:3.3)))/4
    // Carry every downhill face below the terrain, including the back of
    // the high terraces visible between the hairpin and the sea.
    const lower=far?Math.max(15,ultra?Math.ceil(((p.baseY??0)+9)/pitch):0):0
    const floor=far?(ultra?-lower*pitch:-48):0
    const rows=(Math.max(floors,1)+lower)*.25
    const sideUV=tile(kind,bays(span),rows)
    const rearUV=tile(kind,bays(w*2),rows)
    wall(w,front,w,back,floor,height-floor,sideUV,tint)
    wall(-w,back,-w,front,floor,height-floor,sideUV,tint)
    wall(w,back,-w,back,floor,height-floor,rearUV,tint)
    const ornament=details?.exterior(site,{w,front,back,height,floors,pitch,kind,far,hotel,bays})
    if(far){
      wall(-w,front,w,front,floor,height-floor,rearUV,tint)
      if(modern)(ultra?b.city:b.props).quad(at(-w,height,front),at(w,height,front),
        at(w,height,back),at(-w,height,back),0xd6cec3,ultra?tile(15,length/6,depth/6):undefined)
      else roof(0,height,mid,length,depth,2.2)
      return
    }

    // Give race visibility the solid envelope, excluding balcony overhangs.
    const [x,y,z]=at(0,(height-18)/2,mid)
    b.occluders.push({x,y,z,nx:p.nx,nz:p.nz,w:span/2,d:w,h:(height+18)/2})
    const corners=[[-w,front],[w,front],[w,back],[-w,back]]
    for(const [j,[a,d]] of corners.entries()){
      const [c,e]=corners[(j+1)%4]
      wall(a,d,c,e,-18,18,tile(15,Math.hypot(a-c,d-e)/5,4))
    }
    if(floors>1)wall(-w,front,w,front,4.35,height-4.35,
      tile(kind,bays(2*w),(floors-1)*.25),tint)
    const store=style==='shop'||hotel||random()<.42
    if(store&&ornament){
      ornament.shops()
    }else if(store){
      wall(-w,front,w,front,0,4.35,tile(random()<.5?8:9,Math.max(1,Math.round(w/4))*.5,
        .49,0,random()<.5?0:.5))
      const stripe=tile(12,w/1.95,.10,0,random()<.5?.01:.135)
      b.city.quad(at(-w,2.66,.04),at(w,2.66,.04),at(w,3.34,front),at(-w,3.34,front),0xffffff,stripe)
      wall(-w,.04,w,.04,2.35,.31,stripe,0xe4d9cc)
    }else{
      wall(-w,front,w,front,0,4.35,tile(kind,bays(w*2),.25),tint)
      ornament?.entrance()
    }
    if(hotel&&floors>=3){
      const u=side*(w-.11), start=front*.18, end=front-.1
      box(u,7.1,(start+end)/2,.18,5.62,end-start,copper)
      for(const k of ends){
        const edge=u+k*.105
        wall(edge,k>0?start:end,edge,k>0?end:start,4.34,5.52,tile(11,.082,.71,.001,.026))
      }
    }

    // Recessed glazing is baked into the wall. Model the projecting deck
    // and the balustrade separately so fans stand behind the ironwork.
    const railY=modern?.263:hotel?.514:.764
    for(let i=1;i<floors;i++){
      if(i>1&&!modern&&i!==floors-1&&i%3!==1)continue
      const y=4.35+(i-1)*pitch, edge=modern?.1:.29, u=w-.22
      const rail=tile(12,2*u/4.2,.22,0,railY)
      box(0,y-.135,(front+edge)/2,2*u+.1,.27,front-edge+.05,ivory)
      ornament?.balcony(u,y,edge,i===1)
      wall(-u,edge,u,edge,y,1,rail)
      for(const s of ends)wall(s*u,edge,s*u,front,y,1,tile(12,(front-edge)/4.2,.22,0,railY))
      if((i===1||i===floors-1&&hotel)&&random()<(hotel?.96:.64)){
        crowd.row(p,side,offset+(front+edge)/2,y,u*1.86)
      }
    }
    box(0,height+.12,mid,length,.32,span+.4,ivory)
    if(!modern){
      roof(0,height+.28,mid,length,span+.42,Math.min(3,span*.22))
      box(w*.59,height+1.72,mid+span*.29,.91,3.1,1.2,limestone)
      box(w*.59,height+3.25,mid+span*.29,1.12,.29,1.4,0x944a36)
    }else{
      box(-w*.28,height+1.46,mid,w*.79,2.46,span*.52,0xe6d8c8)
      box(-w*.28,height+2.74,mid,w*.82,.19,span*.55,ivory)
      if(random()<.52)box(w*.56,height+2.75,mid,.1,5.1,.1,0x6d7276)
    }
    if(hotel||random()<.16)crowd.flag(p,side*(offset+front),height+.26,side*w*.7)
  }

  function casino(p,side,offset){
    const site=plot(p,side,offset), {at,box,wall,roof}=site
    details?.casino(site)
    // The wings recede behind the two clock-court pavilions.
    box(0,-2.5,17,67.5,33,17.6,limestone)
    wall(-33.75,8.15,33.75,8.15,0,14,tile(10,6.5,1))
    for(const s of ends){
      wall(s*33.81,s>0?8.2:25.8,s*33.81,s>0?25.8:8.2,0,14,tile(10,1.5,1))
      for(const x of [19,24,29,33.1]){
        box(s*x,7,7.84,.76,14,.81,ivory)
        for(const y of [1,6.9,13.2])box(s*x,y,7.8,1.23,.64,1.1,limestone)
      }
      roof(s*25,14.48,17,17.9,18,3.8,13)
    }
    for(const y of [6.85,14.1])box(0,y,16.68,68,.71,18.6,ivory)
    box(0,7.04,7.3,66,.18,.2,gilt)
    wall(-33.7,7.49,33.7,7.49,14.45,1.14,tile(12,14,.217,0,.515))
    // Central arch windows, golden letters, pediment and clock.
    box(0,-.275,14,22,35.45,15,limestone)
    wall(-9,6.42,9,6.42,0,14.6,tile(10,1.5,.5))
    for(const x of [-9,-3,3,9]){
      box(x,7.28,6.21,.75,14.55,.83,ivory)
      for(const y of [.9,13.6])box(x,y,6.1,1.28,.93,1.23,limestone)
    }
    box(0,16.05,6.04,20,2.91,1.4,ivory)
    wall(-9,5.28,9,5.28,14.74,2.51,tile(11,1,.19,0,.806))
    roof(0,17.46,13.64,22,15.5,4.1,13)
    const peak=at(0,23.4,5.56)
    b.props.quad(at(-10.6,17.3,5.56),at(10.6,17.3,5.56),peak,peak,limestone)
    for(const s of ends)b.props.quad(at(s*10.7,17.3,5.5),at(s*10.7,18,5.5),
      at(0,24.1,5.5),at(0,23.4,5.5),ivory)
    box(0,20,6.5,5.6,5.6,2.9,copper)
    wall(-2.81,4.98,2.81,4.98,17.19,5.62,tile(11,.81,.80,.095))
    // Cast-iron porte-cochère with green glass roof over the entrance steps.
    box(0,-2.88,3.4,16,6.24,6.68,ivory)
    for(let j=1;j<4;j++)box(0,.12+j*.22,3.4+j*.23,16-j*.64,.24,6.68-j*.46,ivory)
    for(const x of [-7,-3,3,7]){
      box(x,2.78,.61,.18,4.68,.18,copper)
      box(x,4.91,.61,.51,.47,.51,gilt)
    }
    box(0,5.23,3.29,16,.4,6.4,copper)
    box(0,5.2,.08,16,.12,.14,gilt)
    roof(0,5.43,3.29,16,6.46,1.96,13)
    // Twin patinated cupolas. A common radial profile builds the copper
    // seams, shoulder and gilded finial without adding individual meshes.
    for(const s of ends){
      const u=s*13.1
      box(u,1.82,11,8,39.64,13,limestone)
      wall(u-3.96,4.42,u+3.96,4.42,0,21.5,tile(10,1,1.5))
      wall(u+s*4.06,s>0?4.5:17.5,u+s*4.06,s>0?17.5:4.5,14.5,7,tile(10,1.5,.5))
      for(const k of ends)box(u+3.68*k,10.71,4.44,.74,21.66,.99,ivory)
      for(const y of [.84,7,14.2,20.7,21.65]){
        box(u,y,10.97,8.8,.62,13.99,ivory)
        box(u,y-.33,3.92,8.82,.15,.15,gilt)
      }
      const rings=[[4.24,21.96,copper],[3.51,23,gilt],[3.53,23.3,copper],
        [3.48,25,copper],[3.22,26.4,copper],[2.51,27.8,copper],[1,29,gilt],
        [.86,29.45,copper],[.76,30.43,gilt],[.95,30.87,gilt],[0,32.97,gilt]]
      for(let i=0;i<16;i++){
        const angle=i*Math.PI/8
        const radial=([r,y],a)=>at(u+r*Math.sin(a),y,9-r*Math.cos(a))
        const light=.78+.35*Math.cos(angle+.9)+(i%2)*.13
        for(let j=1;j<rings.length;j++){
          const a=rings[j-1],z=rings[j]
          b.props.quad(radial(a,angle),radial(a,angle+Math.PI/8),radial(z,angle+Math.PI/8),
            radial(z,angle),a[2],undefined,light)
        }
      }
      crowd.flag(p,side*(offset+9),14.45,side*s*26)
    }
    crowd.flag(p,side*(offset+6.2),22.8,0)
  }

  return {building,casino}
}
