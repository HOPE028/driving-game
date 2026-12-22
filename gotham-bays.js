import {floorHeight} from './gotham-facades.js'
import {awning,fascia,interior,recess,signTint} from './gotham-retail.js'
import {poster,shopPrint} from './gotham-posters.js'

const sides=[-1,1],pearl=0xe5d9c5,iron=0x26313c,alloy=0x71808b,walnut=0x855038,brass=0xc7995b
const prints={vinyl:'admission',theatre:'admission',florist:'orchid',lobby:'concourse',studio:'mosaic',books:'recital'}
const spines=[0xb94926,0x937a4b,0x325872,0x6a7850,0x852d42,pearl,0x273f61,0xcebfa2]

// Three-dimensional display bays behind a thin glass skin. Fit the
// merchandiser to the name on the fascia, independently of architecture.
export function fitShop(b,lot,f,u,bay,edge,index,brand){
  const seed=lot.seed+index*4291
  const type=interior(lot,brand),depth=recess(b,lot)
  const gold=brand==null?0xffd988:signTint(brand),color=brand==null?iron:awning(brand)
  const box=(x,y,z,w,h,d,c,mat=b.relief)=>f.box(u+x,y,edge+z,w,h,d,c,mat)
  const face=(x,y,z,w,h,c,mat=b.relief,power=1)=>f.wall(mat,u+x,y,edge+z,w,h,undefined,c,power)
  // Standing on the pavement, the far wall should be visible between
  // real merchandise, lights and furniture at three different depths.
  const point=(x,y,z)=>f.at(u+x,y,edge+z)
  const shelf=bay*.236
  const room=depth-.13
  const round=(x,y,z,r,h,top,tint,mat=b.relief)=>{
    const p=(i,t)=>point(x+(t?top:r)*Math.sin(i*Math.PI/4),y+t*h,z+(t?top:r)*Math.cos(i*Math.PI/4))
    for(let i=0;i<8;i++){
      mat.quad(p(i,0),p(i+1,0),p(i+1,1),p(i,1),tint,undefined,.78+.22*Math.sin(i*Math.PI/4))
      if(top>0)mat.quad(p(i,1),p(i+1,1),point(x,y+h,z),point(x,y+h,z),tint)
    }
  }
  if(prints[type]){
    const span=Math.min(bay*.46,2.58)
    box(0,2.128,room,span+.17,1.45,.111,walnut)
    f.wall(b.posters,u,2.128,edge+room-.076,span,1.31,poster(prints[type]),0xffffff,.84)
    for(const k of sides)face(0,2.128+k*.697,room-.079,span+.15,.035,brass)
  }else if(brand!=null){
    // Chalkboard menu, trade name and lines of specials.
    const span=Math.min(bay*.6,4.21)
    box(0,2.187,room,span+.19,1.49,.105,walnut)
    face(0,2.187,room-.074,span,1.36,iron)
    f.wall(b.fascia,u,2.58,edge+room-.082,span,.551,fascia(brand),0xffffff,.85)
    for(const sign of sides)for(let j=0;j<4;j++){
      const x=sign*span*.24
      const y=2.168-.155*j
      face(x-.173,y,room-.087,span*(.125+.035*((seed+j+sign)%5)),.034,pearl)
      face(x+span*.169,y,room-.089,span*.063,.052,brass)
    }
  }
  // Recessed ceiling rails and threshold hardware seen at grazing angles.
  for(const k of sides){
    box(0,3.385,1.69+k*.91,bay-.51,.09,.108,iron)
    box(k*bay*.203,3.308,1.69+k*.91,.58,.082,.122,0xffe8c2,b.lights)
    box(0,.142,.41+k*.16,bay*.179,.03,.036,brass)
    box(k*(bay*.5-.26),1.78,-.047,.076,3.25,.136,alloy)
  }
  if(brand!=null&&seed%3===0){
    const x=bay*.229
    box(x,2.745,.33,.031,1.43,.039,brass)
    box(x,1.986,.33,.38,.74,.071,iron)
    f.wall(b.posters,u+x,1.986,edge+.273,.349,.696,shopPrint(3,'samples'),0xffffff,1.42)
  }
  for(let j=0;j<7;j++)face((j-3)*bay*.057,.61,depth-.938,.027,.87,brass)
  face(0,1.036,depth-.943,bay*.483,.031,gold,b.lights)
  box(bay*.122,1.36,depth-.697,.37,.37,.126,iron)
  face(bay*.122,1.37,depth-.77,.308,.186,0x8abbcb,b.lights,.62)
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
      round(a,2.217,1.16,.324,.32,.093,color)
      round(a,2.188,1.16,.307,.032,.28,0xffcf8f,b.lights)
      // Parallel stools leave the central doorway and aisle clear.
      round(a,.11,.645,.225,.086,.149,alloy)
      round(a,.195,.645,.047,.417,.051,alloy)
      round(a,.61,.645,.242,.138,.223,0x8e392f)
      for(const k of sides){
        const x=a+k*.103
        round(x,.999,1.43,.055,.26,.052,k<0?0xce4321:0xe8b643)
        round(x,1.26,1.43,.049,.081,.011,pearl)
      }
      for(let j=0;j<8;j++){
        const x=a+shelf*(j-3.5)*.116
        face(x,1.12,2.037,.017,.643,0xb76151)
      }
    }else if(type==='lobby'){
      box(a,1.84,1.79,.41,3.57,.41,bronzeTone(index))
      for(const j of sides)face(a+.131*j,1.98,1.58,.034,2.83,gold,b.lights)
      box(a,.54,1.01,shelf*.91,.73,.43,0x463d3c)
      box(a,.96,1.01,shelf,.11,.52,brass)
      face(a,1.28,1,.59,.45,iron)
      face(a,1.3,.984,.49,.31,0x6cb3dc,b.lights)
      for(let j=0;j<5;j++){
        const h=1.406-j*.052
        face(a-.012,h,.957,.357,.014,iron)
      }
      round(a+side*.51,1.016,1.06,.084,.52,.027,brass)
      round(a+side*.51,1.53,1.06,.216,.247,.14,0xffdc91,b.lights)
      for(let j=-2;j<=2;j++)box(a+j*.153,2.71,1.63,.036,1.41,.085,brass)
    }else if(type==='studio'||type==='theatre'||type==='vinyl'){
      box(a,.74,1.06,shelf,.78,.6,color)
      box(a,1.17,1.06,shelf+.07,.08,.64,pearl)
      box(a,1.97,1.36,shelf*.81,1.53,.074,iron)
      for(const k of sides){
        box(a+k*shelf*.392,1.955,1.299,.041,1.506,.053,brass)
        box(a,1.955+k*.729,1.299,shelf*.82,.04,.053,brass)
      }
      if(type==='vinyl'){
        for(let j=-2;j<=2;j++){
          const x=a+shelf*j*.158
          box(x,1.381,.793,.28,.311,.079,spines[(seed+j+2)%8])
          face(x,1.381,.747,.154,.112,pearl)
        }
        box(a,1.24,.714,shelf*.826,.139,.08,walnut)
      }else{
        // Display plinth and a suspended pair of gallery spots.
        for(const k of sides){
          const x=a+shelf*k*.204
          round(x,2.68,.78,.104,.192,.088,iron)
          round(x,2.659,.78,.078,.021,.082,pearl,b.lights)
        }
        face(a,.763,.752,shelf*.61,.457,brass)
        face(a,.763,.739,shelf*.57,.404,color)
      }
      if(type==='studio'){
        const size=Math.min(1.15,shelf*.71)
        if(side<0)f.wall(b.posters,u+a,2.133,edge+1.282,size,size,shopPrint(brand%16),0xffffff,1.11)
        else f.wall(b.posters,u+a,2.054,edge+1.282,.679,1.32,shopPrint(brand%16===2?0:1,'samples'),0xffffff,.73)
        if(brand%16===2)for(let j=-1;j<=1;j++){
          const x=a+.28*shelf*j
          face(x,1.286,.94,.28,.024,brass)
          for(const sign of sides){
            face(x+sign*.071,1.27,.937,.116,.091,spines[(j+index+8)%8])
            face(x+sign*.071,1.27,.922,.087,.064,iron)
          }
        }
      }else{
        const art=shopPrint((index+seed+(side>0?2:5))%4,type==='vinyl'?'album':'film')
        f.wall(b.posters,u+a,1.97,edge+1.31,Math.min(shelf*.72,.97),1.4,art,0xffffff,.93)
      }
    }else if(type==='florist'){
      for(let j=-1;j<=1;j++){
        const x=a+j*shelf*.29,h=1.05+.38*(j===0)
        round(x,.53,1,.12,.394,.192,0xa65335)
        round(x,.917,1,.217,.055,.216,0xc06040)
        for(let k=0;k<12;k++){
          const a=k*2.4,r=.091+.114*(k%4)
          const tip=point(x+r*Math.cos(a),h+(.09*k)%.34,1+r*Math.sin(a))
          const stem=point(x,.936,1)
          const p=t=>point(x+.72*r*Math.cos(a)+t*.076,h-.019,1+.67*r*Math.sin(a))
          b.relief.quad(stem,p(1),tip,p(-1),k%2?0x3a6123:0x55833b)
        }
        for(const k of sides){
          const bloom=spines[seed%4+j+2]
          const u=x+.091*k,v=1+.078*k
          face(u,h,v,.032,.46,0x658635)
          for(let n=0;n<7;n++){
            const a=n*2.4
            const X=u+.091*Math.cos(a),Y=h+.18+.075*Math.sin(a)
            face(X,Y,v-.112+.026*(n%3),.098,.089,bloom)
          }
          round(u,h+.147,v,.108,.083,.074,0xffc965)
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
          const x=a+((k+.5)/n-.5)*shelf,z=.795+(code%4)*.02
          const w=shelf*.91/n
          face(x,h+height*.5+.028,z,w,height,spines[code%8])
          face(x,h+height*.64,z-.012,w*.79,.037,pearl)
          if(type==='books')face(x,h+.062,z-.013,w,.016,brass)
          else box(x,h+height+.071,z+.08,w*.69,.057,.145,alloy)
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
