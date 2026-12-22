import {Batch,texture,randomSequence} from './scenery.js'
import {shopMarks,jackets,samples} from './gotham-shop-art.js'
import {vestibule,directory,foyer,wayfinding} from './gotham-lobby-art.js'
import {standards,bookcases,lintels,carvedDoors} from './gotham-public-art.js'
import {iceHouse,backbar,velvet,pantry,greenGrocer,marketHall} from './gotham-bowery-art.js'
import {parks} from './gotham-geography.js'

// Neighbourhood murals, enamel signs and programme art. Each occupies a
// padded 512 x 256 cell at Max. One shared material, no network requests.
// Eight columns keep all the prints within a 4096 px texture limit.
const columns=8

// X always runs outwards along the bumper. Compensate for the long,
// shallow housing so the optics stay round after wrapping both corners.
function headlamps({c,fill,line},matrix){
  const shade=c.createLinearGradient(0,0,0,256)
  for(const [t,col] of [[0,'#0a0f18'],[.25,'#293240'],[.49,'#080e16'],[.81,'#435466'],[1,'#0a1019']])shade.addColorStop(t,col)
  fill(shade)
  const n=matrix?4:2
  for(let i=0;i<n;i++){
    const x=matrix?72+i*84:114+i*168
    c.save()
    c.translate(x,116)
    c.scale(matrix?.562:.427,matrix?.736:1)
    const lens=c.createRadialGradient(-19,-17,4,0,0,89)
    for(const [t,col] of [[0,'#e4f5ff'],[.14,'#617fa2'],[.3,'#1d2b41'],[.49,'#090f1a'],[.59,'#88a4b4'],
      [.64,'#263646'],[.72,'#141e29'],[.79,'#dae8ec'],[.86,'#718eaa'],[.9,'#3a4654'],[1,'#0a131d']])lens.addColorStop(t,col)
    c.fillStyle=lens
    c.beginPath()
    c.arc(0,0,90,0,Math.PI*2)
    c.fill()
    for(let j=0;j<18;j++){
      const t=j*Math.PI/9
      line([61*Math.cos(t),61*Math.sin(t),86*Math.cos(t+.063),86*Math.sin(t+.063)],
        j%2?'#01050d8a':'#effaff93',3)
    }
    line([-41,-25,-24,-40,3,-43,29,-31,7,-28,-32,-19],'#f4feff80',0,true)
    line([-38,21,-16,28,19,28,40,17],'#9ebad3',3)
    c.restore()
  }
  const track=matrix?[13,201,362,201,415,50,489,44]:[16,69,47,217,396,217,446,59]
  line(track,'#121824',30)
  line(track,'#849bad',22)
  line(track,'#eefaff',8)
  for(let x=0;x<14;x++){
    const y=matrix?23:170
    line([28+x*24,y,46+x*24,y-3],matrix?'#bedafa':'#91b3d433',matrix?5:3)
  }
  for(let i=0;i<9;i++){
    const x=426+8*i
    line([x,171-i*10,x+6,163-i*10,x+6,189,x,191],i%2?'#ca6c1c':'#f5af4b',0,true)
    line([x,196,x+7,193],'#ffe2a4',3)
  }
  line([17,17,393,22,476,29,404,33,260,45,31,32],'#b4d3f051',0,true)
  c.strokeStyle='#101823'
  c.lineWidth=25
  c.strokeRect(6,6,500,244)
}

function workshopGlass({c,random},colour){
  const glow=c.createRadialGradient(224,38,6,247,120,294)
  glow.addColorStop(0,colour)
  glow.addColorStop(.62,'#343039')
  glow.addColorStop(1,'#0b1020')
  c.fillStyle=glow
  c.fillRect(0,0,512,256)
  for(let i=0;i<140;i++){
    c.fillStyle='rgba(0,0,0,'+random()*.34+')'
    c.fillRect(i*4,256,5,-random()*34)
  }
  c.fillStyle='#ffe7c0'
  c.fillRect(45,19,193,3)
  c.fillStyle='#12151e'
  for(let i=1;i<8;i++)c.fillRect(64*i,0,3,256)
  for(let i=1;i<6;i++)c.fillRect(0,i*43,512,2)
}

// Nine names share three cells. Match the colour and type to the park
// without spending a texture fetch or a draw call on each entrance.
function parkPanels({c,label},base){
  const colors=['#0e312c','#16382d','#12454b','#132947','#302b29','#183d57','#55232a','#182f22','#443052']
  for(let j=0;j<3;j++){
    const y=(j+.5)*256/3,i=base+j
    c.fillStyle=colors[i]
    c.fillRect(0,y-43,512,86)
    c.strokeStyle='#c7a472'
    c.lineWidth=1.7
    c.strokeRect(7,y-35,498,70)
    c.fillStyle='#f1c985'
    c.beginPath()
    c.ellipse(45,y-6,12,21,.76,0,Math.PI*2)
    c.ellipse(35,y,8,17,-.73,0,Math.PI*2)
    c.fill()
    c.fillRect(42,y,2,23)
    label(parks[i].name.toUpperCase(),275,y+2,36,'#fae3b6',426,'bold Georgia')
  }
}

