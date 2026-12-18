// Conversion of CMFDesign's 2017 F-150 (CC BY 4.0) to the SuperCrew
// Raptor. Source dimensions below refer only to this TinkerCAD export.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {driverCabin} from './driver-cabin.js'
import {raptorWheels} from './raptor-wheels.js'
import {mirrorUV} from './optics.js'

// Keep the original body, cab and box. Discard the stock wheels, front
// trim, badging and furniture. Fit the arches first, then the overhangs.
function body(scene,spec){
  scene.updateMatrixWorld(true)
  const halves=['Object_16','Object_17'].map(name=>{
    const m=scene.getObjectByName(name)
    const g=m.geometry.applyMatrix4(m.matrixWorld)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      let x=(p.getX(i)-2.63)*.047
      const y=spec.height+(p.getY(i)-11.651)*.041
      const along=p.getZ(i)-23.65
      const end=Math.max(0,Math.abs(along)-42)
      const z=Math.sign(along)*(Math.min(42,Math.abs(along))*spec.wheelbase/84+end*.035)
      // Recess the stock mirror caps into the new black housings.
      if(y>1.16&&z>1&&z<1.42)x=T.MathUtils.clamp(x,-.982,.982)
      // Open clearance at the top and shoulders for the 35-inch tires.
      const dz=z-Math.sign(z)*spec.wheelbase/2
      const clearance=Math.sqrt(Math.max(0,.537**2-Math.max(0,y-.436)**2))
      const widen=Math.abs(x)>.68?Math.max(0,clearance-Math.abs(dz)):0
      p.setXYZ(i,x,y,z+Math.sign(dz)*widen)
    }
    return g
  })
  return mergeGeometries(halves)
}

function quad(a,b,c,d){
  const g=new T.BufferGeometry().setIndex([0,1,2,0,2,3])
  g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3))
  g.computeVertexNormals()
  return g
}

