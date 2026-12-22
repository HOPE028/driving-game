import {both,brass,bronze,coal,glass,gold,ice,iron,slate} from './gotham-masonry.js'
import {bed,bench} from './gotham-ornament.js'

const vermilion=0x9b4d37,cream=0xffe3b8,pine=0x184d48,stone=0xbfae94

// Inset, split sashes in the openings of the surveyed walls. Keep the
// interior light at the same address when the original joinery streams in.
function casement(s,u,y,v,w,h,seed){
  const tint=seed%7===0?ice:seed%4<2?gold:null
  if(!s.near){
    s.room(u,y,v,w,h,seed,tint,.89)
    return
  }
  for(const k of both){
    s.wall(u+w*.5*k,y,v-.042,.065,h+.06,iron)
    s.wall(u,y+h*.5*k,v-.05,w,.077,pine)
  }
  s.box(u,y+.02,v-.04,w,.083,.127,iron)
  s.box(u,y-h*.5-.096,v-.07,w+.28,.131,.45,stone)
  if(tint&&seed%3===0){
    for(let j=0;j<3;j++)s.wall(u,y+h*.46-j*.095,v-.067,w,.061,slate)
  }
}

// Each fire escape follows the landings along the brick side wall.
// The three flights and the drop ladder share one relief batch.
export function fireEscape(s,c=5.749){
  const {box,beam,max}=s
  const width=6.98
  for(let i=0;i<3;i++){
    const y=6.534+i*4.05
    box(c,y,2.682,width,.113,1.936,iron)
    box(c,y,1.697,width,.168,.093,slate)
    box(c,y+1.102,1.7,width,.061,.061,iron)
    box(c,y+.581,1.7,width,.046,.046,slate)
    const n=max?26:12
    for(let j=0;j<=n;j++)box(c+(j/n-.5)*width,y+.565,1.706,.042,1.095,.042,iron)
    for(const k of both){
      const u=c+k*width*.5
      for(const h of [.58,1.113])box(u,y+h,2.667,.054,.058,1.968,iron)
      beam([u,y-.08,1.8],[u,y-1.59,3.669],.098,slate)
      for(let j=1;j<7;j++)box(u,y+.557,1.7+j*.269,.042,1.094,.042,iron)
    }
    if(i===2)continue
    const k=i===0?1:-1
    for(const z of [2.038,2.89]){
      for(const h of [0,1.04])beam([c-2.1*k,y+h,z],[c+2.1*k,y+h+4.05,z],h?.064:.139,iron)
      for(let j=1;j<6;j++)box(c+(j/3-1)*2.1*k,y+.52+j*.675,z,.048,1.04,.048,iron)
    }
    for(let j=1;j<=18;j++)box(c+(j/9-1)*2.1*k,y+j*.225,2.46,.275,.067,.875,slate)
  }
  for(const k of both)box(c+.53*k,5.27,1.51,.083,4.96,.095,iron)
  for(let j=0;j<12;j++)box(c,2.94+j*.32,1.493,1.04,.057,.058,slate)
}

function lobby(a,front){
  const {box,wall,lit}=a
  if(!a.near){
    a.glow(0,4.17,-.12,13,cream,.86)
    for(const k of both)a.glow(k*4.836,3.161,1.97,7.1,gold,.5)
    return
  }
  a.stairs(0,3.02,3.54,2,.139,.45,stone)
  for(const k of both){
    const u=4.68*k
    a.art(front?'hearth':'twilight',u,2.242,3.161,4.09,2.287,.98)
    for(let j=-2;j<=2;j++)box(u+j*.986,2.246,3.034,.074,2.35,.112,bronze)
    for(const h of [1.105,2.912,3.398])box(u,h,3.023,4.12,.077,.171,bronze)
    // Backlit fabric over each bay. The awning has a curved end,
    // individually capped ribs and a scalloped edge over the sidewalk.
    for(let j=0;j<6;j++){
      const t=j*Math.PI/12,q=t+Math.PI/12
      const pt=(x,a0)=>a.at(x,3.635+.995*Math.cos(a0),2.667-1.413*Math.sin(a0))
      for(let i=0;i<11;i++){
        const X=u+(i-5.5)*.429,x=X+.431
        a.body.quad(pt(X,t),pt(x,t),pt(x,q),pt(X,q),i%2?pine:0x245450)
      }
      for(const dir of both){
        const x=u+dir*2.362
        a.body.quad(pt(x,t),pt(x,q),a.at(x,3.632,2.701),a.at(x,3.632,2.701),pine)
      }
    }
    box(u,3.548,1.342,4.723,.198,.186,pine)
    wall(u,3.526,1.239,4.717,.044,brass)
    box(u,3.397,1.659,4.31,.064,.178,cream,lit)
    for(let j=-5;j<=5;j++)a.arch(u+j*.429,3.476,1.232,.214,.133,.14,pine,a.body,6,Math.PI,2*Math.PI)
    box(k*1.673,2.332,2.235,.135,4.589,.134,bronze)
    a.drum(k*1.673,2.886,2.235,.247,.649,cream,.247,12,lit)
    a.halo(k*1.673,3.166,1.999,2.678,gold,.71)
  }
  a.doors(0,.28,2.819,2.673,bronze,gold)
  box(0,4.448,1.042,3.84,.473,3.71,pine)
  box(0,4.622,-.823,4.178,.919,.112,brass)
  box(0,4.622,-.888,4.077,.826,.048,coal)
  a.sign(0,4.621,-.931,3.95)
  for(let j=-3;j<=3;j++)box(j*.523,4.197,1.232,.261,.053,2.846,cream,lit)
}

