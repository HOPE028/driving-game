import {Batch,randomSequence,texture} from './scenery.js'
import {circles,decks} from './city-routes.js'

const iron=0x373f4c,gray=0x98a4a9,cream=0xf9eedb,red=0xd8452a,navy=0x193647
const sides=[-1,1]
const edge=(q,w,h=0)=>[q.x+q.nx*w,q.y+h,q.z+q.nz*w]
const section=name=>decks.find(d=>d.name===name)

// Through arch over the ferry channel. Cross bracing from one rib to
// the other only starts above the height of a full-size vehicle.
function arch(b,frame,max,cable){
  const {at,box}=frame(-485,1075,0,1)
  const part=(u,y,d,w,h,l,tint)=>box(u,y,d,w,h,l,tint,b.metal)
  const pieces=max?48:32
  const peak=t=>13+58*(1-t*t)
  for(const k of sides){
    part(0,.7,k*170,38,9,17,0x788384)
    part(0,10,k*170,29,12,11,0x9c9b91)
    part(12.8*k,16,0,3,4.4,350,red)
    for(let i=0;i<pieces;i++){
      const u=i*2/pieces-1,v=(i+1)*2/pieces-1
      const point=(t,x,h)=>at(k*(12.8+x),peak(t)+h,t*170)
      for(const sign of sides){
        b.metal.quad(point(u,sign,0),point(v,sign,0),point(v,sign,2.3),point(u,sign,2.3),red,undefined,sign<0?.85:1.12)
        const h=sign>0?2.3:0
        b.metal.quad(point(u,-1,h),point(v,-1,h),point(v,1,h),point(u,1,h),sign>0?0xef663f:0x822115)
      }
      const span=peak(u)-18
      if(span>0&&i%2===0)part(12.8*k,18+span/2,u*170,.39,span,.39,red)
      if(span>9&&peak(v)>27&&i%2===0){
        part(0,peak(u)+.82,u*170,24.7,.55,.68,red)
        const end=u+4/pieces
        if(peak(end)>27)cable(b.metal,point(u,0,1.1),point(end,-25.6,1.1),.4,0x9d3925)
      }
      if(i%4===0)part(9.81*k,19.17,u*170,.22,.19,.62,0xffcd75)
    }
  }
  // The supply docks and their tall loading sheds sit below the deck.
  for(let i=0;i<5;i++){
    const d=73*i-200,x=i%2?155:197
    part(x,-3,d,96,6,57,0x6b7982)
    part(x,6,d,44,12,36,i%2?0xa8a79e:0x748991)
    part(x,12.46,d,46,.98,38,iron)
    part(x-22,4,d,.3,7,30,navy)
    for(let j=-2;j<=2;j++)part(x-30,2,d+j*6,10,4,5,j%2?red:gray)
  }
}

const tenants=[
  ['朝市食堂','FISHERMEN’S KITCHEN','#873426'],['港の鮮魚','MINATO FISH CO.','#154764'],
  ['星野水産','HOSHINO SEAFOOD','#196a66'],['市場通り','ICHIBA STREET','#343853'],
  ['海辺珈琲','SEASIDE COFFEE','#72432c'],['港倉庫','PORT STORAGE','#2b6279']
]
function awnings(){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=128*tenants.length
  const c=canvas.getContext('2d')
  for(const [i,[ja,en,tint]] of tenants.entries()){
    const y=i*128
    c.fillStyle=tint;c.fillRect(0,y,512,128)
    c.fillStyle='#fff0cb'
    c.fillRect(12,y+8,488,3);c.fillRect(12,y+117,488,3)
    c.textAlign='center';c.font='900 64px "Hiragino Mincho ProN",serif'
    c.fillText(ja,256,y+76,436)
    c.font='bold 26px sans-serif';c.fillText(en,256,y+108,420)
    for(const x of [30,482]){
      c.beginPath();c.arc(x,y+64,9,0,2*Math.PI);c.fill()
    }
  }
  return new Batch('Hikari · market signs',texture(c))
}
const label=i=>[.004,1-(i+.985)/tenants.length,.996,1-(i+.015)/tenants.length]

