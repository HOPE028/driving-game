import {texture} from './scenery.js'

// Small lateral shoots tile the surface of a three-dimensional branch.
// The mask contains the perforations between individual leaves, never
// the outline of an entire tree. The four tiles share a mip chain.
export function shoots(id,randomSequence){
  const random=randomSequence(9532),canvas=document.createElement('canvas')
  const size=768
  canvas.width=canvas.height=size*2
  const ctx=canvas.getContext('2d')
  const grey=x=>'rgb('+[x,x,x].map(Math.round).join(',')+')'
  function twig(x,y,X,Y,r,color){
    ctx.strokeStyle=color;ctx.lineWidth=r;ctx.lineCap='round'
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()
  }
  function bud(x,y,r,angle,value){
    const length=r*(.8+random()*.36)
    ctx.save()
    ctx.translate(x,y);ctx.rotate(angle)
    ctx.fillStyle=grey(value)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.bezierCurveTo(.38*r,-.39*length,.29*r,-.75*length,0,-length)
    ctx.bezierCurveTo(-.19*r,-.78*length,-.47*r,-.56*length,0,0)
    ctx.fill()
    twig(0,-2,0,-length*.82,Math.max(.62,r*.029),grey(value*.69))
    ctx.restore()
  }
  function branch(x,y,angle,len,level,spring){
    const X=x+len*Math.sin(angle),Y=y-len*Math.cos(angle)
    twig(x,y,X,Y,level*1.51+.78,grey(72+level*8))
    if(level){
      for(let k=0;k<6;k++){
        const t=.19+.139*k
        const side=k%2?1:-1
        const a=angle+side*(.28+random()*.79)
        const l=len*(.52+.17*random())*(1-.41*t)
        branch(x+t*(X-x),y+t*(Y-y),a,l,level-1,spring)
      }
    }else{
      const brightness=124+74*(1-Y/size)+random()*52
      for(let k=0;k<12;k++){
        const t=random(),a=angle+(k%2?1:-1)*(.32+random()*1.25)
        const u=x+(X-x)*t,v=y+(Y-y)*t
        bud(u,v,13+random()*27,a,brightness*(.71+.47*random()))
        if(spring&&random()<.56){
          const r=3.1+6*random()
          ctx.fillStyle=grey(187+random()*68)
          for(let j=0;j<5;j++){
            const phi=a+j*1.257
            ctx.beginPath();ctx.ellipse(u+r*Math.cos(phi),v+r*Math.sin(phi),r*.78,r*.64,phi,0,2*Math.PI);ctx.fill()
          }
        }
      }
    }
  }
  function needle(x,y,X,Y,winter){
    const angle=Math.atan2(X-x,y-Y)
    const tint=103+random()*128
    twig(x,y,X,Y,2.77,grey(tint*.57))
    for(let j=0;j<42;j++){
      const a=angle+(j%2?1:-1)*(.21+random()*1.13)
      const length=(22+random()*33)*(1-j/78)
      const u=x+(X-x)*j/42,v=y+(Y-y)*j/42
      twig(u,v,u+length*Math.sin(a),v-length*Math.cos(a),1.4+random()*2.11,grey((winter?.32:1)*tint*(.76+.33*random())))
    }
    if(!winter||random()<.12)return
    for(let j=0;j<12;j++){
      const t=j/12
      const u=x+(X-x)*t,v=y+(Y-y)*t
      const r=(8+random()*13)*(1-.5*t)
      ctx.fillStyle=grey(139+random()*55)
      ctx.beginPath();ctx.ellipse(u,v,r*1.3,r,angle,0,Math.PI*2);ctx.fill()
      ctx.fillStyle=grey(214+38*random())
      ctx.beginPath();ctx.ellipse(u,v-r*.46,r*1.21,r*.84,angle,0,Math.PI*2);ctx.fill()
    }
  }
  function bough(winter){
    twig(384,736,384,85,9,grey(73))
    for(let j=0;j<28;j++){
      const side=j%2?1:-1
      const t=j/28,r=(272+random()*62)*(1-.77*t),y=718-582*t
      const h=r*(.36+.49*random())
      twig(384,y,384+r*side,y-h,5,grey(107))
      for(let k=0;k<14;k++){
        const q=k/14
        const x=384+side*q*r,Y=y-h*q
        const a=side*(k%2?.08:1.42)+random()*.48,len=38+random()*67
        needle(x,Y,x+len*Math.sin(a),Y-len*Math.cos(a),winter)
      }
    }
    needle(384,141,384,53,winter)
  }
  for(let i=0;i<4;i++){
    ctx.save()
    ctx.translate((i%2)*size,Math.floor(i/2)*size)
    ctx.beginPath();ctx.rect(9,9,size-18,size-18);ctx.clip()
    if(i>=2)bough(i===3&&id==='kelo')
    else{
      branch(384,748,0,467,3,i===1&&id==='tsukuba')
      branch(384,610,-.76,214,2,false)
      branch(384,584,.71,227,2,false)
    }
    ctx.restore()
  }
  return texture(ctx,2)
}

// Roll the shoot around its growth axis, bend at the midrib and turn the
// margin of each wing down. Even the distant mesh has changing depth.
export function spray(H,p,angle,tilt,roll,length,width,tint,brightness,kind,level){
  const {vertex,indices,offset}=H
  const a=Math.cos(tilt),s=Math.sin(tilt),cos=Math.cos(roll),sin=Math.sin(roll)
  const n=level===0?3:level===1?2:1
  let previous
  for(let i=0;i<=n;i++){
    const t=i/n,row=[]
    const arch=length*(.16*Math.sin(t*Math.PI)-.071*t*t)
    for(let k=-1;k<=1;k++){
      const u=width*k,v=sin*u-(.09+.23*t)*Math.abs(u)+arch
      const pt=offset(p,angle,a*t*length-s*v,s*length*t+a*v,cos*u)
      const x=(kind%2)*.5+.25+k*.249,y=.501-Math.floor(kind/2)*.5+t*.498
      row.push(vertex(pt,tint,brightness*(.56+.61*t-.085*k),.14+t*.49,4,x,y))
    }
    if(previous)for(let j=0;j<2;j++)indices.push(previous[j],row[j],row[j+1],previous[j],row[j+1],previous[j+1])
    previous=row
  }
}