// The upper wall of the original building is reserved for a billboard.
// Give it a set of arched studio windows with lights on the roof walk.
function ballroom(a){
  for(const k of [-1,0,1]){
    const u=k*4.725
    a.box(u,20.359,3.168,3.063,3.11,.217,coal)
    a.window(u,18.973,3.001,2.783,2.94,k===1?ice:gold,stone,true)
    for(const j of both)a.box(u+j*.56,19.891,2.955,.055,1.81,.076,bronze)
    a.box(u,18.653,2.792,3.591,.132,.721,slate)
    a.wall(u,18.715,2.402,2.514,.072,cream,a.lit,.82)
  }
}

export function marlowe(s){
  const {box,near,solid}=s
  if(!near){
    box(0,2.791,13,14.45,5.496,18.85,stone)
    box(0,11.647,13,14.364,12.321,18.92,vermilion)
    box(0,20.466,13,14.218,5.344,18.732,vermilion)
    box(0,24.421,7.665,3.012,4.091,3.672,vermilion)
    for(const y of [5.22,9.421,13.474,17.51,22.984]){
      box(0,y,13,15.193,y>15?.487:.211,19.938,stone)
    }
    solid(0,13,16.295,20.801,23.24,17.83)
    for(const k of both)solid(k*1.673,2.235,.31,.31,4.62)
  }
  for(const k of both){
    bed(s,k*6.532,-2.38,4.132,1.725,.644,slate)
    bench(s,k*6.591,-4.018,2.825)
  }
  for(const a of [s,s.flank(0)]){
    lobby(a,a===s)
    for(let i=0;i<3;i++)for(const k of both){
      const y=7.518+i*4.05
      casement(a,k*.808,y,2.536,.786,1.551,i+11*k+(a===s?21:43))
      for(let j=0;j<3;j++){
        const x=2.987+j*1.651
        casement(a,k*x,y,3.098,.658,1.569,31+i*5+j*9+k*7+(a===s?12:5))
      }
    }
    if(near)ballroom(a)
  }
  if(near){
    // Two lamps and a gilded edge pick out the blade above the canopy.
    for(const k of both){
      const a=s.wing(-1.815,.933,1.41,.212,k*Math.PI/2)
      a.box(0,6.884,0,1.071,3.376,.143,pine)
      for(const u of [-.437,.437])a.wall(u,6.883,-.081,.047,3.251,brass)
      for(const y of [5.469,8.295])a.wall(0,y,-.09,.748,.049,gold,a.lit)
      a.arch(0,7.123,-.089,.334,.342,.073,cream,a.lit,24,0,2*Math.PI)
      for(const j of both)a.beam([j*.309,6.909,-.091],[0,6.204,-.091],.073,brass,a.lit,.026)
      a.box(-.074*k,6.389,.091,.102,1.371,.223,brass)
    }
  }
  for(const k of both){
    const a=s.flank(k)
    for(let i=0;i<3;i++)for(const dir of both){
      for(const [j,x] of [3.187,5.689,8.121].entries()){
        casement(a,x*dir,7.527+i*4.05,3.637,.694,1.471,i*4+15+dir*6+k*5+j)
      }
    }
    if(!near){
      for(const u of [-2.474,2.474])a.glow(u,3.31,2.866,7,cream,.32)
      continue
    }
    fireEscape(a)
    // The short corner piers project 90 cm past the side wall.
    // Stop the ashlar inside them and turn the downpipes back to the cornice.
    a.stone(0,2.342,3.526,17.349,4.269,0xbda991)
    a.box(0,.178,3.501,17.531,.304,.392,slate)
    a.box(0,4.566,3.468,17.674,.219,.447,stone)
    for(const d of both){
      a.box(d*8.575,2.381,3.394,.262,4.603,.551,stone)
      const u=d*2.474
      a.box(u,3.427,3.424,.332,.831,.243,bronze)
      a.box(u,3.427,3.26,.19,.592,.126,cream,a.lit)
      a.halo(u,3.427,3.101,1.937,gold,.43)
    }
    for(const u of [-9.054,9.054]){
      a.drum(u,.11,2.511,.112,17.502,slate,.112,8)
      for(let j=1;j<16;j+=2)a.box(u,j,2.551,.321,.087,.394,iron)
      a.box(u,17.465,2.911,.223,.217,.971,slate)
    }
    for(const y of [7.91,11.96,16.01]){
      a.box(0,y,2.671,1.723,.791,.697,slate)
      for(let j=-5;j<=5;j++)a.wall(j*.139,y,2.311,.069,.668,iron)
    }
    for(const u of [-.736,.736]){
      a.box(u,11.1,3.011,.087,10.574,.12,iron)
      for(const y of [6.219,10.852,14.995])a.box(u,y,3.076,.16,.072,.368,bronze)
    }
    a.box(0,1.401,2.64,2.302,2.689,.47,slate)
    a.box(0,2.843,2.498,2.681,.151,.569,stone)
    a.box(0,3.65,2.653,1.456,.737,.211,slate)
    for(let j=-3;j<=3;j++)a.wall(0,3.65+j*.08,2.533,1.318,.041,iron)
    for(const d of both){
      a.box(.523*d,1.441,2.35,.941,2.531,.107,iron)
      a.wall(.523*d,2.187,2.281,.709,.468,glass)
      a.box(d*.164,1.381,2.211,.062,.371,.086,brass)
    }
  }
}
