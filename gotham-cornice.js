// Projecting stone, folded metal and service work seen along the block
// from a viaduct. Use each wall's own coordinate system and bay spacing.
const both=[-1,1]
const iron=0x252b39,gunmetal=0x455364,zinc=0x89929b,copper=0x607770
const shell=0xb5a895,sand=0xd3bb93,dark=0x443d3b,brass=0xac834d

// Follow a cut section from the bottom moulding to the coping. Include
// the underside in particular, which dominates the view from a car.
function moulding(b,detail,x,y,w,section){
  const {at}=detail
  const point=(k,i)=>at(x+k*w*.5,y+section[i][0],section[i][1])
  let a=point(-1,0),c=point(1,0)
  for(let i=1;i<section.length;i++){
    const d=point(1,i),e=point(-1,i)
    const [h,z,tint,gain]=section[i]
    b.relief.quad(a,c,d,e,tint,undefined,gain)
    const [base,t]=section[i-1]
    if(base!==h)for(const k of both){
      const p=(h,z)=>at(x+k*w*.5,y+h,z)
      b.relief.quad(p(base,0),p(base,t),p(h,z),p(h,0),tint,undefined,.42)
    }
    a=e
    c=d
  }
}

function parapet(b,lot,detail,wall){
  const {style,baseHeight:h,seed}=lot
  const {width:w,metal,count,step,dressed,tint}=wall
  const {face,rib,at}=detail
  const bronze=style==='deco',store=style==='iron'||style==='trade'
  const top=metal?zinc:bronze?brass:dressed?shell:seed%3?copper:zinc
  const ink=metal?gunmetal:store?iron:dark
  if(metal){
    moulding(b,detail,0,h,w+.36,[
      [-.37,.13],[-.32,.4,iron,.52],[-.25,.462,top,1.03],
      [-.077,.462,gunmetal,.81],[-.041,.49,top,1.06],[.01,0,zinc,1.15]])
    return
  }
  moulding(b,detail,0,h,w+.71,[
    [-.72,0],[-.68,.32,ink,.34],[-.59,.36,top,.91],
    [-.52,.26,tint,.83],[-.303,.26,ink,.68],[-.262,.49,top,.45],
    [-.18,.539,tint,.93],[-.14,.534,ink,.56],[-.09,.621,top,1.02],
    [-.035,.621,top,.95],[.01,.08,top,1.18]])
  // Corbels, dark undercuts, and the two cast feet at each end.
  const n=count*(dressed?4:step>3.69?3:2)
  for(let i=0;i<n;i++){
    const u=w*((i+.5)/n-.5)
    const edge=i===0||i===n-1,W=edge?.32:.166
    const k=bronze?brass:dressed?shell:tint
    const p=(sign,y,d)=>at(u+sign*W*.5,h+y,d)
    rib(u,h-.526,W,.217,.427,k,true)
    b.relief.quad(p(-1,-.52,.43),p(1,-.52,.43),p(1,-.304,.501),p(-1,-.304,.501),k,undefined,.83)
    face(u,h-.355,W+.046,.054,.518,top)
    if(edge||dressed){
      rib(u,h-.74,W*.8,.224,.379,k,true)
      face(u,h-.65,W*.56,.102,.394,ink)
      face(u,h-.65,W*.25,.066,.402,k)
    }
  }
}

