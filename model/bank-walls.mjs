import {elevation,webp} from './building-source.mjs'

// The survey is a dense scan including ground, a vacant roof frame and
// street props. Retain the stonework, weathering and tags from the five
// elevations. Rebuild the corner door, window reveals and roof in game.
function level(source){
  return {...source,parts:source.parts.map(part=>({...part,load(){
    const {P,U,I}=part.load()
    for(let i=0;i<P.length;i+=3){
      const x=(P[i]+4.14)*1.4,z=(P[i+2]-392.49)*1.4
      P[i]=x
      P[i+1]=(P[i+1]+386.72)*1.4+.14+.012*x-.009*z
      P[i+2]=z
    }
    return {P,U,I}
  }}))}
}

export function bankWalls(scan){
  const model=level(scan),faces=[]
  const size=1792,ppm=48,pad=9
  const pixels=Buffer.alloc(size*size*4)
  function panel(x,y,u,v,a,b,top=11.92){
    const length=Math.hypot(b-v,a-u),angle=Math.atan2(b-v,a-u)
    const w=Math.round(length*ppm),h=Math.round((top-.18)*ppm)
    const view=elevation(model,{x:(u+a)/2,y:(top+.18)/2,z:10.5-(v+b)/2,
      w:length-.03,h:top-.18,width:w,height:h,angle,background:[161,148,133,255]})
    if(x+w+2*pad>size||y+h+2*pad>size)throw Error('Panel overflow')
    // Keep a gutter even after several mip levels in the distance.
    for(let j=-pad;j<h+pad;j++){
      const row=Math.min(h-1,Math.max(0,j))*w
      for(let i=-pad;i<w+pad;i++){
        const c=row+Math.min(w-1,Math.max(0,i))
        pixels.writeUInt32LE(view.pixels.readUInt32LE(4*c),4*((y+j+pad)*size+x+i+pad))
      }
    }
    faces.push({u,v,a,b,top,x:x+pad,y:y+pad,w,h,depth:view.depth})
  }
  panel(0,0,-11.425,3.625,14.54,3.625)
  panel(1280,0,-14.54,6.74,-11.425,3.625)
  panel(0,592,14.54,17.375,-14.54,17.375)
  panel(0,1184,14.54,3.625,14.54,17.375)
  panel(688,1184,-14.54,17.375,-14.54,6.74)
  panel(1232,1184,6.7,20,-1.54,20,4.56)

  // A few samples per metre preserve the changing relief of the
  // jambs and dentils without carrying the entire survey on the GPU.
  function emit(vertex,triangle){
    for(const {u,v,a,b,top,x,y,w,h,depth} of faces){
      const angle=Math.atan2(b-v,a-u)
      const nx=Math.ceil(w/15),ny=Math.ceil(h/13)
      const row=[]
      for(let j=0;j<=ny;j++){
        let prev
        for(let i=0;i<=nx;i++){
          const s=i/nx,t=j/ny
          const d=depth[Math.round((h-1)*t)*w+Math.round((w-1)*s)]/ppm
          const edge=Math.min(i,j,nx-i,ny-j)===0
          const relief=edge||!Number.isFinite(d)?0:Math.max(-.102,Math.min(.093,d))
          const key=vertex(u+(a-u)*s+Math.sin(angle)*relief,top+(.18-top)*t,
            v+(b-v)*s-Math.cos(angle)*relief,(x+.5+s*(w-1))/size,(y+.5+t*(h-1))/size)
          if(i&&j){
            triangle(prev,row[i-1],key)
            triangle(prev,key,row[i])
          }
          prev=row[i]
          row[i]=key
        }
      }
    }
  }
  return {emit,photo:webp(pixels,size,size,95)}
}
