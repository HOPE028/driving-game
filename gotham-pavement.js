import {Batch,texture} from './scenery.js'
import {highwayLamp,signalMast} from './gotham-lamps.js'
import {clamp,offset,project} from './gotham-network.js'
import {landAt,landmarks} from './gotham-geography.js'

const white=0xf5f1dc,amber=0xffbd45,steel=0x687584,dark=0x303c4a
const sides=[-1,1]
const xyz=(p,w,y=0)=>[p.x+w*p.nx,p.y+y,p.z+w*p.nz]
function band(batch,a,b,l,r,y,color,uv){
  batch.quad(xyz(a,l,y),xyz(a,r,y),xyz(b,r,y),xyz(b,l,y),color,uv)
}

export function vacant(network,x,z,pad,bottom,top,except=null){
  for(const {road,a,b,dx,dz} of network.segments.at(x,z)){
    if(road===except)continue
    const f=project(a,b,x,z),h=a.y+(b.y-a.y)*f
    if(h>top+1.2||h<bottom-4)continue
    if((x-a.x-dx*f)**2+(z-a.z-dz*f)**2<(road.width+pad)**2)return false
  }
  return true
}

// One sign sheet for every decision point. Numbers, names and turn
// arrows come from the same ramp objects used by turn-by-turn guidance.
export function countySigns(b,layout,max){
  const w=max?512:320,h=w/4,cols=6
  const canvas=document.createElement('canvas')
  const cards=[]
  function sign(p,yaw,road,name,line,exit){
    const {width}=road
    // Prefer the near shoulder. If it doubles as an acceleration lane,
    // use the raised median or reach across from the opposite verge.
    const posts=[width+.49]
    if(road.kind==='highway'&&p.y>3.8&&p.s>54&&p.s<road.length-54)posts.push(0)
    posts.push(-width-.49)
    // A ramp board can be moved a little beyond the junction. Keep
    // distance signs on the main road at their measured stations.
    const shift=road.kind==='ramp'?Math.min(72,road.length-p.s-6):0
    for(let d=0;d<=shift;d+=4){
      const point=d?road.sample(p.s+d):p
      for(const foot of posts){
        const q=offset(point,foot*yaw)
        if(!vacant(layout.network,q.x,q.z,.7,q.y,q.y+7.2,road))continue
        cards.push({p:point,yaw,width,name,line,exit,foot})
        return
      }
    }
  }
  for(const road of layout.network.ramps){
    if(road.number){
      const {p,heading,road:main}=road.from
      const near=main.sample(clamp(p.s-185*heading,40,main.length-40))
      const metres=Math.round(Math.abs(p.s-near.s))
      sign(near,heading,main,road.name,'EXIT  '+road.number+'   ·   '+metres+' m',true)
    }else{
      const p=road.sample(34)
      sign(p,1,road,road.name,'EXPRESSWAY',false)
    }
  }
  for(const road of layout.network.streets)if(road.beach){
    if(road.length>64)sign(road.sample(19),1,road,road.name,'BEACH ACCESS   ·   SLOW',false)
    sign(road.sample(road.length-Math.min(12,road.length*.15)),1,road,
      road.length>64?'Deep water ahead':road.name,'SAND   /   SHALLOWS',false)
  }
  for(const {road,p,sign:dir} of layout.pavement.barricades){
    sign(road.sample(p.s-dir*90),dir,road,'Road closed','TURN AROUND   ·   90 m',false)
  }
  for(const road of layout.network.highways)for(const [start,end] of road.bridges){
    if(end-start<850)continue
    const bridge=road.key==='merchant'?'Merchants Bridge':road.key==='brown'?'Brown Bridge':
      road.key==='trigate'&&start>road.length/2?'Robert Kane Bridge':'Trigate Bridge'
    for(const dir of sides)sign(road.sample(dir>0?start:end),dir,road,bridge,'GOTHAM RIVER',false)
  }
  const rows=Math.ceil(cards.length/cols)+2
  canvas.width=w*cols;canvas.height=h*rows
  const c=canvas.getContext('2d')
  b.boards=new Batch('Gotham · overhead signs',texture(c,4))
  for(const [i,{p,yaw,width,name,line,exit,foot}] of cards.entries()){
    const x=i%cols,y=Math.floor(i/cols),closed=name==='Road closed',danger=name==='Deep water ahead'
    c.save()
    c.translate(x*w,y*h)
    c.scale(w/512,w/512)
    c.fillStyle=danger?'#995612':closed?'#7d3025':exit?'#154f44':'#123562'
    c.fillRect(0,0,512,128)
    c.strokeStyle='#deeadc';c.lineWidth=3;c.strokeRect(5,5,502,118)
    c.fillStyle=closed?'#ffd873':'#dfefe4';c.font='bold 26px Arial'
    c.fillText(line,22,41,355)
    c.font='bold 46px Arial';c.fillStyle='white'
    c.fillText(name,20,96,392)
    c.font='bold 72px Arial';c.fillText(danger?'!':closed?'↶':exit?'↗':'↑',419,94,72)
    c.restore()
    const frame=b.frame(p.x,p.z,p.nx*yaw,p.nz*yaw)
    const wide=width>9,size=wide?9.7:6.4,mid=wide?7.24:0
    const tip=mid+(foot>mid?-1:1)*size/2
    frame.box(foot,p.y+3.53,0,.36,7.07,.37,steel,b.metal)
    frame.box((foot+tip)*.5,p.y+6.88,0,Math.abs(foot-tip),.39,.42,steel,b.metal)
    frame.box(mid,p.y+6.86,-.28,size+.12,size*.25+.12,.24,dark,b.metal)
    frame.wall(b.boards,mid,p.y+6.86,-.41,size,size*.25,
      [(x+.004)/cols,1-(y+.987)/rows,(x+.996)/cols,1-(y+.013)/rows],0xffffff,1.28)
    frame.box(mid,p.y+size*.125+7,-.77,size*.68,.065,.14,white,b.lights)
  }
  // Fit all entrance inscriptions in one extra strip of the same sheet.
  // Only the nearby detail mesh references these texels.
  const height=h/3,inscriptions=new Map()
  c.fillStyle='#122030'
  c.fillRect(0,canvas.height-2*h,canvas.width,h)
  c.textBaseline='middle'
  c.textAlign='center'
  c.font='bold '+height*.76+'px Georgia,serif'
  c.fillStyle='#ffdda4'
  for(const [i,site] of landmarks.entries()){
    const x=i%cols,y=Math.floor(i/cols)
    c.fillText(site.name.toUpperCase(),(x+.5)*w,canvas.height-2*h+(y+.55)*height,w*.92)
    inscriptions.set(site,[(x+.008)/cols,(2-(y+.97)/3)/rows,(x+.992)/cols,(2-(y+.03)/3)/rows])
  }
  b.caption=(f,site,y,d,width)=>f.wall(b.boards,0,y,d,width,width/12,
    inscriptions.get(site),0xffffff,1.43)
  streetLetters(b,c,rows)
  b.boards.mat.map.needsUpdate=true
}

