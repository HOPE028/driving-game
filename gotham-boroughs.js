import {terminalPoint,loadingGate} from './gotham-terminal.js'
import {trace,position,shores,beaches} from './gotham-geography.js'

// Leave a triangular pedestrian block opposite the Times Square steps.
// Sixth used to run through both sides of the boulevard for 140 m.
// Ease out of the grid west of Third and return before Fourth, keeping
// the two north-south crosswalks on straight, level pavement.
function theatreBlock([a,b]){
  const length=Math.hypot(b.x-a.x,b.z-a.z)
  const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
  const line=[a]
  function sweep(from,to,start,end){
    const count=Math.ceil((to-from)/10)
    for(let i=0;i<=count;i++){
      const t=i/count,s=from+(to-from)*t
      const u=start+(end-start)*t*t*(3-2*t)
      line.push({x:a.x+s*dx+u*dz,z:a.z+s*dz-u*dx})
    }
  }
  sweep(320,511,0,53)
  sweep(612,789,53,0)
  line.push(b)
  return line
}

// At a turn shared by two roads, keep the averaged tangent inside
// the paved intersection. Each stop bar needs its own true approach,
// including the two streets which change name on the far side.
function stopTangents(line,centre){
  const result=[]
  for(const [i,p] of line.entries()){
    if(Math.hypot(p.x-centre.x,p.z-centre.z)>.001){
      result.push(p)
      continue
    }
    const inset=q=>{
      const u=q.x-p.x,v=q.z-p.z,k=12/Math.hypot(u,v)
      return {x:p.x+u*k,z:p.z+v*k}
    }
    result.push(inset(line[i-1]),p,inset(line[i+1]))
  }
  return result
}

// Leave a straight stretch through the lights long enough for both
// zebra crossings. Rejoin the grid with zero lateral velocity.
function easeThrough(line,crossing,heading,straight){
  const i=line.indexOf(crossing)
  const ux=Math.cos(heading),uz=Math.sin(heading)
  function arm(q,sign){
    const dx=q.x-crossing.x,dz=q.z-crossing.z
    const length=Math.hypot(dx,dz),curve=[]
    for(let d=straight;d<length-6;d+=12){
      const t=(d-straight)/(length-straight)
      const k=(1-t)*(1-t)*(1+2*t)
      curve.push({x:crossing.x+d*(k*sign*ux+(1-k)*dx/length),
        z:crossing.z+d*(k*sign*uz+(1-k)*dz/length)})
    }
    return curve
  }
  line.splice(i,1,...arm(line[i-1],-1).reverse(),crossing,...arm(line[i+1],1))
}

function openCorner(line,crossing,from,to,angle){
  easeThrough(line,crossing,Math.atan2(to.z-from.z,to.x-from.x)+angle,45)
}

function crossingPoint(p,q,a,b){
  const u=b.x-a.x,v=b.z-a.z
  const t=((a.x-p.x)*v-(a.z-p.z)*u)/((q.x-p.x)*v-(q.z-p.z)*u)
  return {x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t}
}

// Survey the avenue crossings before laying out service alleys. Keep
// Garden Avenue on its original alignment through the freeway ramps.
function bristolStreets(across,avenues){
  function at(street,fraction){
    const row=across[street-1]
    const a=row[0],b=row.at(-1),t=fraction/5
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}
  }
  // The diagonal meets Third at Second and Twelfth. At the south end
  // Second Avenue terminates on Garden, instead of a metre short.
  function meet(street,column,a,b){
    const p=at(street,0),q=at(street,5)
    const joint=crossingPoint(p,q,a,b)
    if(column!==null)Object.assign(across[street-1][column],joint)
    return joint
  }
  const [north,gate,turn,quay]=trace([338,196,328,222,301,262,286,284])
  meet(2,2,north,gate)
  meet(12,2,turn,quay)
  meet(14,1,turn,quay)
  // Leave a distinct row of lots east of Garden from Fourth to Tenth.
  // Return to the original grid before reaching the Narrows.
  const columns=[3.56,3.56,3.53,3.48,3.46,3.45,3.4,3.16]
  columns.forEach((k,i)=>Object.assign(across[3+i][3],at(i+4,k)))
  const junction=meet(6,null,gate,turn)
  const heights=[at(10,1),at(9,1.64),at(8,2.29),at(7,2.39),junction,at(5,3.19),at(4,3.18)]
  openCorner(heights,junction,turn,gate,.49)
  // First Street runs one short block south of Amusement Mile, then
  // meets the diagonal before the Cathedral Way interchange.
  const top=across[0],east=position(350.9,201+4.1*18/21)
  for(const [j,t] of [0,.18,.506,.682,.857,1].entries()){
    top[j].x=top[0].x+t*(east.x-top[0].x)
    top[j].z=top[0].z+t*(east.z-top[0].z)
  }
  const third=avenues[2]
  openCorner(third,across[1][2],north,gate,.46)
  openCorner(third,across[11][2],turn,quay,-.46)
  // Fourth and Fifth are a block apart behind the borough hall.
  // Fan Fifth out before it crosses the diagonal so it has its own light.
  const fifth=avenues[4]
  const [a,b]=trace([355,201,334,219])
  const joint=crossingPoint(fifth[1],fifth[2],a,b)
  fifth.splice(2,0,joint)
  openCorner(fifth,joint,a,b,-.49)
  return heights
}

// The west and east district grids turn at different latitudes. Take
// a fraction of a block from each side to form a continuous row of
// buildable plots between Sixth and First, keeping the four ends fixed.
function insetBoundary(across,column,steps){
  for(const [i,t] of steps.entries()){
    const p=across[i].at(column),q=across[i].at(column===0?1:-2)
    p.x+=t*(q.x-p.x)
    p.z+=t*(q.z-p.z)
  }
}

