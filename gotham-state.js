import {both,brass,bronze,coal,gold,iron,limestone,slate,tau} from './gotham-masonry.js'
import {bed,bench} from './gotham-ornament.js'
import {tier} from './gotham-skyline.js'

const pearl=0xffedc6,pier=0xc2b19b,bluestone=0x626369,opal=0x93e0ec
// Horizontal sections through the centred shaft of the supplied Empire
// State survey, at 35.2 m per model unit. The base fits the avenue.
// The main setbacks, lantern and antenna continue into the skyline mesh.
const sections=[
  [14,82.4,46.8],[25,80,45],[70,63.8,44.4],[85,62.4,36.9],
  [102,50.5,36.6],[236,47.1,33.2],[264,46.3,30.8],[268,44.7,29],
  [272,42.7,28.6],[282,37.4,24],[286,29.3,19],[293,26.9,16.2],[296,23.1,15.7]
]
function shaft(s,faces){
  const {b,far,near,body,lit}=s
  const frame=b.frame(s.site.x,s.site.z,s.site.rx,s.site.rz)
  // Narrow bays of paired windows on a dark vertical spandrel.
  const fabric=b.fabric?{style:'deco',variant:0,docks:false,profile:{pitch:3.49}}:null
  for(let i=0;i<sections.length;i++){
    const [y,w,d]=sections[i],end=sections[i+1]?.[0]??300,h=end-y
    const n=Math.round(w/3.27)
    if(!near){
      tier(b,frame,y,w,d,h,4,62798+101*i,!far,0xffe7c6,n,fabric)
      if(!far)s.box(0,end-.22,24,w+.54,.51,d+.54,i>7?bronze:pier)
    }
    for(const a of faces){
      const side=a.w===s.d,width=side?d:w,edge=(a.d-(side?w:d))*.5
      const count=side?Math.max(2,Math.round(d/3.28)):n
      if(!near&&i>=7){
        const shade=i===9?opal:i===11?gold:pearl
        a.wall(0,end-.54,edge-.32,width,.342,shade,lit)
      }
      if(far||near&&y>102)continue
      if(!near){
        for(const k of both){
          a.box(k*(width*.5-.41),y+h*.5,edge-.211,.81,h+.46,.674,pier)
          if(i>3)a.wall(k*(width*.5-.41),y+h*.5,edge-.57,.195,h-.37,i>7?pearl:opal,lit,.68)
        }
        if(h>9)for(let j=2;j<count-1;j+=3){
          const x=width*(j/count-.5)
          a.box(x,y+h*.5,edge-.16,.408,h-.081,.51,limestone)
        }
        continue
      }
      for(let j=1;j<count;j++){
        const x=width*(j/count-.5),main=j%3===2
        a.box(x,y+h*.5,edge-.302,main?.55:.22,h,.389,main?limestone:pier,body)
        a.wall(x,y+h*.5,edge-.511,main?.181:.065,h-.52,main?bluestone:bronze)
        if(main)for(const k of both)a.wall(x+k*.171,y+h*.5,edge-.517,.052,h-.38,brass)
      }
      const floors=Math.round(h/3.49)
      for(let j=0;j<floors;j++){
        const Y=y+(j+.023)*h/floors
        a.box(0,Y,edge-.062,width,.155,.218,bluestone)
        if(y>25)continue
        for(let n=0;n<count;n++){
          const u=width*((n+.5)/count-.5)
          a.wall(u,Y+.258,edge-.141,width/count-.524,.093,bronze)
          a.box(u,Y+.326,edge-.156,width/count-.578,.069,.289,pier)
        }
      }
    }
  }
}

