import {rgba,webp} from './building-source.mjs'

// The foundry uses repeated brick, pipes, signs, and sheets of cutout
// glazing. Keep repeated materials on a single atlas by cutting a face
// only at the UV seams it actually crosses, before quantising its corners.
function cut(poly,axis,value,sign){
  const result=[]
  let prev=poly.at(-1)
  for(const p of poly){
    const before=(prev[axis]-value)*sign,after=(p[axis]-value)*sign
    if(before*after<0){
      const t=before/(before-after)
      result.push(prev.map((a,i)=>a+(p[i]-a)*t))
    }
    if(after>=0)result.push(p)
    prev=p
  }
  return result
}

function repeated(poly,axis,emit){
  const a=poly[0][axis],b=poly[1][axis],c=poly[2][axis]
  const l=Math.floor(Math.min(a,b,c)+.00005)
  const r=Math.max(l,Math.ceil(Math.max(a,b,c)-.00005)-1)
  for(let i=l;i<=r;i++){
    let piece=poly
    if(i>l)piece=cut(piece,axis,i,1)
    if(i<r)piece=cut(piece,axis,i+1,-1)
    if(piece.length<3)continue
    if(axis===4)emit(piece,i)
    else{
      for(let j=1;j+1<piece.length;j++)
        repeated([piece[0],piece[j],piece[j+1]],4,(span,v)=>emit(span,i,v))
    }
  }
}

export function foundry(src){
  // Remove terrain, water, loose rubbish and the densest pipe bundles.
  // The ground, industrial lights, pipes and street props belong to the city.
  const skip=new Set([0,4,9,10,11,12,13,14,15,16,23,24,25,27,32,44,45,49,50,51,52,53,54])
  const keep=src.parts.filter((_,i)=>!skip.has(i))
  const textures=[...new Set(keep.map(p=>p.texture))]
  const pitch=512,pad=5,cell=pitch-2*pad
  const width=pitch*6,height=Math.ceil(textures.length/6)*pitch
  const pixels=Buffer.alloc(width*height*4)
  const offsets=new Map()
  for(const [i,texture] of textures.entries()){
    const x=i%6*pitch,y=Math.floor(i/6)*pitch
    offsets.set(texture,[x+pad,y+pad])
    const color=rgba(src.image(texture),cell)
    for(let j=0;j<pitch;j++){
      const row=((j+cell-pad)%cell)*cell*4,start=((y+j)*width+x)*4
      color.copy(pixels,start,row+(cell-pad)*4,row+cell*4)
      color.copy(pixels,start+pad*4,row,row+cell*4)
      color.copy(pixels,start+(pad+cell)*4,row,row+pad*4)
    }
  }
  const tile=n=>Math.min(1,Math.max(0,n))*cell

  function emit(vertex,triangle){
    for(const part of keep){
      const {P,I,U}=part.load(),[x,y]=offsets.get(part.texture)
      const point=i=>[(P[i*3]+.076)*45,Math.max(-.25,P[i*3+1]*45+.047),33-(P[i*3+2]-.141)*45,U[i*2],U[i*2+1]]
      for(let i=0;i<I.length;i+=3){
        const face=[point(I[i]),point(I[i+1]),point(I[i+2])]
        repeated(face,3,(poly,u,v)=>{
          const ids=poly.map(([a,b,c,r,s])=>vertex(a,b,c,(x+tile(r-u))/width,(y+tile(s-v))/height))
          for(let k=1;k+1<ids.length;k++)triangle(ids[0],ids[k],ids[k+1])
        })
      }
    }
  }
  return {photo:webp(pixels,width,height,91),emit}
}
