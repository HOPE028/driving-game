// Sixteen small enamel symbols. Each hangs over the sidewalk and can
// also appear on the product behind the glass. Keep generous gutters
// between the painted edges for oblique, mipmapped views.
const ground=['#4b2320','#1f283b','#073446','#1e3927','#352037','#24193b','#622416','#183e42',
  '#143a30','#4e1729','#1d2837','#502734','#243247','#6c281a','#184642','#21334d']
const lamps=['#ffc387','#ffde9e','#72e6ff','#c3f688','#ffaed0','#e0a0ff','#ffcf7c','#debc70',
  '#61ffb8','#ffc65b','#fff2bb','#ffd891','#ffc255','#ffa05a','#a3f5c3','#a4e4ff']
const tau=Math.PI*2
export function shopMarks({c,label},start){
  for(let i=0;i<8;i++){
    const id=start+i,ink=lamps[id],dark=ground[id]
    c.save()
    c.translate((i%4)*128+64,Math.floor(i/4)*128+64)
    c.fillStyle=dark
    c.fillRect(-64,-64,128,128)
    c.lineJoin='round'
    c.lineCap='round'
    c.strokeStyle=ink
    c.fillStyle=ink
    c.shadowColor=ink
    c.shadowBlur=5
    function line(...p){
      c.beginPath()
      for(let j=0;j<p.length;j+=2)c.lineTo(p[j],p[j+1])
      c.stroke()
    }
    function oval(x,y,w,h=w,a=0){
      c.beginPath()
      c.ellipse(x,y,w,h,a,0,tau)
      c.stroke()
    }
    c.lineWidth=1.5
    oval(0,0,54)
    c.lineWidth=4
    switch(id){
      case 0:
        line(-23,-5,17,-5,13,19,7,24,-12,24,-20,18,-23,-5)
        line(17,0,28,0,29,10,24,15,16,15)
        line(-29,31,26,31)
        for(const u of [-8,4])line(u,-14,u+3,-21,u,-28,u+3,-35)
        break
      case 1:
        c.lineWidth=2
        for(let i=-2;i<=2;i++)oval(i*12,-25+Math.abs(i)*3,2.2)
        label('H',0,10,57,ink,72,'bold Georgia')
        break
      case 2:
        for(const s of [-1,1]){
          oval(19*s,2,15,13)
          line(32*s,-5,36*s,-15)
        }
        line(-5,1,0,-2,5,1)
        break
      case 3:
        oval(0,-9,33,12)
        line(-31,-6,-29,8,-22,11,17,12,30,6,33,-9)
        line(-30,14,-21,22,20,22,31,14)
        for(const u of [-13,0,13])line(u,-12,u+4,-7)
        break
      case 4:
        for(let j=0;j<6;j++){
          c.rotate(tau/6)
          oval(0,20,8,13)
        }
        oval(0,0,5)
        break
      case 5:
        for(const r of [32,26,14,3])oval(0,0,r)
        break
      case 6:
        line(-24,9,-22,-7,-12,-21,5,-26,24,-20,31,-3,26,9,16,19,0,26,-17,24,-24,9)
        for(const u of [-12,0,12])line(u,-9,u+3,7)
        break
      case 7:
        for(const s of [-1,1]){
          oval(s*15,18,10)
          line(s*9,10,-s*22,-27)
        }
        break
      case 8:
        c.lineWidth=12
        line(-27,0,27,0)
        line(0,-27,0,27)
        break
      case 9:
        oval(0,0,32)
        for(let j=0;j<5;j++){
          c.rotate(tau/5)
          oval(0,-18,6.7)
        }
        break
      case 10:
        for(const s of [-1,1])line(0,-16,15*s,-23,30*s,-24,30*s,18,17*s,18,0,25,0,-16)
        break
      case 11:
        line(-25,-16,25,-16,7,5,7,23,19,27,-19,27,-7,23,-7,5,-25,-16)
        line(8,-8,25,-30)
        break
      case 12:
        line(-20,28,-28,20,5,-9,5,-23,14,-30,15,-15,30,-14,23,-5,10,-4,-20,28)
        break
      case 13:
        line(-28,-19,-9,-26,10,-26,28,-19,0,30,-28,-19)
        line(-22,-10,-4,-15,10,-14,22,-10)
        oval(-8,-2,4)
        oval(5,7,3)
        break
      case 14:
        line(-30,-7,30,-7,22,23,-22,23,-30,-7)
        for(const s of [-1,1])line(20*s,-8,7*s,-28)
        for(const x of [-12,0,12])line(x,1,x,14)
        break
      case 15:
        line(-29,-10,0,-26,29,-10,-29,-10)
        for(const x of [-20,0,20])line(x,-4,x,16)
        line(-30,25,30,25)
    }
    c.restore()
  }
}