// Reserve one strip on the existing sign sheet for all the lettering
// in the county. Only approaches in the close detail pass need names.
function streetLetters(b,c,rows){
  const alphabet=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.'
  const cell=c.canvas.width/48,h=c.canvas.height/rows
  c.fillStyle='#0e533e'
  c.fillRect(0,c.canvas.height-h,c.canvas.width,h)
  c.font='bold '+h*.64+'px Arial'
  c.fillStyle='#fbfff7'
  c.textAlign='center'
  c.textBaseline='middle'
  const letters=new Map()
  for(let i=0;i<alphabet.length;i++){
    c.fillText(alphabet[i],(i+.5)*cell,c.canvas.height-h*.47,cell*.86)
    letters.set(alphabet[i],[(i+.026)/48,.052/rows,(i+.974)/48,.948/rows])
  }
  b.streetName=(f,d,mid,street)=>{
    const name=street.toUpperCase(),width=Math.min(3.12,name.length*.224+.35)
    const step=width/(name.length+1)
    f.box(mid,6.04,d,width+.12,.79,.14,0x194034,b.hardware)
    f.wall(b.hardware,mid,6.04,d-.082,width+.065,.694,undefined,0xc3d9c7)
    // One continuous row of adjacent glyphs, with a half space at each end.
    for(const side of sides)f.wall(b.boards,mid+side*(width/2-step/4),6.04,d-.116,
      step/2,.62,letters.get(' '),0xffffff,1.18)
    for(let i=0;i<name.length;i++){
      f.wall(b.boards,mid+step*(i-(name.length-1)/2),6.04,d-.116,step,.62,
        letters.get(name[i])??letters.get('-'),0xffffff,1.18)
    }
    for(const dx of [-.28,.28])f.box(mid+width*dx,6.48,d,.065,.27,.095,steel,b.hardware)
  }
}


function parapet(b,{a,b:end,type}){
  const dx=end.x-a.x,dz=end.z-a.z
  const len=Math.hypot(dx,dz),rx=-dz/len,rz=dx/len
  const at=(p,t,y)=>[p.x+rx*t,p.y+y,p.z+rz*t]
  const median=type==='divider',height=median?.91:1.12,width=median?.31:.245
  const color=median?0x9c9990:0x808d9a
  for(const side of sides){
    const t=width*side
    b.metal.quad(at(a,t,0),at(end,t,0),at(end,t*.52,height),at(a,t*.52,height),color)
    if(type==='bridge'){
      b.lights.quad(at(a,t*.68,.83),at(end,t*.68,.83),at(end,t*.64,.88),at(a,t*.64,.88),0xffba62)
    }
  }
  b.metal.quad(at(a,-width*.52,height),at(end,-width*.52,height),at(end,width*.52,height),at(a,width*.52,height),0xbfc1c5)
}

