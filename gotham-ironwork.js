// Fine metal and stonework for the nearest street layer. All coordinates
// refer to the same measured glass opening as the distant facade texture.
// Thin metalwork is folded sheet, so it needs no hidden rear or end faces.
const both=[-1,1]
const brass=0xc69c62,zinc=0x7d8792,iron=0x232735,lead=0x363747,brassShade=0x715034
const sandstone=0xd1bda3,burgundy=0x642d25,putty=0x958878

// Horizontal and vertical divisions for each architectural source.
// Avoid a second set of mullions drifting across the printed sash.
const tracery=[
  [[0],[.25,.5,.75]], [[],[.475]], [[0],[.217]], [[0],[.286]],
  [[0],[.26]], [[-.25,0,.25],[]], [[0],[.727]], [[],[.193,.662]],
  [[0],[.25,.5,.75]], [[],[.55]], [[],[]], [[-.167,.167],[.25,.5,.75]],
  [[-.167,.167],[.25,.5,.75]], [[-.167,.167],[.25,.5,.75]], [[],[.567]], [[],[.53]]
]

export function casement(b,details,id,u,base,span,head,trim,style,code,prominent){
  const {rib,face,at}=details,h=head-base,half=span*.5
  const bright=style==='deco'||style==='stone',shop=style==='trade'||style==='iron'
  const highRise=style==='glass'||style==='works'
  const frame=bright?brassShade:shop?lead:iron
  const bead=bright?brass:shop?0xb9b1a0:zinc
  const [posts,bars]=tracery[id]
  const quad=(a,c,d,e,tint,gain=1)=>b.relief.quad(a,c,d,e,tint,undefined,gain)
  for(const dx of posts){
    const x=u+dx*span
    rib(x,base,.049,h,.102,frame,true)
    face(x-.014,base+h/2,.011,h,.12,bead)
  }
  for(const dy of bars){
    const y=base+dy*h
    rib(u,y-.022,span,.044,.131,frame)
    face(u,y+.014,span,.014,.146,bead)
  }
  // A frame cast around the glazing, with a dark gasket and a rolled lip.
  for(const k of both){
    const x=u+k*(half-.029)
    rib(x,base,.048,h,.093,frame,true)
    face(x-k*.019,base+h/2,.014,h,.109,bead)
  }
  rib(u,base,span,.046,.121,frame)
  face(u,base+.038,span,.018,.153,bead)
  if(prominent){
    // The inside of the opening is visible obliquely along the wall.
    // Two bevels catch the sky and room light on opposite edges.
    for(const k of both){
      const jamb=(edge,y)=>at(u+k*(half-.053-edge*.044),y,.087-edge*.069)
      quad(jamb(0,base),jamb(0,head),jamb(1,head),jamb(1,base),bead,k<0?.61:.28)
      const x=u+k*(half+.05)
      const cut=(tip,y)=>at(x+k*(tip?.055:-.031),y,tip?.136:.179)
      quad(cut(0,base),cut(1,base),cut(1,head),cut(0,head),highRise?zinc:trim,k<0?.57:.96)
      if(!highRise&&!bright){
        // Two-part cast hinge straps on either edge of a sash.
        for(const y of [base+h*.21,head-h*.21]){
          face(x,y,.086,.123,.188,lead)
          face(x+.011*k,y,.026,.166,.195,bead)
        }
      }
    }
    if(!highRise&&id!==6&&id!==7){
      rib(u,head-.058,span-.06,.058,.161,frame)
      face(u,head-.026,span-.041,.018,.173,bead)
    }
  }
  if(highRise){
    rib(u,head-.066,span,.071,.164,zinc)
    face(u,head-.082,span,.031,.167,iron)
    if(prominent){
      for(const k of both){
        const x=u+k*(half+.086)
        const a=y=>at(x,y,.31),c=y=>at(x-k*.083,y,.067)
        quad(a(base),c(base),c(head),a(head),bead,k>0?.99:.44)
        face(x,base+h/2,.028,h,.323,zinc)
      }
      // Spandrel below the vision panel, with contrasting cap and
      // individual weep slots. Keep all three below the window line.
      rib(u,base-.18,span,.118,.171,lead)
      face(u,base-.166,span-.034,.026,.194,zinc)
      for(const s of both){
        face(u+s*half*.68,base-.093,span*.19,.037,.188,iron)
        face(u+s*half*.68,base-.081,span*.131,.012,.199,bead)
      }
      if(code%5===0)for(let j=0;j<4;j++)rib(u,base+.079+j*.061,span-.15,.035,.178,lead)
    }
    return
  }
  if(!prominent)return
  const cap=bright?sandstone:shop?zinc:trim
  // Splayed sill, drip edge and paired supporting consoles. Under a
  // window on an upper floor their lower faces are visible to the driver.
  const lip=bright?.405:.365,w=half+.139
  const on=(k,y,d)=>at(u+k*w,base+y,d)
  quad(on(-1,-.021,.111),on(1,-.021,.111),on(1,-.046,lip),on(-1,-.046,lip),cap)
  quad(on(-1,-.046,lip),on(1,-.046,lip),on(1,-.093,lip-.017),on(-1,-.093,lip-.017),trim)
  face(u,base-.092,w*2,.022,lip,lead)
  if(bright||shop||style==='terrace'){
    for(const k of both){
      const x=u+k*half*.79
      rib(x,base-.307,.121,.177,.19,trim,true)
      rib(x,base-.19,.183,.069,.301,cap)
      const p=(a,t)=>at(x+.061*a,base-.31+.18*t,.168+.154*t)
      quad(p(-1,0),p(1,0),p(1,1),p(-1,1),cap,.72)
    }
  }
  // Stone keystones, segmental brick arches, iron lintels with rosettes.
  if(id===6||id===7){
    const rise=id===6?.49:.23
    const y=head-rise
    const p=(a,r,d)=>at(u+(half+r)*Math.cos(a),y+(rise+r)*Math.sin(a),d)
    // Fanlight and beaded transom fitted below the extrados.
    rib(u,y-.043,span,.063,.152,frame)
    face(u,y+.01,span,.026,.156,bead)
    for(let i=1;i<=5;i++){
      const t=i*Math.PI/6
      quad(p(t-.019,-.04,.116),p(t+.019,-.04,.116),
        at(u-.019,y,.116),at(u+.019,y,.116),frame)
    }
    for(let i=0;i<11;i++){
      const a=Math.PI*i/11,c=Math.PI*(i+.97)/11
      const depth=i===5?.292:.195
      const e=i===5?.251:.156
      quad(p(a,.02,depth),p(c,.02,depth),p(c,e,depth),p(a,e,depth),i===5?sandstone:trim)
      quad(p(a,.02,depth),p(c,.02,depth),p(c,.02,.033),p(a,.02,.033),trim,.42)
      quad(p(a,.021,depth+.002),p(c,.021,depth+.002),p(c,-.023,depth-.051),p(a,-.023,depth-.051),cap,.88)
    }
  }else if(bright||shop){
    rib(u,head+.164,span+.31,.058,.341,cap)
    face(u,head+.238,span+.34,.034,.333,brassShade)
    if(bright){
      const p=(k,y,w)=>at(u+k*w,head+y,.364)
      quad(p(-1,-.098,.061),p(1,-.098,.061),p(1,.24,.133),p(-1,.24,.133),sandstone)
      face(u,head+.103,.047,.212,.389,trim)
    }else{
      for(const k of both)for(let j=0;j<3;j++){
        face(u+k*(half-.088*j),head+.072,.042,.051,.29,bead)
      }
    }
  }else{
    const n=Math.max(5,Math.round(span/.126))
    for(let j=0;j<n;j++){
      const x=u+span*((j+.5)/n-.5)
      face(x,head+.076,span/n-.009,.156,.173,j%3?trim:burgundy)
    }
    rib(u,head+.155,span+.088,.035,.184,putty)
  }
}
