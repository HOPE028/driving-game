import {Batch,texture} from './scenery.js'
import {highwayLamp,signalMast} from './gotham-lamps.js'
import {clamp,offset,project} from './gotham-network.js'
import {landAt} from './gotham-geography.js'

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
      sign(near,heading,main,road.name,'EXIT  '+road.number+'   ·   185 m',true)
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
  const rows=Math.ceil(cards.length/cols)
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
  b.boards.mat.map.needsUpdate=true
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
  const marking=(a,c,l,r,color)=>band(b.paint,a,c,l,r,.014,color)
  const steps=Math.max(1,Math.ceil(ds/6.5))
  for(let j=0;j<steps;j++){
    const start=a.s+j*ds/steps,stop=start+ds/steps
    if(intersection(road,(start+stop)/2))continue
    const p=j?road.sample(start):a,q=j+1===steps?end:road.sample(stop)
    for(const side of sides){
      const edge=side*(w-.45)
      marking(p,q,edge-.074,edge+.074,white)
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
      const foot=frame.at(10.6,0,10.6)
      if(!landAt(foot[0],foot[2])||!vacant(layout.network,foot[0],foot[2],.19,0,6.6))continue
      signalMast(b,frame,10.6,10.6,node.id*2+axis)
    }
  }
}
