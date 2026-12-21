import {Batch,randomSequence,texture} from './scenery.js'
import {decks,circles,ringRadius,routeRails,routeHeight} from './city-routes.js'
import {country} from './city-country.js'
import {southPort} from './city-port.js'
import {summits} from './city-summits.js'
import {roadBarriers} from './city-barriers.js'

const sides=[-1,1],tau=2*Math.PI
const silver=0xacb8c2,white=0xfffaea,amber=0xffae32,red=0xde3d28,steel=0x3f546a
const edge=(p,w,h=0)=>[p.x+w*p.nx,p.y+h,p.z+w*p.nz]

// Use the same cross sections for tarmac, lane paint, expansion joints,
// beams and parapets. Narrow strips follow the grades in both directions.
function viaducts(b,frame,max){
  for(const {line,width:w,length} of decks){
    const freeway=w===10
    const ramp=freeway&&length<200
    for(let i=1;i<line.length;i++){
      const a=line[i-1],c=line[i]
      function ribbon(batch,l,r,y,color,uv){
        batch.quad(edge(a,l,y),edge(a,r,y),edge(c,r,y),edge(c,l,y),color,uv)
      }
      ribbon(b.road,-w,w,0,0xf4f4fa,[0,a.s/15,1,c.s/15])
      ribbon(b.foundation,-w,w,-1.05,0x39455b)
      const painted=!ramp||a.s>=16
      for(const k of sides){
        b.metal.quad(edge(a,k*w),edge(c,k*w),edge(c,k*w,-1.05),edge(a,k*w,-1.05),steel)
        if(!painted)continue
        ribbon(b.paint,k*(w-1.2),k*(w-1.35),.009,white)
        if(freeway&&i%2)ribbon(b.paint,k*4.36,k*4.52,.009,white)
        if(freeway)ribbon(b.paint,k*.36,k*.5,.009,amber)
        ribbon(b.rubber,k*.6,k*(w-1.5),.005,0xfafafa,[0,a.s/50,1,c.s/50])
      }
      if(painted&&!freeway)ribbon(b.paint,-.085,.085,.009,amber)
      if(i%8===1){
        const {box}=frame(a.x,a.z,a.nx,a.nz)
        box(0,a.y-1.45,0,w*1.86,.92,2.3,0x8899a9,b.foundation)
        const suspended=a.z< -1419.99&&Math.abs(a.x-750)<438
        if(!suspended)box(0,(a.y-8)/2,0,w*.56,a.y+5,2.3,0x798893,b.foundation)
        if(max)box(0,a.y-.02,0,w*2,.06,.09,0x3e444b,b.metal)
      }
    }
    // Herringbone approach markers precede the yield teeth.
    for(const dir of sides){
      if(ramp&&dir===-1)continue
      const end=dir===1?line.at(-1):line[0]
      const {strip,at}=frame(end.x,end.z,end.nx*dir,end.nz*dir)
      for(let i=1;i<w-1;i++){
        const tip=at(-i,end.y+.02,-1.45)
        b.paint.quad(at(-i-.32,end.y+.02,-.3),at(-i+.32,end.y+.02,-.3),tip,tip,white)
      }
      for(let i=0;i<3;i++)strip(b.paint,-w/2,-4-i*2,w-1.7,.22,end.y+.025,white)
    }
  }
}

export function parapets(b,frame,rails=routeRails(),panels){
  for(const [i,rail] of rails.entries()){
    const {a,b:c,median,open}=rail
    if(!open&&panels){panels(rail,i);continue}
    const dx=c.x-a.x,dz=c.z-a.z,w=(median?.28:.23)/Math.hypot(dx,dz)
    const corner=(p,k,h)=>[p.x-k*dz*w,p.y+h,p.z+k*dx*w]
    if(open){
      const {box}=frame(a.x,a.z,-dz*w/.23,dx*w/.23)
      box(0,a.y+.38,0,.14,.86,.14,0x6e7a7d,b.metal)
      // These rails come in pairs. Both verges need a visible marker.
      if(i%6<2)box(0,a.y+.83,0,.18,.085,.092,i%2?amber:white,b.metal)
      for(const [l,r,y,h,tint] of [[-.38,-.12,.45,.57,0x7b878e],[-.12,-.38,.57,.71,silver],
        [-.38,.38,.71,.71,white],[.38,.12,.71,.57,silver],[.12,.38,.57,.45,0x7b878e]]){
        b.metal.quad(corner(a,l,y),corner(c,l,y),corner(c,r,h),corner(a,r,h),tint)
      }
      continue
    }
    const top=median?.81:.94
    for(const k of sides){
      const face=(lo,hi,color)=>b.metal.quad(corner(a,k,lo),corner(c,k,lo),
        corner(c,k,hi),corner(a,k,hi),color,undefined,k*(.75*dz-.55*dx)>0?1:.73)
      face(-.17,top,median?0xb8b6ae:0x969da7)
      if(i%5===0)face(top,top+.07,i%10?white:amber)
    }
    const h=top+(i%5===0?.07:0)
    b.metal.quad(corner(a,-1,h),corner(a,1,h),corner(c,1,h),corner(c,-1,h),0xdfe6ed)
  }
}