// Keep the waterfront boulevard outside the Aparo grid. The short
// northern blocks widen back to their normal pitch by Ninth Street.
function aparoStreets(across){
  insetBoundary(across,-1,[0,.08,.23,.39,.55,.59,.57,.53,.45,.39,.3,.18,0])
  const north=across[0]
  Object.assign(north[0],position(312.4,184.5))
  Object.assign(north[5],position(326.8,191.7))
  const offsets=[0,.31,.27,.21,.14,.08,.05,.02,0,.02,0]
  for(const [i,t] of offsets.entries()){
    const row=across[i],a=row[0],b=row.at(-1)
    const x=b.x-a.x,z=b.z-a.z
    a.x+=t*x
    a.z+=t*z
    for(let j=1;j<5;j++){
      row[j].x=a.x+x*(1-t)*j/5
      row[j].z=a.z+z*(1-t)*j/5
    }
  }
}

// Keep a block of shops between West Park and the angled waterfront.
// Leave the avenues nearest the bank on their original centre lines.
function parkEdge(across){
  for(const [i,inset] of [0,.1,.65,1.26,1.15,1.1,1.22].entries()){
    const row=across[i],a=row[0],b=row[4]
    const x=(b.x-a.x)/4,z=(b.z-a.z)/4
    for(let j=0;j<4;j++){
      const shift=inset*(1-j/4)
      row[j].x+=x*shift
      row[j].z+=z*shift
    }
  }
  // End at the bend in Reservoir Drive, including the eastbound
  // one-way on Third. Leaving even a short tail strands route searches.
  Object.assign(across[1].at(-1),position(300+3/8,483))
  Object.assign(across[2].at(-1),position(303+12/11,492))
  const south=across[6]
  for(const p of south){
    p.z=position(0,518).z+(p.x-position(315,518).x)*.2
  }
  Object.assign(south[0],position(283,511.6))
}

// Carry the one-way pairs and selected cross streets to the opposite
// avenue. Keep each landing on the exact centreline of the far block.
function joinBoroughs(plans){
  const road=name=>plans.find(p=>p.name===name).line
  function extend(name,numbers,target,atEnd,label='St'){
    const avenue=road(target)
    for(const n of numbers){
      const line=road(name+' '+n+' '+label)
      const p=line.at(atEnd?-1:0),q=line.at(atEnd?-2:1)
      // The same ray can hit the quayside twice around a headland.
      // Stop at the nearest usable segment in front of this block.
      let nearest=Infinity,landing
      for(let j=1;j<avenue.length;j++){
        const a=avenue[j-1],b=avenue[j]
        const {x,z}=crossingPoint(p,q,a,b)
        if(!Number.isFinite(x)||(x-p.x)*(p.x-q.x)+(z-p.z)*(p.z-q.z)<=0)continue
        if((x-a.x)*(x-b.x)+(z-a.z)*(z-b.z)>0)continue
        const length=(x-p.x)**2+(z-p.z)**2
        if(length<nearest){
          landing={x,z}
          nearest=length
        }
      }
      if(!landing)throw new Error('Missing connection from '+name+' '+n+' to '+target)
      if(atEnd)line.push(landing)
      else line.unshift(landing)
    }
  }
  extend('Aparo',[2,3,5,6,9],'Bristol 1 Ave',true)
  extend('Bristol',[3,4,6,7,8,10],'Aparo 6 Ave',false)
  extend('Aparo',[2,3,4,5,6],'Amusement Mile',false)
  extend('Aparo',[7,9,11,12,13],'Aparo Quay',false)
  extend('Gardens West',[7,9,11,13],'Museum Row',true)
  extend('Aparo',[1,3,4,6],'Aparo Quay',true,'Ave')
  extend('Gardens West',[5],'Aparo Quay',true,'Ave')
  extend('Narrows',[2,3,5],'Aparo Quay',false,'Ave')
  road('Otisburg 1 Ave').push(road('West Park 1 St')[0])
  extend('Gotham West',[6],'Gotham West 3 Ave',true)
  extend('Gotham West',[7],'Gotham West 2 Ave',true)
  extend('West Park',[2],'Gotham Quay',false)
  // Turn the opposing blocks into one set of lights each.
  for(const [east,west] of [[3,1],[4,2],[5,3],[6,4]]){
    road('West Park '+east+' St').unshift(road('Lincoln '+west+' St').at(-1))
  }
  // Ease away from the quay before First joins Seventh. Keep First
  // square to the crossing, leaving two full widths for stop bars.
  const first=road('West Park 1 Ave'),seventh=road('West Park 7 St')
  first.splice(-1,0,...trace([280.25,509.05,281.77,510.02]))
  seventh.unshift(...trace([278,512,279.5,511.42,280.45,511.22,281.6,511.32]))
  extend('Robbinsville',[1,4,5],'Sheldon Drive',false)
  extend('Robbinsville',[1,2,4,5],'Carmine Drive',true,'Ave')
  // East End flows straight across Sheldon without a second stop.
  for(const i of [2,3])road('Robbinsville '+i+' St').unshift(road('East End '+(8+i)+' St').at(-1))
  const shore=road('Amusement Mile')
  road('Aparo 1 Ave').unshift(shore[2])
  road('Aparo 4 Ave').unshift(crossingPoint(...road('Aparo 4 Ave').slice(0,2),shore[2],shore[3]))
  road('Aparo 6 Ave').unshift(shore[3])
  function shape(name,...indices){
    const street=plans.find(p=>p.name===name)
    const corners=indices.map(i=>street.line[i])
    for(const centre of corners)street.line=stopTangents(street.line,centre)
  }
  shape('Amusement Mile',2,3,4,5)
  shape('Aparo 1 Ave',1)
  shape('Museum Row',3)
  shape('Carmine Drive',5,7,8)
  const gate=road('Gardens West 5 St').at(-1)
  shape('Gardens West 5 Ave',road('Gardens West 5 Ave').indexOf(gate))
  // Turn the two diagonals into a two-phase crossing, with the same
  // junction at the centre and every neighbouring side street pinned.
  const corner=position(355,201)
  function bend(name,prev,next,heading){
    const line=road(name)
    const i=line.findIndex(p=>p.x===corner.x&&p.z===corner.z)
    const centre=line[i]
    line.splice(i,1,prev,centre,...(next?[next]:[]))
    easeThrough(line,centre,heading*Math.PI/180,28)
  }
  bend('Gotham Heights',road('Bristol 1 St').at(-1),road('Gardens West 2 Ave')[0],-22)
  bend('Cathedral Way',road('Gardens West 2 St')[0],null,-97)
}

