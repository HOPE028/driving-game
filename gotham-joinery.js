import {openings,finishFor,floorHeight,sideBays,sconceAt} from './gotham-facades.js'
import {balconyRail,facadeCraft} from './gotham-cornice.js'
import {casement} from './gotham-ironwork.js'
import {shadeEdge} from './gotham-finish.js'

const iron=0x202630,steel=0x515d69,bronze=0x987141,lead=0x383947
const sides=[-1,1]
const casings=[
  0xb6a58c,0x664739,0xa1978f,0x455063,0x766c5c,0x504638,0xb1a595,0x786258,
  0xa79377,0x745c50,0x5c5855,0xb0a598,0x495260,0x534f42,0x7f6954,0x70463b
]

// Only the closest street groups get physical window joinery. All recesses
// use the same opening as the lit room. Extrude just the visible faces.
function elevation(b,f,edge,sun){
  const at=(x,y,k)=>f.at(x,y,edge-k)
  function rib(x,y,w,h,k,tint,vertical=false,ends=false){
    const a=x-w/2,c=x+w/2,t=y+h
    const A=at(a,y,k),B=at(c,y,k),C=at(c,t,k),D=at(a,t,k)
    const mesh=b.relief
    mesh.quad(A,B,C,D,tint,undefined,sun)
    if(!vertical){
      mesh.quad(A,B,at(c,y,0),at(a,y,0),tint,undefined,.29)
      mesh.quad(D,C,at(c,t,0),at(a,t,0),tint,undefined,.97)
    }
    if(vertical||ends){
      mesh.quad(A,D,at(a,t,0),at(a,y,0),tint,undefined,.41)
      mesh.quad(B,C,at(c,t,0),at(c,y,0),tint,undefined,.66)
    }
  }
  const face=(u,y,w,h,k,tint,mat=b.relief,gain=1)=>f.wall(mat,u,y,edge-k,w,h,undefined,tint,gain)
  const pane=(u,y,w,h,k)=>f.wall(b.panes,u,y,edge-k,w,h,undefined,0xacd6f3,.75)
  return {at,rib,face,pane}
}

// A service entrance at the rear, with its own exterior lamp, downpipe,
// steel louvers and kick plate. The utility box is clear of the roadway.
function service(b,lot,detail,x,bay){
  const {rib,face,pane}=detail
  const depot=lot.docks||lot.use==='yard',width=bay-.14
  const finish=depot?steel:lot.seed%2?0x4e564c:0x554139
  rib(x,0,width,4.63,.077,lead)
  rib(x,.12,width-.24,3.39,.135,finish)
  if(depot){
    for(let j=0;j<12;j++)face(x,.32+j*.268,width-.32,.044,.17,iron)
    face(x,2.68,width-.41,.38,.19,iron)
    for(const k of sides)pane(x+k*width*.209,2.68,width*.35,.29,.22)
  }else{
    for(const k of sides){
      face(x+k*width*.207,2.29,width*.33,.87,.18,iron)
      pane(x+k*width*.207,2.29,width*.293,.81,.212)
      rib(x+k*.117,1.09,.052,.54,.223,bronze,true)
    }
    face(x,1.8,.058,3.35,.18,iron)
    face(x,.38,width-.29,.32,.18,steel)
  }
  for(const k of sides)rib(x+k*(width/2-.024),0,.15,4.25,.229,steel,true)
  rib(x,3.73,width+.07,.14,.43,steel,false,true)
  face(x,3.6,1.05,.11,.25,lot.seed%3?0xffd7a6:0xb4d6ff,b.lights)
  for(let j=0;j<4;j++)face(x,3.978+j*.093,width-.29,.057,.14,steel)
  rib(x+width*.39,4.33,.46,.26,.15,iron)
  face(x+width*.39,4.46,.28,.113,.17,0xce3b27)
}