// Letterpress jackets and programmes in the two display windows.
export function jackets({c,label,line,random},movie){
  const words=movie?['MIDNIGHT','SILVER CITY','THE PIER','FAR NORTH']:['DUSK','TIDELINE','45 RPM','BLUE']
  for(let i=0;i<4;i++){
    c.save()
    c.translate(i*128,0)
    c.beginPath()
    c.rect(0,0,128,256)
    c.clip()
    const ink=['#ffc390','#89eaf2','#fe98a1','#ccc9fb'][i]
    const dark=['#311822','#102444','#122327','#141730'][i]
    c.fillStyle=dark
    c.fillRect(0,0,128,256)
    if(movie){
      const grad=c.createLinearGradient(0,36,0,191)
      grad.addColorStop(0,dark)
      grad.addColorStop(1,ink)
      c.fillStyle=grad
      c.fillRect(7,7,114,212)
      c.fillStyle=ink
      c.beginPath()
      c.arc(39+i*13,88,27,0,tau)
      c.fill()
      c.fillStyle=dark
      for(let x=6;x<120;x+=9)c.fillRect(x,204,10,-40-random()*85)
      line([26,204,64,147,100,204],ink,1,true)
      line([34,205,64,147,92,205],dark,1,true)
    }else{
      for(let j=0;j<22;j++){
        c.strokeStyle=ink
        c.lineWidth=1+j%3
        c.beginPath()
        c.ellipse(64,123,57-j*2.2,64-j*2.3,j*.24+i*.94,0,tau)
        c.stroke()
      }
    }
    label(words[i],64,29,20,ink,110,'bold Georgia')
    label(movie?'NOW SHOWING':'STEREO',64,221,11,ink,112)
    label(movie?'GOTHAM  •  FILM':'HIGH FIDELITY',64,237,7,'#f0decb',99)
    c.restore()
  }
}

// A second display alongside the enamel emblem, viewed through shop glass.
export function samples({c,label,line}){
  c.fillStyle='#dae7db'
  c.fillRect(0,0,128,256)
  for(const [row,title] of ['E','F P','T O Z','L P E D','P E C F D','E D F C Z P','F E L O P Z D'].entries()){
    label(title,64,[44,94,134,163,185,203,226][row],[69,41,29,21,16,12,10][row],'#182330',102,'bold Helvetica')
  }
  line([14,215,114,215],'#8d3e3c',2)
  c.fillStyle='#282835'
  c.fillRect(128,0,128,256)
  for(let i=0;i<5;i++){
    const y=52+i*36,color=['#506888','#a95343','#b49a63','#485047','#373342'][i]
    c.fillStyle=color
    c.fillRect(140,y,104,33)
    for(let j=0;j<17;j++)line([144+j*6,y,144+j*6,y+33],'#e4cdad66',1)
    for(let j=1;j<=3;j++)line([140,y+j*8,244,y+j*8],'#12162a77',2)
  }
  label('BESPOKE',192,27,16,'#fcd58b',98,'bold Georgia')
  c.fillStyle='#221622'
  c.fillRect(256,0,128,256)
  for(let i=0;i<5;i++)label('HOTEL'[i],320,41+42*i,36,'#fbc971',88,'bold Georgia')
  c.fillStyle='#1b3532'
  c.fillRect(384,0,128,256)
  c.shadowBlur=5
  c.shadowColor='#8dffd3'
  for(let i=0;i<4;i++)label('OPEN'[i],448,55+48*i,35,'#aaf8cb',82)
}