function circlesAndPier(b,frame){
  for(const h of circles){
    const {edges,inner,outer,x,z,y}=h
    const ring=(p,r,dy=0)=>[x+p.x*r,y+dy,z+p.z*r]
    const middle=ringRadius(h)
    for(let i=1;i<edges.length;i++){
      const a=edges[i-1],c=edges[i]
      const arc=(batch,r1,r2,dy,tint,uv)=>batch.quad(ring(a,r1,dy),ring(a,r2,dy),
        ring(c,r2,dy),ring(c,r1,dy),tint,uv)
      const rim=(p,drop)=>[p.outer.x,y-drop,p.outer.z]
      const textureScale=(outer-inner)/15
      b.road.quad(ring(a,inner),rim(a,0),rim(c,0),ring(c,inner),0xf4f4fa,
        [0,i*.14,textureScale,(i+1)*.14])
      b.metal.quad(rim(a,0),rim(c,0),rim(c,6+y),rim(a,6+y),0x5c6575)
      if(!a.mouth&&!c.mouth)arc(b.paint,outer-1.2,outer-1,.007,white)
      if(inner&&i%3&&!a.mouth)arc(b.paint,middle-.1,middle+.1,.007,white)
      if(inner){
        arc(b.paint,inner,inner+1.2,.009,i%4<2?white:red)
        arc(b.hills,0,inner,.28,0x90a35c)
      }else{
        // Separate through traffic from the open pad. Leave a gap even
        // at the crest of a slide and use arrows on the outside lane.
        arc(b.paint,middle-3.15,middle-2.9,.009,amber)
        if(i%3&&!a.mouth)arc(b.paint,middle-2.5,middle-2.31,.008,white)
        for(const r of [14,26]){
          arc(b.paint,r-.1,r+.1,.009,i%8<2?amber:white)
          arc(b.rubber,r+1.1,r+3.1,.005,0x777777,[0,i*.04,1,(i+1)*.04])
        }
      }
    }
    // Clockwise lane arrows, including the summit U-turn.
    for(let i=0;i<4;i++){
      const t=tau*(i+.5)/4,u=Math.cos(t),v=Math.sin(t)
      const lane=inner?middle:middle+2
      const {at,strip}=frame(x+lane*u,z+lane*v,-u,-v)
      strip(b.paint,0,-.7,.5,3.7,y+.01,white)
      const tip=at(0,y+.01,3)
      b.paint.quad(at(-1.35,y+.01,.84),at(1.35,y+.01,.84),tip,tip,white)
    }
  }
}

