import {SRGBColorSpace,Texture} from './vendor/three.core.min.js'
import {Batch} from './scenery.js'

// One sheet for a whole terminal, including its siding and salvage lot.
// The non-textured shapes share dimensions, contacts and lane clearances.
export function readFreight(buffer){
  const [magic,size]=new Uint32Array(buffer,0,2)
  if(magic!==0x31305947||size>65536)throw Error('Invalid freight directory')
  const {models,panels}=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)))
  if(models.length!==16||panels.length!==18)throw Error('Incomplete freight inventory')
  // Container quads start at the bottom, source photos at the top.
  // Keep the trains and cars in their original glTF UV convention.
  for(const views of panels)for(const rect of views){
    const top=rect[1]
    rect[1]=rect[3]
    rect[3]=top
  }
  let offset=8+size+size%2
  const vehicles=models.map(([n,count,w,h,d])=>{
    if(!n||n>65535||!count||count%3||!(w>0&&h>0&&d>0))throw Error('Invalid chassis')
    const data=new Int16Array(buffer,offset,n*6)
    offset+=n*12
    const indices=new Uint16Array(buffer,offset,count)
    offset+=count*2
    if(indices.some(i=>i>=n))throw Error('Missing chassis vertex')
    return {data,indices,w,h,d}
  })
  if(offset+16>buffer.byteLength)throw Error('Missing freight sheet')
  return {vehicles,panels,photo:new Blob([new Uint8Array(buffer,offset)],{type:'image/webp'})}
}

export async function loadFreight(){
  try{
    const file=await fetch(new URL('./models/county/freight.bin',import.meta.url))
    if(!file.ok)return
    const stream=file.body.pipeThrough(new DecompressionStream('gzip'))
    const {vehicles,panels,photo}=readFreight(await new Response(stream).arrayBuffer())
    const image=await createImageBitmap(photo)
    return {vehicles,panels,image}
  }catch{
    // A missing optional pack must never disable the road or its barriers.
  }
}

export function freightBatch(sheet){
  const texture=new Texture(sheet.image)
  texture.flipY=false
  texture.colorSpace=SRGBColorSpace
  texture.anisotropy=8
  texture.needsUpdate=true
  const batch=new Batch('Gotham · intermodal freight',texture)
  batch.vehicles=sheet.vehicles
  batch.panels=sheet.panels
  return batch
}

// Stream indexed vertices straight into the tile. No material or scene
// node per wagon, and no retained object per window or wheel.
export function chassis(b,f,id,u,y,v,direction=1){
  const batch=b.cargo
  if(!batch){
    const car=id>=14,engine=id===0,w=car?4.73:engine?11.1:id===2?5.8:id>11?8:10
    const h=car?1.22:engine?3.9:2.8,d=car?1.78:engine?3.1:2.5
    f.box(u,y+h*.4,v,w,h*.56,d,car?0x6c4030:0x392f2e)
    f.box(u,y+h*.83,v,w*(car?.5:engine?.71:.97),h*.34,d*.92,car?0x354047:0x7a6150)
    for(const s of [-1,1])f.box(u+s*w*.32,y+.31,v,w*.17,.58,d*.99,0x181a21)
    return {w,h,d}
  }
  const model=batch.vehicles[id],{data,indices}=model
  const first=batch.pos.length/3,faces=batch.idx
  batch.expandCorners()
  for(let i=0;i<data.length;i+=6){
    const p=f.at(u+direction*data[i]/1024,y+data[i+1]/1024,v+direction*data[i+2]/1024)
    const t=data[i+5]/165
    batch.pos.push(p[0],p[1],p[2])
    batch.tints.push(t,t,t)
    batch.coords.push((data[i+3]&65535)/65535,(data[i+4]&65535)/65535)
  }
  for(let i=0;i<indices.length;i++)faces.push(first+indices[i])
  return model
}

const paints=[0x8d3029,0xca8636,0x285a44,0x893831,0xa86d32,0x3d5779,0xbcbcbb,0x2a6080,
  0x803429,0xafc2c8,0xa8987d,0x385032,0xc89752,0x347256,0xbab7ad,0x983e30,0x3a6270,0x265980]
export const containerHeight=2.65
export function container(b,f,u,y,v,id,roof=true,ends=true,side=0){
  const w=id<8?12.18:6.04,h=containerHeight,d=2.44,paint=paints[id]
  const batch=b.cargo??b.props,uv=b.cargo?.panels[id],tint=uv?0xffffff:paint
  const x=u-w/2,X=u+w/2,z=v-d/2,Z=v+d/2,t=y+h-.024
  const a=f.at(x,y,z),c=f.at(X,y,z),e=f.at(X,y,Z),g=f.at(x,y,Z)
  const A=f.at(x,t,z),C=f.at(X,t,z),E=f.at(X,t,Z),G=f.at(x,t,Z)
  const gain=y>4?1.12:y>2?.99:.85
  if(side<=0)batch.quad(a,c,C,A,tint,uv?.[0],gain)
  if(side===0||side===1)batch.quad(e,g,G,E,tint,uv?.[0],gain*.88)
  if(ends&&ends!==-1)batch.quad(c,e,E,C,tint,uv?.[1],gain*.84)
  if(ends&&ends!==1)batch.quad(g,a,A,G,tint,uv?.[2],gain*.93)
  if(roof){
    if(uv){
      const plain=batch.panels[id<8?7:10][0]
      batch.quad(A,C,E,G,paint,plain,2.65)
    }else b.props.quad(A,C,E,G,paint,undefined,1.16)
  }
}

// Locking bars, cast corner sockets and folded edge channels stand proud
// of the baked steel. Keep inside faces out of the near pass as well.
export function hardware(b,f,u,y,v,id,end,side){
  const w=id<8?12.18:6.04,h=containerHeight
  const edge=0x272932,iron=0xa9aca6
  if(side){
    for(const dy of [.06,h-.085])f.box(u,y+dy,v+side*1.215,w,.119,.088,paints[id],b.relief)
    if(b.ultra)for(const s of [-1,1]){
      f.box(u+s*(w/2-.078),y+h/2,v+side*1.218,.154,h-.05,.071,paints[id],b.relief)
      for(const dy of [.076,h-.105])f.wall(b.relief,u+s*(w/2-.078),y+dy,v+side*1.263,.077,.054,undefined,edge)
    }
  }
  if(!end)return
  const x=u+end*(w/2+.011)
  f.box(x,y+h/2,v,.05,h-.17,.036,edge,b.relief)
  for(const s of [-1,1]){
    if(b.ultra)for(const t of [-1,1])f.box(x,y+.96+.67*t,v+1.11*s,.091,.12,.21,iron,b.relief)
    for(const d of [.24,.92]){
      f.box(x,y+1.32,v+d*s,.073,2.53,.044,iron,b.relief)
      if(b.ultra)f.box(x+.037*end,y+.78,v+(d+(d>.5?-.138:.138))*s,.083,.054,.33,edge,b.relief)
    }
  }
}