function windows(b,lot,side,pass){
  const {width:w,depth:d,columns,x,z,rx,rz,seed,style,baseHeight:height}=lot
  const main=side===0,rear=side===2,flank=!main&&!rear
  const dir=flank?side:rear?-1:1
  const A=dir*(flank?rz:rx),B=dir*(flank?-rx:rz)
  const f=b.frame(x,z,A,B),width=flank?d:w,edge=flank?-w/2:-d/2
  const count=flank?sideBays(lot,d):columns,step=width/count
  const details=elevation(b,f,edge,.48+.39*Math.max(0,.75*B-.55*A))
  const {at,rib,face,pane}=details
  const id=finishFor(lot),[left,sill,right,head]=openings[id],tint=casings[id]
  const metal=style==='glass'||style==='works',arch=id===6||id===7
  const dressed=style==='stone'||style==='deco'||arch
  // A street block has a separate 4.95 m shop/entrance below the bays.
  // A courtyard block uses one continuous sheet down to the pavement.
  const start=lot.inner?-.08:4.85
  const rows=Math.max(1,Math.round((height-start)/floorHeight(lot)))
  const span=step*(right-left),pitch=(height-start)/rows
  const low=lot.inner||main&&(lot.brand!=null||['lobby','freight','yard','arcade'].includes(lot.use))?0:-1
  const refined=b.ultra&&b.fabric
  // A flyover puts the eye in line with floors 4–7 on a side or rear wall.
  const stop=Math.min(refined?(main?9:rear?6:7):(main?6:rear?2:3),rows)
  const backDoor=Math.floor(count*(.26+(seed%47)/100))
  const pipe=width*(seed%2?.5:-.5)
  const pipeX=pipe-Math.sign(pipe)*.25
  if((!main||lot.inner)&&pass!=='fine'){
    shadeEdge(b,f,0,edge,width+.43,1.14,.093)
    rib(0,.01,width,.33,.15,steel)
    rib(0,(lot.inner?start+pitch:4.85)-.18,width+.08,.27,.29,tint)
    // Cornices wrap the block. Continue the structural rhythm far above
    // the individually modelled rooms where it reads from a flyover.
    rib(0,height-.31,width+.15,.32,.33,tint)
    for(let i=0;i<=count;i+=metal?1:2){
      const u=step*i-width/2
      rib(u,.07,metal?.11:.237,height-.16,metal?.18:.102,metal?steel:tint,true)
    }
    if(metal||dressed)for(let j=metal?1:3;j<rows;j+=metal?2:4){
      rib(0,start-.07+j*pitch,width,.156,metal?.23:.295,tint)
    }
    if(rear||lot.inner&&main)service(b,lot,details,(backDoor+.5)*step-width/2,step)
    const lamps=width>28?2:1
    for(let i=0;i<lamps;i++){
      const x=sconceAt(width,seed,i)
      const col=seed%3?0xffce88:0xb2ddff
      rib(x,3.31,.33,.67,.25,lead,true)
      face(x,3.615,.25,.5,.265,col,b.lights,.85)
      rib(x,3.91,.42,.107,.39,steel,false,true)
      for(const k of sides)face(x+.086*k,3.6,.032,.58,.279,bronze)
    }
  }
  if(pass==='street')return
  const wall={side,width,main,metal,count,step,start,rows,pitch,tint,dressed}
  if(refined)facadeCraft(b,lot,details,wall)
  if(!metal){
    const h=refined?height:Math.min(height,21.4)
    rib(pipeX,.15,.14,h-.18,.249,lead,true)
    for(let j=.65;j<h-.06;j+=2.57)face(pipeX,j,.218,.083,.28,steel)
    face(pipeX-.042,h*.5,.029,h-.23,.264,steel)
  }
  for(let j=low;j<stop;j++){
    const y=j<0?-.095:start+j*pitch,rise=j<0?4.95:pitch
    const bottom=y+rise*sill,top=y+rise*head,middle=(bottom+top)*.5
    if(main&&dressed&&j>0)rib(0,y-.06,width,.14,.27,tint)
    for(let i=0;i<count;i++){
      const u=(i+(left+right)*.5)*step-width/2
      if(j<0&&(rear&&i===backDoor||main&&Math.abs(u-width*[0,-.21,.23,0][lot.variant])<span/2+1.54))continue
      if(lot.inner&&j===0&&i===backDoor&&(rear||main))continue
      const code=seed+7*i+11*j+side+13
      const prominent=main||j<(rear?3:5)
      if(refined){
        casement(b,details,id,u,bottom,span,top,tint,style,code,prominent)
        balconyRail(b,lot,details,wall,i,j,u,bottom,span)
      }
      if(metal){
        if(main)rib((i+.5)*step-width/2,top-.035,step-.05,.082,.131,steel)
        if(!refined)face(u,middle,.065,top-bottom,.105,iron)
      }else{
        rib(u,bottom-.12,span+.29,.13,main?.35:.25,tint,false,true)
        if(!arch&&(!rear||j<1))rib(u,top,span+.28,.14,dressed?.26:.155,tint)
        if(dressed&&main&&!arch)rib(u,top+.136,span+.52,.13,.32,tint,false,true)
        if(!rear&&j<(main?4:2)){
          for(const k of sides)rib(u+k*(span/2+.037),bottom,.089,top-bottom,.135,tint,true)
        }
        if(arch&&j<3&&!(refined&&prominent)){
          const arc=rise*(id===6?.153:.081)
          const p=(j,a)=>at(u+(span/2+a)*Math.cos(j*Math.PI/10),top+(arc+a)*Math.sin(j*Math.PI/10),.119)
          for(let k=0;k<10;k++)b.relief.quad(p(k,0),p(k+1,0),p(k+1,.106),p(k,.106),tint)
        }
        if(!refined&&id!==10&&id!==14&&id!==15&&(main||j<1)){
          face(u,middle,.056,top-bottom,.076,iron)
          face(u,middle,span,.052,.085,iron)
        }
      }
      if(j<(refined?6:3)&&id!==10&&id!==15)pane(u,middle,span,top-bottom,.06)
      if(!dressed&&!metal&&code%13===2&&span>.85){
        const a=u-span*.18
        rib(a,bottom,.67,.396,.558,0xa39789,false,true)
        for(let n=0;n<5;n++)face(a,bottom+.069+.061*n,.543,.036,.585,iron)
      }
      if((style==='country'||style==='row')&&j<3&&main&&span<step*.54){
        // Hinges project beyond the stone reveals. Keep shutters inside
        // the lot at each end, even in the narrowest row of houses.
        for(const k of sides){
          const a=u+k*(span*.5+.089),c=a+k*step*.149
          if(Math.abs(c)>width*.5)continue
          const tip=.205+.047*(code%6)
          const v=h=>at(a,h,.115),q=h=>at(c,h,tip)
          b.relief.quad(v(bottom),q(bottom),q(top),v(top),seed%2?0x244a47:0x533b43)
          for(let n=1;n<9;n++){
            const h=bottom+n*(top-bottom)/9
            b.relief.quad(at(a,h,.13),at(c,h,tip+.021),q(h+.032),v(h+.032),iron)
          }
        }
      }
    }
  }
}

export function joinery(b,lot,pass='all'){
  if(!lot.billboard&&(lot.inner||pass!=='street'))windows(b,lot,0,pass)
  windows(b,lot,-1,pass)
  windows(b,lot,1,pass)
  windows(b,lot,2,pass)
}