// Bolted spandrels and the fins between adjacent stacks of glass.
function curtain(b,lot,detail,wall){
  const {baseHeight:h,style}=lot
  const {width:w,count,step,pitch,rows,start}=wall
  const {rib,face,at}=detail
  const edge=style==='works'?zinc:lot.seed%2?0x889ba8:0x617b87
  const panel=lot.variant%2?0x273b4a:0x2f3646
  const stride=lot.variant===2?2:3
  for(let i=0;i<=count;i++){
    const u=i*step-w/2,major=i%stride===0||i===count
    const depth=major?.469:.291,width=major?.176:.092
    const x=u+(i===0?.1:i===count?-.1:0)
    rib(x,4.66,width,h-4.87,depth,gunmetal,true)
    face(x,(h+4.45)/2,.54*width,h-4.89,depth+.016,edge)
    if(!major)continue
    for(const k of both){
      const tip=x+k*(width*.5+.068)
      b.relief.quad(at(x+k*width/2,4.65,depth),at(tip,4.65,.21),
        at(tip,h-.35,.21),at(x+k*width/2,h-.35,depth),edge,undefined,k>0?.49:.9)
    }
    face(x,5.5,.072,1.14,.508,0xc9edff,b.lights,.76)
  }
  for(let j=1;j<Math.min(rows,13);j++){
    const y=start+j*pitch
    rib(0,y-.129,w-.11,.14,.238,panel)
    face(0,y-.044,w-.11,.024,.269,edge)
    for(let i=0;i<count;i++){
      const x=step*(i+.5)-w/2
      const louvre=(i+3*j+lot.seed)%9===2
      const width=step-.47
      if(louvre){
        rib(x,y-.291,width,.531,.255,iron,false,true)
        for(let k=0;k<6;k++)rib(x,y-.25+.078*k,width-.109,.029,.316,edge)
      }else{
        face(x,y+.082,width,.113,.126,panel)
        for(const k of both)face(x+k*(width/2-.118),y+.076,.04,.045,.136,zinc)
      }
    }
  }
}

// A short gallery outside tall masonry windows. Unlike the shopfront
// balconies it hugs the wall, keeping the entire alley passable.
function gallery(b,detail,u,y,w,ornate){
  const {at,rib,face}=detail
  const left=u-w/2,count=Math.max(4,Math.round(w/.162))
  const p=(i,h,z)=>at(left+w*i/count,y+h,z)
  const rail=ornate?brass:gunmetal
  rib(u,y-.117,w+.13,.097,.634,ornate?shell:gunmetal,false,true)
  b.relief.quad(p(0,.78,.573),p(count,.78,.573),p(count,.78,.637),p(0,.78,.637),zinc)
  face(u,y+.758,w,.055,.638,rail)
  face(u,y+.127,w,.052,.614,iron)
  for(const h of [.06,.722])for(const i of [0,count]){
    b.relief.quad(p(i,h,.135),p(i,h,.624),p(i,h+.063,.624),p(i,h+.063,.135),iron)
  }
  for(let i=0;i<=count;i++){
    const x=left+w*i/count
    const thick=i%4===0||i===count
    face(x,y+.376,thick?.056:.032,.77,.601,iron)
    if(thick){
      face(x,y+.729,.088,.075,.646,rail)
      face(x,y+.041,.073,.15,.631,rail)
    }else if(ornate){
      const a=(dx,h)=>at(x+dx,y+h,.626)
      b.relief.quad(a(0,.292),a(.051,.423),a(0,.566),a(-.051,.423),rail)
    }
  }
  for(const k of both){
    const x=u+k*w*.37
    const q=(dir,h,d)=>at(x+dir*.057,y+h,d)
    b.relief.quad(q(-1,-.36,.167),q(1,-.36,.167),q(1,-.11,.597),q(-1,-.11,.597),rail)
    for(const dir of both)b.relief.quad(q(dir,-.34,.121),q(dir,-.1,.121),
      q(dir,-.1,.597),q(dir,-.23,.32),rail,undefined,.69)
  }
}

