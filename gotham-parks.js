import * as T from 'three'
import {Batch,groundTexture,randomSequence,treesTexture} from './scenery.js'
import {createGardens} from './monaco-gardens.js'
import {botany} from './max-plants.js'
import {shoots} from './max-leaves.js'
import {gotham} from './gotham-layout.js'
import {gardenCells} from './gotham-visibility.js'

// Use the scan's fine blades close to a wheel and its greener and
// drier patches at three scales. The oblique pass breaks the visible
// 13 m grid across long lawns without another high-resolution map.
export function lawnSurface(ultra){
  return shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',ultra?`
      vec2 meadow=street.xz;
      vec3 sod=texture2D(map,meadow/10.3).rgb;
      vec3 tuft=texture2D(map,mat2(.8,-.6,.6,.8)*meadow/3.16).rgb;
      vec4 cover=texture2D(map,mat2(.383,.924,-.924,.383)*meadow/57.7);
      float dry=smoothstep(.337,.637,cover.a+.38*(sod.r-sod.g));
      vec3 straw=mix(vec3(1.03,1.04,1.39),vec3(1.79,1.23,1.22),dry);
      vec3 blade=mix(sod,tuft,.56);
      diffuseColor.rgb*=mix(blade,cover.rgb,.28)*straw;
    `:'diffuseColor*=texture2D(map,street.xz/13.);')
  }
}

// Keep the contact patches in the existing pavement batches. Grouping
// the data into half tiles avoids keeping one scenery object per trunk.
export function parkShade(){
  const groups=new Map()
  function add(x,z,h,ratio){
    const i=Math.floor(x/120),j=Math.floor(z/120),id=i+65536*j
    if(!groups.has(id))groups.set(id,{x:i*120+60,z:j*120+60,canopy:[]})
    groups.get(id).canopy.push(x,z,h*ratio)
  }
  return {add,groups}
}

// Keep large street trees planted in their tree pits, including the
// root flare of the closest mesh. Use the same stable colour on every
// level of a tree and darken inner branches behind the outer leaves.
function nightCanopy(shader){
  shader.vertexShader=shader.vertexShader.replace('leafData=leaf.xyz;',`
    if(leaf.z<.5){
      float root=1.-smoothstep(.04,1.31,position.y);
      transformed.xz*=1.-root*.344*smoothstep(.43,.91,length(position.xz));
      vColor.rgb*=.54+.43*smoothstep(.0,.86,position.y);
    }else{
      vec2 site=instanceMatrix[3].xz;
      float stand=fract(dot(floor(site*.031),vec2(.3617,.744)));
      float tree=fract(dot(floor(site),vec2(.291,.6129)));
      float copper=smoothstep(.74,.96,stand*.62+tree*.38);
      float sky=smoothstep(2.65,10.3,position.y);
      float fringe=smoothstep(1.5,5.5,length(position.xz));
      float shade=.54+.33*fringe+.25*sky;
      vec3 cool=vec3(.68,.78,1.13)+vec3(.39,.16,-.12)*tree;
      vec3 warm=vec3(1.87,.57,.7);
      vColor.rgb*=shade*mix(cool,warm,copper);
    }
    leafData=leaf.xyz;
  `)
}
const leafLight=`
  vec3 light=lamp/(1.+.49*lamp);
  if(leafData.z<.5){
    // Deep bark furrows and indirect light toward the roots.
    vec2 woodUV=vec2(plantLocal.x*.91+plantLocal.z,plantLocal.y*.159);
    float ridges=texture2D(woodMap,woodUV*3.87).g;
    outgoingLight*=(.58+clamp(ridges*1.95,.04,.83))*
      (vec3(.17,.193,.265)+light*vec3(.92,.85,.84));
  }else{
    float green=outgoingLight.g;
    outgoingLight+=green*vec3(.073,0.,.174);
    vec3 sky=mix(vec3(.099,.142,.236),vec3(.255,.334,.496),crown);
    float lower=1.-smoothstep(3.,12.3,plantWorld.y);
    outgoingLight*=sky+light*(.48+.94*lower)*vec3(1.09,.94,.88);
  }
`

// Use the circuit's instanced branch and leaf geometry, with local
// illumination from the same light plan used by pavement and water.
export function nursery(root,b,photos,light,reserve){
  if(!photos){
    b.trees=new Batch('Gotham · park',treesTexture(),{alphaTest:.34})
    return {plant(x,y,z,h,k){
      const r=h*.42,u=.25*(k%4)
      for(const [dx,dz] of [[r,1],[-1,r]]){
        b.trees.quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
          0x809599,[u+.004,.004,u+.246,.996])
      }
    }}
  }
  const flora=botany('monza','Gotham')
  const textures={shoot:shoots('monza',randomSequence)}
  for(const [key,image] of Object.entries(photos)){
    const t=new T.Texture(image)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.colorSpace=key==='cutout'?T.NoColorSpace:T.SRGBColorSpace
    t.anisotropy=4
    t.needsUpdate=true
    textures[key]=t
  }
  const sun=new T.Vector3(-.65,.8,-.5).normalize()
  // Night lighting uses the local lamp texture and no daytime crown pass.
  const indexPlants=(items,range,shrubs)=>gardenCells(items,range,reserve?.(range,shrubs))
  const trees=createGardens(root,{textures,sun},{randomSequence,indexPlants,sunCopies:false},flora)
  const mat=trees.material,compile=mat.onBeforeCompile
  mat.customProgramCacheKey=()=>b.ultra?'gotham-night-canopy':'gotham-gardens'
  mat.onBeforeCompile=shader=>{
    compile(shader)
    if(b.ultra)nightCanopy(shader)
    shader.uniforms.lightPlan={value:light}
    shader.uniforms.plantArea={value:light.userData.lightArea??new T.Vector4(2330,1840,1/5120,-1/4096)}
    shader.fragmentShader='uniform sampler2D lightPlan;uniform vec4 plantArea;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uvLight=(plantWorld.xz+plantArea.xy)*plantArea.zw+vec2(0.,1.);
      vec3 lamp=texture2D(lightPlan,uvLight).rgb;
      float crown=smoothstep(0.,14.,plantWorld.y);
      ${b.ultra?leafLight:'outgoingLight*=vec3(.11,.23,.32)+.18*crown+lamp*(1.85-crown);'}
      #include <opaque_fragment>
    `)
  }
  return {
    plant(x,y,z,h,k,ratio,seed){
      const bed=seed==null?trees:{place:(...args)=>trees.place(...args,randomSequence(seed))}
      return flora.plant(bed,[x,y,z],k,h,ratio)
    },
    selectTrees:trees.selectTrees,finish:trees.finish,
    prepare(renderer){
      for(const t of Object.values(textures))renderer.initTexture(t)
      if(trees.records.value)renderer.initTexture(trees.records.value)
    },
    update(time,x,z,wet){trees.update(time,wet,{x,y:0,z})},
    dispose(){
      trees.dispose()
      for(const t of Object.values(textures))t.dispose()
    }
  }
}

