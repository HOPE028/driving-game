import {Color,DataTexture,RedFormat,LinearFilter,LinearMipmapLinearFilter} from './vendor/three.core.min.js'
import {paintYards,printRows} from './gotham-yard-signs.js'
import {Batch} from './scenery.js'
import {businesses,businessAt,hash} from './gotham-design.js'

const cloth=[0x632939,0x1d4655,0x763c21,0x1b263c,0x403252,0x105040,0x393e54,0x242629]
const neon=[0xffbfa1,0xffdf94,0x9ae5ff,0xff8477,0xb4ffe1,0xf8d3ff,0xffe8cc,0xffefb4]
export const signTint=id=>neon[(id*5+(id>>4))%8]
export const awning=id=>cloth[(id+(id>>3))%8]
const rooms=['diner','lobby','studio','market','florist','vinyl','diner','studio',
  'market','theatre','books','diner','market','diner','market','lobby']
export function interior(lot,id=lot.brand){
  return id==null?'lobby':rooms[id%16]
}
export function recess(b,lot){
  if(!b.ultra)return .76
  if(lot.use==='freight'||lot.use==='yard')return Math.min(4.65,lot.depth*.46)
  return Math.min(3.82,lot.depth*.33)
}
export const bays=lot=>Math.max(1,Math.round(lot.width/(lot.use==='freight'?6:9)))

// At the centre preserve the business associated with the street address
// or the residential entrance. Lease the remaining bays to independent
// businesses. Consecutive trades never use the same interior. The sign,
// room behind the glass and light pool always agree at every distance.
const row=[0,3,6,10,12,2,13,4,1,5,11,14,9,15,7,8]
const index=row.map((_,i)=>row.indexOf(i))
export function tenant(lot,i,n){
  const offset=i-Math.floor(n/2)
  if(!offset||lot.brand==null&&lot.use!=='lobby')return lot.brand
  const anchor=lot.brand??(businessAt(lot.x,lot.z)&240)+1
  const seed=hash(lot.seed,129)
  const trade=row[(index[anchor&15]+(seed&1?offset:-offset))&15]
  const owner=((anchor>>4)+offset*(3+((seed>>>4)&6)))&15
  return owner*16+trade
}

export function canopy(lot,id){
  if(id==null)return lot.variant
  const trade=id%16
  if(trade===1||trade===9||trade===15)return 3
  if(trade===4||trade===6)return 2
  return hash(id,lot.seed)%4
}

export function fascia(id,ultra=true){
  const u=(id%8)/8,row=31-(id>>3),rows=ultra?printRows:32
  return [u+.001,(row+.032)/rows,u+.124,(row+.968)/rows]
}

// A single 8-bit coverage channel buys four times the type area at
// the old GPU budget. A one-row canvas also avoids allocating a second
// large RGBA image on the CPU. Use linear light to colour the lettering
// separately from the sign board, including in the wet road pass.
function paint(c,id,name,scale){
  c.save()
  c.translate((id%8)*256,0)
  c.fillStyle='#000'
  c.fillRect(0,0,256,40)
  const style=(id*7+(id>>4))%6
  c.fillStyle='#aaa'
  if(style===0||style===2){
    c.fillRect(5,4,246,1)
    c.fillRect(5,35,246,1)
    if(style===0)for(const x of [12,244]){
      c.save()
      c.translate(x,20)
      c.rotate(Math.PI/4)
      c.fillRect(-2.4,-2.4,4.8,4.8)
      c.restore()
    }
  }else if(style===3){
    for(const x of [10,246])for(let y=9;y<36;y+=7)c.fillRect(x,y,2,2)
    c.strokeStyle='#444'
    c.lineWidth=.8
    c.strokeRect(5,4,246,32)
  }else if(style===5){
    for(const x of [7,231])for(let j=0;j<3;j++)c.fillRect(x,16+j*4,18,1)
  }
  c.font=['bold 21px Georgia','italic bold 24px Georgia','bold 20px monospace',
    '900 22px Arial','bold 23px Helvetica','bold 22px Georgia'][style]
  c.fillStyle='#fff'
  c.shadowColor='#555'
  c.shadowBlur=3*scale
  c.fillText(style===1||style===4?name:name.toUpperCase(),128,21,style===5?189:211)
  c.restore()
}
export function marquees(max,ultra){
  const canvas=document.createElement('canvas')
  const scale=max?ultra?2:1:.5
  const width=canvas.width=2048*scale,h=canvas.height=40*scale
  const c=canvas.getContext('2d',{willReadFrequently:true})
  c.scale(scale,scale)
  c.textBaseline='middle'
  c.textAlign='center'
  const rows=ultra?printRows:32
  const bytes=new Uint8Array(width*h*rows)
  for(let row=0;row<rows;row++){
    const shutter=row===rows-4&&ultra
    const height=shutter?h*4:h
    if(row<32){
      for(let j=row*8;j<row*8+8;j++)paint(c,j,businesses[j],scale)
    }else{
      if(shutter)canvas.height=height
      c.resetTransform()
      c.textBaseline='middle'
      c.textAlign='center'
      paintYards(c,row)
    }
    const pixels=c.getImageData(0,0,width,height).data
    const base=row<32?(31-row)*h:row*h
    for(let y=0;y<height;y++){
      const dest=(base+height-y-1)*width
      for(let x=0,i=y*width*4;x<width;x++,i+=4)bytes[dest+x]=pixels[i]
    }
    if(shutter)break
  }
  const map=new DataTexture(bytes,width,h*rows,RedFormat)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=ultra?8:4
  map.needsUpdate=true
  return new Batch('Gotham · shop lettering',map,{
    onBeforeCompile(shader){
      shader.uniforms.board={value:cloth.map(c=>new Color(c))}
      shader.uniforms.ink={value:neon.map(c=>new Color(c))}
      shader.fragmentShader='uniform vec3 board[8], ink[8];\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        ivec2 cell=ivec2(vMapUv*vec2(8.,${rows}.));
        int id=cell.x+8*max(0,31-cell.y);
        float letter=texture2D(map,vMapUv).r;
        vec3 metal=board[(id+(id>>3))%8];
        vec3 lit=ink[(id*5+(id>>4))%8];
        diffuseColor.rgb*=cell.y>=32?vec3(.006+letter*.99):mix(metal,lit,letter);
      `)
    }
  })
}