function masonry(b,lot,detail,wall){
  const {style,seed,baseHeight:h}=lot
  const {width:w,count,step,start,pitch,rows,tint,main,dressed,side}=wall
  const {rib,face,at}=detail
  const deco=style==='deco',civic=style==='stone'||deco
  const dressedEdge=civic?shell:style==='brick'?0x90584a:tint
  const foot=lot.inner?.29:4.93
  // Rusticated corners. Alternate the long return at the course joints.
  for(const k of both){
    const x=k*(w/2-.185)
    if(deco||style==='iron'){
      const n=deco?3:2
      for(let i=0;i<n;i++){
        const u=x-k*i*.123,top=h-.49-.22*i
        rib(u,foot,.098,top-foot,.424-i*.049,tint,true)
        face(u,(top+foot)*.5,.056,top-foot,.442-i*.049,deco?brass:zinc)
        for(let j=1;j<Math.min(rows,9);j++){
          const y=start+pitch*j
          if(y<foot+.16)continue
          face(u,y,.119,.226,.465-i*.049,dark)
          face(u,y,.061,.17,.471-i*.049,deco?sand:zinc)
        }
      }
    }else{
      const layers=Math.min(67,Math.max(2,Math.round((h-foot-.59)/(dressed?.448:.59))))
      const dh=(h-foot-.59)/layers
      for(let i=0;i<layers;i++){
        const wide=((i&1)===(side===1||side===-1?1:0))
        const span=Math.min(step*.25,(wide?.618:.427)*(dressed?1:.76))
        const u=k*(w*.5-span*.5+.035),y=foot+i*dh
        rib(u,y,span,dh-.033,wide?.296:.255,dressedEdge,true)
        face(u,y+dh-.072,span-.04,.037,wide?.302:.263,dressed?0xd4c9ba:tint)
      }
    }
  }
  const upper=Math.min(rows,10)
  for(let j=1;j<upper;j++){
    const y=start+pitch*j
    if(y<foot+.18)continue
    const major=j===1||j%4===0
    if(major){
      const color=civic?deco?brass:sand:style==='row'?copper:tint
      moulding(b,detail,0,y,w+.18,[
        [-.192,.062],[-.177,.348,iron,.39],[-.104,.362,color,.92],
        [-.057,.401,dressedEdge,1.01],[-.017,.434,color,.97],[.019,.14,tint,.94]])
    }else if(civic||!main)face(0,y-.069,w-.25,.042,.183,tint)
    const trim=deco?brass:civic?shell:style==='brick'?dark:gunmetal
    for(let i=1;i<count;i++){
      if(!civic&&!major&&(i+seed)%2)continue
      const u=step*i-w/2
      // Dressed consoles at the pier heads. Keep projections clear of
      // the sill above and outside the window on each side.
      const width=Math.min(step*.191,dressed?.437:.316)
      const depth=major?.467:.307
      rib(u,y-.318,width,.354,depth*.76,tint,true)
      rib(u,y-.21,width+.096,.104,depth,dressedEdge,false,true)
      face(u,y-.138,width+.108,.063,depth+.019,trim)
      if(dressed){
        const a=(s,v,w,z)=>at(u+s*w,y+v,z)
        b.relief.quad(a(-1,-.418,.082,.237),a(1,-.418,.082,.237),
          a(1,-.203,.123,depth),a(-1,-.203,.123,depth),trim)
        face(u,y-.037,.136,.112,depth+.031,tint)
        face(u,y-.037,.066,.064,depth+.041,trim)
      }
    }
  }
}

export function facadeCraft(b,lot,detail,wall){
  if(!wall.main||lot.inner||wall.metal)parapet(b,lot,detail,wall)
  if(wall.metal)curtain(b,lot,detail,wall)
  else masonry(b,lot,detail,wall)
}

export function balconyRail(b,lot,detail,wall,i,j,u,base,width){
  if(j<0||wall.metal||wall.main&&!lot.inner||width<.93)return
  const ornate=wall.dressed||lot.style==='iron'
  const group=(lot.seed>>>5)+wall.side+8
  const row=ornate?(j===1||j===4||j===7):j>=1&&j<=5&&group%3!==1
  if(!row||((group+i)%(ornate?3:4))!==0)return
  gallery(b,detail,u,base-.177,Math.min(wall.step-.28,width+.56),ornate)
}