function lantern(s){
  const {far,near,drum,lit,at,body}=s
  const sides=far?12:24
  if(!near){
    for(const [y,h,r,R,c] of [
      [299.6,4.1,10.04,6.91,pier],[303.7,6.07,6.91,6.68,iron],
      [309.77,14.4,6.68,5.31,bronze],[324.17,8.47,5.41,5.07,iron],
      [332.64,3.06,6.02,5.71,pier],[335.7,5.27,4.58,1.671,bronze],
      [340.97,13.9,1.68,1.41,slate],[354.87,21.12,1.41,.78,iron],[375.99,16.08,.785,.237,pier]
    ])drum(0,y,24,r,h,c,R,sides)
    // Edge lighting keeps the dark antenna readable against the sky.
    // A continuous spine joins the collars even in the horizon pass.
    for(let j=0;j<4;j++){
      const a=tau*j/4
      const p=(r,y,k)=>at(r*Math.sin(a)+k*Math.cos(a),y,24+r*Math.cos(a)-k*Math.sin(a))
      for(const [h,H,r,R,w] of [[340.98,354.87,1.803,1.53,.163],[354.87,375.99,1.521,.878,.107],[375.99,392.08,.851,.31,.073]]){
        lit.quad(p(r,h,-w),p(r,h,w),p(R,H,w*.65),p(R,H,-w*.65),opal,undefined,.41)
      }
    }
    for(const [y,r,h,c] of [[303.23,7.52,.64,gold],[309.26,7.2,.73,opal],[324,5.99,.73,gold],
      [332.79,6.22,.62,pearl],[335.29,5.95,.56,gold],[345.29,2.8,.59,opal],
      [358,2.18,.52,gold],[375.97,1.92,.52,opal],[391.96,.39,.98,0xff492d]]){
      drum(0,y,24,r,h,c,r,far?8:16,lit)
    }
    if(!far){
      for(const k of both){
        s.box(k*10.27,299.87,24,.194,3.44,.196,bronze)
        s.box(k*10.27,301.89,24,.41,.514,.412,0xff4935,lit)
      }
    }
  }
  // The lit observation deck belongs to the skyline. Only the metal
  // ribs and tension legs should come and go with the street detail.
  for(let i=0;i<24;i++){
    const a=tau*i/24,p=(j,y,r)=>at(Math.sin(a+j)*r,y,24+Math.cos(a+j)*r)
    for(const [y,H,r,R] of [[303.89,309.23,7.02,6.85],[310.1,323.94,6.82,5.59],[324.78,332.55,5.63,5.28]]){
      if(!near)lit.quad(p(.04,y,r),p(.216,y,r),p(.216,H,R),p(.04,H,R),i%4?pearl:opal,undefined,i%5?.67:.33)
      else body.quad(p(-.03,y,r+.18),p(.03,y,r+.18),p(.03,H,R+.18),p(-.03,H,R+.18),pier)
    }
    if(near&&i%3===0)body.quad(p(-.031,334,5.26),p(.031,334,5.26),p(.054,347,1.62),p(-.054,347,1.62),pier)
  }
}

// The lobby is visible through mullions, with a bank of elevator doors,
// a checkered floor, suspended lamps and reflected glass at the pavement.
function concourse(s){
  const {box,wall,lit,body}=s
  box(0,5.83,3.79,16.26,11.67,.34,coal)
  for(const k of both){
    box(8.004*k,5.787,1.717,.265,11.59,3.85,bluestone)
    box(7.15*k,5.774,.091,.722,11.47,1.23,bronze)
  }
  for(let i=-2;i<=2;i++){
    const x=i*2.81
    box(x,2.28,3.56,2.39,4.42,.397,bronze)
    for(const k of both)wall(x+k*.514,2.215,3.342,.992,4.017,0x56514c)
    wall(x,4.266,3.26,.376,.112,pearl,lit)
    box(x,7.46,2,.058,4.51,.055,iron)
    s.drum(x,5.06,2,.257,1.368,pearl,.257,10,lit)
    for(const y of [5.01,5.715,6.407])s.drum(x,y,2,.318,.09,bronze,.318,10)
    for(let j=0;j<4;j++)s.ground(x,j*.879+.43,2.784,.867,(i+j)&1?coal:limestone,.313,body)
    if(i%2===0)s.doors(x*1.18,.314,-.54,2.97,bronze,gold)
  }
  for(let j=-4;j<=4;j++){
    const x=j*1.59
    box(x,5.02,-.281,.095,9.65,.14,bronze)
    for(const y of [4.31,7.51])box(x,y,-.26,1.59,.104,.219,brass)
  }
  for(const j of [0,1,2,3,4]){
    const x=(j-2)*2.648
    s.room(x,7.27,3.512,2.32,4.56,572+j,opal)
    box(x,5.048,3.134,2.47,.177,.81,iron)
  }
  if(s.b.panes)s.f.wall(s.b.panes,0,5.13,-.415,14.26,9.79,undefined,0x95bccc)
  // A sunburst of individually inlaid metal rays under a stepped hood.
  for(let j=-14;j<=14;j++){
    const a=j*Math.PI/31,k=Math.sin(a),t=Math.cos(a)
    s.beam([k*1.23,6.18+t*.718,-.638],[k*6.893,6.18+t*(j%2?3.48:3.981),-.638],
      j%2?.073:.128,j%2?bronze:brass)
  }
  s.arch(0,6.17,-.712,2.211,1.451,.172,brass)
  s.arch(0,6.17,-.724,2.056,1.302,1.302,pearl,lit,24)
  box(0,5.753,-2.573,15.11,.623,5.327,iron)
  for(const j of [0,1,2])box(0,5.539+.186*j,-5.233,15.198,.048,.068,j===1?pearl:brass,j===1?lit:body)
  box(0,6.71,-5.01,14.68,1.376,.452,bronze)
  box(0,6.72,-5.244,14.49,1.268,.122,coal)
  s.sign(0,6.72,-5.319,13.88)
  for(let i=-4;i<=4;i++){
    const x=i*1.612
    box(x,5.399,-2.826,.782,.075,3.962,pearl,lit)
    if(i%2===0)s.halo(x,5.343,-4.576,2.52,gold,.45)
  }
  for(const k of both)for(const u of [4.721,7.112])s.beam([k*u,10.73,-.327],[k*u,6,-4.97],.112,bronze)
  s.stairs(0,.13,15.817,2,.153,.709,bluestone)
  for(const k of both){
    s.column(k*8.38,-1,0,11.791,.662,limestone)
    box(k*8.38,6.048,-1.674,.252,8.665,.132,bronze)
    box(k*8.38,6.048,-1.757,.109,8.892,.038,pearl,lit)
  }
}