function intersection(road,s){
  if(!road.cuts)return false
  for(const cut of road.cuts)if(Math.abs(cut.s-s)<11.4&&cut.node.arms.length>1)return true
  return false
}

export function distantDeck(b,{a,b:end,road,water}){
  if(!water&&!road.level)return
  const w=road.width
  band(b.metal,a,end,-w,w,0,0x515d69)
  for(const side of sides){
    const s=side*w
    b.metal.quad(xyz(a,s,.8),xyz(end,s,.8),xyz(end,s,-1.12),xyz(a,s,-1.12),steel)
  }
}

// Lay the arrow on the sampled grade so the nose stays on a crest.
// u is measured to the driver's right, including on the return lanes.
function directionArrow(paint,road,station,dir,lane,exit){
  const at=(u,d)=>xyz(road.sample(station+dir*d),dir*(lane+u),.031)
  const ink=0xf8f5e8
  paint.quad(at(-.17,-3.34),at(.17,-3.34),at(.17,1.64),at(-.17,1.64),ink)
  const tip=at(0,3.53)
  paint.quad(at(-.79,1.47),at(.79,1.47),tip,tip,ink)
  if(!exit)return
  paint.quad(at(0,-1.42),at(0,-2.03),at(1.27,-.19),at(1,.07),ink)
  const fork=at(1.62,1.42)
  paint.quad(at(.45,.26),at(1.61,-.51),fork,fork,ink)
}

function laneGuidance(b,seg){
  const {road,a,b:end}=seg
  if(road.kind==='highway'){
    for(const ramp of road.exits){
      const {heading,p}=ramp.from
      for(const lead of [111,46]){
        const s=p.s-heading*lead
        if(s>=a.s&&s<end.s&&s>6&&s<road.length-6){
          directionArrow(b.paint,road,s,heading,10.6,true)
        }
      }
    }
  }else if(road.kind==='ramp'){
    for(let s=Math.ceil((a.s-63)/101)*101+63;s<end.s&&s<road.length-35;s+=101){
      directionArrow(b.paint,road,s,1,0,false)
    }
  }
}

