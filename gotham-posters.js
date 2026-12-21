import {Batch,texture,randomSequence} from './scenery.js'

// Neighbourhood murals, enamel signs and programme art. Each occupies a
// padded 512 x 256 cell at Max. One shared material, no network requests.
const columns=4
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
  parking({c,fill,label}){
    fill('#114488')
    c.lineWidth=10
    c.strokeStyle='#f7f4e2'
    c.strokeRect(10,10,492,236)
    label('P',108,131,208,'#ffffff',157)
    label('PUBLIC',336,89,66,'#e8f2fe',248)
    label('24 HOURS',336,171,51,'#b3ddfc',247)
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
  }
}

const ids=Object.keys(prints)
const rows=Math.ceil(ids.length/columns)
export function poster(key){
  const i=ids.indexOf(key)
  if(i<0)throw Error('Unknown county mural '+key)
  const x=i%columns,y=Math.floor(i/columns)
  return [(x+.007)/columns,1-(y+.984)/rows,(x+.993)/columns,1-(y+.016)/rows]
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