export function prepareRaptor(scene,spec){
  const model=new T.Group(),parts=new Map()
  function add(name,g){
    if(!parts.has(name))parts.set(name,[])
    g.deleteAttribute('uv')
    parts.get(name).push(g)
  }
  function box(name,x,y,z,w,h,d,pitch=0){
    add(name,new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z))
  }
  add('Paint',body(scene,spec))
  // Glass sits just inside the source window frames.
  add('Glass',quad([-.947,1.252,1.467],[.947,1.252,1.467],[.89,1.91,.887],[-.89,1.91,.887]))
  add('Glass',quad([.92,1.21,-1.28],[-.92,1.21,-1.28],[-.92,1.91,-1.28],[.92,1.91,-1.28]))
  box('Trim',0,1.306,1.414,1.735,.08,.18)
  box('Trim',0,.454,0,1.45,.232,5.38)
  box('Trim',0,.818,-2.07,1.75,.082,1.51)
  box('Trim',0,1.782,-1.24,1.69,.042,.06)
  for(let i=-7;i<=7;i++)box('Graphite',i*.11,.864,-2.06,.038,.011,1.442)
  for(const side of [-1,1]){
    const x=.962*side,u=.89*side
    add('Glass',quad([x,1.225,-1.28],[x,1.225,1.467],[u,1.91,.887],[u,1.91,-1.28]))
    box('Trim',side*.99,.423,0,.176,.059,2.584)
    box('Trim',side*.969,1.297,1.188,.099,.179,.204)
    box('Trim',side*.862,1.237,-2.03,.131,.029,1.49)
    for(const z of [-1.265,.009,1.293])box('Trim',side*.983,.803,z,.014,.739,.008)
    box('Trim',side*.972,1.208,.01,.019,.031,2.536)
    box('Mirror',side*1.113,1.411,1.076,.212,.137,.025)
    box('Trim',side*1.113,1.411,1.172,.262,.168,.187)
    for(const z of [.142,-1.091])box('Trim',side*.989,1.172,z,.041,.051,.191)
    // Wide fender flares with a rolled outer lip.
    for(const axle of [-1,1]){
      const center=axle*spec.wheelbase/2
      for(const [section,r,thickness] of [['Paint',.578,.10],['Trim',.536,.075]]){
        const outer=section==='Trim'?spec.width/2:1.08
        const arch=new T.RingGeometry(r,r+thickness,28,1,0,Math.PI).rotateY(Math.PI/2)
        const p=arch.attributes.position
        for(let i=0;i<p.count;i++){
          const inner=Math.hypot(p.getY(i),p.getZ(i))<r+.01
          const lip=section==='Trim'?.018:.122
          p.setX(i,side*(outer-(inner?0:lip)))
        }
        arch.computeVertexNormals()
        add(section,arch.translate(0,.436,center))
      }
      add('Trim',new T.CylinderGeometry(.536,.536,.369,32,1,true,0,Math.PI)
        .rotateZ(Math.PI/2).translate(side*.909,.436,center))
    }
    box('Trim',side*.992,1.115,1.493,.031,.185,.254)
    for(let j=0;j<4;j++)box('Graphite',side*1.01,1.062+j*.036,1.491,.017,.014,.209)
    box('Trim',side*.40,1.345,2.03,.245,.026,.56,.077)
    for(let j=0;j<6;j++)box('Graphite',side*.4,1.374-j*.006,1.828+j*.076,.235,.02,.02,.13)
    // Stacked projectors, bracket-shaped running lights and amber markers.
    const lamp=side*.801
    box('Paint',lamp,.885,2.585,.376,.485,.253)
    box('Trim',lamp,.888,2.762,.355,.428,.164)
    for(const y of [.784,.989]){
      box('Graphite',lamp,y,2.848,.232,.129,.043)
      add('Headlight',new T.CylinderGeometry(.048,.048,.027,20).rotateX(Math.PI/2).translate(lamp,y,2.872))
    }
    for(const y of [.701,1.076])box('Headlight',lamp,y,2.85,.295,.021,.021)
    box('Amber',side*.947,.889,2.85,.026,.39,.019)
    box('Amber',side*1.061,.839,2.324,.021,.055,.084)
    // Rear lamp stacks, dual exhaust and recovery points.
    box('Paint',side*.863,.873,-2.649,.246,.605,.225)
    box('Trim',side*.863,.94,-2.791,.253,.457,.203)
    box('Tail',side*.865,.94,-2.899,.229,.416,.027)
    box('Graphite',side*.866,.94,-2.915,.162,.111,.02)
    box('Brake',side*.866,.94,-2.927,.141,.07,.014)
    add('Steel',new T.CylinderGeometry(.058,.058,.38,24,1,true).rotateX(Math.PI/2)
      .translate(side*.762,.404,-2.75))
    add('Trim',new T.CylinderGeometry(.054,.054,.01,24).rotateX(Math.PI/2)
      .translate(side*.762,.404,-2.925))
    add('Trim',new T.TorusGeometry(.061,.016,8,16).translate(side*.438,.457,2.86))
  }
  box('Paint',0,1.13,2.673,1.926,.056,.245)
  box('Graphite',0,.566,-2.811,2.027,.229,.264)
  box('Brake',0,1.922,-1.337,.317,.046,.039)
  box('Graphite',0,.565,2.823,1.356,.193,.231)
  for(const sign of [-1,1]){
    add('Graphite',new T.BoxGeometry(.397,.176,.227).rotateY(sign*.355).translate(sign*.82,.579,2.749))
    box('Trim',sign*.796,.585,2.885,.108,.062,.025)
  }
  box('Trim',0,.572,2.938,1.063,.113,.014)
  box('Steel',0,.397,2.661,1.127,.055,.445,-.35)
  box('Graphite',0,.896,2.788,1.301,.523,.167)
  box('Trim',0,.896,2.876,1.22,.45,.022)
  for(let j=0;j<11;j++)box('Graphite',0,.696+j*.04,2.892,1.213,.01,.013)
  for(const x of [-.174,0,.174])box('Amber',x,1.101,2.907,.071,.022,.024)
  box('Graphite',0,.94,-2.831,1.478,.402,.073)
  box('Trim',0,1.187,-2.836,.345,.076,.047)
  // Raised block lettering on the grille and tailgate.
  for(const face of [-1,1]){
    const y=face===1?.881:.935,z=face===1?2.917:-2.89
    const bars=[
      ['11111','10000','11110','10000','10000'],
      ['11111','10001','10001','10001','11111'],
      ['11111','10001','11111','10100','10011'],
      ['11110','10001','10001','10001','11110']
    ]
    bars.forEach((letter,i)=>letter.forEach((line,row)=>{
      for(const run of line.matchAll(/1+/g)){
        const n=run[0].length
        box(face===1?'Steel':'Trim',face*((i-1.5)*.284+.048*(run.index+n/2-2.5)),y+(2-row)*.041,z,.048*n,.041,.042)
      }
    }))
  }
  const colors={Paint:0x60778c,Trim:0x171a20,Graphite:0x45494f,Steel:0x989fa6,Amber:0xff8a12,
    Headlight:0xe3f2ff,Brake:0x9c0414,Tail:0xbd0714,Mirror:0xbac7d1,Glass:0x102134}
  for(const [name,list] of parts){
    const glass=name==='Glass',metal=name==='Steel'||name==='Mirror'
    const material=new T.MeshStandardMaterial({name,color:colors[name],side:T.DoubleSide,
      transparent:glass,roughness:metal?.25:.5,metalness:metal?.72:.26})
    if(['Brake','Tail','Headlight','Amber'].includes(name))material.emissive.set(colors[name])
    const mesh=new T.Mesh(list.length===1?list[0]:mergeGeometries(list),material)
    if(name==='Mirror')mirrorUV(mesh,true,1.11)
    mesh.name='Body_'+name
    model.add(mesh)
  }
  raptorWheels(model,spec)
  driverCabin(model,spec)
  return model
}