function fishHall(b,p,y,id,max){
  const {box,at,wall}=p
  const part=(x,h,z,w,d,l,c)=>box(x,y+h,z,w,d,l,c,b.metal)
  // Recessed glazed frontage and a deep corrugated canopy.
  part(0,2.07,6,10.7,4.2,9.6,[0xddcdaa,0x99b2b6,0xb4c1af][id%3])
  part(0,2.3,1.08,9.9,3.27,.36,navy)
  for(let j=-2;j<=2;j++){
    part(j*1.86,2.05,.89,.1,3.3,.18,cream)
    if(max){
      part(j*1.86+.67,2.89,.78,.84,.16,.19,0xffc975)
      part(j*1.86,1.05,-.18,1.63,.94,1.14,j%2?0x337ea5:0xaf9a6e)
      part(j*1.86,1.56,-.18,1.55,.13,1.11,0xe8e8da)
    }
  }
  const tint=[red,0x204f71,0x2a726b,0x4f5e74,0x84502c,0x254c60][id]
  for(let i=0;i<12;i++){
    const x=-5.52+i*.92
    b.metal.quad(at(x,y+4.4,1.42),at(x+.92,y+4.4,1.42),at(x+.92,y+3.42,-1.71),at(x,y+3.42,-1.71),i%2?tint:cream)
    part(x+.46,3.24,-1.67,.918,.4,.08,i%2?tint:cream)
  }
  for(const k of sides){
    const left=at(k*5.74,y+6.5,6),right=at(-k*5.74,y+6.5,6)
    const corner=x=>at(x,y+4.18,6+k*5.71)
    b.metal.quad(left,right,corner(-5.74*k),corner(5.74*k),0x465769,undefined,k>0?.63:1.15)
    part(k*5.1,1.76,-1.3,.16,3.62,.16,iron)
  }
  part(0,5.13,.28,6.82,1.85,.3,iron)
  wall(b.pier,0,y+5.13,.10,6.72,1.75,label(id))
}

function fishingBoat(b,p,scale,tint,cable){
  const point=(x,h,d)=>p.at(x*scale,-4+h*scale,d*scale)
  const part=(x,h,d,w,y,l,col)=>p.box(x*scale,-4+h*scale,d*scale,w*scale,y*scale,l*scale,col,b.metal)
  const beam=t=>2.36*Math.sqrt(1-t*t)*(.89-.17*t)
  for(let i=0;i<16;i++){
    const a=i/8-1,c=a+.125
    const hull=(u,k,h)=>point(k*beam(u)*(.82+h*.1),h+Math.max(0,u)**2*.74,u*8)
    for(const k of sides){
      b.metal.quad(hull(a,k,-.31),hull(c,k,-.31),hull(c,k,1.46),hull(a,k,1.46),tint)
      b.metal.quad(hull(a,k,1.46),hull(c,k,1.46),hull(c,k,1.71),hull(a,k,1.71),cream)
    }
    b.metal.quad(hull(a,-1,1.7),hull(c,-1,1.7),hull(c,1,1.7),hull(a,1,1.7),0x929787)
  }
  part(0,2.57,-1.67,3.12,1.9,4.8,cream)
  part(0,3.68,-1.67,3.19,.9,4.6,navy)
  part(0,4.24,-1.67,3.56,.29,5.1,cream)
  part(0,6.38,-1.18,.15,4.43,.15,iron)
  part(0,7.26,-1.18,3.12,.13,.13,cream)
  cable(b.metal,point(0,8.52,-1.18),point(0,2.5,6),.06,steelRope)
  cable(b.metal,point(0,8.52,-1.18),point(0,1.74,-7),.06,steelRope)
}
const steelRope=0x66747a

