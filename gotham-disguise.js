import * as T from 'three'

// A cloth shell for the existing winter coat, measured in its 1.8 m
// bind pose. The hood opens at the front and turns with the head above
// the collar. The lower folds stay sewn into the shoulders.
export function disguise(){
  const position=[],colors=[],weights=[],indices=[]
  const tint=new T.Color()
  function vertex(x,y,z,hex,shade){
    position.push(x,y,z)
    tint.set(hex).multiplyScalar(shade)
    colors.push(tint.r,tint.g,tint.b)
    const head=T.MathUtils.smoothstep(y,1.41,1.54)
    weights.push(0,1,head,0)
  }
  function patch(width,height,point){
    for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
      const a=position.length/3,b=a+width+1
      point(i/width,j/height)
      if(i<width&&j<height)indices.push(a,a+1,b,b,a+1,b+1)
    }
  }
  // Height, half width, back of hood, leading edge, opening angle.
  const sections=[
    [1.382,.153,-.138,.105,.10],[1.427,.184,-.175,.133,.29],
    [1.459,.171,-.183,.149,.41],[1.528,.129,-.154,.129,.59],
    [1.612,.121,-.135,.112,.78],[1.672,.124,-.126,.122,.68],
    [1.709,.119,-.121,.137,.53],[1.732,.114,-.111,.149,.33],
    [1.742,.112,-.106,.144,0],[1.76,.103,-.094,.133,0],
    [1.79,.079,-.072,.108,0],[1.814,.046,-.039,.068,0],
    [1.821,.001,.014,.016,0]
  ]
  const lip=[[],[]]
  const tau=2*Math.PI
  patch(58,60,(u,v)=>{
    const t=v*(sections.length-1),i=Math.min(sections.length-2,Math.floor(t))
    const [y,r,back,edge,gap]=sections[i].map((a,k)=>T.MathUtils.lerp(a,sections[i+1][k],t-i))
    const theta=gap+u*(tau-2*gap),s=Math.sin(theta),c=Math.cos(theta)
    const f=(c+1)/(1+Math.cos(gap))
    const drape=(1-v)**2,crease=Math.sin(15*theta+v*14+2*Math.cos(v*11+theta))
    const ripple=(.003+.011*drape)*crease+.009*drape*Math.sin(24*theta-v*31)
    const x=(r+ripple)*s,z=back+(edge-back)*f+Math.sin(Math.PI*f)*ripple
    const h=y+.012*drape*Math.sin(theta*4+v*12)
    const seam=Math.min(u,1-u)
    const hem=seam<.018&&t<=8
    const shade=(.88+.12*crease-.22*drape)*(hem?.55:1)
    vertex(x,h,z,0x373d4b,shade)
    if((u===0||u===1)&&t<=8)lip[u].push(new T.Vector3(x,h,z))
  })
  function piping(points,r,hex){
    const curve=new T.CatmullRomCurve3(points)
    const tube=new T.TubeGeometry(curve,points.length*2,r,6)
    const p=tube.attributes.position,start=position.length/3
    for(let i=0;i<p.count;i++)vertex(p.getX(i),p.getY(i),p.getZ(i),hex,1)
    for(const i of tube.index.array)indices.push(start+i)
    tube.dispose()
  }
  piping([...lip[0],...lip[1].reverse().slice(1)],.0042,0x171d29)
  // A folded charcoal gaiter. The bridge rises in the centre, leaving
  // a narrow band of skin and both eyes under the lip of the hood.
  patch(74,33,(u,v)=>{
    const theta=(u-.5)*tau,s=Math.sin(theta),c=Math.cos(theta)
    const front=Math.max(0,c)
    const ridge=Math.sin(31*v-3.4*Math.abs(s)+Math.sin(theta*6+v*7))
    const wrinkle=(.0044*ridge+.0024*Math.sin(v*67-theta*6))*(1-v*.78)
    const top=1.623+.014*front**9+.004*c
    const h=1.406+(top-1.406)*v
    const r=.131-.049*v+wrinkle
    const z=.012+c*(.129-.035*v+wrinkle)+.036*front**10*v
    vertex(s*r,h,z,v>.964?0x11161d:0x242832,.8+.16*ridge+.04*Math.sin(v*144))
  })
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('joints',new T.Float32BufferAttribute(weights,4))
  g.computeVertexNormals()
  return g
}
