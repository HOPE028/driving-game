import {floorHeight} from './gotham-facades.js'
import {awning,interior,recess,signTint} from './gotham-retail.js'
import {panel} from './gotham-art.js'
import {poster} from './gotham-posters.js'

const sides=[-1,1],pearl=0xe5d9c5,iron=0x26313c,alloy=0x71808b,walnut=0x855038,brass=0xc7995b
const spines=[0xb94926,0x937a4b,0x325872,0x6a7850,0x852d42,pearl,0x273f61,0xcebfa2]

// Three-dimensional display bays behind a thin glass skin. Fit the
// merchandiser to the name on the fascia, independently of architecture.
export function fitShop(b,lot,f,u,bay,edge,index){
  const {seed,brand}=lot
  const type=interior(lot),depth=recess(b,lot)
  const gold=brand==null?0xffd988:signTint(brand),color=brand==null?iron:awning(brand)
  const box=(x,y,z,w,h,d,c,mat=b.relief)=>f.box(u+x,y,edge+z,w,h,d,c,mat)
  const face=(x,y,z,w,h,c,mat=b.relief,power=1)=>f.wall(mat,u+x,y,edge+z,w,h,undefined,c,power)
  const shelf=bay*.236
  box(0,3.13,2.32,bay*.51,.073,.31,gold,b.lights)
  box(0,1.13,depth-.63,bay*.55,.1,.64,walnut)
  box(0,.55,depth-.63,bay*.49,1.07,.59,color)
  for(const side of sides){
    const a=bay*.323*side
    const t=bay*.082*side
    box(t,1.74,.022,.061,3.25,.08,iron)
    box(t,2.56,-.059,bay*.151,.06,.14,iron)
    face(t,.52,-.052,bay*.154,.31,color)
    face(a,2.9,.18,shelf,.09,alloy)
    if(type==='diner'){
      box(a,.94,1.28,shelf*.73,.08,.88,walnut)
      box(a,.53,1.28,.12,.84,.12,iron)
      for(const j of sides){
        box(a+shelf*j*.31,1.05,1.17,.12,.21,.12,pearl)
        box(a+shelf*j*.31,.99,1.17,.21,.03,.21,brass)
      }
      box(a,.5,1.99,shelf,.73,.53,color)
      box(a,1.09,2.16,shelf,.72,.22,0x884331)
      box(a,2.92,1.16,.034,1.19,.034,iron)
      box(a,2.33,1.16,.55,.21,.46,color)
      box(a,2.2,1.16,.38,.06,.34,0xffcf8f,b.lights)
    }else if(type==='lobby'){
      box(a,1.84,1.79,.41,3.57,.41,bronzeTone(index))
      for(const j of sides)face(a+.131*j,1.98,1.58,.034,2.83,gold,b.lights)
      box(a,.54,1.01,shelf*.91,.73,.43,0x463d3c)
      box(a,.96,1.01,shelf,.11,.52,brass)
      face(a,1.28,1,.59,.45,iron)
      face(a,1.3,.984,.49,.31,0x6cb3dc,b.lights)
    }else if(type==='studio'||type==='theatre'||type==='vinyl'){
      box(a,.74,1.06,shelf,.78,.6,color)
      box(a,1.17,1.06,shelf+.07,.08,.64,pearl)
      box(a,1.97,1.36,shelf*.81,1.53,.074,iron)
      f.wall(b.signs,u+a,1.97,edge+1.31,shelf*.76,1.4,panel((index+seed+(side>0?2:5))%8),0xffffff,.83)
    }else if(type==='florist'){
      for(let j=-1;j<=1;j++){
        const x=a+j*shelf*.29,h=1.05+.38*(j===0)
        box(x,.73,1,.32,.44,.36,0xa65335)
        for(const k of sides){
          face(x+.089*k,h,1+.078*k,.16,h-.56,0x658635)
          box(x+.091*k,h+.18,1+.078*k,.21,.2,.21,spines[seed%4+j+2])
        }
      }
    }else{
      for(let j=0;j<3;j++){
        const h=.68+.55*j
        box(a,h,1.03,shelf,.062,.59,walnut)
        const n=type==='books'?11:6
        for(let k=0;k<n;k++){
          const code=seed+j*13+index*29+k*7+side+8
          const height=.18+.029*(code%10)
          face(a+((k+.5)/n-.5)*shelf,h+height*.5+.028,.84,shelf*.91/n,height,spines[code%8])
        }
      }
    }
  }
}
function bronzeTone(i){return i%2?0x986543:0x75473a}


