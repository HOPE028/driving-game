import * as T from 'three'

export const steel=0x667481,alloy=0xdce0df

// The front lobes follow the exact collision plane. The corrugations,
// folded rear lip and posts occupy the pavement behind the barrier.
export function rail(b,{a,c,d,f,side,strip,wall,fence,i,tunnel,point,block}){
  if(wall){
    strip(b.props,d,f,-.05,d,f,1.12,tunnel?0x76695d:0xbab7af)
    strip(b.props,d,f,1.12,d+.44,f+.44,1.12,0xf0eee5)
    strip(b.props,d+.44,f+.44,1.12,d+.44,f+.44,-.04,0x868784)
    strip(b.props,d-.01,f-.01,.07,d-.01,f-.01,.2,0x41474e)
    if(i%3===0)block(b,a,side*d,.55,0,.027,1.11,.034,0x444042)
    if(fence&&i%2===0&&b.track.id!=='monaco'){
      const x=side*(d+.17)
      block(b,a,x,2.27,0,.099,2.34,.115,steel)
      beam(b.props,point(a,x,3.42),point(a,x-side*.56,4),.055,steel)
      block(b,a,x,1.21,0,.18,.18,.21,alloy)
    }
    return
  }
  const light=.86-.16*side*(-a.nx-.7*a.nz)
  for(let k=0;k<3;k++){
    const y=.03+.29*k
    let start=.088,h=y
    for(const [u,v,tint] of [[.056,.081,.5],[.011,.122,.8],[0,.162,1],[.005,.193,.89],[.088,.29,1.16]]){
      strip(b.metal,d+start,f+start,h,d+u,f+u,y+v,0xffffff,[i/2,k/3,(i+1)/2,k/3+.01],light*tint)
      h=y+v;start=u
    }
  }
  strip(b.props,d+.088,f+.088,.9,d+.26,f+.26,.9,alloy)
  strip(b.props,d+.23,f+.23,.9,d+.23,f+.23,.03,0x6d7375)
  if(i%2)return
  const x=side*(d+.17),ht=fence?3.46:1.06
  block(b,a,x,ht/2,0,.115,ht,.124,steel)
  for(let k=0;k<3;k++)block(b,a,side*d,.19+.29*k,0,.04,.058,.059,0x737777)
  if(fence){
    const top=point(a,x-side*.56,4),low=point(a,x,3.42)
    beam(b.props,low,top,.063,steel)
    block(b,a,x,1.37,0,.15,.16,.15,alloy)
    block(b,a,x,3.38,0,.15,.14,.15,alloy)
  }else if(i%8===(side===1?0:4)){
    block(b,a,x,1.13,0,.17,.47,.11,alloy)
    block(b,a,x,1.16,.06,.154,.224,.026,0xff7f22)
  }
}

// A four-sided diagonal steel spar with lit upper and shaded lower faces.
export function beam(batch,a,c,r,tint){
  const dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2]
  const d=Math.hypot(dx,dz),l=Math.hypot(dx,dy,dz)
  const u=d?dz*r/d:r,v=d?-dx*r/d:0
  const corner=([x,y,z],i,j)=>[x+u*i+v*dy/l*j,y+r*d/l*j,z+v*i-u*dy/l*j]
  const ring=p=>[corner(p,1,1),corner(p,-1,1),corner(p,-1,-1),corner(p,1,-1)]
  const A=ring(a),B=ring(c)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    batch.quad(A[i],A[j],B[j],B[i],tint,undefined,[1.18,.84,.53,.71][i])
  }
}

// The decoded photograph may outlive a visit. Every visit owns a fresh
// set of GPU textures, even when the driver returns from another course.
export function textureFactory(images,label){
  return function textures(){
    const maps={}
    for(const [key,image] of Object.entries(images)){
      const tex=maps[key]=new T.Texture(image)
      tex.name=label+' · '+key
      // The linear foliage mask uses red. Asphalt, sand and snow read
      // just the first two normal components. Keep all texels and mips.
      if(key==='cutout')tex.format=T.RedFormat
      else if(key==='aggregate')tex.format=T.RGFormat
      else tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=T.RepeatWrapping
      if(key!=='sky')tex.wrapT=T.RepeatWrapping
      tex.anisotropy=key==='sky'?1:key==='asphalt'||key==='aggregate'?8:4
      tex.needsUpdate=true
    }
    return maps
  }
}
