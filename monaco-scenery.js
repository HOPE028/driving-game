import {Batch,texture} from './scenery.js'
import {createCity} from './monaco-city.js'
import {sceneryScale} from './pacing.js'
import {createCrowd} from './monaco-crowd.js'
import {createTunnelEcho} from './monaco-audio.js'
import {harbour} from './monaco-harbour.js'
import {inTunnel} from './monaco.js'

const both=[-1,1], ivory=0xfff7e5,red=0xd51333,navy=0x192d41,steel=0x71808f
const edge=(p,side)=>side<0?p.left:p.right
const timingSites=[[78,-1],[503,1],[1962,1],[2265,1],[3302,-1]]

// Red and white bunting over the boulevard and the climb. The cords
// stay taut at the posts while the individual cloth tips move in gusts.
function decorations(b,{point,block}){
  const clock={value:0}
  const fabric=b.fabric=new Batch('Monaco · street pennants')
  fabric.mat.userData.vertexMotion=true
  fabric.mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float breeze=clock*4.+dot(position.xz,vec2(.62,.85));
      transformed.xz+=uv.y*vec2(.13,.21)*(.94+sin(breeze)+.5*sin(breeze*1.77));
      transformed.y+=uv.y*.13*(1.+sin(breeze*1.55));
    `)
  }
  for(const s of [3168,3191,3214,3237,313,340,367,394,803,822,982,1006,1030]){
    const p=b.track.sample(s),width=2.6+p.left+p.right
    const at=(t,drop=0)=>point(p,t*width-p.left-1.3,10.4-7*t*(1-t)-drop)
    for(const t of [0,1])block(b,p,t*width-p.left-1.3,5.21,0,.094,10.42,.094,steel)
    const n=Math.ceil(width/.87)
    for(let i=0;i<n;i++){
      const a=i/n,c=(i+1)/n,tip=at((i+.5)/n,.93)
      fabric.quad(at(a),at(c),at(c,.029),at(a,.029),navy,[0,0,1,0])
      fabric.quad(at(a+.08/n),at(c-.08/n),tip,tip,i%2?ivory:red)
    }
  }

  // All timing screens share a small texture. Update it only as a car
  // approaches a screen, never during the offscreen reflection passes.
  const canvas=document.createElement('canvas')
  canvas.width=384;canvas.height=192
  const ctx=canvas.getContext('2d')
  const boards=b.timing=new Batch('Monaco · speed boards',texture(ctx,1))
  for(const [s,side] of timingSites){
    const p=b.track.sample(s),x=side*(edge(p,side)+2.22)
    block(b,p,x,2.2,0,.24,4.4,.24,navy)
    block(b,p,x,5.08,0,4.15,2.19,.28,navy)
    const at=(dx,dy)=>point(p,x+dx,5.08+dy,.15)
    boards.quad(at(-2,-1),at(2,-1),at(2,1),at(-2,1))
  }
  let next=0,last
  return (seconds,graphics,station,speed)=>{
    const max=graphics==='max'
    fabric.mat.visible=max
    clock.value=seconds
    const kmh=Math.round(Math.abs(speed)*3.6)
    if(seconds<next||kmh===last)return
    next=seconds+.1
    if(last!==undefined&&!timingSites.some(([s])=>{
      const d=Math.abs(s-station)
      return Math.min(d,b.track.length-d)<175
    }))return
    last=kmh
    ctx.fillStyle='#101824';ctx.fillRect(0,0,384,192)
    ctx.fillStyle='#d41331';ctx.fillRect(0,0,384,48)
    ctx.fillStyle='#fff';ctx.font='italic 900 32px Arial'
    ctx.fillText('MONACO',16,36)
    ctx.fillRect(330,13,35,12)
    ctx.fillStyle='#ffcb49';ctx.font='bold 138px monospace'
    ctx.fillText(String(kmh).padStart(3,'0'),14,167)
    ctx.fillStyle='#fff';ctx.font='900 35px Arial';ctx.fillText('KM/H',271,163)
    boards.mat.map.needsUpdate=true
  }
}

function streets(b,{point,block,panel,boards,crowd,randomSequence}){
  const {centerline:line,sample}=b.track, random=randomSequence(732)
  if(b.map)b.rampart=new Batch('Monaco · hillside retaining walls')
  const tunnel=b.map?(b.gallery=new Batch('Louis II · concrete and strip lighting')):b.props
  // Streets rise on retaining walls above the lower harbour road. Narrow
  // the pavements on the paired switchbacks so they don't cross the rail.
  for(const [i,p] of line.entries()){
    const q=line[(i+1)%line.length],s=p.s,t=inTunnel(s)
    for(const side of both){
      const a=side*edge(p,side),c=side*edge(q,side)
      const apron=side*(t?1.35:s>1100&&s<1500||s>2080&&s<2190?3:5)
      const wall=(x,y,z,h,color,lit=1)=>b.props.quad(point(p,a+x,y),point(q,c+x,y),
        point(q,c+z,h),point(p,a+z,h),color,undefined,lit)
      wall(0,-.032,0,.07,0x554e46)
      wall(0,.07,apron,.07,t?0x514c46:0xcec3ae,i%3===0?.89:.96)
      if(b.map&&p.baseY>1&&!t){
        const h=a+apron,H=c+apron,y=-Math.max(6,p.baseY+4),Y=-Math.max(6,q.baseY+4)
        b.rampart.quad(point(p,h,.07),point(q,H,.07),point(q,H,Y),point(p,h,y),0xf5ddbc,[s,0,q.s,1])
      }else wall(apron,.07,apron,-Math.max(6,p.baseY+4),0xb4a993,i%5===1?.77:.82)
      if(!t&&i%4===0){
        b.props.quad(point(p,a,.078),point(p,a+apron,.078),
          point(p,a+apron,.078,-.023),point(p,a,.078,-.023),0x897763)
      }
      // Red/white reflector tabs around the barriers, amber street lamps.
      if(!t&&i%11===0)block(b,p,a+side*.1,.67,0,.21,.32,.12,i%2?ivory:0xf56023)
      if(!t&&i%17===(side<0?5:14)&&!timingSites.some(([d,k])=>side===k&&s>d-10&&s<d+3)){
        const x=a+side*1.14
        block(b,p,x,3.63,0,.115,7.25,.115,steel)
        block(b,p,x,.52,0,.25,1,.25,0x384952)
        block(b,p,x-side,7.2,0,2.15,.11,.11,steel)
        block(b,p,x-side*2.18,7.21,0,1,.22,.53,navy)
        block(b,p,x-side*2.18,7.08,0,.91,.065,.48,0xffeab1)
        b.lamps.push({position:point(p,x-side*2.18,7.03)})
      }
    }
    if(t){
      // Warm pools of light under the hotel. The colonnade on the
      // seaward side opens briefly to daylight in the second half.
      const arch=(x,y,X,Y,color)=>tunnel.quad(point(p,x,y),point(q,x,y),
        point(q,X,Y),point(p,X,Y),color,[s,y,q.s,Y])
      const open=s>1610&&s<1758
      arch(-5.45,6.12,5.45,6.12,i%4===1?0x3e3632:0x493e39)
      arch(-7,6.33,7,6.33,0xc4b69e)
      for(const side of both){
        const x=side*6.63
        if(side===1||!open){
          arch(x,1,x,4.92,i%5?0xa19787:0x87786c)
          arch(side*6.61,1.42,side*6.61,1.58,0xe98337)
          arch(side*6.61,1.64,side*6.61,1.86,0x592a1f)
        }else if(i%3===0){
          block(b,p,x,2.6,0,.58,5.27,1.23,0x938773)
        }
        arch(x,4.9,side*5.45,6.12,0x675444)
        arch(side*2.33,6.09,side*2.79,6.09,0x1e2227)
        arch(side*4.04,6.06,side*4.37,6.06,0x2e2623)
        if(i%6===1&&(side>0||!open)){
          block(b,p,side*6.56,3.17,0,.19,3.38,.26,0x695646)
          block(b,p,side*4.17,5.98,0,.58,.14,.36,steel)
        }
        if(i%3!==1){
          arch(side*2.39,6.056,side*2.73,6.056,0xffedbc)
          arch(side*5.41,5.94,side*5.55,5.94,0xffac42)
        }
        if(i%8===1)block(b,p,side*6.36,.85,0,.075,.12,.56,0x82edff)
      }
    }
  }

  // Alternating shadow and sun between apartment blocks. A ribbon for
  // each span follows the crossfall, including the high point at Casino.
  if(!b.map)for(const [s0,s1,side,reach] of [[-49,-18,-1,1.8],[42,78,-1,1.21],
    [254,310,-1,1.39],[332,383,-1,1.54],[406,436,-1,1],[468,522,-1,1.83],
    [669,717,-1,.9],[837,855,-1,1.35],[956,985,-1,1.73],[1012,1063,-1,1.4],
    [1101,1149,-1,1.6],[1205,1232,1,1.31],[1329,1356,-1,1.45],
    [1479,1504,1,1.82],[1812,1846,1,1.32],[1910,1961,1,.95],
    [2210,2250,1,1.2],[2317,2345,1,1.6],[2650,2682,1,1.24],[3156,3197,-1,1.64]]){
    const section=(s,x)=>{const p=sample(s);return point(p,side*(edge(p,side)-x*p.halfWidth),.009)}
    for(let s=s0;s<s1;s+=2){
      const t=Math.min(s1,s+2)
      const span=d=>reach*Math.min(1,(d-s0)/7,(s1-d)/7)
      b.shadows.quad(section(s,0),section(t,0),section(t,span(t)),section(s,span(s)),0x102449)
    }
  }

  // Offset a few smaller boards along the tightest walls. The leading and
  // trailing edges follow the rails even when they are on a steep grade.
  const sponsors=['tsukuba','velocity','kaze','tire','circuit']
  for(const side of both){
    for(let s=-76;s<171;s+=28)
      boards(b,s,s+23,side,[sponsors[Math.floor(random()*5)]],.16,.72,5.8)
  }
  for(const [i,[s,side]] of b.track.corners.entries()){
    if(inTunnel(s))continue
    boards(b,s-15,s+14,side,[sponsors[(i+1)%5]],.12,.74,4.45)
    for(let j=-10;j<=10;j+=5)
      boards(b,s+j,s+j+1,side,['turn'+(side===1?1:0)],.96,1.17,2.52)
    for(const k of [-18,-17,-16,11,12]){
      const p=sample(s+k)
      crowd.marshal(p,side,edge(p,side)+.84)
    }
  }
  for(let s=255;s<3240;s+=78){
    if(inTunnel(s)||b.track.corners.some(([a])=>Math.abs(s-a)<37))continue
    const side=random()<.5?-1:1
    boards(b,s-16,s+16,side,[sponsors[Math.floor(random()*5)]],.11,.75,5.5)
  }

  for(const [s,name] of [[164,'STE DÉVOTE'],[442,'BEAU RIVAGE'],[851,'CASINO'],
    [1046,'MIRABEAU'],[1212,'GRAND HÔTEL'],[1396,'PORTIER'],[1510,'TUNNEL LOUIS II'],
    [2033,'NOUVELLE CHICANE'],[2323,'TABAC'],[2510,'PISCINE'],[2880,'LA RASCASSE'],
    [2991,'ANTONY NOGHÈS']]){
    const p=sample(s),portal=inTunnel(s),w=portal?16:2*Math.max(p.left,p.right)+1.86
    const y=portal?7.3:6.33
    for(const side of both){
      block(b,p,side*(w/2-.32),y*.5,0,.52,y+.21,portal?2.5:.63,steel)
      block(b,p,side*(w/2-.33),1.17,0,.72,2.44,.8,red)
    }
    block(b,p,0,y,0,w,2.27,portal?2.4:.74,navy)
    for(const sign of both)
      panel(b,name,p,0,y,sign*(portal?1.22:.38),w-.19,2.16,sign===1?0:Math.PI)
    for(const h of [-1,1])block(b,p,0,y+h*1.18,0,w+.2,.12,.83,ivory)
    if(!portal){
      for(const side of both)crowd.flag(p,side*(w/2-.45),y+1.23,0)
      const shade=(ds,x)=>point(sample(s+ds),x,.007)
      b.shadows.quad(shade(2,-w*.39),shade(4,-w*.39),shade(5,w*.42),shade(3,w*.42),0x132136)
    }
  }
}

function buildings(b,{city,point,panel,block,frame,randomSequence,crowd}){
  const {sample,centerline}=b.track,random=randomSequence(866)
  // A dense second skyline climbs above the promenade, with a clear sector
  // southeast over the Mediterranean. Near buildings use modelled balconies.
  for(let z=-925;z<550;z+=47)for(let x=-490;x<879;x+=43){
    if(x>0&&z>-326&&z<390||x>360&&z>350)continue
    const rise=Math.max(-x-68,-z-381,z-410)
    if(rise<0&&x<0&&z>-290)continue
    if(x>390&&z>-700&&z<-288)continue
    if(random()<.17)continue
    const y=.265*Math.max(0,rise)+random()*12
    const p=frame(x+random()*12,z+random()*8,random()*.49)
    p.baseY=y
    city.building(p,1,0,29+random()*14,25+random()*12,3+Math.floor(random()*15),'distant')
  }
  // Solid slopes and low city blocks under the two hillside districts.
  for(const [x,z,w,d,h] of [[-311,0,600,1450,0],[210,-484,626,395,-1],
    [560,-535,381,302,-1],[357,-760,1188,335,-1],[55,400,350,196,-1],
    [32,14,61,387,-.36],[202,-216,290,45,-.62],[638,-502,184,200,6],
    [497,-361,145,144,18],[553,-460,94,104,23]]){
    block(b,frame(x,z),0,h-5,0,w,10,d,0xb2ad9c)
  }
  for(let i=0;i<9;i++){
    block(b,frame(-100-53*i,-200),0,i*16-10,0,60,27,1400,0x72875c)
    block(b,frame(360,-704-42*i),0,13*i,0,1000,35,59,0x798661)
  }
  for(let x=10;x<418;x+=33)for(let z=-332;z>-685;z-=37){
    const p=frame(x,z,.1+random()*.3)
    p.baseY=Math.min(85,(-z-320)*.22+x*.07)
    city.building(p,1,0,30,26,3+Math.floor(random()*10),'distant')
  }

  // Streets with a clear frontage. Check every footprint against the
  // neighbouring street as well as the one it faces at the switchbacks.
  const clear=(p,side,offset,length,depth)=>!centerline.some(q=>{
    const dx=q.x-p.x,dz=q.z-p.z
    if(Math.abs(dz*p.nx-dx*p.nz)>length/2+q.halfWidth+2)return false
    const d=side*(dx*p.nx+dz*p.nz)
    return d>offset-q.halfWidth-2&&d<offset+depth+q.halfWidth+2
  })
  for(const [start,end,side,offset,depth,stories] of [
    [-262,201,-1,13,21,10],[223,675,-1,11,19,8],[679,844,-1,14,23,6],
    [820,918,-1,19,21,5],[933,1103,-1,11,21,8],[956,1096,1,12,16,6],
    [1108,1201,-1,14,12,7],[1170,1248,1,12,17,7],[1296,1356,1,10,9,6],
    [1363,1438,-1,12,18,11],[1456,1502,1,10,11,6],[1800,2070,1,12,22,7],
    [2190,2375,1,10,10,6],[2885,3036,-1,16,17,6]
  ]){
    for(let s=start;s<end;){
      const length=22+random()*17
      const p=sample(s+length*.5)
      if(clear(p,side,offset,length,depth)){
        const style=random()<.28?'hotel':random()<.42?'shop':'apartment'
        city.building(p,side,offset,length,depth,stories+Math.floor(random()*5)-2,style)
      }
      s+=length+1.8
    }
  }
  // The casino faces across the bend from the high side of the square.
  const square={...frame(580,-464,-.65),baseY:41.5}
  city.casino(square,1,-10)
  block(b,square,0,-2,0,44,3.9,68,0xe1cfba)
  for(const sign of both){
    block(b,square,-15,.22,sign*21,5,.65,17,ivory)
    block(b,square,-15,.65,sign*21,4.9,.46,16.8,0x498043)
  }
  crowd.row(square,1,-20,0,24)
  // The hotel is built OVER the tunnel. Its lowest walls start at roof
  // level so the ceiling, car and replay cameras have the same clearance.
  for(const s of [1554,1610,1666,1722,1774]){
    const p=sample(s)
    block(b,p,3,7.87,0,24,1.64,58,ivory)
    const terrace={...p,baseY:p.baseY+8.69}
    for(let k=0;k<6;k++){
      block(b,terrace,3,1.52+3*k,0,19,3.04,56,0x588194)
      block(b,terrace,3,3+3*k,0,b.map?22.1:21,.36,56,ivory)
      for(const side of both){
        panel(b,'glass',terrace,3+side*9.54,1.41+3*k,0,55.9,2.85,-side*Math.PI/2)
        for(let j=-26;j<28;j+=4)block(b,terrace,3+side*9.66,1.52+3*k,j,.23,3,.21,ivory)
        if(b.map)b.map.balcony(b,terrace,side,k,{point,block})
        else{
          block(b,terrace,3+side*10.34,.6+k*3,0,.09,1.3,56,0xbdd6da)
          block(b,terrace,3+side*10.42,1.24+k*3,0,.11,.095,56,navy)
        }
      }
    }
    for(const z of [-17,0,17])crowd.flag(terrace,13.4,18.2,z)
    if(s<1670){
      if(b.map)block(b,terrace,14.44,13,0,.24,3.99,17.32,navy)
      panel(b,'circuit',terrace,b.map?14.58:13.61,13,0,17,3.66,-Math.PI/2)
    }
    crowd.row(terrace,1,13.02,6.18,47)
    crowd.row(terrace,-1,7.1,.02,45)
  }
}

function promenade(b,{point,block,panel,frame,bridge,randomSequence,crowd,gardens}){
  const {sample}=b.track,random=randomSequence(782)
  bridge(b)
  // Pit garages, glazed timing gallery and rooftop hospitality.
  const grid=sample(0)
  block(b,grid,20,-.38,0,24,.66,162,0x7a7e80)
  // Leave the front four metres open for the full city's two-storey pits.
  block(b,grid,b.map?24:22,3.05,0,b.map?8:12,6.2,151,ivory)
  for(let i=-9;i<=9;i++){
    const z=i*7.9
    if(!b.map)block(b,grid,15.9,1.72,z,.36,3.55,7.4,navy)
    block(b,grid,15.23,3.56,z,1.91,.38,7.9,i%3===1?navy:red)
    if(!b.map){
      panel(b,i%2?'velocity':'garage',grid,15.66,2.72,z,6.5,1.11,Math.PI/2)
      panel(b,'glass',grid,15.96,4.94,z,7.89,2.29,Math.PI/2)
    }
    block(b,grid,14.21,6.51,z,.22,.74,7.9,i%3===1?red:navy)
    if(i%3===1)crowd.flag(grid,16.5,6.28,z)
    if(i%2)block(b,grid,20,9.07,z,7,.25,9,ivory)
    for(const dx of [-1,1])block(b,grid,18,7.63,z+dx*3.7,.12,2.73,.12,steel)
  }
  block(b,grid,21,6.16,0,14,.32,151,ivory)
  crowd.row(grid,1,14.95,6.33,150)
  crowd.row(grid,1,15.83,6.33,150)
  for(const [s,side,offset,length,rows,roof] of [
    [-127,1,12.4,70,10,true],[116,1,11.8,50,10,false],[180,1,9.4,42,9,true],
    [921,-1,10.2,38,7,false],[1271,1,11.2,31,8,false],[2054,1,10,64,9,true],
    [2188,-1,12.5,31,8,false],[2456,1,10.5,53,11,false],[2506,1,10.4,42,12,false],
    [2638,1,10,82,14,true],[2791,1,11.3,52,11,false],[2856,1,11,65,10,false],
    [2962,-1,11,43,9,true]
  ]){
    const p=sample(s)
    crowd.stand(p,side,offset,length,rows,roof)
    // Elevate stands over the waterside service roads on concrete aprons.
    block(b,p,side*(offset+rows*.47),-1.8,0,rows+1,3.5,length+.25,0xb4aea2)
  }
  // The swimming pool, lane floats, red and white parasols and dive tower.
  const pool=frame(122,36,-.09)
  block(b,pool,0,-.88,0,48,1.81,86,ivory)
  block(b,pool,0,.04,0,32,.09,52,0x10c4dc)
  for(let i=-3;i<=3;i++)block(b,pool,i*4,.1,0,.16,.11,52,i%2?ivory:0xffd039)
  for(let i=0;i<3;i++){
    block(b,pool,0,1.6*(1+i),30,2,3.32,2.2,ivory)
    block(b,pool,0,3.2+1.6*i,27,3,.24,8,ivory)
  }
  for(let j=-3;j<=3;j++){
    const z=j*9
    block(b,pool,-19,1.6,z,.1,3.2,.1,steel)
    for(let i=0;i<10;i++){
      const rim=k=>point(pool,-19+Math.cos(.2*Math.PI*k)*2,2.47,z+Math.sin(.2*Math.PI*k)*2)
      const top=point(pool,-19,3.29,z)
      b.props.quad(top,rim(i),rim(i+1),top,i%2?ivory:red)
    }
  }
  crowd.row(pool,-1,22,.06,71)

  function tree(p,x,z,h,k,planter=false){
    if(gardens)return gardens.tree(p,x,z,h,k,planter)
    const r=h*.47, u=k*.25,light=.78+random()*.31
    for(const [dx,dz] of [[r,0],[0,r]]){
      b.trees.quad(point(p,x-dx,-.06,z-dz),point(p,x+dx,-.06,z+dz),
        point(p,x+dx,h,z+dz),point(p,x-dx,h,z-dz),0xffffff,[u+.003,0,u+.247,.996],light)
    }
    if(k<2)b.shade.quad(point(p,x-r,.01,z-r*.4),point(p,x+r,.01,z-r*.4),
      point(p,x+r*2.4,.01,z+r),point(p,x+r*.4,.01,z+r))
  }
  for(let s=0;s<3337;s+=13+random()*10){
    if(inTunnel(s))continue
    const side=s>2160&&s<2890?1:-1
    if(timingSites.some(([d,k])=>side===k&&s>d-16&&s<d+5))continue
    if(s>2120&&s<2190||s>2430&&s<2890||s>1230&&s<1370)continue
    const p=sample(s),x=side*(edge(p,side)+2.38)
    block(b,p,x,.28,0,1.85,.5,2.48,0xd8bc9d)
    tree(p,x,0,7+random()*6,random()<.33?2:random()<.5?0:1,true)
  }
  for(const [s,side] of [[349,1],[485,1],[576,1],[632,1],[727,1],[780,1],
    [855,1],[874,1],[921,1],[937,1],[1071,1],[1129,1],[1395,1],[1826,1]]){
    const p=sample(s)
    tree(p,side*(edge(p,side)+2.83),0,12+random()*3,1)
  }
  // A terraced, flower-filled island occupies the inside of the hairpin.
  const turn=sample(1274),[x,y,z]=point(turn,-14,0)
  const garden={...frame(x,z),baseY:y}
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20
    const at=(r,h,k)=>[x+r*Math.cos(a+k*Math.PI/20),y+h,z+r*Math.sin(a+k*Math.PI/20)]
    b.props.quad(at(5.7,-3,0),at(5.7,-3,1),at(5.7,2.15,1),at(5.7,2.15,0),i%3?0xd4b58f:0xe2cba8)
    b.props.quad(at(5.7,2.15,0),at(5.7,2.15,1),at(0,2.15,1),at(0,2.15,0),0x4b8538)
    if(!gardens)for(const r of [3.5,4.2,5])block(b,garden,r*Math.cos(a),2.22+random()*.16,r*Math.sin(a),.63,.39,.64,
      random()<.3?ivory:r===4.2?0x46813b:0xf93762)
  }
  tree({...garden,baseY:y+2},0,0,12,0)
}

export function monacoScenery(scene,b,helpers,map){
  b.textures=map?.textures()
  b.berths=map?.moorings()
  const crowd=createCrowd(scene,b,helpers,!!map)
  const gardens=map?.createGardens(scene,b,helpers)
  const api={...helpers,crowd,gardens,createArchitecture:map?.createArchitecture}
  const city=createCity(b,api,!!map)
  buildings(b,{...api,city})
  streets(b,api)
  promenade(b,api)
  const decorate=decorations(b,api)
  const port=harbour(scene,b,api)
  map?.dress(b,{...api,city})
  gardens?.finish()
  crowd.finish()
  const camera=map?.cityCamera(scene)
  const spray=map?.tireSpray(scene,b.textures.stucco)
  let seconds=0,echo,light
  return {
    sky:b.textures?.sky,
    prepare(meshes,reflected){
      light=map?.lighting(scene,b,meshes,gardens,crowd,reflected)
      if(light)scene.userData.sunAtlas=reflected.userData.sunAtlas=light
      b.berths?.prepare(meshes,crowd)
      port.prepare(meshes)
    },
    camera,spray,
    get spectators(){return crowd.spectators},
    selectTrees(frustum,camera,helpers){
      gardens?.selectTrees(frustum,camera,helpers)
      crowd.select(frustum,helpers)
    },
    get lightRival(){return light?.lightRival},
    park(){light?.park();camera?.release();spray?.clear()},
    update(dt,eye,graphics,s,wet,sound,speed,renderer,view){
      seconds+=dt
      const scale=map?sceneryScale(graphics,scene.userData.quality):1
      gardens?.update(seconds,wet,eye,scale)
      b.berths?.update(seconds,wet)
      light?.update(renderer,eye,wet,view,graphics,s)
      port.update(seconds,graphics,wet,s)
      if(map)graphics='max'
      decorate(seconds,graphics,s,speed)
      crowd.update(seconds,eye,graphics,scale)
      if(sound?.driving&&sound.ctx&&sound.driveMix){
        const inside=inTunnel(s)
        echo??=createTunnelEcho(sound)
        echo.update(inside)
        crowd.listen(sound,view.root,speed,inside)
      }
    },
    dispose(){
      delete scene.userData.sunAtlas
      camera?.dispose()
      spray?.dispose()
      light?.dispose()
      if(b.textures)for(const tex of Object.values(b.textures))tex.dispose()
      b.berths?.dispose()
      gardens?.dispose()
      crowd.dispose()
      port.dispose()
      echo?.dispose()
    }
  }
}