function signs(b,frame){
  const entries=[
    ['E1','湾岸高速','Bay Expressway'],['P','ドリフト広場','Drift Pier'],
    ['R3','神社海岸','Shrine Coast'],['R8','紅葉峠','Maple Pass'],
    ['C1','光市街','Hikari City'],['E1','港大橋','Minato Bridge'],
    ['P','ドリフト広場','Drift Pier'],['R6','檜峠','Hinoki Pass'],
    ['E2','西高速','Nishi Expressway'],['R9','稲荷の里','Inari Valley'],
    ['R4','魚市場','Fish Market'],['E2','星野大橋','Hoshino Bridge'],
    ['C1','光市街','Hikari City'],['R6','檜隧道','Hinoki Tunnel']
  ]
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=160*entries.length
  const ctx=canvas.getContext('2d')
  for(const [i,[badge,title,en]] of entries.entries()){
    ctx.save()
    ctx.translate(0,i*160)
    ctx.fillStyle=badge==='P'?'#204691':i===3?'#804127':'#006151'
    ctx.fillRect(0,0,512,160)
    ctx.lineWidth=4;ctx.strokeStyle='#fffef1'
    ctx.strokeRect(6,6,500,148)
    ctx.fillStyle='#fffef1'
    ctx.fillRect(20,40,93,80)
    ctx.textAlign='center'
    ctx.font='bold 47px Arial'
    ctx.fillStyle='#125345'
    ctx.fillText(badge,66,96)
    ctx.fillStyle='#fffef1'
    ctx.font='900 64px "Hiragino Sans","Noto Sans CJK JP",sans-serif'
    ctx.fillText(title,275,80,287)
    ctx.font='bold 36px Arial'
    ctx.fillText(en,275,129,295)
    ctx.translate(462,80)
    if([1,2,7,11].includes(i))ctx.rotate(Math.PI/2)
    if([3,9,10,12].includes(i))ctx.rotate(-Math.PI/2)
    ctx.fillRect(-8,-8,16,49)
    ctx.beginPath();ctx.moveTo(-29,-6);ctx.lineTo(0,-43);ctx.lineTo(29,-6);ctx.fill()
    ctx.restore()
  }
  b.signs=new Batch('Bay · direction signs',texture(ctx))
  b.signUV=id=>[.002,1-(160*id+158)/canvas.height,.998,1-(160*id+2)/canvas.height]
  b.signs.mat.userData.nightEmission='outgoingLight+=diffuseColor.rgb*.32;'
  function gantry(x,z,nx,nz,ids,w=9.3){
    const y=routeHeight(x,z)
    const {at,box,wall}=frame(x,z,nx,nz)
    for(const k of sides){
      const [px,,pz]=at(k*w,0,0)
      if(!y)b.solids.addBox(px,pz,.28,.28,8)
      box(k*w,y+3.95,0,.28,7.9,.28,silver,b.metal)
    }
    box(0,y+6.52,0,2*w,.22,.22,steel,b.metal)
    box(0,y+7.78,0,2*w,.19,.17,silver,b.metal)
    for(const [i,id] of ids.entries()){
      const width=ids.length===3?6.43:7.8,u=(i-(ids.length-1)/2)*(width+.06)
      box(u,y+7,-.22,width,2.46,.21,steel,b.metal)
      wall(b.signs,u,y+7,-.34,width-.06,2.4,b.signUV(id))
    }
  }
  gantry(0,-44,1,0,[0,1])
  gantry(0,-661,1,0,[0])
  gantry(397,-84,0,1,[6])
  gantry(0,-781,1,0,[3,0,2],10.35)
  gantry(702,-84,0,1,[0,1],10.35)
  gantry(0,-1070,-1,0,[4],10.35)
  gantry(330,-1420,0,1,[5],10.35)
  gantry(1167,-1420,0,-1,[5],10.35)
  gantry(-713,64,0,-1,[9,8,7],10.35)
  gantry(121,717,-1,0,[10,11],10.35)
  gantry(-844,-45,-1,0,[12],7.45)
}

export function buildRoutes(b,frame,max){
  // The wet-road mirror looks up from below the street. Keep the opaque
  // seawall cap, undersides and piers out of the reflected metal batch.
  b.foundation=new Batch('Bay · seawall and foundations')
  b.metal=new Batch('Bay · decks and bridges')
  b.accent=new Batch('Hikari · landmark lighting')
  b.accent.mat.userData.nightEmission='outgoingLight+=diffuseColor.rgb*.74;'
  b.hills=new Batch('Bay · islands and volcanic skyline')
  viaducts(b,frame,max)
  circlesAndPier(b,frame)
  const rails=routeRails()
  parapets(b,frame,rails,roadBarriers(b,rails,max))
  signs(b,frame)
  const tree=shore(b,frame,max)
  bridge(b,frame,max)
  harbour(b,frame)
  country(b,frame,max,{torii,pagoda,cable})
  southPort(b,frame,max,cable)
  summits(b.hills,max,tree,randomSequence(75242))
}

// A ribbon pair keeps long, narrow cables visible from the side and from
// the driver's lane. Cross sections are in metres in the local gantry frame.
export function cable(batch,a,b,w,color){
  for(const axis of [0,2]){
    const offset=p=>{
      const q=p.slice()
      q[axis]+=w
      return q
    }
    batch.quad(a,b,offset(b),offset(a),color)
  }
}