function arcade(a,front,rear){
  const {w,box,wall,lit}=a
  const n=front||rear?15:9,span=(w-2)/n
  a.stone(0,12.388,.17,w-1.38,3.277)
  for(let i=0;i<n;i++){
    const x=span*(i+.5-n*.5)
    if(front&&Math.abs(x)<8)continue
    const service=rear&&Math.abs(x)<8
    const frame=service?bluestone:pier
    box(x,5.414,.603,span-.23,11.003,.718,frame)
    const tint=i%4?gold:opal
    a.room(x,7.87,.029,span-1.37,5.94,37+i*11,tint,.81)
    if(service){
      box(x,2.42,.04,span-.54,4.84,.279,iron)
      for(let j=1;j<=17;j++)wall(x,.24*j,-.121,span-.62,.044,slate)
      for(let j=-1;j<=1;j++)wall(x+j*.956,3.32,-.127,.894,.467,opal,lit,.46)
      for(const k of both)box(x+(span*.5-.386)*k,.68,-.53,.17,1.36,.19,brass)
    }else if(i===(n-1)/2)a.doors(0,.05,-.23,3.58,bronze,pearl)
    else{
      a.art(i%3?'hearth':'twilight',x,2.643,.089,span-.79,3.824,.79)
      box(x,.472,.117,span-.32,.847,.433,coal)
      for(const k of [-1,0,1]){
        const X=x+k*span*.245
        box(X,2.59,-.041,.074,3.86,.191,bronze)
        for(const h of [1.223,4.01])wall(X,h,-.151,span*.267,.053,brass)
      }
    }
    for(const k of both){
      const X=x+k*(span*.5-.255)
      box(X,5.801,-.088,.491,11.63,.836,pier)
      box(X,6.629,-.536,.244,9.53,.121,bronze)
      wall(X,6.637,-.606,.072,8.927,brass)
      box(X,1.209,-.193,.694,2.438,1.018,bluestone)
      box(X,10.857,-.213,.631,.676,.953,limestone)
      box(x+k*(span*.274),7.914,-.14,.079,5.821,.102,iron)
    }
    for(let j=0;j<4;j++)box(x,5.164+j*1.718,-.081,span-.928,.066,.27,bronze)
    box(x,4.735,-.331,span-.524,.254,.962,slate)
    box(x,4.631,-.84,span-1.101,.066,.086,pearl,lit)
    for(let j=0;j<7;j++){
      const X=x+(j-3)*.412,h=1.748-.34*Math.abs(j-3)
      box(X,12.142,-.067,.328,h,.603,j%2?bronze:bluestone)
      wall(X,12.142,-.377,.07,h-.183,j===3?pearl:brass,j===3?lit:a.body)
    }
  }
  for(const [y,h,d,color] of [[11.089,.321,1.37,limestone],[13.219,.441,1.51,pier],[13.53,.099,1.61,bronze],[13.871,.266,1.78,limestone]]){
    box(0,y,.005,w+1.369,h,d,color)
  }
}

export function* state(s){
  const {near,far,solid,box,glow}=s
  const faces=[s,s.flank(-1),s.flank(1),s.flank(0)]
  shaft(s,faces)
  if(near)yield
  lantern(s)
  if(far){
    box(0,7,24,83.2,14.1,47.3,pier)
    return
  }
  for(const k of both){
    bed(s,k*22.62,-7.85,15.29,3.38,.81,bluestone)
    bench(s,k*22.62,-10.439,4.84)
    bench(s,k*34,-8.286,3.34)
    for(const u of [11.841,32.028]){
      const x=k*u
      if(!near){
        solid(x,-6.821,.755,.755,4.924)
        glow(x,4.237,-6.821,13.7,pearl,.78)
      }else{
        s.drum(x,.064,-6.821,.391,1.067,slate,.311,8)
        s.drum(x,1.127,-6.821,.202,2.245,bronze,.156,8)
        s.drum(x,3.371,-6.821,.311,1.573,pearl,.322,8,s.lit)
        for(let j=0;j<4;j++)s.drum(x,3.328+.531*j,-6.821,.383,.073,bronze,.385,8)
        s.halo(x,4.326,-6.822,4.93,gold,.89)
      }
    }
  }
  if(!near){
    solid(0,24,83.4,47.62,69.96,14)
    for(const k of both)solid(k*8.38,-1,1.42,1.42,11.92)
    box(0,7.046,25.8,82.56,14.006,42.47,bluestone)
    for(const k of both)box(24.857*k,7.041,2.4,33.645,14.025,4.07,pier)
    for(const a of faces)for(let j=-2;j<=2;j++){
      const x=j*a.w*.189
      a.glow(x,4,-2,16.4,j?0xffdfad:opal,.65)
      if(j||a!==s)a.wall(x,6.64,.991,a.w*.158,8.56,iron)
    }
    return
  }
  yield
  concourse(s)
  for(const a of faces){
    yield
    arcade(a,a===s,a===faces[3])
  }
}