export function paving(b,layout,seg,near){
  const {road,a,b:end,water,ds}=seg,{width:w,kind}=road
  const deck=kind==='highway',slip=kind==='ramp'
  const centre=(a.s+end.s)/2
  const mid=road.sample(centre)
  if(!near){
    band(b.road,a,end,-w,w,0,0xffffff,[0,a.s/12,w/6,end.s/12])
    for(const rail of layout.pavement.barriers(seg))parapet(b,rail)
    if(water||mid.y>.15){
      for(const side of sides)b.metal.quad(xyz(a,w*side),xyz(end,w*side),xyz(end,w*side,-1.13),xyz(a,w*side,-1.13),steel)
      band(b.metal,a,end,-w,w,-1.13,0x414852)
      const spacing=water?86:54
      if(Math.floor(a.s/spacing)!==Math.floor(end.s/spacing)&&mid.y>4){
        const p=b.frame(mid.x,mid.z,mid.nx,mid.nz)
        const foot=water?-2.5:0
        if(vacant(layout.network,mid.x,mid.z,3,foot,mid.y-2,road)){
          p.box(0,(foot+mid.y-1.65)/2,0,3.35,mid.y-1.65-foot,3.8,0x656875,b.metal)
          p.box(0,mid.y-1.54,0,w*1.55,1.22,4.22,0x596574,b.metal)
          if(!water)b.solid(mid.x,mid.z,3.35,3.8,mid.y-1.6,Math.atan2(-mid.nz,mid.nx))
        }
      }
    }
    if(!road.level&&!water){
      for(const side of sides)band(b.walk,a,end,side*w,side*(w+4.1),-.008,0xd6d7d9)
    }
    // A light on a given station belongs to exactly one tile.
    const every=deck?43:slip?47:kind==='street'?74:53
    for(let s=Math.ceil((a.s+.001)/every)*every;s<=end.s;s+=every){
      if(intersection(road,s))continue
      const p=road.sample(s)
      const side=deck?0:(s/every%2?1:-1)
      if(deck&&(p.y<4||s<60||s>road.length-60))continue
      const pole=offset(p,side*(w+.8))
      if(!vacant(layout.network,pole.x,pole.z,.8,p.y,p.y+11.4,road))continue
      const color=deck?0xffca83:kind==='street'?0xffbe81:0xbce4ff
      const f=b.frame(pole.x,pole.z,p.nx,p.nz)
      const h=deck?12.1:9.74,len=deck?5.65:3.4
      for(const dir of deck?sides:[-side]){
        const pos=f.at(dir*len,p.y+h-.23,0)
        b.spill(pos,deck?25:18,color,deck?.91:.83)
        b.halo(pos,deck?7.8:5.67,color,1.36)
      }
      b.poles.push({p,pole,side,color})
    }
    return
  }
  if(deck||slip)laneGuidance(b,seg)
  const marking=(a,c,l,r,color)=>band(b.paint,a,c,l,r,.014,color)
  const steps=Math.max(1,Math.ceil(ds/6.5))
  for(let j=0;j<steps;j++){
    const start=a.s+j*ds/steps,stop=start+ds/steps
    if(intersection(road,(start+stop)/2))continue
    const p=j?road.sample(start):a,q=j+1===steps?end:road.sample(stop)
    for(const side of sides){
      const edge=side*(w-.45)
      // Short white dashes mark a traversable edge. Suppress the slip's
      // own boundary until it has cleared the through lanes.
      const s=(start+stop)/2
      const opening=deck&&road.open[side<0?0:1].some(([l,r])=>s>=l&&s<=r)
      if(opening){
        marking(p,road.sample(start+(stop-start)*.45),edge-.12,edge+.12,white)
      }else if(slip){
        const check=offset(road.sample(s),edge)
        if(vacant(layout.network,check.x,check.z,.25,check.y,check.y,road)){
          marking(p,q,edge-.074,edge+.074,white)
        }
      }else marking(p,q,edge-.074,edge+.074,white)
      if(!slip)marking(p,q,side*(deck?.55:.13)-.07,side*(deck?.55:.13)+.07,amber)
    }
  }
  if(w>7)for(let s=Math.floor(a.s/11)*11;s<end.s;s+=11){
    const start=Math.max(a.s,s),stop=Math.min(end.s,s+4)
    if(stop-start<.001||intersection(road,(start+stop)/2))continue
    const p=road.sample(start),q=road.sample(stop)
    for(const side of sides)for(const lane of deck?[4.47,8.57]:[4.1]){
      marking(p,q,lane*side-.078,lane*side+.078,white)
    }
  }
}

// Prefer the far right corner, then the opposite pavement. Try a
// longer arm only after checking both sides of the whole intersection.
const mountOptions=[]
const reach=[10.6,12.4,14.2,8.8,16,7,17.8,19.6,5.2,3.4,1.6,0,-2,-4,-6,-8.4,-9.7,-11,-11.8]
for(const offsets of [[1.64,.86,2.54],[3.3,4.1,5]])for(const d of reach){
  for(const foot of [1,-1])for(const away of offsets)mountOptions.push({foot,away,d})
}

export function signalSite(network,frame,width){
  for(const {foot,away,d} of mountOptions){
    const u=(width+away)*foot
    const [x,,z]=frame.at(u,0,d)
    if(!landAt(x,z)||!vacant(network,x,z,.32,0,7.2))continue
    return {u,d:Math.max(6.6,d),anchor:d}
  }
  return null
}

export function furnishings(b,layout,poles,signals,max){
  // Reuse the curved steel masts and individually hooded signal lenses.
  // Halos and light pools were already allocated with the pavement.
  const metal={...b,halo(){},spill(){}}
  for(const {p,pole,side,color} of poles){
    const f=b.frame(pole.x,pole.z,p.nx,p.nz)
    if(max)highwayLamp(metal,f,0,p.y,-side,color)
    else{
      f.box(0,p.y+4.92,0,.15,9.84,.15,steel,b.hardware)
      f.box(0,p.y+9.8,0,side?4:11.5,.18,.25,steel,b.hardware)
    }
  }
  for(const node of signals)for(const [axis,{road,s}] of node.axes.entries()){
    const p=road.sample(s)
    for(const dir of sides){
      const frame=b.frame(node.x,node.z,dir*p.nx,dir*p.nz)
      const w=road.width
      for(let n=-Math.floor(w);n<=w;n++)frame.strip(b.paint,n,-10.5,.5,2.94,.021,white)
      frame.strip(b.paint,w*.5,-13,w-.3,.38,.022,white)
      const mount=signalSite(layout.network,frame,w)
      if(!mount)continue
      const {u,d,anchor}=mount
      signalMast(b,frame,u,d,node.id*2+axis,undefined,false,w>7?[2,6]:[2.65],anchor)
      b.streetName(frame,d,w>7?4:4.95,node.axes[1-axis].road.name)
    }
  }
}