function bridge(b,frame,max){
  const {at,box}=frame(750,-1420,0,1)
  const iron=(u,y,d,w,h,l,color)=>box(u,y,d,w,h,l,color,b.metal)
  const mast=246,height=108
  for(const k of sides){
    const along=k*mast
    iron(0,1,along,43,13,19,0x828382)
    iron(0,18,along,38,5,8,red)
    for(const side of sides){
      iron(side*14,55,along,5,105,6,red)
      iron(side*14,106,along,5.8,5,6.6,white)
      box(side*14,109,along,.64,1.1,.64,0xff342a,b.accent)
      b.lamps.push({position:at(side*14,109.5,along)})
      if(max)for(const z of sides){
        box(side*12,66,along+z*3.06,.18,77,.14,0xff8350,b.accent)
        box(side*15.8,66,along+z*3.06,.18,77,.14,0xff8350,b.accent)
      }
    }
    for(const y of [46,75,102]){
      iron(0,y,along,25,3.8,4,0xc33329)
      iron(0,y+1.84,along,25,.22,4.4,white)
      if(y>46)for(const j of sides)
        cable(b.metal,at(11.8*j,y-1.5,along),at(-11.8*j,y-25.5,along),1.7,red)
    }
  }
  for(const side of sides){
    const pos=(s,y)=>at(side*12.1,y,s)
    for(const [a,c,n] of [[-438,-mast,14],[-mast,mast,36],[mast,438,14]]){
      let previous
      for(let i=0;i<=n;i++){
        const d=a+(c-a)*i/n,t=Math.abs(d)
        const y=t<=mast?34+(height-34)*(d/mast)**2:23+(height-23)*((438-t)/(438-mast))**2
        const top=pos(d,y)
        if(i)cable(b.metal,previous,top,.76,0xca3829)
        if(max&&i%2===0){
          iron(side*12.1,y+.17,d,.84,.46,.84,0x863429)
          box(side*12.1,y+.53,d,.29,.31,.36,0xffc08b,b.accent)
        }
        if(i&&i<n){
          cable(b.metal,pos(d,22),top,.14,steel)
          iron(side*11.2,22.4,d,2.3,.85,.9,red)
        }
        previous=top
      }
    }
    iron(side*10.7,22.45,0,1.42,2.84,876,red)
    iron(side*11.5,21.25,0,.31,.48,876,white)
    if(max)for(let i=-25;i<=25;i++){
      const d=i*17.4
      iron(side*10.62,28.4,d,.11,9,.11,steel)
      iron(side*9.33,32.9,d,2.8,.14,.13,silver)
      iron(side*8.11,32.75,d,1.6,.14,.52,white)
      b.lamps.push({position:at(side*8.11,32.65,d)})
    }
  }
}

function torii(b,frame,x,y,z,size,angle){
  const {box,at}=frame(x,z,Math.cos(angle),Math.sin(angle))
  const beam=(u,h,w,d,l,col)=>box(u*size,y+h*size,0,w*size,d*size,l*size,col,b.metal)
  for(const side of sides){
    beam(side*4,5,.91,10,.91,red)
    beam(side*4,.65,1.14,1.3,1.14,0x25262d)
    beam(side*4,9.44,1.42,.58,1.5,0x862f21)
    for(const s of sides){
      box(side*4*size,5.2*size+y,.49*s*size,.39*size,7.67*size,.06*size,0xdd482e,b.accent)
    }
    box(side*5.1*size,6.1*size+y,0,.58*size,.92*size,.6*size,0xff9c44,b.accent)
    beam(side*5.1,6.64,.73,.19,.73,0x29353a)
    beam(side*5.1,5.61,.61,.14,.61,0x29353a)
    b.lamps.push({position:at(side*5.1*size,y+6.1*size,0)})
  }
  beam(0,7,12,.64,.66,red)
  beam(0,8.45,1.64,2.7,.8,0x493126)
  beam(0,9.94,14.8,.84,1.14,red)
  beam(0,10.58,15.8,.54,1.72,0x29353a)
  for(const k of sides)beam(k*7.2,10.96,1.54,.27,1.72,0x29353a)
}

