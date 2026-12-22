import {hash} from './gotham-design.js'
import {bays,recess} from './gotham-retail.js'
import {poster} from './gotham-posters.js'
import {companyMark,placard,doorPlate,steelRoll,stencilled} from './gotham-yard-signs.js'

const sides=[-1,1]
const iron=0x182331,steel=0x556273,salt=0xa0a6aa,ochre=0xe29a3e,black=0x101620
const paint=[0x803625,0x345564,0x285156,0x364762,0x674330,0x773333,0x444b51,0x285443]
const shutter=[0x616c76,0x8a9b9e,0x6b6f7d,0x685646,0x655253,0x51666f,0x6e7769,0x4d6169]
const lamps=[0xffdea0,0xaccff5,0xffaf5a,0xd3e7ff]
const parcels=[0xa7794c,0x815539,0xbc9362,0x424d59,0xb0a182]

// One business per address. Its reception can be on either end or inside
// the row. Number the other gates consecutively, even across a tile reload.
export function workBays(lot){
  const n=bays(lot),seed=hash(lot.seed,375),company=seed%32
  const hand=seed&64?-1:1
  const office=n<3?(seed>>>10)%n:Math.floor(n*[.11,.37,.53,.77,.91][(seed>>>8)%5])
  const colour=paint[(seed>>>13)%8],lamp=lamps[(seed>>>16)%4]
  const start=(seed>>>20)%Math.max(1,33-n)
  const w=lot.width/n
  const row=[]
  for(let i=0;i<n;i++){
    const index=(i-office)*hand,roll=hash(lot.seed,i+7)
    const number=start+i-(i>office?1:0)
    const role=i===office&&n>1?'dispatch':n>=3&&(index%3===1||index%3===-2)?'works':
      roll%5===1||i===office+2?'sealed':'roll'
    row.push({i,w,u:(i+.5)*w-lot.width/2,role,company,colour,lamp,number,roll,
      panel:((seed>>>5)+Math.floor(i/3))%8,tools:company%4<2})
  }
  return row
}