const prints={
  ashlar({c,fill,random}){
    fill('#564a45')
    for(let i=0;i<8;i++)for(let j=-1;j<5;j++){
      const x=j*128+i%2*64,y=i*32
      const v=Math.floor(random()*28+198)
      c.fillStyle='rgb('+v+','+(v-8)+','+(v-27)+')'
      c.fillRect(x,y,127,31.34)
      c.fillStyle='#f1dac2'
      c.fillRect(x,y,126,1.6)
      c.fillStyle='#9e8e83'
      c.fillRect(x,y+29,127,2)
      for(let k=0;k<80;k++){
        c.fillStyle='rgba(61,53,45,'+random()*.22+')'
        c.fillRect(x+random()*123,y+random()*31,1+random()*3,1)
      }
    }
  },
  seal({c,fill,line,label}){
    fill('#132336')
    c.strokeStyle='#c7a35e'
    c.lineWidth=4
    c.strokeRect(12,12,488,232)
    for(let i=0;i<3;i++){
      c.beginPath()
      c.arc(256,105,80-i*6,0,2*Math.PI)
      c.stroke()
    }
    for(let i=-2;i<=2;i++){
      const x=248+i*20
      line([x,149,x,65+Math.abs(i)*20,x+8,53+Math.abs(i)*20,x+16,65+Math.abs(i)*20,x+16,149],'#eec57d',1,true)
    }
    label('G O T H A M   •   M D C X X X V',256,211,24,'#ffe7b4',410,'bold Georgia')
  },
  hearth:p=>workshopGlass(p,'#ffb849'),
  furnace:p=>workshopGlass(p,'#ff4625'),
  twilight:p=>workshopGlass(p,'#6c8fb4'),
  parking({c,fill,line,label}){
    const white='#f5f4df',blue='#144381',aqua='#17645f'
    fill(blue)
    c.lineWidth=5
    c.strokeStyle=white
    c.strokeRect(7,8,242,240)
    label('P',128,89,139,white,170)
    label('PUBLIC',128,170,44,white,200)
    label('24 HOURS',128,211,32,'#c4e3f9',194)
    // Two stencils, a meter face and a charging terminal share the
    // remaining half-cell. Keep the white paint inside the mip gutter.
    c.strokeRect(264,8,112,112)
    c.beginPath()
    c.arc(307,78,24,.29,Math.PI*1.46)
    c.lineWidth=8
    c.stroke()
    line([305,40,310,68,335,68,346,91,356,88],white,9)
    line([306,52,329,52],white,7)
    c.beginPath()
    c.arc(303,29,9,0,Math.PI*2)
    c.fillStyle=white
    c.fill()
    c.fillStyle=aqua
    c.fillRect(384,0,128,128)
    c.strokeRect(395,11,106,106)
    line([461,22,417,68,443,68,435,107,480,55,453,55],white,1,true)
    c.fillStyle='#1f2e38'
    c.fillRect(256,128,256,128)
    for(const x of [320,448]){
      const ev=x===448
      c.fillStyle=ev?'#5abbbb':'#336ba1'
      c.fillRect(x-56,135,112,30)
      label(ev?'CHARGE':'PAY HERE',x,151,19,white,99)
      label(ev?'STANDBY':'$ 3.50 / HR',x,184,17,'#9bdfcc',99)
      c.fillStyle='#11151d'
      c.fillRect(x-51,202,102,15)
      c.fillStyle='#b1b0a4'
      c.fillRect(x-33,207,66,4)
      label(ev?'GOTHAM GRID':'CITY PARKING',x,235,12,white,98)
    }
  },
  freight({fill,label,line}){
    fill('#172e44')
    for(let i=0;i<3;i++)line([32+i*30,95,62+i*30,48],'#e99e42',18)
    label('ADAMS',318,82,78,'#f0eddb',294,'italic bold Arial')
    line([48,146,466,146],'#e99e42',6)
    label('G O T H A M   F R E I G H T',256,196,32,'#c7d3d9',417)
  },
  iceberg({c,fill,label,line}){
    fill('#0d101a')
    c.lineJoin='round'
    c.shadowBlur=16
    c.shadowColor='#ff072f'
    for(const [width,color] of [[10,'#ff152d'],[3,'#ffc7b2']]){
      line([37,124,135,92,177,55,209,66,255,18,283,28,344,79,363,71,415,109,476,124,37,124],color,width)
      line([154,121,210,67,189,121,254,18,244,121,281,29,316,121,344,79,373,121],color,width*.64)
    }
    label('I C E B E R G',256,173,70,'#ff958c',451,'bold Arial')
    label('L  O  U  N  G  E',256,228,27,'#d0f4ff',364)
  },
  admission({c,fill,label,line}){
    fill('#19141c')
    c.strokeStyle='#da5946'
    c.lineWidth=3
    c.strokeRect(15,14,482,228)
    label('T R I B U N E    /    27',256,51,25,'#ffb686')
    label('MIDNIGHT',256,122,79,'#ffd9b6',444,'italic bold Georgia')
    line([74,168,438,168],'#f76b44',3)
    label('LIVE  •  DOWNSTAIRS',256,204,29,'#ff8776')
  },
  mural({c,fill,random,line,label}){
    fill('#3c4146')
    for(let i=0;i<11;i++)for(let j=-1;j<10;j++){
      const v=58+Math.floor(26*random())
      c.fillStyle='rgb('+v+','+(v+2)+','+(v+8)+')'
      c.fillRect(j*56+i%2*28,i*24,55,22)
    }
    // Original spray layers, roller shadows, runs and a worn mortar grid.
    c.lineJoin='round'
    for(let j=0;j<1100;j++){
      const x=random()*502,y=127+Math.cos(x/89)*22+random()*180-90
      c.fillStyle=j%4?'#df403647':'#64f7f3aa'
      c.fillRect(x,y,random()*5,random()*4)
    }
    for(let j=0;j<47;j++){
      const x=16+random()*470
      c.fillStyle=j%2?'#ff885ab0':'#90ffeca9'
      c.fillRect(x,137+random()*35,1+random()*3,24+random()*56)
    }
    c.translate(11,19)
    c.transform(1,-.094,-.11,1,0,0)
    line([46,197,254,168,147,210,497,170],'#fa5b4e',14)
    line([48,109,112,60,195,104,296,40,465,86],'#40234b',65)
    for(const [word,x,y,h,angle] of [['NO',99,114,94,-.15],['KINGS',316,136,121,.048]]){
      c.save()
      c.translate(x,y)
      c.rotate(angle)
      c.font='italic 950 '+h+'px Arial'
      c.textBaseline='middle';c.textAlign='center'
      for(const [color,width] of [['#ee5a4e',25],['#1c1127',16],['#3ce2cd',7]]){
        c.strokeStyle=color;c.lineWidth=width
        c.strokeText(word,0,0,h*2.53)
      }
      c.fillStyle='#ffedc3'
      c.fillText(word,0,-3,h*2.53)
      c.restore()
    }
    line([116,58,97,12,130,36,157,5,165,42,207,19,184,62,116,58],'#f7cb67',6)
    line([112,22,186,68,207,53,151,24],'#ff4343',4)
    label('G  •  27',413,213,21,'#decbe2',109,'italic bold Georgia')
    for(let i=0;i<300;i++){
      c.fillStyle='#14112074'
      c.fillRect(random()*510,random()*224,random()*8,random()*1.58)
    }
  },
  vault({c,fill,label,line}){
    fill('#16222c')
    c.translate(128,128)
    for(const [r,tint] of [[120,'#86909a'],[116,'#242936'],[104,'#ce9c58'],[102,'#334155'],[77,'#77624b'],[66,'#171f29']]){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2)
      c.fillStyle=tint;c.fill()
    }
    for(let j=0;j<24;j++){
      c.rotate(Math.PI/12)
      line([82,0,98,0],'#ffdd94',5)
      if(j%4===0)line([16,0,70,0],'#bca684',11)
    }
    c.translate(-128,-128)
    label('G N B',378,96,54,'#ffdf9a',192,'bold Georgia')
    line([282,146,478,146],'#a58c60',4)
    label('EST.  1872',380,184,26,'#abceb9',200)
  },
  precinct({c,fill,line,label}){
    fill('#102d4d')
    const outline=[39,32,86,42,131,14,176,42,221,32,215,123,181,191,131,239,81,191,44,123,39,32]
    line(outline,'#daba6c',7)
    for(let i=0;i<9;i++)line([69+i*14,157,69+i*14,112-13*(4-Math.abs(i-4))],'#f1d483',9)
    line([69,168,194,168],'#f1d483',4)
    label('G C P D',372,88,54,'#fff8df',232,'bold Georgia')
    label('CENTRAL',369,148,31,'#aecff3')
    label('PRECINCT',369,189,31,'#aecff3')
  },
  quotes({c,line,label,fill}){
    fill('#0c1725')
    for(let i=0;i<4;i++){
      const y=32+64*i,gain=i===0||i===3
      const color=gain?'#6effbf':'#ff7267'
      label(['GNB','ADMS','ARCH','GLP'][i],85,y,42,'#ffc770',135)
      label(['143.24','57.08','92.50','68.71'][i],245,y,43,'#faf1dc',138)
      line([358,y+(gain?-14:14),340,y+(gain?13:-13),376,y+(gain?13:-13)],color,1,true)
      label(['1.34','0.56','3.27','2.05'][i],438,y,41,color,94)
    }
    c.fillStyle='#03081240'
    for(let y=1;y<256;y+=5)c.fillRect(0,y,512,1)
  },
  produce({c,label,line,fill}){
    fill('#244741')
    line([5,8,507,8,507,248,5,248,5,8],'#ebb95b',4)
    for(let i=0;i<4;i++){
      const x=i*19+217
      line([x,55,x+7,24,x+12,55,x+19,24],'#ebb95b',6)
    }
    label('BOWERY',256,105,78,'#fff3cb',469,'bold Georgia')
    label('NIGHT  MARKET',256,180,51,'#fdc157')
    label('F R E S H    •    D A I L Y',256,222,22,'#ebdab3')
  },
  gate({fill,label,line}){
    fill('#153e3d')
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const x=256+s*(238-j*7),y=16+j*7
      line([x,256-y,x,y,256,y],'#e6ae55',3)
      line([256,256-y,x,256-y],'#e6ae55',3)
    }
    label('唐 人 街',256,104,92,'#ffe3a6',399,'bold serif')
    label('C H I N A T O W N',256,193,35,'#ffcf73',423,'bold Georgia')
  },
  tribune({c,fill,line,label,random}){
    fill('#e3d6b0')
    label('Gotham Tribune',256,46,64,'#1e2330',468,'bold Georgia')
    line([15,77,497,77],'#101b25',4)
    label('MIDNIGHT EDITION',256,103,36,'#763533',463,'bold Georgia')
    for(let k=0;k<5;k++)for(let j=0;j<17;j++){
      c.fillStyle='#535052'
      c.fillRect(16+k*96,134+j*6,87-random()*(j%8?6:66),3)
    }
    c.fillStyle='#263042'
    c.fillRect(116,132,183,96)
    for(let j=0;j<12;j++){
      c.fillStyle=j%2?'#978e87':'#726e6c'
      c.fillRect(121+j*14.5,226,14,-25-random()*58)
    }
  },
  departures({c,fill,line,label}){
    fill('#101625')
    label('DEPARTURES     /     EAST HALL',256,29,29,'#ffcb69',450,'bold monospace')
    for(const [i,text] of ['22:41  PORT ADAMS    9','22:53  WEST RIVER   12','23:07  TRICORNER     4','23:16  GOODWIN       7','23:33  BRISTOL       3'].entries()){
      const y=67+38*i
      line([12,y-19,500,y-19],'#43505c')
      for(let j=0;j<text.length;j++){
        c.fillStyle=i%2?'#222c38':'#2e333b'
        c.fillRect(23+21.25*j,y-16,20,32)
        label(text[j],33+21.25*j,y,27,j<5?'#fcd996':'#d2ecec',20,'bold monospace')
      }
      line([22,y+2,490,y+2],'#05091977',1.5)
    }
  },
  metro({c,fill,label,line}){
    fill('#101620')
    c.fillStyle='#fdbd36';c.fillRect(8,8,496,11)
    label('54 St',168,102,137,'#fcfaff',283)
    label('Downtown  &  Dixon Docks',254,205,37,'#d1d8d9')
    for(const [x,color,code] of [[355,'#117e63','5'],[445,'#e94344','R']]){
      c.fillStyle=color;c.beginPath();c.arc(x,99,41,0,2*Math.PI);c.fill()
      label(code,x,102,59,'white')
    }
  },
  medical({c,fill,label,line}){
    fill('#043956')
    c.fillStyle='#096e94';c.fillRect(0,0,154,256)
    for(let i=0;i<3;i++){
      const a=i*Math.PI/3,x=Math.sin(a)*60,y=Math.cos(a)*60
      line([78-x,128-y,78+x,128+y],'#d7f9ff',25)
    }
    line([78,89,78,169],'#135672',5)
    label('EMERGENCY',332,90,57,'#ffede2',319)
    label('Ambulance  only',332,153,36,'#b5e3ea',304)
    line([191,211,460,211,439,191,460,211,439,231],'#f5f4da',7)
  },
  concourse({c,line,random}){
    const g=c.createRadialGradient(253,82,12,257,135,286)
    for(const [at,col] of [[0,'#ffe8a4'],[.19,'#ffb85b'],[.51,'#9a6343'],[.87,'#504441'],[1,'#141f32']])g.addColorStop(at,col)
    c.fillStyle=g;c.fillRect(0,0,512,256)
    for(let i=0;i<7;i++){
      const x=39+72*i,y=104+24*Math.cos(i*3.1)
      line([x,0,x,y],'#3b2525',3)
      const light=c.createRadialGradient(x,y,3,x,y,61)
      light.addColorStop(0,'#fffde3');light.addColorStop(.25,'#fff1b299');light.addColorStop(1,'#ffd88600')
      c.fillStyle=light;c.fillRect(x-61,y-61,122,122)
      c.fillStyle='#fffee0';c.beginPath();c.arc(x,y,9,0,2*Math.PI);c.fill()
      line([x-13,y-3,x-3,y-15,x+3,y-15,x+13,y-3],'#563a2b',1,true)
    }
    line([0,186,512,186],'#281920',5)
    for(let x=0;x<512;x+=11)line([x,186,x,234],'#37212a',3)
    for(let i=0;i<88;i++){
      c.fillStyle='rgba(14,13,32,'+(.22+.65*random())+')'
      c.fillRect(i*6,256,10,-25-random()*22)
    }
  },
  athletic({fill,label,line,c}){
    fill('#112641')
    for(let i=0;i<10;i++)line([0,i*35,512,i*35-122],'#162f4f',20)
    for(const y of [16,240])line([9,y,502,y],'#f1b452',4)
    line([30,52,116,30,204,52,189,164,116,223,43,164],'#ecb55c',1,true)
    line([41,59,116,41,192,59,180,157,116,210,53,157],'#113c54',1,true)
    for(let j=-2;j<=2;j++)line([116+j*23,61,116+j*21,160,116+j*18,178],'#1b5877',14)
    label('G',117,125,138,'#ffe6a7',146,'bold Georgia')
    label('GOTHAM',354,83,48,'#ecf6ff',251)
    label('ATHLETIC',354,134,46,'#ecf6ff',251)
    label('E S T .    1 9 1 1',354,194,24,'#ffc776')
  },
  scoreboard({c,fill,label,line}){
    fill('#101218')
    c.fillStyle='#233b50'
    for(const x of [94,418])c.fillRect(x-78,23,156,196)
    label('HOME',94,54,31,'#f6bf62')
    label('AWAY',418,54,31,'#e6eff4')
    label('02',94,146,122,'#ffffda',134,'bold monospace')
    label('01',418,146,122,'#fffbd9',134,'bold monospace')
    label('90:00',256,106,53,'#ff9f40',149,'bold monospace')
    label('FINAL',256,162,28,'#f5f0cf',145)
    for(let y=0;y<256;y+=5)line([0,y,512,y],'#10121882',1)
  },
  waterworks({fill,line,label}){
    fill('#14434c')
    for(let j=-1;j<=1;j++){
      let a=[]
      for(let i=0;i<65;i++)a.push(45+i*6.6,72+j*14+8*Math.sin(i*.39))
      line(a,'#69babe',4)
    }
    label('GOTHAM WATER',256,147,47,'#f7d49c',456,'bold Georgia')
    label('R E S E R V O I R    •    1 8 9 6',256,205,24,'#fff3ce')
  },
  parkMusic({fill,c,line,label}){
    fill('#103039')
    for(let j=0;j<28;j++){
      c.beginPath()
      c.arc(119,144,26+2.92*j,-2.97+j*.025,1.85+.021*j)
      c.strokeStyle=j%2?'#e7966f':'#eccc83'
      c.lineWidth=1.7;c.stroke()
    }
    label('MUSIC',350,69,59,'#f7e6cc',236,'italic Georgia')
    label('IN THE PARK',349,128,32,'#ffb789',246)
    line([229,161,476,161],'#d2b87e',2)
    label('F R I D A Y     /     8 P M',350,198,23,'#ffdfa9',244)
  },
  kiln({fill,c,random}){
    fill('#836858')
    for(let i=0;i<32;i++)for(let j=-1;j<20;j++){
      const x=28*j+i%2*14,y=i*8
      const r=Math.floor(random()*36)
      c.fillStyle='rgb('+(121+r)+','+(56+r)+','+(43+r)+')'
      c.fillRect(x,y,27,7.5)
      c.fillStyle='#442626';c.fillRect(x,y+6.6,27,1)
      c.fillStyle='#ffc39955';c.fillRect(x,y,27,.75)
      for(let k=0;k<6;k++){
        c.fillStyle=random()>.5?'#31150e55':'#ffd09955'
        c.fillRect(x+random()*25,y+random()*6,2,1)
      }
    }
  },
  scholars({c,fill,label,line}){
    fill('#121f39')
    c.strokeStyle='#ad8042';c.lineWidth=3
    c.strokeRect(7,7,498,242);c.strokeRect(15,15,482,226)
    for(const dir of [-1,1]){
      const x=109
      line([x,45,x+dir*72,55,x+dir*68,134,x+dir*53,171,x,209],'#b49157',4)
      line([x,94,x+dir*18,84,x+dir*47,89,x+dir*47,139,x+dir*25,135,x,142],'#ffe9b6',1,true)
      for(let j=0;j<4;j++)line([x+dir*6,99+j*9,x+dir*21,94+j*9,x+dir*40,96+j*9],'#5c4a38',2)
    }
    label('G U',109,167,23,'#f4c889',77,'bold Georgia')
    label('SCHOOL OF',334,74,25,'#a4cdff',280)
    label('Architecture',334,126,45,'#fff2ce',298,'italic Georgia')
    line([219,163,459,163],'#b49157',2)
    label('N I G H T   L E C T U R E S',334,189,17,'#e1bf8d',273)
  },
  leaded({c,fill,random,line}){
    fill('#442e2c')
    for(let i=-1;i<27;i++)for(let j=-1;j<20;j++){
      if((i+j)%2)continue
      const x=21*i,y=14*j
      const q=.72+.22*Math.sin(.19*i)+random()*.32
      const tint=(a,b,d)=>'rgb('+[a,b,d].map(v=>Math.floor(v*q)).join(',')+')'
      line([x,y-13.5,x+20,y,x,y+13.5,x-20,y],
        j<2||j>16?tint(157,77,38):i%6===0&&j%6===0?tint(149,148,114):tint(255,206,119),1,true)
      line([x-18,y-.2,x,y-12,x+17,y-.3],'#fffac766',1.7)
    }
    for(let i=0;i<3;i++)line([i*5,15,512-i*5,15,512-i*5,239,i*5,239,i*5,15],'#503b2b',2)
  },
  recital({c,fill,line,label}){
    fill('#142e37')
    for(let j=0;j<40;j++){
      const a=j*Math.PI/39
      line([125+50*Math.cos(a),158-50*Math.sin(a),125+96*Math.cos(a),158-129*Math.sin(a)],j%2?'#ddb45f':'#a47544',2.6)
    }
    for(let i=0;i<3;i++){
      c.beginPath()
      c.ellipse(128+i*24,154-i*13,15,10,-.4,0,Math.PI*2)
      c.fillStyle='#fff3cb'
      c.fill()
      line([142+i*24,150-i*13,142+i*24,86-i*13],'#fff3cb',3)
    }
    label('P A R K   S E R I E S',365,52,19,'#fabc74',232)
    label('Moonlight',365,107,51,'#fff4db',245,'bold Georgia')
    label('Recitals',365,155,45,'#ffe9bf',221,'bold Georgia')
    line([19,186,493,186],'#e1be76',3)
    label('FRIDAYS   /   8 PM    •    FREE  ADMISSION',256,217,21,'#ffdd99',454)
  },
  afterHours({c,fill,label,line,random}){
    fill('#303440')
    for(let j=0;j<21;j++)line([0,j*13,512,j*13],'#111722',3)
    label('GNB   /   NIGHT   DEPOSIT',256,33,24,'#e1c48b',474)
    c.translate(258,133)
    c.rotate(.08)
    for(let i=0;i<480;i++){
      const x=random()*492-246,y=random()*132-57
      c.fillStyle=random()<.6?'#da4840':'#0c1e2a'
      c.fillRect(x,y,random()*4,random()*4)
    }
    line([-250,44,-167,-70,-98,-54,-116,-87,180,-58,235,-15,158,7,224,36,148,41,-149,82,-107,47],'#752645',8,true)
    for(let j=0;j<29;j++){
      const x=random()*345-182
      line([x,30,x+random()*3,47+random()*68],j%4?'#bb3442':'#7dcace',1.3+random()*3)
    }
    for(const [x,y,color] of [[0,9,'#081624'],[2,4,'#57d3cf'],[-1,-2,'#f9db9a']])
      label('AFTER DARK',x,y,72,color,403,'italic 900 Arial')
    line([-204,64,109,39,-94,65,211,38],'#ff685b',5)
    label('G C   2 7',198,75,15,'#fff6e3',81,'bold monospace')
  },
  rose({c,fill,line,random}){
    fill('#211e2e')
    c.translate(256,128)
    c.scale(2,1)
    c.strokeStyle='#a09280'
    c.lineWidth=1.2
    for(let i=1;i<=4;i++)c.strokeRect(-128+i*2,-128+i*2,256-4*i,256-4*i)
    function jewel(x,y,r,color){
      c.fillStyle=color
      c.beginPath()
      c.arc(x,y,r,0,Math.PI*2)
      c.fill()
      c.stroke()
    }
    for(const [r,color] of [[118,'#7d7266'],[111,'#201830'],[98,'#0e2337'],[78,'#39243d']])jewel(0,0,r,color)
    for(let j=0;j<16;j++){
      c.rotate(Math.PI/8)
      line([0,-23,-13,-68,0,-90,13,-68,0,-23],j%2?'#bb395f':'#3068ca',1,true)
      line([0,-23,-13,-68,0,-90,13,-68,0,-23],'#edba75',1.3)
      line([-7,-55,0,-79,7,-55,0,-39],'#ffe8a1',1,true)
      jewel(0,-99,6,'#ff9c5a')
      c.rotate(Math.PI/16)
      jewel(0,-81,8,'#4ac4e3')
      jewel(0,-81,4,'#ccefff')
      line([0,-67,6,-46,0,-24,-6,-46],'#638ce6',1,true)
      c.rotate(-Math.PI/16)
    }
    jewel(0,0,24,'#552e61')
    jewel(0,0,18,'#bb3847')
    jewel(0,0,11,'#ffd975')
    c.fillStyle='#130d243d'
    for(let i=0;i<2500;i++)c.fillRect(random()*256-128,random()*256-128,1.6,1)
  },
  mosaic({c,fill,line,random}){
    fill('#11162c')
    const hues=['#3081cb','#6f548e','#ffdba1','#99e2d6','#a23b49','#dec393']
    for(let i=-1;i<19;i++)for(let j=-1;j<32;j++){
      if((i+j)%2)continue
      const x=i*30,y=j*9
      const key=Math.abs(i-9)%6
      const color=hues[(key+Math.floor(random()*2)+Math.floor(j/6))%6]
      line([x,y-8,x+26,y,x,y+8,x-26,y],color,1,true)
      line([x-17,y,x,y-5,x+19,y],'#fff7d788',1.46)
    }
    for(const x of [14,34,478,498])line([x,0,x,256],'#262035',6)
    for(let j=0;j<3;j++){
      const y=49+76*j
      for(let i=-1;i<=1;i++){
        const x=256+136*i
        line([x,y-36,x+64,y,x,y+36,x-64,y,x,y-36],'#e7be74',3)
        line([x,y-27,x+39,y,x,y+27,x-39,y],'#172244',1,true)
        line([x,y-21,x+29,y,x,y+21,x-29,y],'#ffd592',1,true)
        line([x,y-11,x+17,y,x,y+11,x-17,y],'#c93048',1,true)
      }
    }
  },
  depths({c,fill,label,line,random}){
    const sea=c.createLinearGradient(0,0,0,256)
    sea.addColorStop(0,'#1986a2')
    sea.addColorStop(1,'#10203e')
    fill(sea)
    for(let i=0;i<28;i++){
      const x=520*random(),w=30*random()
      line([x,0,x+w,0,x-85,230,x-136,256],'#c8fff610',1,true)
    }
    for(let i=0;i<320;i++){
      c.fillStyle='#bdf3ef83'
      c.fillRect(512*random(),256*random(),2,2)
    }
    label('DEEP TIME',256,92,73,'#d9f5ec',447,'bold Georgia')
    line([51,148,466,148],'#ffe7ac',2)
    label('THE  OCEAN  GALLERIES',256,175,25,'#d6f8ff',439)
    label('GOTHAM MUSEUM    /    LEVEL 2',256,218,18,'#ffe9bc',441)
  },
  canopy({c,fill,line,random}){
    const g=c.createLinearGradient(0,0,0,256)
    g.addColorStop(0,'#11394b')
    g.addColorStop(.39,'#538d8b')
    g.addColorStop(.88,'#dbcd84')
    g.addColorStop(1,'#133c32')
    fill(g)
    for(let i=0;i<50;i++){
      const x=random()*520,y=230-random()*180,k=i<23?'#21403970':'#132c2bba'
      line([x,256,x+7,y],k,3)
      for(let j=0;j<7;j++){
        c.save()
        c.translate(x+7,y)
        c.rotate((j-3)*.57)
        line([0,0,-8,-24,1,-50-random()*15,6,-20],k,1,true)
        c.restore()
      }
    }
  },
  orchid({c,fill,line,label}){
    fill('#112e2b')
    for(const [x,y,t] of [[69,117,-.7],[451,52,.4],[30,6,.6],[483,218,.1],[105,244,1]]){
      c.save()
      c.translate(x,y)
      c.rotate(t)
      for(let i=0;i<5;i++){
        c.rotate(Math.PI*.4)
        c.beginPath()
        c.ellipse(0,-36,28,48,.12,0,Math.PI*2)
        c.fillStyle=i%2?'#ff8da7':'#fecebb'
        c.fill()
        for(let k=-2;k<=2;k++)line([0,0,k*8,-49],t<.3?'#da5d7b':'#f9ede3',1)
      }
      c.fillStyle='#ffcb53'
      c.fillRect(-7,-6,14,12)
      c.restore()
    }
    label('NIGHT BLOOM',256,110,39,'#fff4c9',319,'bold Georgia')
    label('O R C H I D   S H O W',256,157,17,'#ffd6e0',238)
    line([164,184,348,184],'#d3b175')
    label('CONSERVATORY  /  EAST WING',256,209,12,'#e3f3cc',244)
  },
  palmGlass({c,fill,line,random}){
    const g=c.createRadialGradient(256,273,7,256,248,270)
    for(const [k,a] of [[0,'#ffefac'],[.24,'#9fd6a1'],[.62,'#1f7776'],[.91,'#225467'],[1,'#163f4f']])g.addColorStop(k,a)
    fill(g)
    for(let i=0;i<500;i++){
      const x=random()*512,y=random()*246
      line([x,y,x+random()*7,y+1],'#d3fded24',.4+random()*2)
    }
    c.translate(256,256)
    c.rotate(-Math.PI*.5)
    for(let j=0;j<24;j++){
      line([0,0,0,-268],'#0e223990',1.7)
      line([0,-106,9,-184,0,-221,-9,-184,0,-106],'#ffe19960',1)
      c.rotate(Math.PI/24)
    }
    for(const r of [44,101,160,203,211,236]){
      c.strokeStyle='#12353af0'
      c.lineWidth=2
      c.beginPath()
      c.arc(0,0,r,0,Math.PI*2)
      c.stroke()
    }
  },
  admittance({c,fill,line,label}){
    fill('#1b2427')
    line([13,244,13,12,498,12,498,244,12,244],'#cb995a',6)
    label('ARKHAM',256,71,76,'#f2e3c1',397,'bold Georgia')
    label('A S Y L U M',256,136,29,'#caa666',336)
    line([45,169,467,169],'#b8935b',2)
    label('VISITORS   •   SIGN IN',256,205,33,'#f2e3c1',409)
  },
  asylumSeal({c,fill,label,line}){
    fill('#223537')
    c.translate(256,128)
    c.scale(2,1)
    for(let i=0;i<36;i++){
      line([0,-85,-11,-99,0,-108,11,-99,0,-85],'#c3af78',2)
      c.rotate(Math.PI/18)
    }
    for(const r of [70,76,112,119]){
      c.beginPath()
      c.arc(0,0,r,0,Math.PI*2)
      c.strokeStyle='#d6c38c'
      c.lineWidth=r%2?2:4
      c.stroke()
    }
    label('A',0,-9,111,'#dfcf9e',104,'bold Georgia')
    label('1 8 5 2',0,45,13,'#d6c38c',82)
  },
  heraldry({c,fill,line,label}){
    fill('#1d262f')
    for(const a of [8,15]){
      c.strokeStyle=a>8?'#8b6b42':'#dbbb7e'
      c.lineWidth=2
      c.strokeRect(a,a,512-a*2,256-a*2)
    }
    for(const k of [-1,1]){
      c.save()
      c.translate(256,128)
      c.scale(k,1)
      for(let i=0;i<8;i++){
        const x=128+i*6,y=i*21-72
        line([x,y,x+15,y-16,x+36,y-19,x+20,y-4,x,y],'#a47d4a',1,true)
        line([x,y,x-11,y-14,x-23,y-16,x-18,y-5,x,y],'#dab97c',1,true)
      }
      c.restore()
    }
    line([156,40,356,40,338,149,298,193,256,219,214,193,174,149,156,40],'#c9a169',5)
    label('W',256,117,122,'#ebd5a2',166,'bold Georgia')
    label('✦',256,178,26,'#ebd5a2',48)
  },
  parlour({c,line,fill,random}){
    const bg=c.createRadialGradient(257,61,8,257,115,300)
    bg.addColorStop(0,'#ffde8f')
    bg.addColorStop(.42,'#cf8a45')
    bg.addColorStop(1,'#241522')
    fill(bg)
    for(const i of [0,1,2,3]){
      c.fillStyle='#532b2070'
      c.fillRect(0,22+i*48,512,4)
    }
    c.fillStyle='#3a201e'
    c.fillRect(188,161,142,76)
    c.fillRect(180,150,158,11)
    line([210,232,217,184,261,172,298,185,304,232],'#d67741',1,true)
    for(let i=0;i<14;i++){
      const x=225+random()*62
      line([x-6,232,x+1,201+random()*22,x+5,232],'#ffc55c',1,true)
    }
    for(const j of [0,1]){
      c.save()
      if(j){c.translate(512,0);c.scale(-1,1)}
      c.fillStyle='#4e2a24'
      c.fillRect(32,56,104,177)
      for(let i=0;i<4;i++)for(let k=0;k<10;k++){
        c.fillStyle=['#905e31','#82513d','#45232a','#6a4432'][Math.floor(random()*4)]
        c.fillRect(37+9.5*k,64+i*41,9,36)
      }
      line([0,0,149,0,126,61,44,128,89,256,0,256],'#541e1f',1,true)
      for(let i=1;i<5;i++)line([i*31,0,9*i,126,21*i,256],'#873e37',3)
      line([0,129,44,129],'#dba366',4)
      c.restore()
    }
    line([256,0,256,63,194,80,318,80,256,63],'#59301f',4)
    for(let j=-3;j<=3;j++){
      const x=256+j*19
      line([x,78,x,63],'#ffeab3',6)
      line([x,62,x,54],'#fffced',4)
    }
  },
  tickets({c,fill,label,line}){
    fill('#670b30')
    c.lineWidth=3
    c.strokeStyle='#ffda8b'
    c.strokeRect(14,14,484,228)
    label('✦   SKY  WHEEL   ✦',256,41,25,'#ffc88a',405,'bold Georgia')
    label('TICKETS',256,116,99,'#fff6c7',454,'bold Georgia')
    line([48,174,464,174],'#ffca70',2)
    label('ONE TURN   •   $5',256,206,24,'#ffd3b0',373)
  },
  midway({c,fill,label,line}){
    fill('#241533')
    for(let i=0;i<12;i++){
      c.strokeStyle=i%2?'#ff3163':'#ffcb62'
      c.lineWidth=i%2?7:3
      c.beginPath()
      c.moveTo(14,207-i*12)
      c.quadraticCurveTo(256,89-i*12,498,207-i*12)
      c.stroke()
    }
    c.fillStyle='#191936'
    c.fillRect(18,84,476,121)
    label('ARCADE',256,151,107,'#ff436c',446)
    label('ARCADE',256,144,107,'#fff6be',446)
    label('★    A M U S E M E N T    M I L E    ★',256,227,19,'#ffad6d',450)
  },
  games({c,fill,line,label,random}){
    fill('#150c2a')
    for(let i=0;i<92;i++){
      c.fillStyle='#ffefab'
      c.fillRect(random()*512,random()*256,2,2)
    }
    c.fillStyle='#ff6c6a'
    c.beginPath()
    c.arc(128,104,69,0,Math.PI*2)
    c.fill()
    for(let i=0;i<13;i++)line([38,105+i*6,213,105+i*6],'#431846',3)
    line([0,74,21,120,117,142,201,82,255,125,255,256,0,256],'#371951',1,true)
    line([0,256,120,139,141,139,250,256],'#0a0d23',1,true)
    for(let j=0;j<6;j++)line([125,140+j*j*3,130,146+j*j*3],'#ffc265',5)
    label('MIDNIGHT',128,49,40,'#ffffff',224)
    label('TURBO',128,83,34,'#ffeb7b',222)
    const inks=['#ffffbf','#8dffdb','#85dfff','#f996fb']
    for(let i=0;i<4;i++)for(let j=0;j<5;j++){
      const x=275+j*45,y=72+i*27
      c.fillStyle=inks[i]
      for(let a=0;a<5;a++)c.fillRect(x+a*6,y+Math.abs(a-2)*4,5,11)
    }
    label('STAR BEAT',383,33,34,'#7dfffa',226)
    line([374,237,390,189,404,237,390,231],'#fc345e',1,true)
    for(let j=0;j<5;j++)line([390,179-j*16,390,165-j*16],'#ffffff',2)
    for(let y=0;y<256;y+=4)line([0,y,512,y],'#180b242e',1)
  },
  prizes({fill,label,line}){
    fill('#221322')
    label('G A M E S   ★   P R I Z E S   ★   O P E N   L A T E',256,65,41,'#ffe1a1',495)
    line([18,17,494,17],'#f35b81',3)
    line([18,112,494,112],'#f35b81',3)
    label('T O K E N S',256,191,48,'#ff85ab',461)
  },
  regatta({c,line,fill,label}){
    fill('#17273f')
    for(const r of [94,104,113]){
      c.strokeStyle=r===104?'#be5b42':'#ecce98'
      c.lineWidth=r===104?7:3
      c.beginPath()
      c.ellipse(256,128,r*2,r,0,0,Math.PI*2)
      c.stroke()
    }
    line([252,50,252,151,161,151],'#fff2cd',1,true)
    line([261,77,332,151,261,151],'#ea5446',1,true)
    line([146,158,361,158,320,179,182,179],'#f4d9a0',1,true)
    label('R',127,117,35,'#ffcd76',52,'bold Georgia')
    label('Y C',382,117,27,'#ffcd76',82,'bold Georgia')
    for(const i of [-1,0,1])line([214+i*55,191,254+i*55,191],'#85dad4',5)
  },
  sailings({c,line,fill,label}){
    fill('#171f2b')
    label('N E X T   D E P A R T U R E S',256,27,26,'#b3e8ff',445)
    for(let j=0;j<4;j++){
      const y=79+46*j
      line([18,y-24,494,y-24],'#9bb8b5',1)
      label(['21:45','22:12','22:25','23:00'][j],81,y,29,'#ffb151',107)
      label(['SOMERSET','TRICORNER','PORT ADAMS','BRISTOL'][j],279,y,28,'#ffe0a6',219)
      label('0'+[2,3,1,2][j],446,y,25,'#96e9fe',64)
    }
    for(let j=0;j<128;j++)line([0,2*j,512,2*j],'#00000021',1)
  },
  meridian({c,fill,label,line,random}){
    fill('#071830')
    for(let i=0;i<640;i++){
      c.fillStyle=i%7?'#7c99b7':'#ffcd8e'
      const r=random()**4*2.6+.67
      c.fillRect(random()*512,random()*256,r,r)
    }
    c.lineWidth=2
    c.strokeStyle='#b6894b'
    for(const r of [56,83,111,117])for(const u of [0,.4]){
      c.beginPath()
      c.ellipse(256,128,r*(2-u),r,0,0,Math.PI*2)
      c.stroke()
    }
    line([55,105,111,122,139,94,189,112,234,162,261,134,189,112],'#c7eafa',2)
    for(const [x,y] of [[55,105],[111,122],[139,94],[189,112],[234,162],[261,134]]){
      c.fillStyle='#ecfbff'
      c.beginPath()
      c.arc(x,y,5,0,Math.PI*2)
      c.fill()
    }
    const cove=c.createRadialGradient(292,102,1,366,148,91)
    cove.addColorStop(0,'#fff4a3')
    cove.addColorStop(.36,'#ffa451')
    cove.addColorStop(.86,'#b73855')
    cove.addColorStop(1,'#5d3062')
    c.fillStyle=cove
    c.beginPath()
    c.arc(342,129,47,0,Math.PI*2)
    c.fill()
    c.strokeStyle='#ffedba'
    c.lineWidth=5
    c.beginPath()
    c.ellipse(342,129,91,11,-.36,0,Math.PI)
    c.stroke()
    label('S H E L D O N',222,202,17,'#ffecc5',172,'bold Georgia')
  },
  zodiac({c,fill,line,label,random}){
    fill('#102037')
    for(let i=0;i<600;i++){
      c.fillStyle=i%3?'#567285':'#8ab1cb'
      c.fillRect(random()*512,random()*256,2,1)
    }
    for(const [j,shape] of [
      [46,51,108,121,169,133,205,93,180,175,116,205,142,145,108,121],
      [51,129,77,72,136,89,199,56,153,146,171,186],
      [54,70,165,62,151,120,121,125,97,132,73,198,192,176,151,120],
      [58,135,91,76,119,145,157,104,204,170]
    ].entries()){
      c.save()
      c.translate(j*128,0)
      c.scale(.5,1)
      c.strokeStyle='#ab8349'
      c.lineWidth=3
      c.strokeRect(9,7,238,241)
      line(shape,'#82b9ff',1.9)
      for(let n=0;n<shape.length;n+=2){
        const x=shape[n],y=shape[n+1]
        line([x-6,y,x+6,y],'#c8e4ff',2)
        line([x,y-9,x,y+9],'#c8e4ff',1.9)
        c.fillStyle='#ffdf99'
        c.beginPath()
        c.arc(x,y,4,0,Math.PI*2)
        c.fill()
      }
      label(['URSA','DRACO','ORION','CYGNUS'][j],128,222,17,'#ffdc93',201,'bold Georgia')
      c.restore()
    }
  },
  catchOfTheDay({c,fill,label,line}){
    fill('#0c3042')
    for(let i=0;i<5;i++)for(let j=0;j<14;j++){
      c.strokeStyle=i%2?'#55999c':'#30667a'
      c.lineWidth=3
      c.beginPath()
      c.arc(j*40,174+16*i,21,.32,Math.PI-.32)
      c.stroke()
    }
    c.fillStyle='#f96746'
    c.beginPath()
    c.arc(256,153,106,0,Math.PI*2)
    c.fill()
    c.fillStyle='#fff1c2'
    c.beginPath()
    c.moveTo(96,151)
    c.quadraticCurveTo(214,57,352,141)
    c.lineTo(429,95)
    c.lineTo(416,143)
    c.lineTo(436,195)
    c.lineTo(349,160)
    c.quadraticCurveTo(224,242,96,151)
    c.fill()
    line([201,120,210,147,204,182],'#245168',7)
    c.fillStyle='#245168'
    c.beginPath()
    c.arc(151,146,8,0,Math.PI*2)
    c.fill()
    label('W H A R F    N° 8',262,147,15,'#182934',90)
  },
  catches({fill,label,line}){
    fill('#072431')
    label('S H E L L F I S H',256,49,34,'#96efcc',355)
    label('DAY BOATS   /   GOTHAM BAY',256,93,21,'#ffcf81')
    line([26,127,486,127],'#f9cb77',4)
    label('F R E S H   F I S H',256,173,34,'#ffe8ba')
    label('LOCAL   •   LANDED DAILY',256,208,22,'#73cede')
  },
  railWorks({c,fill,label,line}){
    fill('#33242b')
    c.strokeStyle='#f4ac61'
    c.lineWidth=4
    c.strokeRect(14,14,484,228)
    label('T R I C O R N E R',256,67,45,'#ffdb96',438,'bold Georgia')
    label('ENGINE WORKS',256,147,51,'#fff1d6',422,'bold Georgia')
    line([69,203,162,203],'#c07743',3)
    line([350,203,443,203],'#c07743',3)
    label('EST.   1894',256,205,22,'#ffa458',142,'bold Georgia')
  },
  stalls({c,fill,label,line}){
    fill('#243344')
    for(let j=0;j<8;j++){
      const x=(j%4)*128,y=Math.floor(j/4)*128
      line([x+10,y+7,x+118,y+7,x+118,y+121,x+10,y+121,x+10,y+7],'#d6a759',3)
      label('0'+(j+1),x+64,y+70,66,'#ffedb9',96,'bold Georgia')
    }
  },
  crane({c,fill,label,line}){
    fill('#3e2720')
    label('D I X O N',256,80,87,'#ffde96',408)
    label('STEEL   &   SHIP',256,166,36,'#ffbd79')
    for(let i=0;i<14;i++)line([22+33*i,234,42+33*i,209],'#ffe182',14)
  },
  port({c,fill,label,line}){
    fill('#123348')
    for(let i=0;i<5;i++)line([0,23+i*22,224-i*43,23+i*22],'#75d4c5',4)
    for(let i=0;i<5;i++)line([512,23+i*22,288+i*43,23+i*22],'#75d4c5',4)
    label('P  A',256,106,103,'#fff4d8',238,'bold Georgia')
    label('C O A S T   L I N E',256,195,33,'#95ead9')
    line([49,229,463,229],'#e8b665',4)
  },
  portSeal({c,fill,line}){
    fill('#1c3040')
    c.save()
    c.scale(2,1)
    c.strokeStyle='#f9de9f'
    for(const r of [111,103,17]){
      c.lineWidth=r===17?9:4
      c.beginPath()
      c.arc(128,r===17?57:128,r,0,2*Math.PI)
      c.stroke()
    }
    line([128,74,128,208],'#ffc667',11)
    line([84,95,171,95],'#ffc667',9)
    c.beginPath()
    c.arc(128,129,72,.25,Math.PI-.25)
    c.lineWidth=11
    c.stroke()
    for(const k of [-1,1])line([128+k*72,131,128+k*81,167,128+k*49,154],'#f8d789',1,true)
    c.restore()
  },
  customs({fill,label,line}){
    fill('#1d3e3b')
    label('BONDED STORE',256,90,56,'#f2e0ad')
    line([55,146,458,146],'#c7894d',6)
    label('PORT OF SOMERSET',256,192,31,'#e7deb9')
  },
  utility({c,fill,label,line}){
    fill('#132332')
    c.strokeStyle='#ffb356'
    c.lineWidth=5
    c.beginPath()
    c.arc(120,128,91,0,Math.PI*2)
    c.stroke()
    line([112,49,68,144,124,132,92,206,179,104,115,113,156,49],'#ffcd65',1,true)
    label('G L & P',351,99,57,'#fff7da',228)
    label('TURBINE  HALL',352,158,26,'#ffd79b',218)
    line([248,192,455,192],'#ad7351',5)
  },
  restricted({c,label,fill,line}){
    fill('#171d24')
    c.fillStyle='#e6bb6b'
    c.fillRect(13,12,486,88)
    label('B L A C K G A T E',256,59,49,'#211f1e')
    label('STOP FOR INSPECTION',256,149,41,'#ffdfbf')
    for(let i=0;i<15;i++){
      const x=18+31*i
      line([x,228,x+21,192],'#e6bb6b',12)
    }
  },
  aerodrome({c,fill,label,line}){
    fill('#0c2f4d')
    for(let i=0;i<6;i++)line([0,218-i*14,111-i*9,211-i*14,186,151,293,151,405,218-i*14,512,221-i*14],i%2?'#41bfd3':'#235586',7)
    line([100,166,216,89,248,24,265,24,296,89,413,166,401,177,279,137,269,196,303,218,259,210,213,218,244,196,231,137,111,177],'#f2ffff',1,true)
    label('G   W',91,66,57,'#ffdd82',129)
    label('3 4',432,66,49,'#ffdd82',116)
  },
  maintenance({c,fill,label,line}){
    fill('#112438')
    for(let i=0;i<2;i++){
      const x=128+i*256
      label(i?'02':'01',x,115,147,'#fff1b4',219)
      label(i?'AIR FREIGHT':'MAINTENANCE',x,209,23,'#9cd6f9',221)
      line([x-104,24,x+104,24],'#638eb3',6)
    }
  },
  // Two vending faces share a cell and a material with the other signs.
  // Price rails and the catches are legible from the pump lane.
  vending({c,fill,line,label}){
    fill('#0e1522')
    const colors=['#c63934','#f0bc4a','#2b9995','#d85d39','#4e72be','#a9cf36','#8f466c','#b9d2dd']
    for(let i=0;i<2;i++){
      const x=256*i
      label(i?'I C E   C O L D':'SNACKS',x+108,19,17,i?'#8cdbff':'#ffc46b',180)
      line([x+12,30,x+201,30],'#fff5c4',3)
      for(let j=0;j<5;j++){
        const y=66+42*j
        for(let k=0;k<7;k++){
          const u=x+15+26*k
          const ink=colors[(i?j+Math.floor(k/2):k*3+j*5)%8]
          const g=c.createLinearGradient(u,0,u+22,0)
          g.addColorStop(0,'#322232')
          g.addColorStop(.23,ink)
          g.addColorStop(.55,ink)
          g.addColorStop(.96,'#292334')
          c.fillStyle=g
          c.fillRect(u,y-31,22,30)
          c.fillStyle='#f6ebd2'
          c.fillRect(u+2,y-32,17,2)
          c.fillRect(u+5,y-25,2,12)
          if(i)line([u+3,y-11,u+11,y-16,u+19,y-12],'#e2f3eb',3)
          else label('G',u+12,y-17,13,'#fee8d1')
          c.fillStyle='#a9b1b6'
          c.fillRect(u+3,y+2,13,4)
        }
        line([x+12,y,x+200,y],'#8596ab',2)
      }
      c.fillStyle='#394354'
      c.fillRect(x+203,34,41,202)
      label('1.50',x+223,74,12,'#b1ffc7')
      for(let d=0;d<12;d++){
        c.fillStyle=d===11?'#7fde8f':'#cacfd2'
        c.fillRect(x+209+d%3*11,88+12*Math.floor(d/3),7,8)
      }
      line([x+210,153,x+237,153],'#0a0b12',7)
      line([x+211,184,x+235,184],'#ffcb72',4)
    }
  },
  fuel({c,fill,label,line}){
    fill('#252b32')
    c.fillStyle='#14151a'
    c.fillRect(5,8,502,237)
    for(const [i,sale] of ['068.42','042.60'].entries()){
      const y=26+i*109
      c.fillStyle='#9dd8d0'
      c.fillRect(21,y,317,90)
      c.fillStyle='#d6fff2'
      c.fillRect(23,y+2,313,4)
      label(sale,181,y+48,80,'#102628',286,'bold monospace')
      label(i?'LITRES':'SALE',420,y+36,35,'#e2f4ed',120)
      line([363,y+65,475,y+65],i?'#ffc451':'#e84b35',6)
    }
  },
  service({c,fill,label,line}){
    fill('#121f26')
    c.strokeStyle='#f29554'
    c.lineWidth=4
    c.strokeRect(8,7,496,151)
    c.strokeRect(8,181,496,68)
    label('P O R T   A D A M S',219,53,48,'#ffd98f',365)
    label('GASOLINE    •    24 HR',219,114,33,'#ffffff',354)
    label('24   HOUR   SERVICE',256,216,42,'#ffdc9c',418)
    for(const y of [18,64]){
      line([414,y,441,y,477,y+40,441,y+80,414,y+80,449,y+40],'#fd6549',1,true)
    }
  },
  gates({c,fill,label,line}){
    fill('#0a213a')
    for(const [i,text] of ['Departures   A · B','Arrivals   /   Taxis','Departures   C · D'].entries()){
      const y=43+i*85
      c.fillStyle=i===1?'#77ecbe':'#ffce69'
      c.fillRect(12,y-30,64,60)
      label(String(i+1),44,y+1,49,'#14314a')
      label(text,267,y+1,38,'#f4f7ff',332)
      line([438,y,493,y,474,y-19,493,y,474,y+19],'#ffdf96',6)
    }
  },
  terminal({fill,label,line,c}){
    fill('#111f2b')
    c.fillStyle='#dc8234'
    c.fillRect(0,0,512,64)
    label('TRICORNER   /   FREIGHT',256,34,46,'#1f2023',478,'900 Arial')
    label('PORT OF GOTHAM',256,98,46,'#ffdf9c',460)
    for(const [i,road] of ['Tricorner Yards','Cargo Avenue'].entries()){
      const y=128+64*i
      c.fillStyle='#074f44'
      c.fillRect(0,y,512,64)
      c.strokeStyle='#bce2c5'
      c.lineWidth=1.5
      c.strokeRect(6,y+5,500,54)
      label(road,236,y+34,42,'#fffef0',333)
      line([461,y+13,461,y+49,447,y+31,461,y+49,475,y+31],'#fffef0',6)
    }
  },
  gateNumbers({fill,label,c}){
    fill('#df893a')
    for(let i=0;i<8;i++){
      const x=i%4*128,y=i<4?0:128
      c.fillStyle='#102332'
      c.fillRect(x+6,y+6,116,116)
      label(i===7?'EXIT':'0'+(i+1),x+64,y+68,94,'#f6f3e8',105)
    }
  },
  terminalGlass({fill,c,random}){
    fill('#1f2934')
    for(let i=0;i<12;i++)for(let j=0;j<5;j++){
      const x=i*42.67,y=j*51.2
      const glaze=c.createLinearGradient(x,y,x+9,y+50)
      const lit=random()>.42
      glaze.addColorStop(0,lit?'#ffdb9b':'#48617a')
      glaze.addColorStop(1,lit?'#996841':'#273241')
      c.fillStyle=glaze
      c.fillRect(x+2,y+2,38,46)
      c.fillStyle='rgba(30,27,24,.36)'
      for(let a=0;a<6;a++)c.fillRect(x+3+35*random(),y+48,1,-random()*23)
    }
  },
  radiator({fill,line,c}){
    fill('#070e19')
    for(let y=0;y<260;y+=23){
      for(let x=y%2?0:15;x<530;x+=30){
        line([x-14,y+5,x-8,y-5,x+8,y-5,x+14,y+5],'#515965',3)
        line([x-14,y+5,x-8,y+16,x+8,y+16,x+14,y+5],'#25313e',4)
      }
    }
    const g=c.createLinearGradient(0,0,0,256)
    g.addColorStop(0,'#030609d9')
    g.addColorStop(.48,'#17192511')
    g.addColorStop(1,'#020205d9')
    fill(g)
    c.strokeStyle='#949fa9'
    c.lineWidth=19
    c.strokeRect(6,6,500,244)
  },
  projector:art=>headlamps(art,false),
  running:art=>headlamps(art,true),
  // One 512 x 256 cell, six separate lenses. X runs from the boot
  // seam to the outside of the bumper, mirrored on the opposite wing.
  tailglass({c,fill,line}){
    fill('#15181e')
    for(let type=0;type<6;type++){
      c.save()
      c.translate(type%2*256+5,Math.floor(type/2)*85+5)
      c.beginPath()
      c.rect(0,0,246,75)
      c.clip()
      const lens=c.createLinearGradient(0,0,0,75)
      for(const [t,col] of [[0,'#35101b'],[.32,'#851622'],[.54,'#480818'],[1,'#270911']])lens.addColorStop(t,col)
      c.fillStyle=type===3?'#0d121b':lens
      c.fillRect(0,0,246,75)
      function rail(points,width=8){
        line(points,'#340b12',width+5)
        line(points,'#bd2122',width)
        line(points,'#ff6247',width*.43)
        line(points,'#ffb196',1)
      }
      function cells(x,y,w,h,n,tint){
        c.fillStyle='#20141c'
        c.fillRect(x-2,y-2,w+4,h+4)
        for(let i=0;i<n;i++){
          const a=x+w*i/n
          c.fillStyle=tint
          c.fillRect(a,y,w/n-1,h)
          c.fillStyle='#ffede88a'
          c.fillRect(a+1,y+h*.23,w/n-3,2)
          c.fillStyle='#22081965'
          c.fillRect(a,y+h*.78,w/n-1,h*.22)
        }
      }
      if(type===0){
        for(const y of [10,29])rail([8,y,142,y,166,y+6,248,y+6])
        cells(7,48,118,16,17,'#a39e9a')
        cells(139,53,109,12,14,'#c8362e')
      }else if(type===1){
        for(let i=0;i<3;i++){
          const x=6+i*79
          cells(x,8,72,58,9,['#ab2626','#b5bec1','#eb892b'][i])
          for(let j=1;j<=5;j++)line([x,8+j*9,x+72,8+j*9],'#2209127c',2)
        }
      }else if(type===2){
        cells(27,27,103,20,11,'#d4bcb1')
        cells(137,27,92,20,10,'#aa2424')
        rail([214,62,30,62,10,39,30,13,253,13],13)
      }else if(type===3){
        for(const x of [36,100]){
          for(const [r,color] of [[35,'#5f151d'],[31,'#b12320'],[26,'#fc593c'],[21,'#521523'],[14,'#220c14'],[8,'#a89d98']]){
            c.fillStyle=color
            c.beginPath()
            c.ellipse(x,37,r*.85,r,0,0,Math.PI*2)
            c.fill()
          }
        }
        for(let i=0;i<6;i++)rail([144+i*16,60,155+i*16,14],6)
      }else if(type===4){
        cells(118,27,127,20,16,'#af2924')
        cells(11,25,62,25,10,'#bdb4af')
        rail([246,62,114,62,84,38,114,12,246,12],12)
        rail([73,61,22,61,6,69],6)
      }else{
        cells(16,44,104,16,13,'#c5bdb2')
        for(let j=0;j<3;j++)rail([9,10+j*11,153-j*6,10+j*11,184-j*6,66],7)
        cells(193,9,54,57,9,'#c32228')
      }
      line([2,5,128,4,224,7],'#ffe5e388',2)
      line([0,72,246,72],'#160f18',4)
      c.restore()
    }
  },
  license({c,fill,line,label}){
    fill('#101317')
    const codes=['KF4 653','7EB 472','3WZ 265','D5W 425','VA8 617','J97 341','PH7 645','53M 448','B32 907']
    for(let i=0;i<codes.length;i++){
      c.save()
      c.translate(i%3*512/3,Math.floor(i/3)*256/3)
      c.scale(1/3,1/3)
      c.fillStyle=i%4?'#c9cecb':'#dfb257'
      c.fillRect(11,9,490,238)
      line([11,45,501,45],i%3?'#264067':'#1f4248',68)
      line([12,229,500,229],i%4?'#cf9e47':'#14213d',22)
      label('G O T H A M',256,45,46,'#efebdf')
      label(codes[i],256,149,122,'#172437',444,'bold monospace')
      for(const x of [52,460]){
        c.fillStyle='#9daabe'
        c.fillRect(x,37,17,17)
      }
      c.restore()
    }
  },
  loading({fill,label,line,c}){
    fill('#38495a')
    for(let i=0;i<24;i++)line([0,i*11,512,i*11],i%2?'#1a2631':'#596375',3)
    c.fillStyle='#1b2630'
    c.fillRect(0,86,512,78)
    for(let i=0;i<5;i++){
      c.fillStyle=i%2?'#4c5c69':'#c68d52'
      c.fillRect(11+i*102,98,81,53)
    }
    label('KEEP  CLEAR',256,212,30,'#e4cfaa')
  },
  parkWest:ctx=>parkPanels(ctx,0),
  parkEast:ctx=>parkPanels(ctx,3),
  parkNorth:ctx=>parkPanels(ctx,6),
  tradeOne:ctx=>shopMarks(ctx,0),
  tradeTwo:ctx=>shopMarks(ctx,8),
  film:ctx=>jackets(ctx,true),
  album:ctx=>jackets(ctx,false),
  samples,
  vestibule:p=>vestibule(p,'hotel'),
  atrium:p=>vestibule(p,'bank'),
  lobby:p=>vestibule(p,'home'),
  directory,standards,bookcases,lintels,carvedDoors,
  iceHouse,backbar,velvet,pantry,greenGrocer,marketHall,foyer,wayfinding
}