function pagoda(b,frame,x,y,z,scale){
  const {at,box}=frame(x,z,1,0)
  function wall(cx,h,cz,w,d,l,col){box(cx*scale,y+h*scale,cz*scale,w*scale,d*scale,l*scale,col,b.metal)}
  wall(0,.78,0,14,1.55,14,0x66645d)
  for(let i=0;i<5;i++){
    const w=5.15-.57*i,h=1.5+6*i
    wall(0,h+1.93,0,w*2,4,w*2,white)
    wall(0,h+3.56,0,w*2+2,.58,w*2+2,red)
    wall(0,h+3.93,0,w*2+2.65,.38,w*2+2.65,0xa02214)
    for(const k of sides){
      for(let j=-1.5;j<2;j++){
        const t=j*w*.5*scale
        const glow=j===-.5||j===.5?0xffbf69:0xc96c37
        box(k*(w+.05)*scale,y+(h+1.81)*scale,t,.13*scale,2.41*scale,(w*.5-.39)*scale,glow,b.accent)
        box(t,y+(h+1.81)*scale,k*(w+.05)*scale,(w*.5-.39)*scale,2.41*scale,.13*scale,glow,b.accent)
      }
    }
    for(const k of sides)for(let j=-2;j<=2;j++){
      wall(k*w,h+1.8,j*w/2,.41,3.6,.43,red)
      if(Math.abs(j)!==2)wall(j*w/2,h+1.8,k*w,.43,3.6,.41,red)
    }
    for(const k of sides)for(const t of [.66,1.71,2.87]){
      wall(k*(w+.14),h+t,0,.09,.14,w*2,0x542b1b)
      wall(0,h+t,k*(w+.14),w*2,.14,.09,0x542b1b)
    }
    // Each eave rises at the two ends. Continue the roof inward until it
    // disappears into the next storey, or under the bronze finial.
    for(const k of sides)for(const swap of [true,false]){
      const corner=(t,r,dy)=>at((swap?t:k)*r*scale,y+(h+dy)*scale,(swap?k:t)*r*scale)
      for(let j=-3;j<3;j++){
        const edge=n=>corner(n/3,w+2.54,4.12+.96*(n/3)**4)
        const top=n=>corner(n/3,i===4?.5:w-1,6.63)
        b.metal.quad(edge(j),edge(j+1),top(j+1),top(j),0x314446,undefined,k>0?.97:1.26)
      }
    }
  }
  wall(0,35,0,.38,9,.38,0xdba73e)
  for(let i=0;i<7;i++)wall(0,31+i*.85,0,2-.18*i,.27,2-.18*i,0xd3993a)
}