// Projecting balconies, bay windows and traditional fire escapes. Use
// single faces for thin rails, box geometry for slabs and end caps.
export function balconies(b,lot,f){
  const {width:w,depth:d,style,variant,seed,baseHeight,columns}=lot
  const edge=-d/2,pitch=floorHeight(lot)
  const box=(x,y,z,W,h,D,color)=>f.box(x,y,edge+z,W,h,D,color,b.relief)
  const face=(x,y,z,W,h,color,mat=b.relief)=>f.wall(mat,x,y,edge+z,W,h,undefined,color)
  const at=(x,y,z)=>f.at(x,y,edge+z)
  const n=Math.min(5,Math.round((baseHeight-4.85)/pitch))
  const ledge=(u,y,width,z)=>{
    box(u,y,z/2,width,.16,-z,alloy)
    for(const h of [.46,1.07])face(u,y+h,z,width,.063,iron)
    for(const j of sides)box(u+width*j/2,y+1.06,z/2,.081,.078,-z,alloy)
    const count=Math.ceil(width/.54)
    for(let k=0;k<=count;k++)face(u+width*(k/count-.5),y+.57,z,.045,1.06,iron)
  }
  const canopy=(u,y,W,z)=>{
    const red=[0x723443,0x2b6059,0xa44b2e,0x365274][seed%4]
    const count=Math.ceil(W/.34)|1
    for(let j=0;j<count;j++){
      const a=u+W*(j/count-.5),c=a+W/count,tint=j%2?0xd6c6a8:red
      b.relief.quad(at(a,y,0),at(c,y,0),at(c,y-.51,z),at(a,y-.51,z),tint)
      face((c+a)/2,y-.6,z,W/count,.181,tint)
    }
  }
  if(style==='glass'||style==='deco'){
    const blue=style==='glass'
    for(let i=0;i<n;i++){
      const y=5.02+i*pitch
      box(0,y,-.28,w+.3,.135,.57,blue?alloy:brass)
      if(blue)f.wall(b.panes,0,y+1.65,edge-.076,w-.23,2.92,undefined,0x9eaebe,.81)
    }
    if(!blue)for(const sign of sides){
      const u=sign*(w/2-.88),h=baseHeight-5.54
      for(let j=0;j<3;j++)box(u-j*.31*sign,5.54+h*.5,-.32-j*.06,.2,h-j*.5,.47,brass)
      face(u,8,-.62,.09,5.7,0xfaca79,b.lights)
    }
  }else if(style==='terrace'||style==='stone'||style==='country'||style==='row'&&variant===1){
    const width=Math.min(8,w-.54)
    for(let i=0;i<n;i++){
      const y=5.33+i*pitch
      if(style==='stone'&&i!==0&&i!==3)continue
      const a=width/2
      const u=w>11?((seed+i)%2?1:-1)*(w/2-a-.61):0
      ledge(u,y,width,-1.43)
      if((seed+i)%3===0)canopy(u,y+2.91,width,-1.91)
      if(i>2||((seed>>>2)+i)%3===2)continue
      for(const side of sides){
        const x=u+side*(a-.9)
        box(x,y+.52,-1.46,1.1,.39,.36,0x984d34)
        for(let j=0;j<5;j++){
          const v=x+(j-2)*.24
          face(v,y+.75+(j%2)*.066,-1.65,.31,.31,j%2?0x466635:0x2e5533)
          face(v,y+.91,-1.68,.119,.109,j%2?0xe66c3c:pearl)
        }
      }
    }
  }else if(style==='row'&&variant===2){
    const step=w/columns,span=Math.min(3.61,step*1.01)
    const u=step*(Math.floor(columns*.5)+.5)-w*.5
    for(let j=0;j<n;j++){
      const y=5.61+j*pitch
      box(u,y+.96,-.42,span,2.77,.9,0x60413b)
      box(u,y-.41,-.55,span+.21,.12,1.21,alloy)
      box(u,y+2.42,-.55,span+.21,.12,1.21,alloy)
      f.wall(b.posters,u,y+1.07,edge-.89,span-.31,1.94,poster(j%3?'hearth':'twilight'),0xffffff,.81)
      for(const side of sides)face(u+span*side*.183,y+1.07,-.941,.09,2.06,iron)
      f.wall(b.panes,u,y+1.07,edge-.912,span-.27,2.01,undefined,0x91cfe0)
    }
  }else if(style==='brick'||style==='iron'){
    const x=w*.13
    for(let j=0;j<n;j++){
      const sign=j%2?1:-1
      for(let k=0;k<12;k++){
        const a=x+(k-6)*.3*sign,h=5.12+j*pitch+k*pitch/12
        f.strip(b.relief,a,edge-.86,.34,.74,h,alloy)
        face(a,h-.033,-1.25,.34,.064,iron)
      }
      for(const dir of sides)box(x+dir*2.23,6.05+pitch*j,-.66,.06,.079,1.35,iron)
    }
  }else if(style==='trade'){
    canopy(0,7.84,w*.87,-1.02)
    ledge(0,5.41,w*.88,-1.06)
  }
}