function market(b,frame,max,cable){
  b.pier=awnings()
  b.pier.mat.userData.nightEmission='outgoingLight+=diffuseColor.rgb*.78;'
  const random=randomSequence(1721),{line}=section('Fish Market')
  for(let i=1;i<line.length;i++){
    const a=line[i-1],q=line[i]
    for(const k of sides){
      const wide=k===-1?32:12.2
      b.metal.quad(edge(a,6*k,-.14),edge(q,6*k,-.14),edge(q,wide*k,-.14),edge(a,wide*k,-.14),0xbcb7a4)
      const foot=q=>[q.x+q.nx*wide*k,-5,q.z+q.nz*wide*k]
      b.metal.quad(edge(a,wide*k,-.14),edge(q,wide*k,-.14),foot(q),foot(a),0x6c7270)
    }
    // The market faces the water. Keep a strip of open quayside between
    // its runs of shops, so each bend opens out to a different view.
    if(i%4===0&&q.s>52&&q.s<995&&i%28<24){
      const [x,,z]=edge(q,-13)
      fishHall(b,frame(x,z,q.nz,-q.nx),q.y-.2,(i/4|0)%6,max)
    }
    const p=frame(q.x,q.z,q.nx,q.nz)
    if(i%8===3){
      p.box(9,q.y+2.96,0,.16,6.46,.16,iron,b.metal)
      p.box(9,q.y+5.8,0,.81,1.06,.81,i%3===0?red:0xffbb50,b.metal)
      b.lamps.push({position:p.at(9,q.y+5.8,0)})
      for(const h of [5.24,6.37])p.box(9,q.y+h,0,.71,.11,.71,iron,b.metal)
      p.box(11.83,q.y+.26,0,.65,1,.65,iron,b.metal)
    }
    if(i%14===4&&q.s<986){
      const [x,,z]=edge(q,22+random()*10)
      fishingBoat(b,frame(x,z,q.nx,q.nz),.76+random()*.5,i%3?0x17608a:red,cable)
    }
  }
  const h=circles.find(c=>c.name==='Lantern Circle')
  for(const k of sides){
    b.lamps.push({position:[h.x+3*k,h.y+24.4,h.z]},{position:[h.x,h.y+24.4,h.z+3*k]})
  }
  const {box}=frame(h.x,h.z,1,0)
  box(0,h.y+1.2,0,14,2.2,14,gray,b.metal)
  for(let i=0;i<6;i++)box(0,h.y+4.1+i*3.45,0,9-i*.53,3.48,9-i*.53,i%2?red:cream,b.metal)
  for(const [y,w,c] of [[23.3,9,iron],[24.4,6,0xffdf8b],[25.7,8,red],[26.4,5,red],[27,2,iron]]){
    box(0,h.y+y,0,w,c===0xffdf8b?2:.72,w,c,b.metal)
  }
  for(const k of sides)for(const j of sides)box(k*2.96,h.y+24.4,3*j,.23,2.1,.23,iron,b.metal)
}

function expressway(b,frame,max){
  for(const name of ['Nishi Expressway','Hoshino Bridge','Bay Expressway']){
    const {line}=section(name)
    for(let i=0;i<line.length;i+=max?6:9){
      const q=line[i]
      if(name==='Hoshino Bridge'&&Math.abs(q.x+485)<190)continue
      const p=frame(q.x,q.z,q.nx,q.nz)
      const k=(i/(max?6:9))%2?-1:1
      p.box(10.1*k,q.y+5.56,0,.16,11.2,.16,gray,b.metal)
      p.box(8.59*k,q.y+11.14,0,3.15,.16,.18,iron,b.metal)
      p.box(7.08*k,q.y+11.04,0,.76,.23,1.53,cream,b.metal)
      p.box(7.08*k,q.y+10.88,0,.71,.11,1.44,0xffe49b,b.metal)
      b.lamps.push({position:p.at(7.08*k,q.y+10.81,0)})
    }
  }
  // Alternating sections of sound barrier on the elevated western bypass.
  const {line}=section('Nishi Expressway')
  for(let i=1;i<line.length;i++){
    if(i%104>47)continue
    const a=line[i-1],q=line[i],k=i<140?-1:1
    for(let j=0;j<5;j++){
      const panel=(p,t)=>edge(p,10.08*k,.9+.52*t)
      b.metal.quad(panel(a,j),panel(q,j),panel(q,j+1),panel(a,j+1),j%2?0x8d9fa9:0x9baeb8)
    }
    frame(q.x,q.z,q.nx,q.nz).box(10*k,q.y+2.2,0,.26,2.8,.18,iron,b.metal)
  }
}

export function southPort(b,frame,max,cable){
  arch(b,frame,max,cable)
  market(b,frame,max,cable)
  expressway(b,frame,max)
}