// Each survey row records the two kerb lines and how many cross streets
// fit before the next row. This lets adjoining grids fan out, follow a
// headland, or turn a corner together without stretching the waterfront.
export function streetPlans(blocks=[]){
  const plans=[]
  let heights,bristolCorner
  function path(kind,name,numbers){
    const line=trace(numbers)
    plans.push({kind,name,line})
    return line
  }
  const street=(name,points)=>path('street',name,points)
  const avenue=(name,points)=>path('avenue',name,points)
  const bridge=(name,points)=>path('bridge',name,points)
  // Boundaries shared with a named road or the adjacent grid belong
  // to one road only, for the pavement, traffic and turn-by-turn graph.
  // Use the same one-based avenue and street numbers as the road signs.
  function grid(name,columns,rows,omit={}){
    const across=[],along=Array.from({length:columns+1},()=>[])
    function row(a,b,c,d){
      const line=[]
      along.forEach((road,j)=>{
        const t=j/columns
        const p=position(a+t*(c-a),b+t*(d-b))
        line.push(p)
        road.push(p)
      })
      across.push(line)
    }
    for(let i=1;i<rows.length;i++){
      const [a,b,c,d,n]=rows[i-1],[e,f,g,h]=rows[i]
      for(let k=0;k<n;k++){
        const u=k/n
        row(a+(e-a)*u,b+(f-b)*u,c+(g-c)*u,d+(h-d)*u)
      }
    }
    row(...rows.at(-1))
    if(name==='Aparo')aparoStreets(across)
    if(name==='West Park')parkEdge(across)
    if(name==='Park South'){
      // Fifth is the one-way street one block south of the reservoir.
      across[4].forEach((p,j)=>{
        const q=across[5][j]
        p.x=(p.x+q.x)/2
        p.z=(p.z+q.z)/2
      })
    }
    if(name==='Robbinsville'){
      // Bow the last three blocks around the inlet. Leave the highway
      // ramps on Carmine Drive and a full row of buildings inland.
      const bends=[[370.4,373,376.6,380.9],[375.65,377.6,380.8,384.6],[381,381,384,387.9]]
      bends.forEach((row,i)=>row.forEach((v,j)=>{across[i+2][j+1].z=position(0,v).z}))
    }
    if(name==='Gardens West'){
      // Step the block edge back from the garden gates. Thirteenth
      // stays one short block inland of the busier quayside.
      // Match the two pairs of facing streets on the Uptown grid.
      Object.assign(across[1][4],position(377-23*11/43,207))
      Object.assign(across[3][4],position(377-23*33/43,229))
      const last=across.at(-1)
      Object.assign(last[0],position(306.5,286-2.5*29/21))
      Object.assign(last[4],position(329.4,287.35))
      for(const [i,t] of [0,.24,.38,.4,.39,.46,.52,.59,0].entries()){
        const row=across[4+i],a=row[0],b=row[4]
        for(let j=1;j<=4;j++){
          row[j].x=a.x+(b.x-a.x)*(1-t/4)*j/4
          row[j].z=a.z+(b.z-a.z)*(1-t/4)*j/4
        }
      }
    }
    if(name==='Bristol'){
      heights=bristolStreets(across,along)
      insetBoundary(across,0,[0,.1,.31,.46,.55,.59,.58,.52,.45,.36,.23,.09,0,0])
      bristolCorner=across[10][0]
    }
    for(let i=0;i<across.length-1;i++)for(let j=0;j<columns;j++){
      const a=across[i],b=across[i+1]
      blocks.push({name,i,j,points:[a[j],a[j+1],b[j+1],b[j]]})
    }
    for(const [group,label] of [[along,'Ave'],[across,'St']]){
      group.forEach((line,i)=>{
        if(omit[label]?.includes(i+1))return
        // Give five-block neighbourhoods a through avenue in the middle.
        const through=i%5===0||i===group.length-1||(group.length===6&&i===3)
        const kind=through?'avenue':'street'
        // Omit collinear survey points. Intersections are split when
        // the driver opens navigation, independent of drawing detail.
        const points=line.filter((p,j)=>{
          if(!j||j===line.length-1)return true
          const a=line[j-1],b=line[j+1]
          return Math.abs((p.x-a.x)*(b.z-a.z)-(b.x-a.x)*(p.z-a.z))>.001
        })
        plans.push({kind,name:name+' '+(i+1)+' '+label,line:points})
      })
    }
  }

  // Fractional coordinates below meet another grid exactly on a slope.
  // The north island. The long western avenues lean toward the gardens,
  // while the eastern grid turns to follow the yacht basin and the inlet.
  grid('Aparo',5,[
    [306,180,328,190,4],[291,204,315,219,5],[270,237,292,251,3],[263,260,282,271]
  ])
  grid('Bristol',5,[
    [329,195,355,200,4],[309,221,334,236,5],[290,253,310,267,4],[284,280.1,303,286]
  ])
  grid('Gardens West',4,[
    [355,201,377,196,4],[341,229,354,239,4],[325,257,345,267,4],[304,286,333,291]
  ],{Ave:[1],St:[1]})
  grid('Uptown',6,[
    [377,196,416,194,2],[377-23*11/43,207,410,211,3],[377-23*33/43,229,404,226,2],[354,239,392,251]
  ],{Ave:[1,7],St:[1,8]})
  grid('Cathedral',5,[
    [416,194,431,215,2],[410,211,435,227,2],[404,226,439,240,4],[392,251,427,264,5],[377,294,420,289]
  ],{Ave:[1]})
  grid('Amusement',10,[
    [431,194,516,209,2],[435,205,511,215,1],[438,212,506,216]
  ],{Ave:[1],St:[4]})
  grid('Rogers',5,[
    [427,264,474,270,3],[420,289,475,282]
  ],{Ave:[1],St:[4]})
  grid('Burnley',11,[
    // Carry 1st Street all the way to the East River Road embankment.
    [380,297,477+3*3/22,285,3],[370,318,468,307,4],[359,339,459,347]
  ],{Ave:[1]})
  grid('Sprang',7,[
    [395,341.88,459,347,2],[392,346,455,371]
  ],{St:[1,3]})
  grid('East End',5,[
    [477,282,499,287,3],[480,304,513,307,4],[474,327,508,340,3],[470,351,497,369]
  ],{Ave:[1,6]})
  grid('Robbinsville',5,[
    [506.6,355.8,544,373,1],[504.7,361.25,542,379,1],[500.8,369.6,540,385,1],
    [498.7,375.28,536.5,388.5,1],[496.4,382,533,392]
  ],{Ave:[6]})
  avenue('Canal Avenue',[380,297,370,318,359,339])
  avenue('East Market',[499,287,513,307])
  avenue('Sheldon Lane',[508,340,510.25,347.6,514.08,359.24])
  // Finish the short descent at the coast between the freeway
  // exit and Beach Road. The diagonal here has x + z = 925.
  const cape=525+(925-525-391)/(1+9/12)
  avenue('Cape Road',[540,385,cape,925-cape])
  avenue('Amusement Mile',[285,211,301,195,312,181,328,189,338,196,353.8,196.85,368,191,382,185,396,182,417,191,431,194,449,193,465,192,484,202,501,202,516,209,509,221,505,222])
  avenue('Aparo Quay',[285,211,270,231,263,249,257,256,260,268,277,275,286,284,289,289,303,291,330,291,354,295,380,297,420,289,475,282,477,282,500,274,517,265,534,249,538,249])
  const skyline=[position(270-7*12/23,249),bristolCorner,...heights,
    ...trace([334,219,355,201,377,196,416,194,431,194])]
  plans.push({kind:'avenue',name:'Gotham Heights',line:stopTangents(skyline,bristolCorner)})
  avenue('Garden Avenue',[338,196,328,222,301,262,286,284,286.12,289.4,288,294,292.7,300,298,306,325,319,350,333,359,339,392,346,455,371])
  avenue('Cathedral Way',[303,286,304,286,325,257,341,229,355,201,353.8,196.85])
  avenue('Museum Row',[330,291,345.1,274,355.8,244.2,354,239,392,251])
  avenue('Botanical Drive',[354,295,377,294])
  avenue('Hill Street',[416,194,410,211])
  avenue('Rogers Yacht Basin',[431,194,435,205,438,212,439.31,217.5,439.26,220.8,439,224,442.29,227,449,238,465,246,493,246,505,242])
  street('Boardwalk',[438,212,506,216])
  bridge('East River Road',[416,194,430,207,439,224,448,251,459,261,474,270,477,282,480,304,474,327,470,351,455,371,433,384])
  bridge('Old Gotham Road',[396.5,195,410,211,404,226,392,251,377,294,377,300,365,313,350,333,342,358])
  avenue('Gotham University',[308.5,291,315.6,295.8,326.14,302.8,335,310,365,313,420,313,460,319,474+2.8*6/23,324.2,508+4.1*5/33,335.9])
  // The bridge approach meets Carmine Drive where both streets end.
  const landing=386-2/6
  avenue('Sheldon Drive',[517,265,534,270,542,276,521,283,514,295,513,307,508,340,497,369,491,landing])
  // Let the arterial cross the neck of the cape. Beach Road takes
  // the scenic route and returns by the lighthouse.
  const eastGate=400-1.5*15/7
  avenue('Carmine Drive',[455,371,475,383,493,386,512,385,525,391,537,400,541,398.12,545.5,eastGate,540,385,544,373])
  avenue('Founders Avenue',[422,346+25*30/63,433,376])
  bridge('Sprang Street',[431,287.6,429,312,426,341,424,369,422,373])

  // The tidal channel and Arkham are open underneath the spans.
  bridge('Madison Bridge',[286,284,277,301,266,313,259,316])
  avenue('Arkham Avenue',[259,316,248,315,250,304,263,308,274,316,291,327,305,331,326,340,343,351,342,358])
  street('Asylum Road',[259,316,267,337,271,368,279,371,291,364,304,360,320,354,342,358])
  bridge('Narrows Bridge',[342,358,352,369,359,378])
  bridge('Channel Bridge',[422,373,422,385])
  bridge('Robbinsville Bridge',[491,landing,476,418,467,439])
  bridge('Founders Bridge',[433,376,433,390,430,394])

  // Lower Gotham's reservoir, park drives and the avenues down to
  // Diamond District. The angled north grid straightens at Grand Circus.
  grid('Upper West',7,[
    [280,391,330,375,3],[287,407,339,394,3],[298,421,344,418]
  ],{Ave:[1],St:[7]})
  grid('Grant',9,[
    [330,375,396,365,2],[339,394,412,380,3],[344,418,430,394]
  ],{Ave:[1],St:[6]})
  grid('East Park',10,[
    [344,418,430,394,4],[355,449,438,429,6],[371,497,451,483,3],[382,524,420,519]
  ],{Ave:[1,4,11],St:[1]})
  grid('East Village',4,[
    [438+13/6,438,467,439,4],[444.5,456,472,456,5],[451,483,471,491]
  ],{Ave:[1,5]})
  // The west side narrows between Otisburg and the reservoir.
  // Stagger the rows along the diagonal avenues as far as Broadway.
  const westernEnds=[[250,468],[262,453],[266,448],[278,437.875],[282,434.5],[290,427.75]]
  const westAvenues=westernEnds.map(([x,z],i)=>{
    const add=i===0||i===5?avenue:street
    // King occupies the last block of Fourth into West Park.
    const end=i===3?[278,457+5*17/26]:[248+51*(i+1)/7,475-(i+1)/7]
    return add('Gotham West '+(i+1)+' Ave',[x,z,...end])
  })
  // Each longer cross street adds a block. Only cut service alleys
  // between complete blocks, leaving the triangular plots intact.
  let previous
  for(const [i,[x,z]] of [[290,427.75],[282,434.5],[274,441.25],[266,448],[262,453]].entries()){
    const add=i===0?avenue:street
    const [a,b]=add('Gotham West '+(i+1)+' St',[x,z,298+Math.max(0,z-451)/23,z])
    const row=westAvenues.slice(5-i).map(([p,q])=>crossingPoint(p,q,a,b))
    row.push(b)
    for(let j=1;j<=i;j++){
      blocks.push({name:'Gotham West',i:i-1,j:j+5-i,points:[previous[j-1],previous[j],row[j+1],row[j]]})
    }
    previous=row
  }
  avenue('Gotham West 6 St',[254,463,263,465])
  street('Gotham West 7 St',[250,468,259,469])
  grid('West Park',7,[
    [248,475,299,474,3],[260,497,309,501,3],[278,512,315,518]
  ],{Ave:[8]})
  grid('Union',8,[
    [258,522,315-18/31,527,4],[252,547,313,549,6],[264,589,316,590,3],[276,609,318,610]
  ],{Ave:[1,9],St:[5,11]})
  grid('Park South',3,[
    [315,518,329,520,4],[313,549,333,556,4],[316,590,338,582,6],[318,610,340,607]
  ],{Ave:[1,4],St:[9]})
  grid('Diamond',6,[
    [338,582,393,581,3],[340,607,403,602,3],[341,629,408,617,3],[346,649,397,645]
  ],{Ave:[7],St:[1]})
  grid('Fashion',6,[
    [390,535,424,529,3],[396,556,430,552,3],[408,578,437,575,4],[414,601,442,602]
  ],{Ave:[1,7],St:[11]})
  grid('Port Adams',7,[
    [424,529,495,546,2],[434,555,501,543,3],[437,575,512,560]
  ],{St:[1]})
  grid('South Street',6,[
    [328,640,379,656,3],[335,664,371,668,3],[329,694,366,690]
  ],{St:[7]})
  avenue('Upper West Drive',[280,391,287,407])
  avenue('East Park Drive',[451,483,420,519])
  avenue('Park Lane',[329,520,333,556])
  avenue('Garment Street',[396,556,408,578])
  avenue('Reservoir Drive',[344,418,355,449,371,497,382,524,390,535,396,556,396,574,393,581,338,582,333,556,313,549,315,518,309,501,303,490,300,482,299,474,298,451,298,421])
  street('Lake Terrace',[299,474,308,461,313,456,320,452,338,447,355,449])
  street('South Green',[315,518,327,512,343,507,353,505,371,497])
  const terrace=329+22/9
  street('The Mall',[terrace,542,348,549,360,551,368,541,371,523,371,497])
  street('Terrace Drive',[382,524,391,530,392,542,381,546,368,541,358,541,351,536,341,535,terrace,542,313+22/31,538])
  avenue('Grand Circus',[393,581,389,577,389,571,393,566,399,565,405,568,407,574,405,579,399,582,393,581])
  avenue('Diamond Avenue',[359,378,368,406,380,442,392,481,399,516,396,556,399,565])
  avenue('Sprang Avenue',[422,385,430,394,438,429,451,483,460,496,471,491,472,456,467,439])
  avenue('Miller Road',[471,491,453,495,427,507,420,519,424,529,430,552,437,575,442,602,431,638,428,665])
  avenue('Port Avenue',[424,529,495,546,512,540,524,547,534,566,536,582,527,604,517,621,498,642,469,659,447,665,428,665])
  avenue('Broadway',[240,425,267,439,273,457,299,474,315,497,315,518])
  avenue('South Park Avenue',[313,549,316,590,318,610,341,629])
  avenue('East Broadway',[414,601,442,602,501,579,530,563])
  // Meet Sixth Avenue exactly. A separate start on the west kerb
  // created two phantom junctions within 13 m of the Theatre Row lights.
  const stage=[392.5+13/3*(20.5/97),606.25]
  avenue('Times Square',[341,629,363,619,383,609,...stage,405,579,408,578,414,601])
  // Rejoin the original kerb before the Orpheum forecourt.
  avenue('Theatre Row',[...stage,398,606-25/21,414,601])
  avenue('Design Way',[414,601,408,617])
  avenue('Gotham Plaza',[393,581,403,602,408,617,397,645,398,653,411,658,428,665,422,673])
  bridge('Central Avenue',[267,439,283,424,298,421,344,418,430,394,455,371])
  avenue('King Street',[258,458,263,460.4,269.5,463.6,273,466.3,275,469,248+51*4/7,475-4/7])
  avenue('South Broadway',[328,640,348,653,372,664,391,668])
  avenue('Plaza Drive',[397,645,408,639,442,602])

  // The rail yards, the old waterfront and the finger piers are laid
  // out in shorter, turning blocks. Follow both sides of the port.
  grid('Otisburg',5,[
    [212,451,240,425,3],[223,460,252,438,3],[246,473,266,448]
  ])
  grid('Docks',5,[
    [199,517,224,491,3],[217,534,241,506,3],[230,543,258,522]
  ],{Ave:[1,6]})
  grid('Bowery',5,[
    [214,559,252,547,4],[219,586,264,589,4],[215,614,276,609]
  ],{Ave:[6]})
  grid('Chinatown',6,[
    [225,626,278.4,617,3],[239,645,285,639,3],[254,664,302,666]
  ],{Ave:[1,7]})
  grid('Financial',4,[
    [276,609,318,610,3],[285,639,324,632,3],[302,666,328,640]
  ],{Ave:[1,5],St:[1,2]})
  grid('Harbor',6,[
    [445,621,512,596,4],[440,645,509,624,3],[447,665,498,642]
  ],{Ave:[1,7]})
  grid('Drydock',4,[
    [530,563,501,579,3],[540,593,512,596,3],[528,620,509,624,3],[508,650,498,642,4],[479,679,469,659]
  ],{Ave:[1,5],St:[1]})
  avenue('Rail Slip',[199,517,217,534])
  avenue('Civic Avenue',[318,610,324,632])
  avenue('Wharf Street',[501,579,512,596,509,624,498,642])
  avenue('Gotham Quay',[276,388,251,405,228,430,212,451,204,461,221,465,240,476,254,488,278,512,298,521,315-18/31,527])
  avenue('Dixon Docks',[221,465,225,475,224,491,213,493,199,504,189,521,195,537,206,554,211,564,207,599,205,617,218,641,240,657,254,664,269,666,295,677,319,693,329,694])
  avenue('Tribune Street',[224,491,241,506,258,522,252,547,264,589,276,609,285,639,302,666,319,693])
  avenue('Water Street',[199,517,195,537,216,551,252,547,313,549])
  avenue('Foundry Street',[205,617,215,614,229,605,264,589,316,590,338,582])
  street('Old Slip',[215,614,225,626,239,645,254,664,268,648,285,639,311,618,318,610])
  avenue('Town Hall',[278.4,617,311,618,324,632,328,640,329,694,366,690,391,668,411,658])
  avenue('Port Adams Way',[437,575,501,566,512,560,530,563,540,593,528,620,508,650,479,679])
  street('Pier Street',[442,602,445,621,440,645,447,665])
  street('Blackgate Lane',[447,665,461,675,468,675,479,679])
  street('South Wharf',[512,560,519,570,512,596,501,610,491,618,462,629,440,645,428,665])

  // Fine blocks between the radial routes on the western headlands.
  grid('Canal',5,[[334,297,377,300,2],[335,310,365,313,2],[325,319,350,333]],{Ave:[6],St:[3,5]})
  grid('Lincoln',3,[
    [241,489,254,488,1],[244,493+1/3,262,496,1],[247,497+2/3,268,502,1],
    [250,502,273.25,507.25,1],[254,512,288,516.5,1],[258,522,298,521]
  ],{Ave:[4]})
  grid('Upper Quay',4,[[240,425,276,388,3],[252,438,287,407,2],[266,448,298,421]],{Ave:[1]})
  grid('West Slip',3,[[195,537,216,551,2],[208,525,230,543]],{St:[1]})
  grid('Lower Park',3,[[309,501,327,512,2],[315,518,329,520]],{Ave:[1],St:[3]})
  grid('Grand',6,[[382,524,420,519,2],[390,535,424,529]],{Ave:[1,7],St:[1,3]})
  grid('Exchange',4,[[414,601,442,602,3],[408,617,436.5,620,3],[397,645,431,638]],{Ave:[1,5],St:[1]})
  grid('Old Port',5,[[442,602,501,579,2],[445,621,512,596]],{Ave:[1,6],St:[1,3]})
  grid('Waterloo',3,[[302,666,328,640,3],[316,679,335,664,2],[319,693,329,694]],{Ave:[4],St:[1,6]})
  // The blocks behind the port and the wedge beside the Narrows.
  grid('Seaport',6,[[437,575,501,566,3],[442,602,501,579]],{Ave:[1],St:[1,4]})
  grid('Narrows',5,[
    [288,294,334,297,1],[292.7,300,334.5,303.5,1],[298,306,335,310]
  ],{Ave:[1,6]})
  joinBoroughs(plans)
  for(const [name,point] of [['Terrace Drive',position(terrace,542)],['Reservoir Drive',position(333,556)],
    ['Terrace Drive',position(392,542)],['Reservoir Drive',position(338,582)],
    ['Reservoir Drive',position(393,581)],['Reservoir Drive',position(313,549)],['Gotham Quay',position(278,512)],
    ['Garden Avenue',position(286,284)],['Aparo Quay',position(286,284)],
    ['Gotham University',position(335,310)],['Canal 1 Ave',position(335,310)]]){
    const r=plans.find(p=>p.name===name)
    r.line=stopTangents(r.line,point)
  }
  // Continue the dock and market districts south of Brown Bridge.
  grid('Customs',4,[[411,658,428,665,2],[409,667,422,673]],{Ave:[5],St:[1]})
  grid('Waterloo East',4,[[379,656,398,653,3],[371,668,391,668,3],[366,690,380,684]],{Ave:[1,5]})
  avenue('East Landing',[391,668,380,684])
  grid('Chambers',7,[[215,614,276,609,2],[225,626,278.4,617]],{Ave:[1,8],St:[1,3]})
  street('Grant Pier',[467,439,479,444,487,459,487,472,474,472,471,491])
  street('Beach Road',[
    537,400,539,405,542.3,415.45,543,417.5,544.3,419.55,546,420.72,547,421,
    548.8,420.9,550.45,420,551.35,418.4,551.5,416.7,550,407.2,547,400,545.5,eastGate
  ])
  street('North Promenade',[396,182,398,189,396.5,195])
  street('Port Exchange',[379,656,391,668,398,653,407,646,428,665])
  street('Beacon Lane',[324,632,328,619,341,611,340,607])
  street('Townsend Street',[241,506,252,521,267,532,285,540,313,549])
  street('Railroad Avenue',[217,534,230,543,258,545,266,564,301,591,318,610])

  // Drives through the two large green spaces end at the front courts.
  street('Conservatory Drive',[354,295,359,290,365,282,366,274,366,271.5])
  street('Arkham Gate',[291,364,288,358,290,352,292,347,292,344.5])

  // Crossings off the southern shore. Outside the built-up grid a closed
  // end is a physical striped barricade and a turning apron.
  bridge('Waterloo Bridge',[319,693,311,699,292,706,271,718,245,728])
  bridge('Tricorner Bridge',[240,657,245,669,241,686,237,711,231,739])
  avenue('Tricorner Yards',[231,739,239,749,268,741,290,731,312,722,311,712,292,706])
  street('Tricorner Road',[237,711,245,728,258,735,268,741])
  bridge('Paris Bridge',[366,690,366,711])
  bridge('Sullivan Bridge',[411,658,411,676,404,692])
  bridge('Blackgate Bridge',[468,675,469,698,470,713,469,752])

  // The three long west bank crossings and the causeway at the northeast
  // are expressways. The local mainland roads connect their interchanges.
  avenue('Somerset Road',[83,82,82,94,100,129,89,166,79,212,84,236,100,263,125,294,94,322,76,347,41,378])
  street('Powerhouse Lane',[43,265,71,272,96,283,125,294,82,296,55,309,38,329])
  avenue('New Trigate Road',[42,293,75,282,99,284,114,292,125,294])
  street('Power Station Road',[76,347,93,353,102,366,101,375])
  avenue('County Road',[25,405,48,426,76,454,81,468,97,491])
  avenue('West Line',[39,489,76,454,113,411])
  avenue('Brown Parkway',[47,587,65,604,76,616,86,627,100,666,104,694,86,735,47,771])
  street('Somerset Wharf',[42,612,76,616,82,650,101,673])
  avenue('Bristol Pike',[297,43,343,60,390,83,447,98,480,99,518,98,565,102,590,110,600,122,609,141])
  street('Wayne Manor Road',[480,99,496,75,509,45,514,19])
  street('Bristol Lane',[509,45,528,39,541,42,547,49])
  street('County Spur',[297,43,320,43,344,31,355,16])
  street('Merchant Road',[297,43,310,29,316,17])
  avenue('Goodwin Road',[35,121,78,125,100,129,126,133,154,133,175,119,173,83,166,36,159,20])
  avenue('Archie Goodwin Terminal',[100,129,110,105,113,91,102,58,103,38,98,22])
  street('Arrivals',[110,105,104,92,96,83,94,65,102,58])
  street('Hangar Road',[83,82,72,57,62,25,56,17])
  street('Airport Drive',[83,82,91,43,95,21])
  street('Service Road',[95,21,98,22,110,20])
  street('Airport North',[126,133,150,125,157,102,150,77,132,57,110,20])
  street('Airport East',[154,133,165,101,155,62,147,31,140,20])
  promenade(plans,'West River Drive','Downtown',[268,387],[246,677],[
    ['Upland Street',276,388],['Quay Slip',251,405],['Landing Street',228,430],
    ['Ferry Lane',204,461],['Basin Street',221,465],['Canal Slip',224,491],
    ['Rail Pier',199,504],['Water Slip',189,521],['Mariner Street',195,537],
    ['Warehouse Street',206,554],['Dixon Slip',211,564],['Brown Wharf',207,599],
    ['Anchor Street',205,617],['Drydock Lane',218,641],['Gantry Street',240,657],
    ['Tricorner Slip',254,664]
  ])
  promenade(plans,'Harbor Esplanade','Downtown',[470,692],[538,554],[
    ['Blackgate Landing',468,675],['Customs Street',479,679],['Adams Slip',508,650],
    ['East Pier',528,620],['Wharf Lane',540,593],['Port Approach',530,563]
  ])
  promenade(plans,'Ocean Avenue','Uptown',[510,226],[306,171],[
    ['Breakwater Lane',505,222],['East Beach Road',516,209],['North Pier',484,202],
    ['Pavilion Street',465,192],['Wheel Street',431,194],['Arcade Slip',417,191],
    ['Beach Walk',382,185],['Cliff Road',353.8,196.85],['Ocean Slip',328,189],['Beach Hill',312,181]
  ])
  // The old finger piers wrap around three banks. Connect the inner
  // freight road to each bend and keep the coastal side free of lots.
  const first=plans.length
  const cove=beaches.find(b=>b.name==='Tricorner Sands')
  promenade(plans,'Tricorner Quay','Tricorner',[225,723],[298,758],[
    ['Mooring Rd',235,711+28/3],['North Basin Rd',231,739],
    ['Slipway Rd',228,754],['Keel St',227,765],
    // Use the same projection as the beach slip for a shared junction.
    ['Foundry Way',239,749,[243,765],cove.point(cove.length/2,-5)],
    ['Lock St',263,757],['Shipwright St',284,748],
    ['East Basin Rd',294,731-36/22,[295.7,744]]
  ])
  const {u,v,depth}=loadingGate
  const gate=terminalPoint(u,v-depth),fork=terminalPoint(u,-350)
  plans.push({kind:'avenue',name:'Cargo Avenue',
    line:[...trace([227,765,235,766,243,765]),fork,...trace([263,757,284,748,295.7,744])]})
  plans.push({kind:'street',name:'Gate 7 Rd',gate:true,line:[gate,fork]})
  street('Rivet St',[235,744,228,754,227,765])
  street('Shipyard Rd',[272.4,739,275,746,278,748+54/21])
  for(const road of plans.slice(first))road.freight=true
  const sixth=plans.find(p=>p.name==='Diamond 6 St')
  sixth.line=theatreBlock(sixth.line)
  for(const r of plans){
    if(r.name==='Times Square'||r.name==='Grand Circus')r.line=stopTangents(r.line,position(405,579))
    if(r.name==='Times Square'){
      r.line=stopTangents(r.line,position(...stage))
      r.line=stopTangents(r.line,position(408,578))
    }
    if(r.name==='East River Road'||r.name==='Rogers Yacht Basin')r.line=stopTangents(r.line,position(439,224))
  }
  return plans
}