function shore(b,frame,max){
  // Keep the existing islands and maple trees independent of the
  // number of glints on the bay and faces on the high peaks.
  const glint=randomSequence(10071)
  const random=randomSequence(3115718695),forest=randomSequence(2453494026)
  const water=document.createElement('canvas')
  water.width=water.height=512
  const c=water.getContext('2d')
  c.fillStyle='#377996'
  c.fillRect(0,0,512,512)
  for(let i=0;i<8800;i++){
    c.fillStyle=glint()<.5?'#07245025':'#edfbff17'
    const x=glint()*512,z=glint()*512,w=2+glint()*22
    c.fillRect(x,z,w,1)
    if(x+w>512)c.fillRect(x-512,z,w,1)
  }
  b.bay=new Batch('Bay · water',texture(c))
  b.bay.quad([-2750,-4,-2650],[2780,-4,-2650],[2780,-4,2260],[-2750,-4,2260],
    0xffffff,[0,0,68,51])
  const {box}=frame(0,0,1,0)
  // Continue the city's outer pavement down to the seawall.
  box(-4,-3.12,34,1316,6,1409,0x59636d,b.foundation)
  function tree(x,y,z,h,type=2,tint=0xffefe5){
    const r=h*.43,u=type*.25
    for(const [a,d] of [[r,.22*r],[-.22*r,r]])
      b.trees.quad([x-a,y,z-d],[x+a,y,z+d],[x+a,y+h,z+d],[x-a,y+h,z-d],tint,[u+.005,.005,u+.245,.995])
  }
  function island(x,z,r,h){
    const n=16,points=[]
    for(let j=0;j<n;j++){
      const a=tau*j/n,xz=.9+.19*random(),shoulder=.57+random()*.25
      function v(radius,t){
        return [x+Math.cos(a)*radius*r*xz,-4+h*t,z+Math.sin(a)*radius*r*xz]
      }
      points.push([v(1,-.03),v(.82,.12),v(.6,.24+random()*.12),
        v(.73*(1-shoulder)+.033,shoulder),v(.089,.97+random()*.04),v(0,.97)])
      tree(...v(.74,.105),8+random()*6,2+(j%2))
    }
    const colors=[0x777571,0x5b7344,0x73864f,0x58773c,0x6b8b48]
    for(let j=0;j<n;j++){
      const a=points[j],d=points[(j+1)%n],light=.74+.48*Math.max(0,-Math.cos(tau*j/n-.7))
      for(let k=0;k<5;k++){
        b.hills.quad(a[k],d[k],d[k+1],a[k+1],colors[k],undefined,light)
        if(!max||k===0||k>=4)continue
        // Plant on the actual triangular faces of the island.
        const count=Math.ceil(r/26)
        for(let i=0;i<count;i++){
          const u=forest(),v=forest()
          const q=a[k].map((f,n)=>f+(d[k][n]-f)*u+(a[k+1][n]-f)*v+
            (d[k+1][n]+f-d[k][n]-a[k+1][n])*Math.min(u,v))
          tree(q[0],q[1]-1.8,q[2],6+forest()*8,i%2?2:1,
            [0xa5bc99,0xa1b085,0x789c83,0x888564][Math.floor(forest()*4)])
        }
      }
    }
  }
  for(const [x,z,r,h] of [[265,-1200,99,37],[444,-1150,67,19],[670,-1064,72,22],
    [1132,-818,117,45],[1150,-653,50,16],[1312,-254,53,21],[1466,-152,68,24],
    [745,71,55,22],[902,557,47,23],[732,-521,50,18],[-534,-1177,87,26]])island(x,z,r,h)
  for(const i of [0,1,2]){
    const {x,y,z,inner}=circles[i]
    if(i===0)pagoda(b,frame,x,y+.23,z,1.18)
    if(i===1)torii(b,frame,x,y+.23,z,1.61,1.2)
    if(i===2)pagoda(b,frame,x,y+.23,z,.84)
    for(let k=0;k<12;k++){
      const a=tau*k/12,r=inner-2
      tree(x+r*Math.cos(a),y+.25,z+r*Math.sin(a),4+random()*5,2,i===2?0xff8141:0xffd8ab)
    }
  }
  // Water shrine east of the S bends.
  torii(b,frame,855,-4,-755,2.85,-1.48)
  torii(b,frame,1050,-4,-451,2.9,-1.18)
  torii(b,frame,131,-4,-1017,2.08,-.81)
  // Terraced hillside under Maple Pass.
  for(const {line,width,name} of decks){
    if(name!=='Maple Pass'&&name!=='Shrine Coast')continue
    for(const k of sides)for(let i=1;i<line.length;i++){
      const a=line[i-1],d=line[i],w=width
      if(name==='Shrine Coast'&&((i>44&&i<235)||k<0))continue
      b.hills.quad(edge(a,0,-.14),edge(a,(w+9)*k,-.14),edge(d,(w+9)*k,-.14),edge(d,0,-.14),0x78874e)
      const bank=p=>[p.x+(w+32)*p.nx*k,-5,p.z+(w+32)*p.nz*k]
      b.hills.quad(edge(a,(w+9)*k,-.14),bank(a),bank(d),edge(d,(w+9)*k,-.14),0x5d713f)
      if(i%(max?2:3)===0)tree(...edge(a,(w+5+random()*2)*k,-.2),5+random()*9,i%4,random()<.5?0xff8352:0xffd386)
    }
  }
  return tree
}

function harbour(b,frame){
  const {box,at}=frame(1080,415,0,1)
  const part=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,b.metal)
  part(0,-2,0,311,6,105,0x606f79)
  const containers=[0xa02c21,0xe17428,0x277383,0x415687,0x7f9683]
  for(let i=0;i<21;i++)for(let j=0;j<3;j++){
    const h=(i*13+j*7)%4
    for(let k=0;k<h;k++)part(i*13-129,2.3+2.6*k,j*4-20,12.5,2.6,3.4,containers[(i+j+k)%5])
  }
  for(const u of [-85,48]){
    for(const k of sides){
      part(u+7*k,16,2,2,31,5,red)
      part(u+7*k,16,33,2,31,5,red)
      part(u+7*k,42,15,2,24,2,red)
      cable(b.metal,at(u+7*k,54,15),at(u+7*k,31,-21),.73,steel)
      cable(b.metal,at(u+7*k,54,15),at(u+7*k,31,89),.73,steel)
      part(u+7*k,31,35,1.55,2.3,114,red)
    }
    for(let j=0;j<10;j++)part(u,32,j*11-17,14,.65,1.2,white)
    part(u,50,15,15,1.6,1.6,white)
    part(u,29,-15,6,3,8,white)
  }
}