// Keep the shutters and bright recesses fixed in the shell. Successive
// detail bands add surrounds, workbenches and handles to the same openings.
export function worksFront(b,f,lot,pass){
  const edge=-lot.depth/2,room=recess(b,lot)
  for(const bay of workBays(lot)){
    const {u,w,company,colour,role,roll,number,lamp,panel,tools}=bay
    const office=role==='dispatch',open=role==='works',lit=office||open
    const sealed=role==='sealed'
    const box=(x,y,z,width,h,d,c)=>f.box(u+x,y,edge+z,width,h,d,c,b.relief)
    const face=(x,y,z,width,h,c,batch=b.relief,uv,gain=1)=>f.wall(batch,u+x,y,edge+z,width,h,uv,c,gain)
    const pane=w/2-.31
    const span=(pane-.06)*2
    const ws=Math.min(w-.66,7.7)
    const parts=Math.max(3,Math.round(span/1.14))
    if(pass==='shell'){
      face(0,4.17,0,w+.007,1.38,colour)
      if(lit){
        face(0,1.77,room,w+.006,3.7,0xc1c5ca,b.posters,poster('terminalGlass'),office?.94:.57)
        face(0,.68,.09,span,1.16,office?colour:steel)
        face(0,3.18,.09,span,.71,iron)
        b.spill(f.at(u,3.2,edge-1.94),office?10.4:8.7,lamp,office?.67:.46)
      }else{
        face(0,1.78,.14,w+.01,3.72,shutter[panel],b.fascia,steelRoll(panel))
        if((roll&1)===1)b.spill(f.at(u,3.72,edge-1.42),6.54,lamp,.37)
      }
      if(office){
        face(0,4.15,-.235,ws,Math.min(.99,ws*.16),0xfff4d7,b.fascia,companyMark(company),1.36)
      }else{
        face(-pane+.52,4.17,-.192,1.11,.73,lamp,b.fascia,doorPlate(number),1.1)
        if(open){
          const width=Math.min(span-1.45,4.7)
          face(.54,4.18,-.19,width,Math.min(.69,width*.154),0xfbecc4,b.fascia,placard(tools?2:roll%2?1:3))
        }
      }
      continue
    }
    if(pass==='form'){
      box(0,3.61,-.166,w-.23,.164,.52,iron)
      box(0,4.684,-.111,w-.12,.094,.33,steel)
      if(office){
        box(0,4.14,-.097,ws+.129,Math.min(.99,ws*.16)+.093,.25,iron)
      }else{
        box(-pane+.52,4.17,-.101,1.22,.85,.125,black)
      }
      if(lit){
        box(0,3.46,-.44,w-.22,.137,.992,colour)
        face(0,3.39,-.932,w-.43,.053,lamp,b.lights)
        face(0,3.29,.18,span*.8,.102,lamp,b.lights)
        face(0,2.8,.013,span,.079,steel)
      }else if(roll&1){
        box(0,4.28,-.17,1.21,.195,.39,black)
        face(0,4.25,-.379,1.02,.088,lamp,b.lights)
      }
      for(const s of sides){
        box(s*(w/2-.23),1.83,.14,.139,3.46,.71,iron)
        if(lit)box(s*(w/2-.164),1.81,room*.5,.089,3.52,room,steel)
      }
      if(!lit){
        face(0,.19,.097,span+.18,.24,iron)
        if(sealed){
          for(const s of sides)box(s*(pane-.2),1.78,-.018,.34,3.39,.46,black)
          box(0,3.32,-.036,span,.39,.51,iron)
        }
      }
      continue
    }
    if(pass==='street'){
      if(lit){
        if(b.panes)face(0,2.04,-.064,span,1.63,0xd3e9f6,b.panes)
        for(let j=0;j<=parts;j++)box((j/parts-.5)*span,1.79,-.061,.073,3.23,.131,iron)
        for(const y of [1.22,2.34,2.84])box(0,y,-.054,span,.082,.136,iron)
        box(0,1.26,.58,span,.17,.81,tools?steel:0x8a654c)
        face(0,.93,-.018,span,.16,ochre)
        for(let j=0;j<3;j++){
          const x=(j-1)*span*.294
          box(x,2.19,room*.68,span*.267,1.62,.54,j===1?colour:steel)
          face(x,2.16,room*.68-.29,span*.24,1.28,black)
        }
        if(office){
          const x=(.5/parts-.5)*span
          box(x,1.42,-.143,span/parts-.105,2.55,.102,colour)
          face(x,1.95,-.209,span/parts-.25,1.21,lamp,b.posters,poster('terminalGlass'))
          const sign=Math.min(span*.425,3.15)
          box(span*.228,1.63,-.174,sign+.073,.474,.065,iron)
          face(span*.228,1.63,-.221,sign,.397,0xffefc1,b.fascia,placard(5))
          box(x+.26,1.29,-.27,.064,.373,.109,salt)
          if(!lot.service){
            // A double-sided sign faces traffic arriving along the block.
            const post=u-pane+.08,tip=edge-1.41
            box(post-u,4.56,-.93,.103,.084,1.69,iron)
            f.box(post,4.09,tip,.118,.734,2.03,iron,b.relief)
            for(const s of sides){
              const v=(x,y)=>f.at(post+s*.082,y,tip+s*x)
              b.fascia.quad(v(-.97,3.88),v(.97,3.88),v(.97,4.31),v(-.97,4.31),lamp,placard(0),1.22)
            }
          }
        }
      }else{
        const windows=roll%4
        if(windows){
          const h=windows===1?2.45:1.88
          face(0,h,.091,span-.97,.522,iron)
          for(let j=-2;j<=2;j++){
            const x=j*(span-.97)/5
            const tint=(roll>>>(9+j))%4?0x2b3643:lamp
            face(x,h,.081,(span-1.69)/5,.345,tint,b.lights,undefined,tint===lamp?.54:.89)
            if(b.panes)face(x,h,.069,(span-1.69)/5,.345,0x97adcc,b.panes)
          }
        }
        if(sealed)for(const s of sides)box(s*(pane-.2),.359,-.229,.39,.52,.32,black)
        else if((roll&4)===4&&!stencilled(panel)){
          face(0,1.35,.058,span*.448,.403,0xffd787,b.fascia,placard(6))
        }
      }
      for(const s of sides){
        const x=s*(pane-.134)
        if((office&&s===-1)||bay.i&&s<0)continue
        box(x,.55,-.482,.157,.96,.153,ochre)
        for(const y of [.48,.842])box(x,y,-.482,.168,.138,.164,iron)
        box(x,.145,-.482,.324,.097,.315,steel)
      }
      continue
    }
    if(!lit){
      for(const s of sides){
        const x=s*(pane-(sealed?.2:.07))
        for(let j=0;j<6;j++){
          const y=.48+j*.47
          face(x,y,sealed?-.263:-.036,sealed?.27:.096,.058,steel)
        }
        if(sealed)face(x,1.23,-.27,.114,.7,ochre)
        box(s*.384,.54,.083,.275,.063,.119,iron)
        box(s*.384,.54,.012,.172,.027,.049,salt)
      }
      // A recessed rain channel and worn corner marks stay inside the
      // private apron. Nothing projects across the public curb.
      const length=span-.98
      f.strip(b.relief,u,edge-.787,length,.162,.088,black)
      for(let k=0;k<Math.floor(length/.154);k++){
        f.strip(b.relief,u-length/2+.087+k*.154,edge-.787,.046,.149,.097,steel)
      }
      for(const s of sides){
        const x=u+s*(span/2-.468),z=edge-(lot.service?1.24:2.698)
        f.strip(b.relief,x,z+.367,.099,.734,.094,ochre)
        f.strip(b.relief,x-s*.251,z,.597,.106,.093,ochre)
      }
      box(pane-.46,1.37,-.078,.147,.32,.151,black)
      for(const s of sides)face(pane-.46,1.37+s*.064,-.173,.064,.062,s===1?0x7becac:0xff5443,b.lights)
      continue
    }
    // Parallax through the wired glass. A mechanic's board, file store
    // and freight racks all use different depths and fittings.
    for(const s of sides){
      box(s*span*.234,3.214,room*.49,span*.34,.21,.44,iron)
      face(s*span*.234,3.126,room*.49-.232,span*.32,.077,lamp,b.lights)
      box(s*pane,3.316,-.546,.082,.166,.93,iron)
    }
    for(let j=0;j<3;j++){
      const x=(j-1)*span*.294,width=span*.244,z=room*.68-.41
      for(const s of sides)box(x+s*width*.5,2.18,z,.076,1.45,.14,office?steel:ochre)
      for(let k=0;k<3;k++){
        const y=1.51+.44*k
        box(x,y,z,width,.063,.259,salt)
        const count=office?6:tools?4:3
        for(let m=0;m<count;m++){
          const a=x+((m+.5)/count-.5)*width
          const id=(roll+m+j+k)%parcels.length
          const h=.248+.03*id
          if(office){
            box(a,y+h*.5,z-.086,width*.132,h,.272,parcels[id])
            face(a,y+h*.61,z-.238,width*.092,.056,salt)
          }else if(tools){
            box(a,y+.23,z-.051,.047,.31,.076,steel)
            box(a,y+.121,z-.084,.094,.186,.078,id%2?ochre:0x992e21)
          }else{
            box(a,y+h*.5,z-.049,width*.311,h,.33,parcels[id])
            face(a,y+h*.5,z-.229,.061,h,0xc9b182)
          }
        }
      }
    }
    if(office){
      const monitor=(1.5/parts-.5)*span
      box(monitor,1.49,.579,.071,.34,.114,iron)
      box(monitor,1.821,.561,.724,.41,.115,black)
      face(monitor,1.821,.488,.65,.342,0x98d4ec,b.lights)
      for(let k=0;k<4;k++)face(monitor-.143,1.915-.061*k,.476,.29-.031*k,.022,steel)
      box(monitor,1.377,.246,.531,.054,.186,black)
      box(monitor+.65,1.446,.733,.37,.195,.28,0xc2b49e)
    }else{
      for(const j of [-1,0,1]){
        const x=(.56+j)*span*.171
        box(x,1.56,.486,.452,.393,.414,tools?0xac392b:parcels[(roll+j+1)%5])
        if(tools)for(let i=0;i<3;i++)face(x,1.47+i*.095,.259,.31,.036,salt)
        else face(x,1.56,.261,.091,.372,0xa1a39c)
      }
    }
  }
}