// Follow a surveyed bank with the water to the driver's right. Place
// each kerb by intersecting adjacent insets, then fillet the corner.
// Inner bends must stay clear of the water. At a beach, leave a strip
// of dry sand between the road and the slope down to the shallows.
function promenade(plans,name,island,first,last,links){
  const coast=shores.find(area=>area.name===island).points
  const index=([u,v])=>{
    const p=position(u,v)
    const i=coast.findIndex(q=>q.x===p.x&&q.z===p.z)
    if(i<0)throw Error('Missing bank at '+name)
    return i
  }
  const start=index(first),end=index(last)
  const corners=[]
  for(let i=start;;i=(i+coast.length-1)%coast.length){
    const a=coast[(i+1)%coast.length],b=coast[i],c=coast[(i+coast.length-1)%coast.length]
    const u=Math.hypot(a.x-b.x,a.z-b.z),v=Math.hypot(c.x-b.x,c.z-b.z)
    const x=(b.x-a.x)/u,z=(b.z-a.z)/u,dx=(c.x-b.x)/v,dz=(c.z-b.z)/v
    const sand=beaches.some(q=>q.b===b||q.a.x===b.x&&q.a.z===b.z)
    const turn=x*dz-z*dx,cosine=x*dx+z*dz
    const trim=Math.min(137,.41*u,.41*v,44+76*Math.sqrt((1-cosine)/2)/(1+cosine))
    const scale=((sand?29:16)+Math.max(0,turn)*trim/(2+2*Math.sqrt((1+cosine)/2)))/(1+cosine)
    corners.push({x:b.x+(z+dz)*scale,z:b.z-(x+dx)*scale,trim})
    if(i===end)break
  }
  const line=[corners[0]]
  for(let i=1;i<corners.length-1;i++){
    const a=corners[i-1],b=corners[i],c=corners[i+1]
    const u=Math.hypot(a.x-b.x,a.z-b.z),v=Math.hypot(c.x-b.x,c.z-b.z)
    const trim=Math.min(b.trim,u*.46,v*.46)
    const x=(b.x-a.x)/u,z=(b.z-a.z)/u,dx=(c.x-b.x)/v,dz=(c.z-b.z)/v
    const angle=Math.atan2(x*dz-z*dx,x*dx+z*dz)
    if(Math.abs(angle)<.002){line.push(b);continue}
    const radius=trim/Math.tan(angle/2)
    const tx=b.x-x*trim,tz=b.z-z*trim
    const n=Math.max(4,Math.ceil(Math.abs(angle)*14))
    for(let j=0;j<=n;j++){
      const t=angle*j/n,along=radius*Math.sin(t),side=radius*(1-Math.cos(t))
      line.push({x:tx+x*along-z*side,z:tz+z*along+x*side})
    }
  }
  line.push(corners.at(-1))
  plans.push({kind:'street',name,line,quay:true})
  // End each cross street at a true shared point, including both ends.
  for(const [i,[street,u,v,via=[],target]] of links.entries()){
    const start=position(u,v)
    const p=target??start
    let best=Infinity,q=i===0?line[0]:i===links.length-1?line.at(-1):null
    if(!q)for(let j=1;j<line.length;j++){
      const a=line[j-1],b=line[j],x=b.x-a.x,z=b.z-a.z
      const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z)))
      const d=(p.x-a.x-t*x)**2+(p.z-a.z-t*z)**2
      if(d<best){best=d;q={x:a.x+t*x,z:a.z+t*z}}
    }
    plans.push({kind:'street',name:street,line:[start,...trace(via),q]})
  }
}