const amber=0xffc582,haze=0x91c8fd,stone=0x69717a,iron=0x293848
const at=(p,h)=>[p[0],h,p[1]]
const turf=p=>[p[0]/13,-p[1]/13]
function lawn(b,points){
  const center=[0,0]
  for(const p of points){
    center[0]+=p[0]/points.length
    center[1]+=p[1]/points.length
  }
  // The quays sit just under the city's asphalt. Use explicit vertex
  // UVs so the grass blades keep a consistent scale around each curve.
  for(let i=0;i<points.length;i++){
    const a=points[i],c=points[(i+1)%points.length]
    const t=b.lawn
    t.quad(at(a,-.03),at(c,-.03),at(center,-.03),at(center,-.03),0xbecad7)
    t.uv.splice(t.uv.length-8,8,...turf(a),...turf(c),...turf(center),...turf(center))
    b.foundation.quad(at(a,-6),at(c,-6),at(c,-.04),at(a,-.04),0x273346)
    b.metal.quad(at(a,-.56),at(c,-.56),at(c,-.03),at(a,-.03),stone)
  }
}

function promenade(b,clear,points,style=amber){
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[a,c]=points[i],len=Math.hypot(a-x,c-z)
    const p=b.frame(x,z,(c-z)/len,(x-a)/len)
    p.strip(b.walk,0,len/2,4.6,len+.32,-.014,0xa9aa98)
    for(let d=7;d<len;d+=24){
      const [u,,v]=p.at(2.58,0,d)
      if(!clear(u,v,.5,5))continue
      p.box(2.58,2,d,.13,4,.13,iron,b.props)
      p.box(2.58,4.06,d,.31,.48,.31,style,b.lights)
      p.box(2.58,4.39,d,.58,.21,.58,iron,b.props)
      const lamp=p.at(2.58,4,d)
      b.halo(lamp,4.9,style,.91)
      b.spill(lamp,14.5,style,.85)
    }
  }
}