const ids=Object.keys(prints)
const rows=Math.ceil(ids.length/columns)
// Coordinates on a printed panel start in its upper left corner.
function panel(key,left,top,right,bottom){
  const i=ids.indexOf(key)
  if(i<0)throw Error('Unknown county mural '+key)
  const x=i%columns,y=Math.floor(i/columns)
  return [(x+left)/columns,1-(y+bottom)/rows,(x+right)/columns,1-(y+top)/rows]
}

export const poster=key=>panel(key,.007,.016,.993,.984)

export function printWindow(key,x,y,w,h){
  return panel(key,x/512,y/256,(x+w)/512,(y+h)/256)
}
export const headlamp=type=>type>=1&&type<=3?'running':'projector'
export const rearLens=type=>printWindow('tailglass',type%2*256+6,Math.floor(type/2)*85+6,244,73)

export function parkingPrint(i){
  const [x,y,u,v]=poster('parking'),m=(x+u)/2
  if(i===0)return [x,y,m-.0016,v]
  const l=m+.0016+((i-1)%2)*.25*(u-x),t=i<=2?v:(v+y)/2-.001
  return [l,t-(v-y)*.483,l+.239*(u-x),t]
}
export function shopPrint(id,art){
  const [x,,u,v]=poster(art??(id<8?'tradeOne':'tradeTwo'))
  const w=1/(columns*4),h=1/(rows*(art?1:2))
  const l=(x+u)*.5+w*((id%4)-2),t=Math.round(v*rows)/rows-(art?0:h*((id>>2)%2))
  return [l+.024*w,t-.976*h,l+.976*w,t-.024*h]
}
export function parkPoster(park){
  const i=parks.indexOf(park)
  const [x,,u,v]=poster(['parkWest','parkEast','parkNorth'][Math.floor(i/3)])
  const d=1/rows
  const top=Math.round(v*rows)/rows-i%3*d/3
  return [x,top-d*.32,u,top-d*.014]
}

export function posterSheet(max){
  const canvas=document.createElement('canvas')
  const scale=max?1:.5
  canvas.width=columns*512*scale
  canvas.height=rows*256*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  function fill(color){c.fillStyle=color;c.fillRect(0,0,512,256)}
  function label(text,x,y,height,color,width=468,font='bold Arial'){
    c.font=font.replace(/([^ ]+)$/,height+'px $1')
    c.fillStyle=color
    c.textBaseline='middle'
    c.textAlign='center'
    c.fillText(text,x,y,width)
  }
  function line(points,color,width=2,solid=false){
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    if(solid){c.fillStyle=color;c.fill()}
    else{c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  }
  for(const [i,id] of ids.entries()){
    c.save()
    c.translate((i%columns)*512,Math.floor(i/columns)*256)
    c.beginPath()
    c.rect(0,0,512,256)
    c.clip()
    prints[id]({c,fill,line,label,random:randomSequence(830+i)})
    c.restore()
  }
  return new Batch('Gotham · landmark artwork',texture(c,4))
}
