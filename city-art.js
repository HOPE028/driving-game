import {Batch,randomSequence,texture} from './scenery.js'
import {city,streetNames} from './city-layout.js'

// The atlas contains four-storey repeats, shop fronts, vertical signs,
// rooftop billboards, wayfinding and street fittings. A tower side takes
// one quad regardless of its window count. Leave a gutter at every seam.
function tile(id,x=0,y=0,w=1,h=1){
  const u=32*(id%4)+x,v=32*(3-(id>>2))+y
  return [u,v,u+w,v+h]
}
export const floors=(type,width,count)=>tile(type,0,0,Math.round(width/3.4)/4,Math.min(31,count/4))
export const store=(i,repeats)=>tile(8+(i>>1),0,(i&1)?.004:.504,repeats,.492)
export const blade=i=>tile(12+(i>>3),(i%8)/8+.003,0,.119,1)
export const poster=i=>tile(14,(i>>2)*.5+.004,.754-(i&3)*.25,.492,.242)
export const vending=tile(15,.005,.004,.245,.49)
export const paving=(u,v)=>tile(7,0,0,Math.min(31,u/5),Math.min(31,v/5))

// Even across streets, neighbouring rooftops share a skyline. Prefer
// the artwork furthest from its last appearance within a couple blocks.
export function posterDirectory(){
  const boards=[]
  return function choose(x,z,preferred){
    const distance=Array(8).fill(220**2)
    for(const board of boards){
      const d=(board.x-x)**2+(board.z-z)**2
      if(d<distance[board.id])distance[board.id]=d
    }
    let id=preferred
    for(let i=1;i<8;i++){
      const next=(preferred+3*i)%8
      if(distance[next]>distance[id])id=next
    }
    boards.push({x,z,id})
    return id
  }
}

// Reserve storefronts on the street centreline, so shops on opposite
// pavements see one another even when their blocks have different lengths.
// The artwork for Hikari Central is hand placed and keeps its exact order.
export function shopDirectory(){
  const rows=new Map()
  return function choose({at},u,preferred,fixed=false){
    const a=at(u,0,-city.halfWidth),b=at(u+1,0,-city.halfWidth)
    const axis=a[0]===b[0]?2:0,street=axis+':'+a[2-axis]
    const side=Math.sign(b[axis]-a[axis]),distance=a[axis]
    if(!rows.has(street))rows.set(street,[])
    const row=rows.get(street)
    let occupied=0
    for(const t of row){
      if(Math.abs(t.distance-distance)<(side===t.side?21:11))occupied|=1<<t.id
    }
    let id=preferred
    if(!fixed)for(let i=0;i<8&&(occupied&(1<<id));i++)id=(id+3)%8
    row.push({side,distance,id})
    return id
  }
}

const streets=axis=>[...new Set(city.nodes.map(p=>p[axis]))].sort((a,b)=>a-b)
const avenues=streets('x'),roads=streets('z')
export function routeSign(node,axis){
  const i=axis==='x'?avenues.indexOf(node.x):avenues.length+roads.indexOf(node.z)
  return tile(15,(i%4)*.25+.003,1-(Math.floor(i/4)+1)*.09375+.003,.244,.08775)
}