export function landscape(root,b,photos,clear,light){
  const random=randomSequence(761239),trees=nursery(root,b,photos,light)
  b.lawn=new Batch('Gotham · lawns',groundTexture('grass','monza'))
  const plant=(x,z,h,k=1+Math.floor(random()*3),ratio=.48)=>{
    if(!clear(x,z,h*ratio+.6,h+2))return
    trees.plant(x,-.07,z,h,k,ratio)
  }
  function grove(x,z,rx,rz,n,scale=1){
    for(let j=0;j<n;j++){
      const a=random()*Math.PI*2,r=Math.sqrt(random())
      const u=x+rx*Math.sin(a)*r,v=z+rz*Math.cos(a)*r
      const h=scale*(8+random()*13)
      plant(u,v,h)
      if(j%4===0)plant(u+4,v-3,2.3+random()*2,4,.72)
    }
  }
  // Robinson Park. Maintain the sightline from Seventh up to the bridge.
  lawn(b,[[-551,-842],[572,-842],[572,-595],[-551,-595]])
  promenade(b,clear,[[-548,-621],[-322,-648],[-91,-621],[179,-632],[572,-614]])
  grove(-294,-698,243,97,125)
  grove(315,-706,237,103,133)
  for(let x=-540;x<570;x+=16){
    plant(x,-603-random()*5,13+random()*9,2)
    plant(x,-600,2.4,4,.8)
  }

  // A tree-lined embankment follows the inside of the waterfront bend.
  lawn(b,[[-1176,-40],[-1130,-219],[-933,-358],[-860,-376],[-860,787],
    [-999,821],[-1122,701],[-1176,521]])
  promenade(b,clear,[[-1139,-142],[-1156,120],[-1155,508],[-1108,667],[-966,799]],haze)
  for(let z=-135;z<551;z+=16){
    plant(-1167,z,15+random()*10)
    plant(-1137,z+random()*13,18+random()*8,3)
  }
  grove(-1096,285,67,367,92)
  grove(-1030,689,69,81,45)

  // Reclaimed land inside each clover leaf. Leave a gap between the
  // islands for the shipping basin and a clear edge at both low quays.
  const island=(x,z,w,d,n)=>{
    const ring=[]
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16
      ring.push([x+w*Math.cos(a),z+d*Math.sin(a)])
    }
    lawn(b,ring)
    grove(x,z,w*.84,d*.81,n)
    promenade(b,clear,ring.filter((_,i)=>i%2===0).map(([u,v])=>[x+.86*(u-x),z+.87*(v-z)]))
  }
  island(160,1365,132,126,71)
  island(-169,1313,147,140,82)
  island(146,1000,164,106,56)
  island(-182,938,128,96,46)
  // The visual centre of the Knot is a park beneath the two high decks.
  // Stage long rows of high crowns along the road with lighted footpaths
  // wrapping around lower clusters of chestnut, lime and hazel.
  lawn(b,[[1070,277],[1468,267],[1808,101],[2020,208],[2181,422],
    [2181,622],[2017,805],[1666,1051],[1318,1106],[1070,827]])
  promenade(b,clear,[[1073,280],[1310,276],[1660,260],[1905,257],[2102,381],
    [2113,650],[1991,757],[1765,840],[1550,957],[1239,922]],haze)
  promenade(b,clear,[[1335,277],[1398,493],[1554,616],[1825,632],[2039,490],[2079,384]])
  for(const [x,z,w,d,n] of [[1378,425,212,128,102],[1498,805,220,116,97],
    [1850,490,180,108,73],[1927,724,107,58,37],[1716,895,112,95,41],
    [1631,201,102,57,44],[1139,493,56,182,41],[2139,550,28,91,24]]){
    grove(x,z,w,d,n,1.27)
  }
  for(const s of [0,1]){
    for(let x=1102;x<2050;x+=17)plant(x,(s?368:288)+random()*9,15+random()*10,1+s)
    for(let z=333;z<877;z+=18)plant((s?1801:1681)+random()*11,z,18+random()*10,2)
  }
  // Street planters follow the original curb, away from signal heads,
  // store entrances and the mouths of diagonals. Keep them on sidewalks.
  if(photos)for(const {edges,j:row} of gotham.blocks)if(row!==2)for(const {x,z,dx,dz,len} of edges){
    if(len<86||dx*dz!==0||Math.abs(x)<135&&z>125)continue
    const p=b.frame(x,z,-dx,-dz),count=Math.round(len/33)
    for(let j=1;j<count;j+=2){
      if(random()>.74)continue
      const u=-j*len/count+3.7
      const [a,,c]=p.at(u,.177,1.4)
      p.box(u,.239,1.4,2.12,.17,1.63,stone,b.relief)
      p.strip(b.relief,u,1.4,1.91,1.42,.329,0x201c16)
      trees.plant(a,.31,c,5+random()*2.9,3,.34)
      b.spill([a,0,c],6.5,amber,.63)
    }
  }
  // Shade the residential walks without obstructing the view across
  // the channel. Place a tree between each pair of street lamps.
  for(const {l,r,a,b:end} of gotham.river.lots){
    for(const x of [l+1.74,r-1.74]){
      const count=Math.max(1,Math.floor((end-a)/35))
      for(let i=1;i<count;i++){
        const z=a+i*(end-a)/count
        b.frame(x,z,1,0).box(0,.22,0,1.72,.17,2.41,stone,b.relief)
        trees.plant(x,.29,z,5.5+random()*2.7,2,.31)
        b.spill([x,0,z],7,amber,.44)
      }
    }
  }
  trees.finish?.()
  return trees
}