function facadeShader(shader){
  // Match the pane margins and balcony heights painted below. Hash the
  // full (unwrapped) window address and the facade tint so neighbouring
  // buildings and stacked repetitions have different occupied rooms.
  shader.fragmentShader=`
    vec3 facadeLight(vec2 uv,vec3 tint,float tone){
      vec2 block=floor(uv/32.);
      float id=block.x+4.*(3.-block.y);
      vec2 pitch=uv*4.;
      vec2 pixel=max(vec2(.012),fwidth(pitch)*.5);
      if(id>=8.){
        // Tenants, blade signs, rooftop posters and street names.
        if(id<12.)return tint*vec3(.82,.68,.56);
        if(id<15.)return tint*1.13;
        return tint*(fract(uv.y)<.5?(fract(uv.x)<.25?.89:0.):.42);
      }
      if(id==7.)return vec3(0.); // paving
      bool glass=id>=3.&&id<=5.;
      bool balcony=id==0.||id==6.;
      vec2 local=fract(pitch);
      local.y=1.-local.y;
      vec2 lo=vec2(glass?.035:balcony?.079:.155,glass?.04:.14);
      vec2 hi=vec2(1.-lo.x,glass?(id==3.?.72:.94):balcony?.55:.71);
      vec2 inside=smoothstep(-pixel,pixel,min(local-lo,hi-local));
      float pane=inside.x*inside.y;
      vec3 seed=fract(vec3(floor(pitch),floor(tone*173.))*.1031);
      seed+=dot(seed,seed.yzx+33.33);
      float random=fract((seed.x+seed.y)*seed.z);
      // A whole floor can close early while individual desks still glow.
      float occupied=fract(sin(floor(pitch.y)*21.43+floor(tone*173.))*341.72);
      float light=smoothstep(.43,.87,random)*smoothstep(.06,.33,occupied);
      vec3 lamp=mix(vec3(1.,.57,.24),vec3(.57,.78,1.),step(.83,random));
      // Retain the atlas's shutters, silhouettes and dark window frames.
      float value=dot(tint,vec3(.29,.55,.16))/max(tone,.01);
      return lamp*value*pane*light*(glass?.84:1.15);
    }
  `+shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 cell=floor(vMapUv/32.);
    vec2 texel=(cell+.003+fract(vMapUv)*.994)*.25;
    diffuseColor*=textureGrad(map,texel,dFdx(vMapUv)*.2485,dFdy(vMapUv)*.2485);
  `)
}

const signs=[
  ['星野書店','#153b49','#ffefbb'],['ラーメン','#cc3929','#fff9d5'],
  ['カラオケ','#fe5d8a','#fff8fc'],['みなと薬局','#047462','#ffffeb'],
  ['東都銀行','#eef8ff','#1655a8'],['新宿電気','#ffcb28','#25202a'],
  ['珈琲茶房','#463236','#ffe3c8'],['居酒屋','#e83f24','#fff4dd'],
  ['ホテル空','#1552a1','#d9fbff'],['レコード','#302443','#ffb7e9'],
  ['寿司処海','#fff1db','#932327'],['太陽不動産','#f38032','#172d3a'],
  ['東京楽器','#282d46','#ffffff'],['青空市場','#059fb6','#ffe269'],
  ['ゲーム','#812b97','#ffe7a2'],['中央通り','#ad182b','#fffbec']
]

export function cityAtlas(max){
  const random=randomSequence(28739)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=max?3072:2048
  const c=canvas.getContext('2d')
  if(max)c.scale(1.5,1.5)
  function rect(x,y,w,h,color){
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function gradient(x,y,w,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    rect(x,y,w,h,g)
  }
  function disc(x,y,r,color){
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  function text(s,x,y,size,width,color){
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='900 '+size+'px "Hiragino Sans", "Noto Sans CJK JP", sans-serif'
    c.fillStyle=color
    c.fillText(s,x,y,width)
  }
  function patch(i,draw){
    c.save()
    c.translate((i%4)*512,(i>>2)*512)
    c.beginPath()
    c.rect(0,0,512,512)
    c.clip()
    draw()
    c.restore()
  }

  // Warm apartments and narrow tiled offices alternate with cool glass.
  // Irregular blinds, reflections and occasional lit offices break up
  // repeated windows without adding geometry to the skyline.
  const wall=['#efd8bd','#eaeee9','#b28671','#ccd0cf','#566779','#8fa7ae','#d8c4ae']
  for(let i=0;i<7;i++)patch(i,()=>{
    const glass=i>=3&&i<=5,balcony=i===0||i===6
    rect(0,0,512,512,wall[i])
    if(!glass)for(let y=0;y<512;y+=8){
      rect(0,y,512,1,'#55231428')
      for(let x=0;x<512;x+=16)rect(x+(y%16?0:8),y,1,8,'#74604229')
    }
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const x=128*col,y=128*row
      const u=x+(glass?2:balcony?7:17),v=y+(glass?4:17)
      const w=128-2*(u-x),h=glass?(i===3?89:117):balcony?97:75
      const frame=glass?'#283e53':i===2?'#4d4041':'#e9e6db'
      const warm=random()<.1
      rect(u-3,v-3,w+6,h+8,'#2d3645')
      if(warm)gradient(u,v,w,h,'#b98565','#ffdda1','#e4b482','#745756')
      else if(i===4)gradient(u,v,w,h,'#244459','#40728a','#7197ae','#16364b')
      else gradient(u,v,w,h,'#334356','#7c9bb0','#d3c9ba','#53677a')
      for(let k=0;k<8;k++){
        const dh=(.18+random()*.36)*h
        rect(u+w*k/8,v+h-dh,w/8+1,dh,'#13284070')
      }
      const panes=glass?3:2
      for(let j=0;j<panes;j++){
        const a=u+j*w/panes,b=w/panes
        rect(a,v,b,h,random()<.38?'#071a3580':'#b5bba517')
        if(random()<.38){
          const shade=h*(.12+random()*.64)
          rect(a,v,b,shade,warm?'#fff9daac':'#d2c8bbac')
          for(let p=4;p<shade;p+=4)rect(a,v+p,b,1,'#584a3a60')
        }
        rect(a,v,3,h,frame)
        rect(a+3,v,2,h,'#151e2950')
      }
      rect(u+w-3,v,3,h,frame)
      rect(u,v+h*.21,w,3,frame)
      rect(u,v,w,6,'#151b265c')
      rect(u-4,v+h+2,w+8,3,wall[i])
      if(glass){
        rect(x,y,128,4,'#25394b')
        rect(x,y,2,128,'#d2e4ed')
        if(i===3)rect(x,y+104,128,15,'#647580')
      }else if(balcony){
        rect(x,y,128,22,'#23313e5e')
        rect(x,y+73,128,39,i===0?'#ede2d6':'#3e49578e')
        rect(x,y+71,128,3,'#443c37')
        if(i===6)for(let j=0;j<128;j+=8)rect(x+j,y+72,2,41,'#e6e0d6')
        rect(x,y+113,128,5,'#564542')
        rect(x,y+119,128,6,'#ffffed')
      }else if(random()<.38){
        rect(x+22,y+102,35,21,'#574e4a')
        rect(x+21,y+100,35,21,'#dedbd5')
        disc(x+32,y+110,8,'#625f59')
        for(let j=0;j<4;j++)rect(x+26,y+105+3*j,26,1,'#b9b6a6')
      }
    }
  })
  patch(7,()=>{
    rect(0,0,512,512,'#827d7d')
    for(let y=0;y<512;y+=32)for(let x=0;x<512;x+=64){
      rect(x+1,y+1,62,30,['#c1bab0','#bcb6b2','#b2afae','#beb9b7'][random()*4|0])
      rect(x+1,y+1,62,1,'#f1ece2')
    }
    for(let i=0;i<22000;i++)rect(random()*512,random()*512,1,1,random()<.6?'#38323636':'#ffffff42')
  })
  const shops=[
    ['あおぞらマート','AOZORA MART','#20865f','#ffdf59'],
    ['中華そば  灯','RAMEN  •  AKARI','#c63524','#f5d9a0'],
    ['星野書店','HOSHINO BOOKS','#263952','#e7c690'],
    ['喫茶  月','KISSA TSUKI','#593c39','#f2e2cf'],
    ['音楽堂','ONGAKUDO RECORDS','#fcbd29','#312537'],
    ['みなと薬局','MINATO DRUG','#028c91','#effdfe'],
    ['花の店  さくら','SAKURA FLOWERS','#cd6072','#ffdbdb'],
    ['新宿電気','SHINJUKU ELECTRIC','#185bb1','#fff290']
  ]
  shops.forEach(([title,subtitle,bg,accent],i)=>patch(8+(i>>1),()=>{
    const y=(i%2)*256
    rect(0,y,512,256,'#252a30')
    const wood=i===1||i===3
    const frame=wood?'#382829':'#253947'
    for(let j=0;j<6;j++){
      const x=j*84+6
      gradient(x,y+78,80,170,'#edbf8d','#886d5a','#423941')
      if(j!==2&&j!==3){
        for(let row=0;row<4;row++){
          const h=y+166+row*22
          rect(x,h,80,5,frame)
          for(let k=0;k<9;k++){
            const dh=5+random()*11
            rect(x+1+8.6*k,h-dh,7,dh,['#ffecb1','#ff8f69','#f7e8d2','#a5ccbd'][random()*4|0])
          }
        }
      }
      gradient(x,y+80,80,168,'#47607a62','#dfdfdf6a','#212f4989')
      rect(x+8,y+97,64,3,'#fff5cc')
      rect(x,y+117,80,3,frame)
      if(j===2||j===3)rect(x+(j===2?69:8),y+159,4,35,'#ece5d5')
      else if(j===0||j===4){
        rect(x+10,y+130,41,61,accent)
        disc(x+30,y+152,12,bg)
        rect(x+14,y+175,33,4,bg)
        rect(x+14,y+181,27,3,bg)
      }
    }
    if(wood)for(let x=0;x<512;x+=9){
      if(x<93||x>418)rect(x,y+75,4,177,frame)
    }
    if(i===1){
      // A split noren and paper lanterns above the ramen counter.
      for(let j=0;j<5;j++){
        rect(94+j*65,y+85,62,69,'#842127')
        text('中華そば灯'[j],125+j*65,y+118,30,53,'#ffdf9b')
      }
      for(const x of [48,463]){
        rect(x-5,y+99,10,105,'#291f21')
        c.fillStyle='#fa5832';c.beginPath()
        c.ellipse(x,y+150,30,46,0,0,2*Math.PI);c.fill()
        for(let j=0;j<10;j++)rect(x-23,y+114+j*8,46,2,'#a72423')
        text('麺',x,y+150,34,50,'#ffeebe')
      }
    }else if(i===3){
      for(let j=0;j<6;j++){
        const x=49+j*83
        gradient(x-40,y+82,80,158,'#261f20','#644432','#211a20')
        rect(x-2,y+82,3,45,'#efe3bb')
        disc(x,y+125,12,'#ffcd6a')
        for(let k=0;k<5;k++)rect(x-40,y+81+k*5,80,2,'#c6905a')
        rect(x-40,y+168,80,3,'#ccb8a7')
        rect(x-40,y+187,80,10,'#9a7244')
        rect(x-16,y+177,15,10,'#f8ece2')
        rect(x-21,y+199,42,6,'#bc824d')
        rect(x-4,y+204,8,36,'#ab703b')
      }
    }else if(i===5){
      rect(6,y+146,500,38,'#008a8a')
      for(const x of [52,459]){
        rect(x-8,y+130,16,70,'#eef9f5')
        rect(x-35,y+157,70,16,'#eef9f5')
      }
      text('処 方 せ ん 受 付',256,y+165,26,235,'#e2ffe5')
    }else if(i===6){
      for(let j=0;j<360;j++){
        const x=random()*146
        disc(j%2?x+9:501-x,y+175+random()*62,random()*8+2,
          ['#ff9881','#77a65d','#355e37','#ffe482','#e95089'][random()*5|0])
      }
    }else if(i===0){
      for(const h of [104,110,119])rect(0,y+h,512,h===110?7:4,h===110?'#ffd52a':'#13ae8f')
      for(const x of [66,434]){
        rect(x-28,y+129,57,68,'#fff8dc')
        rect(x-28,y+129,57,21,'#d73d27')
        text('24H',x,y+171,27,52,'#0f6552')
      }
    }
    rect(0,y+3,512,71,bg)
    rect(0,y+67,512,6,accent)
    text(title,256,y+27,39,465,i===4?accent:'#fff8ec')
    text(subtitle,256,y+54,14,445,accent)
    rect(0,y+75,512,9,'#101c2e6e')
    rect(0,y+245,512,6,'#887d71')
    for(const x of [12,494])rect(x,y+2,3,64,accent)
  }))
  signs.forEach(([name,bg,fg],i)=>patch(12+(i>>3),()=>{
    const x=(i%8)*64
    rect(x,0,64,512,bg)
    for(const a of [4,58])rect(x+a,8,2,496,fg)
    disc(x+32,49,19,fg)
    disc(x+32,49,10,bg)
    for(const [j,s] of [...name].entries())text(s,x+32,91+358*(j+.5)/name.length,51,47,fg)
    rect(x+9,462,46,3,fg)
    text('3F',x+32,486,20,40,fg)
  }))
  patch(14,()=>{
    c.scale(.5,.5)
    gradient(0,0,512,256,'#12205b','#8a4895','#ff9562')
    disc(395,119,105,'#fc5048')
    for(let i=0;i<8;i++)rect(284,120+16*i,228,3+i,'#7b3366')
    for(let i=0;i<32;i++){
      const height=14+67*random()
      rect(i*16,256-height,18,height,'#15224c')
    }
    text('HIKARI',179,90,91,318,'#fff5d8')
    text('音 楽 祭',174,158,37,278,'#ffe395')
    rect(0,256,512,256,'#ffce2d')
    disc(112,384,94,'#e34134')
    for(let x=0;x<4;x++)rect(49+x*38,350-x*13,12,85,'#fff9e9')
    text('都市放送',353,351,55,232,'#2d2340')
    text('CITY RADIO',354,419,36,250,'#2d2340')
    // Six more 2:1 panels fit in the same facade texture. Give each a
    // distinct pictogram so it reads well before the letters resolve.
    function panel(i,bg,draw){
      c.save()
      c.translate((i>>2)*512,(i&3)*256)
      c.beginPath();c.rect(0,0,512,256);c.clip()
      rect(0,0,512,256,bg)
      draw()
      c.restore()
    }
    function shape(fill,...points){
      c.fillStyle=fill
      c.beginPath()
      for(const [x,y] of points)c.lineTo(x,y)
      c.closePath();c.fill()
    }
    panel(2,'#234885',()=>{
      gradient(0,0,512,256,'#123568','#4077a4','#e5856b')
      disc(391,98,78,'#ffe6a9')
      shape('#2b425c',[150,250],[356,64],[565,232],[557,256],[125,256])
      shape('#edf6ff',[278,134],[356,64],[449,139],[387,113],[376,133],[339,105],[318,132],[314,117])
      for(let i=0;i<8;i++)rect(0,208+6*i,512,4-i*.3,'#8ad1da')
      text('山の湯',142,93,74,245,'#fff9dd')
      text('HINOKI ONSEN',145,157,32,234,'#ffde89')
    })
    panel(3,'#472635',()=>{
      disc(118,124,96,'#ffb686')
      disc(165,136,32,'#482a31');disc(165,136,19,'#ffb686')
      rect(56,102,100,50,'#482a31')
      disc(106,133,50,'#482a31')
      rect(53,181,119,9,'#482a31')
      for(const x of [80,108,136])shape('#fff8de',[x,48],[x+8,48],[x+3,69],[x+9,90],[x-2,90],[x-7,69])
      text('港珈琲',355,103,77,231,'#fff2d2')
      text('MINATO COFFEE',355,173,31,236,'#ffb686')
    })
    panel(4,'#034f4c',()=>{
      for(let i=0;i<22;i++)rect(i*24,0,3,256,'#2b7062')
      disc(371,126,99,'#eff473')
      shape('#0b6850',[367,188],[340,131],[348,82],[415,46],[408,127])
      shape('#0b6850',[351,185],[318,178],[287,119],[325,132])
      shape('#0b6850',[374,193],[399,155],[451,127],[443,169],[402,193])
      text('新茶',140,97,98,209,'#fbf8ce')
      text('若 葉 茶 園',141,186,31,204,'#e9f866')
    })
    panel(5,'#131d38',()=>{
      for(const x of [60,168,344,452]){
        rect(x-3,0,6,115,'#ffa64f')
        const y=x===60||x===452?56:122
        rect(x-25,y-23,50,134,'#633239')
        for(let i=0;i<8;i++)rect(x-39+Math.abs(3.5-i)*2,y+i*12,78-4*Math.abs(3.5-i),10,'#ff623e')
      }
      rect(131,23,250,204,'#ca262e')
      text('夜市',255,109,99,217,'#fff2ca')
      text('毎週土曜',255,191,31,184,'#ffce60')
    })
    panel(6,'#f3efe1',()=>{
      disc(127,113,85,'#ff5d32')
      rect(62,101,118,63,'#023f6f')
      rect(94,77,58,32,'#023f6f')
      for(let i=0;i<5;i++)rect(68+22*i,110,16,14,'#dcecee')
      shape('#023f6f',[21,140],[225,140],[195,191],[62,191])
      for(let i=0;i<3;i++)rect(0,174+i*22,250-i*29,11,'#2098be')
      text('海風',363,97,83,191,'#013e64')
      text('フェリー',359,178,46,207,'#007691')
    })
    panel(7,'#382058',()=>{
      for(let i=0;i<7;i++)rect(0,12+i*38,512,2,'#852a73')
      rect(100,89,18,92,'#ffdc65')
      disc(109,85,47,'#ff308d');disc(96,69,14,'#ffc1e9')
      rect(153,144,43,28,'#ffd055')
      rect(42,159,169,45,'#72f3fc')
      rect(42,191,169,13,'#119abe')
      text('光ゲーム',353,99,58,253,'#fff7ed')
      text('ARCADE',353,165,44,214,'#79f5fb')
    })
  })
  patch(15,()=>{
    // An approaching driver sees the name of the cross street. The same
    // name follows that street from one side of town to the other.
    streetNames.forEach(([jp,en],i)=>{
      const x=(i%4)*128,y=Math.floor(i/4)*48
      rect(x,y,128,48,'#1856a9')
      rect(x+3,y+3,122,42,'#f7ffff')
      rect(x+4,y+4,120,40,'#1856a9')
      text(jp+'通り',x+64,y+17,20,113,'#ffffff')
      text(en+'-dori Ave.',x+64,y+35,11,113,'#ffffff')
    })
    rect(0,256,512,256,'#cc2d26')
    rect(5,267,118,115,'#e5f7ff')
    for(let j=0;j<3;j++)for(let k=0;k<8;k++){
      const x=11+k*14,y=272+j*37
      rect(x,y,9,20,['#ec544b','#718393','#f2b536','#287299'][random()*4|0])
      rect(x,y+6,9,5,'#fdfce0')
      rect(x-3,y+25,14,5,'#40545a')
      rect(x+1,y+26,7,3,'#b4f6ff')
    }
    text('SODA',40,420,20,66,'#fffacf')
    rect(82,391,36,53,'#2d373e')
    rect(88,395,23,8,'#7ce0ca')
    rect(21,463,86,25,'#3c2b34')
    rect(21,464,86,7,'#a79996')
    // Spare columns in the vending atlas hold unpowered, cracked glass.
    // Keep the fracture centred over the actual bumper contact.
    const scale=max?1.5:1
    for(let i=1;i<=3;i++){
      const x=i*128,cx=x+32*i,cy=359+random()*12
      c.drawImage(canvas,1536*scale,1792*scale,128*scale,256*scale,x,256,128,256)
      rect(x,256,128,256,'#210f1144')
      rect(x+5,267,118,115,'#08111f84')
      rect(x+88,395,23,8,'#14191c')
      c.save()
      c.beginPath();c.rect(x+5,267,118,115);c.clip()
      for(let j=0;j<17;j++){
        const a=(j+random())*Math.PI*2/17
        c.beginPath();c.moveTo(cx,cy)
        for(let r=6;r<=135;r+=13){
          const t=a+random()*.14-.07
          c.lineTo(cx+Math.cos(t)*r,cy+Math.sin(t)*r)
        }
        c.strokeStyle=j%3?'#b6dfe6ad':'#142229';c.lineWidth=j%4?1:2.6;c.stroke()
      }
      c.restore()
      disc(cx,cy,6,'#152538')
      for(let j=0;j<26;j++){
        const y=410+random()*70
        rect(cx+(random()-.5)*46,y,random()*8+2,1+random()*2,j%2?'#3a211e':'#ba9e88')
      }
    }
  })
  const batch=new Batch('City · facades and shop fronts',texture(c,max?8:4),{onBeforeCompile:facadeShader})
  batch.mat.userData.nightEmission='outgoingLight+=facadeLight(vMapUv,diffuseColor.rgb,vColor.r);'
  return batch
}
