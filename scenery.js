import * as THREE from './vendor/three.core.min.js';
import { asphaltPixels, fieldPixels, fieldSize, fieldSpan, heightSpan, roadSize } from './surface-detail.js';

// Keep four recent corners per bucket. Different faces of a building
// often alternate between a few colors or UVs at the same position.
// Verify every attribute before sharing a vertex across two quads.
const buckets=8192,ways=4;
const vertexTint=1,vertexUV=2;
// Packing is synchronous and no geometry retains the corner lookup.
// A city block may finish a dozen batches, including very small signs.
let cornerTable;
function clearCornerTable() {
  if(!cornerTable)cornerTable=new Uint32Array(buckets*ways);
  else cornerTable.fill(0);
  return cornerTable;
}
function pack(batch) {
  const {pos,tints:col,coords:uv,mat,shaderInputs,parts,perCorner}=batch;
  const fullTint=perCorner&vertexTint,fullUV=perCorner&vertexUV;
  const rgb=i=>3*(fullTint?i:i>>2);
  const hook=Object.hasOwn(mat,'onBeforeCompile');
  const custom=!!shaderInputs || hook;
  // Preserve the full vertical coordinate for the lighting test, including
  // interpolation outside a tiny face at a partially covered MSAA pixel.
  // Only plain surfaces with a known world projection opt into this.
  const plain=!parts&&!mat.map&&!hook&&!mat.userData.vertexMotion;
  const height=plain&&shaderInputs==='height';
  const textured=mat.map || (custom&&!(plain&&shaderInputs==='world'));
  // Rectangle corners read (u,v), (U,v), (U,V), (u,V).
  const u=i=>uv[fullUV?2*i:(i&~3)+rectU[i&3]];
  const v=i=>uv[fullUV?2*i+1:(i&~3)+rectV[i&3]];
  if(!textured&&custom)mat.defaultAttributeValues={uv:[0,0]};
  const tinted=custom || col.some(v=>v!==1);
  // Preserve blend rounding on translucent strips and leave arbitrary
  // animated vertices alone. Rigid parts carry a separate ID below.
  const lookup=mat.transparent||mat.userData.vertexMotion?null:clearCornerTable();
  const remap=new Uint32Array(pos.length/3);
  let count=0;
  const same3=(a,i,j)=>a[i]===a[j] && a[i+1]===a[j+1] && a[i+2]===a[j+2];
  vertex:for(let i=0;i<remap.length;i++){
    if(!lookup){remap[i]=count++;continue}
    const k=3*i;
    const hash=pos[k]*997 ^ pos[k+1]*131 ^ pos[k+2]*733;
    const slot=(hash & (buckets-1))*ways;
    for(let n=slot;n<slot+ways;n++){
      const j=lookup[n]-1;
      if(j<0)break;
      if(parts&&parts.ids[i]!==parts.ids[j])continue;
      if(!same3(pos,k,j*3) || (tinted && !same3(col,rgb(i),rgb(j))))continue;
      if(textured && ((!height&&u(i)!==u(j)) || v(i)!==v(j)))continue;
      remap[i]=remap[j];
      continue vertex;
    }
    for(let n=slot+ways-1;n>slot;n--)lookup[n]=lookup[n-1];
    lookup[slot]=i+1;
    remap[i]=count++;
  }
  // Unnormalized bytes reach the shader as the same floats. Monaco
  // uses small negative UVs to mark illuminated windows and lamps.
  let uvType=Float32Array;
  if(textured){
    if(uv.every(v=>Number.isInteger(v)&&v>=0&&v<=255))uvType=Uint8Array;
    else if(uv.every(v=>Number.isInteger(v)&&v>=-128&&v<=127))uvType=Int8Array;
  }
  const attribute=(size,Type=Float32Array)=>new THREE.BufferAttribute(new Type(count*size),size);
  const position=attribute(3),color=tinted&&attribute(3);
  const tex=textured&&attribute(height?1:2,uvType);
  if(height)mat.defines={...mat.defines,WALL_HEIGHT:1};
  const part=parts&&attribute(1,parts.ids.constructor);
  if(part)part.name=parts.name;
  for(let i=0,j=0;i<remap.length;i++){
    if(remap[i]!==j)continue;
    const k=i*3;
    position.setXYZ(j,pos[k],pos[k+1],pos[k+2]);
    if(part)part.setX(j,parts.ids[i]);
    if(color){
      const t=rgb(i);
      color.setXYZ(j,col[t],col[t+1],col[t+2]);
    }
    if(height)tex.setX(j,v(i));
    else if(tex)tex.setXY(j,u(i),v(i));
    j++;
  }
  mat.vertexColors=tinted;
  return {position,color,tex,remap,part};
}

// Many large batches repeat the same baked RGB triples on thousands of
// faces. Index their original float bits, including values above white.
// Leave small batches and high-variation surfaces on the ordinary path.
export function shareColors(mesh) {
  const {color}=mesh.geometry.attributes,mat=mesh.material;
  if(!color || color.count<(mat.defines?.WALL_HEIGHT?32768:65536) || mat.transparent)return;
  const data=color.array,bits=new Uint32Array(data.buffer,data.byteOffset,data.length);
  const limit=Math.min(65536,Math.floor(color.count/4));
  const slots=new Uint32Array(2**Math.ceil(Math.log2(limit*2)));
  const mask=slots.length-1,entries=new Uint16Array(color.count);
  let count=0;
  for(let j=0;j<data.length;j+=3){
    const hash=bits[j]^Math.imul(bits[j+1],0x9e3779b1)^Math.imul(bits[j+2],0x85ebca6b);
    let i=(hash^(hash>>>16))&mask;
    while(slots[i]){
      const k=slots[i]-1;
      if(bits[j]===bits[k]&&bits[j+1]===bits[k+1]&&bits[j+2]===bits[k+2])break;
      i=(i+1)&mask;
    }
    if(slots[i])entries[j/3]=entries[(slots[i]-1)/3];
    else{
      if(count===limit)return;
      slots[i]=j+1;
      entries[j/3]=count++;
    }
  }
  // Each row holds 256 exact colours. No filtering, quantization or
  // extra draws. A vertex fetch replaces the three float components.
  const height=Math.ceil(count/256),table=new Float32Array(256*height*4);
  for(const slot of slots){
    if(!slot)continue;
    const j=slot-1,k=entries[j/3]*4;
    table[k]=data[j];table[k+1]=data[j+1];table[k+2]=data[j+2];
  }
  const attr=new THREE.BufferAttribute(count<=256?new Uint8Array(entries):entries,1);
  const palette=attr.palette=new THREE.DataTexture(table,256,height,THREE.RGBAFormat,THREE.FloatType);
  palette.needsUpdate=true;
  mesh.traverse(tile=>tile.geometry.setAttribute('color',attr));
  const base=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.defines={...mat.defines,SCENERY_PALETTE:1};
  mat.customProgramCacheKey=()=>key;
  mat.onBeforeCompile=(shader,renderer)=>{
    base.call(mat,shader,renderer);
    shader.uniforms.bakedTints={value:palette};
    shader.vertexShader='uniform highp sampler2D bakedTints;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      #ifdef SCENERY_PALETTE
        int entry=int(color.r);
        vColor.rgb=texelFetch(bakedTints,ivec2(entry&255,entry>>8),0).rgb;
      #endif
    `);
  };
  mat.addEventListener('dispose',()=>palette.dispose());
}

// Share corner attributes across consecutive tiles with 16-bit indices.
// WebGL reserves 65535 for primitive restart. Keep both the tile order
// and the triangle order, including for mirrors and shadow maps.
export function localIndices(mesh) {
  const {geometry,children,material}=mesh;
  const count=geometry.attributes.position.count;
  if(!children.length||count<=65535||material.transparent||material.userData.vertexMotion)return;
  const attrs=Object.entries(geometry.attributes);
  let stride=0,length=0;
  for(const [,attr] of attrs){
    if(attr.count!==count||attr.isInterleavedBufferAttribute||attr.usage!==THREE.StaticDrawUsage)return;
    stride+=attr.itemSize*attr.array.BYTES_PER_ELEMENT;
  }
  const tiles=[mesh,...children];
  for(const {geometry:g} of tiles){
    if(!g.index||g.index.usage!==THREE.StaticDrawUsage||attrs.some(([name,attr])=>g.attributes[name]!==attr))return;
    length+=g.index.count;
  }

  // Each slot stores the last copy of this corner plus one. An earlier
  // page may share a few boundary vertices with the current one.
  const slots=new Uint32Array(count),order=new Uint32Array(length),pages=[];
  let page,total=0,saved=0;
  for(const {geometry:g} of tiles){
    const src=g.index.array;
    if(!page||total-page.start+src.length>65535){
      page={start:total,tiles:[]};
      pages.push(page);
    }
    const start=page.start;
    let dst=src.length>65535?new Uint32Array(src.length):new Uint16Array(src.length);
    for(let i=0;i<src.length;i++){
      const key=src[i];
      if(slots[key]<=start){
        order[total]=key;
        slots[key]=++total;
      }
      dst[i]=slots[key]-start-1;
    }
    page.end=total;
    if(dst instanceof Uint32Array&&total-start<=65535)dst=new Uint16Array(dst);
    saved+=src.byteLength-dst.byteLength;
    page.tiles.push({g,dst});
  }
  releaseBuffer(slots);
  // Keep the wide buffers if extra copies across boundaries cost more.
  if(saved<=(total-count)*stride){
    releaseBuffer(order);
    return;
  }
  for(const {tiles,start,end} of pages){
    for(const {g,dst} of tiles)g.setIndex(new THREE.BufferAttribute(dst,1));
    for(const [name,attr] of attrs){
      const {array,itemSize}=attr,data=new array.constructor((end-start)*itemSize);
      for(let i=start,j=0;i<end;i++){
        const k=order[i]*itemSize;
        for(let c=0;c<itemSize;c++)data[j++]=array[k+c];
      }
      const local=new THREE.BufferAttribute(data,itemSize,attr.normalized);
      local.name=attr.name;
      local.gpuType=attr.gpuType;
      if(attr.palette)local.palette=attr.palette;
      for(const {g} of tiles)g.setAttribute(name,local);
    }
  }
  releaseBuffer(order);
}

// Cameras share one WebGL context. Once culling bounds are ready
// and the first draw has uploaded a static buffer, keep its count
// and type, but release the CPU copy. Context recovery reloads the game.
const empty=new Map();
function uploaded() {
  const Type=this.array.constructor;
  if(!empty.has(Type))empty.set(Type,new Type(0));
  this.array=empty.get(Type);
}

function releaseAfterUpload(attr) {
  if(attr?.usage===THREE.StaticDrawUsage&&attr.array?.byteLength>=1024&&!Object.hasOwn(attr,'onUploadCallback')){
    attr.onUpload(uploaded);
  }
}

export function keepOnGPU(geometry) {
  if(!geometry.boundingBox||!geometry.boundingSphere)return;
  if(!geometry.hasPanels)releaseAfterUpload(geometry.index);
  const attrs=geometry.attributes;
  // Collisions change positions and signal and sign UVs. Yachts
  // move in the shader, but keep their IDs available for inspection.
  if(attrs.fixture)releaseAfterUpload(attrs.color);
  else for(const attr of Object.values(attrs))if(attr!==attrs.craft)releaseAfterUpload(attr);
}

// Run before CityProps.bind consumes the fixture tags.
export function staticScenery(mesh) {
  const {material,geometry:{attributes}}=mesh;
  if(material.userData.vertexMotion||Object.hasOwn(material,'onBeforeRender'))return;
  if(material.userData.motionMargin&&!attributes.fixture&&!attributes.craft)return;
  mesh.traverse(({geometry:g})=>{
    if(!g.boundingBox)g.computeBoundingBox();
    keepOnGPU(g);
  });
}

export function packScenery(mesh,palette=true) {
  if(palette)shareColors(mesh);
  localIndices(mesh);
  staticScenery(mesh);
}

// Release large scratch allocations before driving where the browser
// supports it. Older engines reclaim them with the next collection.
function releaseBuffer(array) {
  if(array.byteLength>=262144)array.buffer.transfer?.(0);
}

// For freshly built batches whose only other views (e.g. wet road
// mirrors) share the geometry itself. The palette and local indices
// can replace every tile's copy of an attribute in a single pass.
export function packOwnedScenery(mesh,palette=true) {
  const attributes=mesh.geometry.attributes;
  const sources=Object.entries(attributes);
  packScenery(mesh,palette);
  for(const [key,{array}] of sources){
    if(array.buffer!==attributes[key].array.buffer)releaseBuffer(array);
  }
}

// Only for immutable surfaces owned by a single map. Keep dimensions
// after upload, and leave the GPU texture and its version untouched.
function uploadedSheet(texture) {
  const {width,height}=texture.image;
  if(texture.isCanvasTexture){
    texture.image.width=1;
    texture.image.height=1;
  }
  texture.image={width,height};
  texture.onUpdate=null;
}

export function staticSheet(texture) {
  if(texture&&!texture.onUpdate&&!texture.isRenderTargetTexture&&(texture.isCanvasTexture||texture.isDataTexture)){
    texture.onUpdate=uploadedSheet;
  }
  return texture;
}

// A city can append several million positions to a single batch.
// Keep the same precision as ordinary arrays for corner comparisons.
class FaceList {
  constructor(size) {
    this.data=new Float64Array(size);
    this.length=0;
  }
  push() {
    let data=this.data;
    const first=this.length,end=first+arguments.length;
    if(end>data.length){
      const more=new Float64Array(Math.max(end,data.length*2));
      more.set(data);
      releaseBuffer(data);
      this.data=data=more;
    }
    for(let i=0;i<arguments.length;i++)data[first+i]=arguments[i];
    this.length=end;
  }
  view() {
    if(this.length)return this.data.subarray(0,this.length);
    releaseBuffer(this.data);
    return [];
  }
}

// During construction these batches only append quads and record
// offsets. Expose just the filled ranges before reading any vertices.
export function reserveQuads(plan) {
  for(const [batch,count] of plan){
    if(batch.pos.length||batch.perCorner)throw new Error('Reserve quads before building the batch');
    batch.pos=new FaceList(count*12);
    batch.tints=new FaceList(count*3);
    batch.coords=new FaceList(count*4);
  }
  return ()=>{
    for(const [batch] of plan){
      batch.pos=batch.pos.view();
      batch.tints=batch.tints.view();
      batch.coords=batch.coords.view();
    }
  };
}

// Static scenery with the same material is collected in a
// single indexed mesh, with sun and ambient occlusion baked into vertex colors.
export class Batch {
  constructor(name, map=null, options={}) {
    this.name = name;
    this.pos = [];
    this.tints = [];
    this.coords = [];
    this.perCorner = 0;
    this.indices = null;
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors:true, side:THREE.DoubleSide, map, ...options,
    });
    this.mat.forceSinglePass = true;
  }

  // Expand only the stream the builder edits. A teak deck needs
  // individual UVs but a single tint. Terrain normals need the reverse.
  get col() {this.expandCorners(vertexTint);return this.tints;}
  get uv() {this.expandCorners(vertexUV);return this.coords;}

  expandCorners(streams=vertexTint|vertexUV) {
    const missing=streams&~this.perCorner;
    if(missing&vertexTint){
      const a=this.tints;
      this.tints=[];
      for(let i=0;i<a.length;i+=3)this.addTint(a[i],a[i+1],a[i+2]);
    }
    if(missing&vertexUV){
      const a=this.coords;
      this.coords=[];
      for(let i=0;i<a.length;i+=4)this.addUV(a[i],a[i+1],a[i+2],a[i+3]);
    }
    this.perCorner|=streams;
  }
  addTint(r,g,b) {this.tints.push(r,g,b,r,g,b,r,g,b,r,g,b);}
  addUV(u,v,U,V) {this.coords.push(u,v,U,v,U,V,u,V);}

  // Only surfaces used by the ground shadow lookup need explicit
  // triangles before finish(). Other batches go directly to the tiles.
  get idx() {
    if(!this.indices){
      this.indices=[];
      for(let i=0;i<this.pos.length/3;i+=4)this.indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    return this.indices;
  }

  quad(a,b,c,d, tint=0xffffff, uv=[0,0,1,1], intensity=1) {
    const i = this.pos.length/3;
    const [u,v,U,V] = uv;
    // Append the four triples directly. Spreading multiple triples
    // here used to allocate a temporary list for every face.
    this.pos.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2]);
    shade.setHex(tint).multiplyScalar(intensity);
    if(this.perCorner&vertexTint)this.addTint(shade.r,shade.g,shade.b);
    else this.tints.push(shade.r,shade.g,shade.b);
    if(this.perCorner&vertexUV)this.addUV(u,v,U,V);
    else this.coords.push(u,v,U,V);
    if(this.indices)this.indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  finish(scene, tiled=false, tileSize=440) {
    if (!this.pos.length || this.indices?.length===0) return;
    const packed=pack(this);
    const mesh=this.buildMeshes(scene,packed,tiled,tileSize);
    releaseBuffer(packed.remap);
    // Animated scenery can retain references to the batch through its
    // callbacks. Keep the packed attributes and release the build arrays.
    if(this.pos instanceof Float64Array){
      releaseBuffer(this.pos);
      releaseBuffer(this.tints);
      releaseBuffer(this.coords);
      this.pos=[];
      this.tints=[];
      this.coords=[];
    }else this.pos.length=this.tints.length=this.coords.length=0;
    if(this.indices)this.indices.length=0;
    this.indices=null;
    this.perCorner=0;
    this.parts=null;
    this.faceOwners=null;
    return mesh;
  }

  buildMeshes(scene,{position:pos,color,tex,remap,part},tiled,tileSize) {
    let root;
    const meshFor = (indices,box,first=0,next) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',pos);
      if(part)geometry.setAttribute(part.name,part);
      if(color)geometry.setAttribute('color',color);
      if(tex)geometry.setAttribute('uv',tex);
      geometry.setIndex(indices);
      this.faceOwners?.bind(geometry,first,next);
      if (box) {
        geometry.boundingBox=box;
        geometry.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
      } else geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry,this.mat);
      mesh.name = this.name;
      mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
      (root??scene).add(mesh);
      root??=mesh;
    };
    const source=this.indices,length=source?.length??remap.length/4*6,faces=length/6;
    const vertex=(q,j)=>remap[source?source[6*q+j]:4*q+corners[j]];
    if (tiled && (faces>2000 || this.forceTiles) && Number.isInteger(faces)) {
      // Tiles share their vertex attributes. Link each tile's faces in
      // order with one offset per quad, then fill the index buffers directly.
      const cells=new Map(),next=new Uint32Array(faces),points=pos.array;
      for(let q=0;q<faces;q++){
        const first=vertex(q,0);
        const key=Math.floor(pos.getX(first)/tileSize)+128*Math.floor(pos.getZ(first)/tileSize);
        let cell=cells.get(key);
        if(!cell){
          cell={start:q,end:q,count:0};
          cells.set(key,cell);
        }else next[cell.end]=q;
        cell.end=q;
        cell.count+=6;
      }
      for(const {start,count} of cells.values()){
        const box=new THREE.Box3(),{min,max}=box;
        let high=0;
        let indices=pos.count>65535?new Uint32Array(count):new Uint16Array(count);
        let q=start;
        for(let offset=0;offset<count;offset+=6,q=next[q]){
          for(let j=0;j<6;j++){
            const index=vertex(q,j);
            indices[offset+j]=index;
            high=Math.max(high,index);
            // Each plain quad repeats the first and third corner.
            if(!source&&(j===3||j===4))continue;
            const k=3*index,x=points[k],y=points[k+1],z=points[k+2];
            min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);min.z=Math.min(min.z,z);
            max.x=Math.max(max.x,x);max.y=Math.max(max.y,y);max.z=Math.max(max.z,z);
          }
        }
        // 65535 is reserved for primitive restart in a 16-bit draw.
        if(high<65535&&indices instanceof Uint32Array)indices=new Uint16Array(indices);
        meshFor(new THREE.BufferAttribute(indices,1),box,start,next);
      }
    } else {
      const indices=pos.count>65535 ? new Uint32Array(length) : new Uint16Array(length);
      if(source){
        for(let i=0;i<length;i++)indices[i]=remap[source[i]];
      }else for(let q=0;q<faces;q++){
        for(let j=0;j<6;j++)indices[6*q+j]=remap[4*q+corners[j]];
      }
      meshFor(new THREE.BufferAttribute(indices,1));
    }
    return root;
  }
}

const shade = new THREE.Color();
const corners=[0,1,2,0,2,3],rectU=[0,2,2,0],rectV=[1,1,3,3];

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvas(w,h) {
  const e = document.createElement('canvas');
  e.width=w; e.height=h;
  return e.getContext('2d');
}

export function texture(ctx, samples=4) {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = samples;
  return t;
}

// This tile spans about 15 m of track. The outer 3% stays beyond the
// white line even on the widest straight. Stagger the two drains so the
// covers pass the left and right windows at alternate times.
function roadDetails(ctx, random) {
  ctx.save();
  ctx.scale(ctx.canvas.width/1024,ctx.canvas.height/1024);
  for(const [x,y] of [[3,177],[993,689]]) {
    ctx.fillStyle='#25282a';
    ctx.fillRect(x,y,28,134);
    ctx.fillStyle='#9f9c91';
    ctx.fillRect(x+1,y+1,26,132);
    ctx.fillStyle='#575a58';
    ctx.fillRect(x+2,y+13,24,108);
    ctx.fillStyle='#232529';
    ctx.fillRect(x+4,y+15,20,104);
    for(let i=0;i<13;i++) {
      ctx.fillStyle='#777d7a';
      ctx.fillRect(x+4,y+18+8*i,20,3);
      ctx.fillStyle='#b5b4a9';
      ctx.fillRect(x+4,y+18+8*i,20,1);
    }
  }
  // Sealed joins and small repairs. Leave breaks across the racing line.
  for(const [x,y,w] of [[32,350,256],[288,352,127],[649,744,343]]) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    for(let i=3;i<=w;i+=3)ctx.lineTo(x+i,y+random()*3+Math.sin(i*.033)*2);
    ctx.lineWidth=8;
    ctx.strokeStyle='#221f231e';
    ctx.stroke();
    ctx.lineWidth=2.4;
    ctx.strokeStyle='#13131a81';
    ctx.stroke();
  }
  // Rubber fragments tend to collect at the edges of the asphalt.
  for(let i=0;i<60;i++) {
    const edge=58+random()**2*120;
    const x=i%2?edge:1024-edge,y=17+990*random();
    ctx.fillStyle='#1d191d92';
    for(let j=0;j<10;j++) {
      ctx.fillRect(x+random()*12,y+random()*16,1+random()*2,1+random()*3);
    }
  }
  ctx.restore();
}

// The road retains its authored UVs so drains, joins and wear stay aligned to
// the driving line. Grass, sand and gravel use a common world-metre scale.
export function groundTexture(kind,trackId='tsukuba') {
  const italy=trackId==='monza',desert=trackId==='bahrain';
  const random = randomSequence((italy?8501:desert?8839:8001)+(kind==='gravel'?17:0));
  if(kind!=='road') {
    const pixels=fieldPixels(kind,trackId,random);
    const map=new THREE.DataTexture(pixels,fieldSize,fieldSize);
    map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    map.magFilter=THREE.LinearFilter;
    map.anisotropy=4;
    map.needsUpdate=true;
    return staticSheet(map);
  }
  const N=roadSize, ctx=canvas(N,N);
  const pixels=ctx.createImageData(N,N);
  asphaltPixels(pixels.data,desert?[93,82,78]:italy?[83,83,80]:[80,81,84],random);
  ctx.putImageData(pixels,0,0);
  // The skid pad tiles in world metres. A kerbside drain would repeat
  // across the middle of the practice circles.
  if(trackId!=='drift'&&trackId!=='county')roadDetails(ctx,random);
  for(let i=0;i<4200;i++) {
    const x=random()*N, y=random()*N, w=.4+random()*1.6;
    ctx.fillStyle=random()<.6?'#10111637':'#f8f7ed25';
    ctx.fillRect(x,y,w,w*1.4);
  }
  // Light directional abrasion and old tarmac patch seams.
  for(let i=0;i<190;i++) {
    const x=random()*N, y=random()*N, d=30+random()*390;
    ctx.fillStyle=i%3?'#1d192409':'#e9ddd407';
    for(const oy of [0,-N]) ctx.fillRect(x,y+oy,.7+random()*2,d);
  }
  // Gotham Plus follows the lane survey. A straight join baked into a
  // world-projected tile would run diagonally across all the curved roads.
  if(trackId!=='county')for(const seam of [N*.067,N*.704]) {
    ctx.beginPath();
    ctx.moveTo(seam,0);
    for(let y=4;y<=N;y+=4) ctx.lineTo(seam+random()*2,y);
    ctx.lineWidth=1.7;
    ctx.strokeStyle='#2f2c2b7f';
    ctx.stroke();
  }
  for(let i=0;i<33;i++) {
    let x=random()*N, y=random()*N;
    ctx.beginPath();ctx.moveTo(x,y);
    for(let j=0;j<2+random()*12;j++) {
      x+=random()*6-2;
      y+=random()*7-2;
      ctx.lineTo(x,y);
    }
    ctx.lineWidth=1+random();
    ctx.strokeStyle='#18191b46';
    ctx.stroke();
  }
  return staticSheet(texture(ctx,8));
}

// The trap mesh widens on bends. Project onto world XZ so stones keep their
// size and the baked light stays aligned with the sun. Sample a broad, rotated
// copy of the same height field to break up the colour of repeated tiles.
export function groundRelief(shader) {
  const varying='varying vec3 groundPosition;\n';
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\ngroundPosition = position;');
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>', `
    vec2 uv = groundPosition.xz / ${fieldSpan.toFixed(1)};
    float broad = textureLod(map,mat2(.15,.11,-.11,.15)*uv,5.0).a - .5;
    vec3 eye = cameraPosition - groundPosition;
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    float nearFade = 1.0 - smoothstep(8.0,24.0,length(eye));
    if (nearFade > 0.0) {
      // Displace the larger bumps only. Filtering height separately keeps
      // individual blades and grains from swimming at grazing angles.
      float height = textureLod(map,uv,3.0).a - .5;
      vec2 slope = eye.xz / max(abs(eye.y),.29*length(eye));
      uv += slope * height * ${heightSpan / fieldSpan} * nearFade;
    }
    diffuseColor.rgb *= textureGrad(map,uv,dx,dy).rgb * (1.0 + .65*broad);
  `);
}

// Grid paint, the kerbs and the coloured drains share one small tile. Project
// it in metres so a long white line has the same grain as a short kerb block.
export function paintDetail() {
  const N=256, ctx=canvas(N,N), random=randomSequence(517);
  const pixels=ctx.createImageData(N,N), out=pixels.data;
  for(let i=0;i<out.length;i+=4){
    const pits=random()<.039 ? 45+random()*89 : 0;
    const grey=251-random()**3*33-pits;
    out[i]=out[i+1]=out[i+2]=grey;
    out[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  return {
    map:texture(ctx),
    onBeforeCompile(shader) {
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvMapUv = position.xz * .5;');
    },
  };
}

// Rubber deposits are spread around a variable racing line, not aligned to
// the road centre. Draw pairs of tyre streaks with tread gaps and fading ends.
export function rubberTexture() {
  const ctx = canvas(512,1024), random = randomSequence(501);
  const gradient = ctx.createLinearGradient(0,0,512,0);
  for (const [f,a] of [[0,0],[.3,.085],[.7,.085],[1,0]]) gradient.addColorStop(f,'rgba(20,17,19,'+a+')');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,512,1024);
  for(let i=0;i<68;i++) {
    const x=80+random()*196, y=random()*1024, d=85+random()*750;
    const offset=(random()-.5)*72;
    const w=13+random()*11;
    for (const dx of [0,138]) {
      for (const yy of [y,y-1024]) {
        const g=ctx.createLinearGradient(0,yy,0,yy+d);
        g.addColorStop(0,'#17141a00');
        g.addColorStop(.18,'#17141a10');
        g.addColorStop(.72,'#17141a20');
        g.addColorStop(1,'#17141a00');
        ctx.strokeStyle=g;
        for(let j=0;j<4;j++) {
          ctx.beginPath();
          const u=x+dx+j*w*.24;
          ctx.moveTo(u,yy);
          ctx.quadraticCurveTo(u+offset*.15,yy+d*.5,u+offset,yy+d);
          ctx.lineWidth=w*.21;
          ctx.stroke();
        }
      }
    }
  }
  return staticSheet(texture(ctx));
}

export function wallTexture() {
  const ctx=canvas(512,128);
  const g=ctx.createLinearGradient(0,0,0,128);
  for (let i=0;i<3;i++) {
    for (const [y,c] of [[0,'#80858b'],[.09,'#e1e2de'],[.42,'#b5b9b8'],[.7,'#8d9193'],[.9,'#626668'],[1,'#535757']]) {
      g.addColorStop((y+i)/3,c);
    }
  }
  ctx.fillStyle=g;
  ctx.fillRect(0,0,512,128);
  for(let i=0;i<3;i++) for(const x of [5,254,506]) {
    ctx.fillStyle='#393b4188';
    ctx.fillRect(x-1,12+43*i,5,5);
    ctx.fillStyle='#c7cdca';
    ctx.fillRect(x,11+43*i,3,3);
  }
  // Weathering is baked into the guardrail, keeping the metal in one draw.
  const random=randomSequence(45);
  for(let i=0;i<2500;i++){
    ctx.fillStyle=i%3?'#1c23331e':'#ffffff30';
    ctx.fillRect(random()*512,random()*128,1+random()*3,1);
  }
  ctx.fillStyle='#282925aa';ctx.fillRect(0,0,1,128);
  return staticSheet(texture(ctx));
}

export function fenceTexture() {
  const ctx=canvas(256,256);
  ctx.strokeStyle='#4b5255';
  ctx.lineWidth=1.15;
  ctx.beginPath();
  for(let i=-256;i<=512;i+=16) {
    ctx.moveTo(i,0);ctx.lineTo(i-256,256);
    ctx.moveTo(i,0);ctx.lineTo(i+256,256);
  }
  ctx.stroke();
  ctx.fillStyle='#5b6268';
  ctx.fillRect(0,0,256,3);
  ctx.fillRect(0,251,256,5);
  return staticSheet(texture(ctx,2));
}

// Date palms share the same crossed cutouts as the temperate trees.
// A tapered stem, rings and individual pinnate fronds stay in the atlas.
function palm(ctx,random,center,species) {
  const lean=(species%2?1:-1)*(8+random()*20);
  const crown=species<2?128:170;
  const width=species<2?11:8;
  const x=t=>center+lean*(1-(1-t)**2);
  const y=t=>512-(512-crown)*t;
  const tone=['#553e31','#895d3c','#b18a64','#684c34'];
  for(let i=0;i<82;i++) {
    const t=i/82,x0=x(t),y0=y(t);
    const w=width*(1.15-.50*t+random()*.18);
    ctx.fillStyle=tone[0];ctx.fillRect(x0-w,y0-6,w*2,6);
    ctx.fillStyle=tone[1];ctx.fillRect(x0-w,y0-5,w*1.35,5);
    ctx.fillStyle=tone[2];ctx.fillRect(x0-w,y0-4,w*.76,2);
    ctx.fillStyle=tone[3];ctx.fillRect(x0+w*.47,y0-2,w*.52,2);
  }
  const palette=['#766034','#3a4124','#36492a','#4b5e32','#61723f','#89904c','#a7a052'];
  const cx=x(1);
  ctx.lineCap='round';
  for(let i=0;i<32;i++) {
    // Outer leaves droop; upright shoots emerge from the centre.
    const f=i/31,dir=i%2?1:-1;
    const reach=(105+random()*100)*(1-.7*Math.pow(f,4));
    const dip=(175+random()*75)*(1-f)-88*f;
    const bow=(34+random()*105)*(1-f*.79);
    const base=Math.max(0,Math.min(5,Math.floor(f*4.7+random()*1.7)));
    ctx.lineWidth=4.5-f*2;
    ctx.strokeStyle=palette[base];
    ctx.beginPath();ctx.moveTo(cx,crown);
    ctx.quadraticCurveTo(cx+dir*reach*.5,crown+dip*.5-bow*2,cx+dir*reach,crown+dip);
    ctx.stroke();
    for(let j=4;j<42;j++){
      const t=j/42,px=cx+dir*reach*t,py=crown+dip*t-4*bow*t*(1-t);
      const size=(27+random()*23)*(1-t*t);
      for(const side of [-1,1]){
        ctx.lineWidth=1.5+random()*2;
        ctx.strokeStyle=palette[base+(random()>.52?1:0)];
        ctx.beginPath();ctx.moveTo(px,py);
        ctx.quadraticCurveTo(px+dir*size*.4,py+side*size*.54,
          px+dir*size*(.17+f*.73),py+size*(side*.36+.72-f));
        ctx.stroke();
      }
    }
  }
}

export function treesTexture(trackId='tsukuba') {
  const ctx=canvas(2048,512), random=randomSequence(764);
  const italy=trackId==='monza';
  for(let t=0;t<4;t++) {
    const center=256+512*t;
    ctx.save();
    ctx.beginPath();ctx.rect(center-253,0,506,512);ctx.clip();
    if(trackId==='bahrain'||(trackId==='monaco'&&t<2)) {
      palm(ctx,random,center,t);
      ctx.restore();
      continue;
    }
    const conifer=t===0 || (t===1&&!italy);
    const colors=trackId==='drift'&&!conifer
      ? t===2
        ? ['#522726','#762d1e','#94361f','#bd4425','#dd5a28','#f17632','#ff9d4e']
        : ['#543520','#734425','#955523','#b56f24','#d08c2e','#e6af42','#ffd870']
      : conifer
      ? ['#192d2a','#20382e','#2c4736','#435937','#5a713c','#78894c','#9da961']
      : italy
      ? ['#243024','#2d4323','#42522c','#59672c','#737f39','#93a341','#c4b658']
      : ['#21332b','#293f29','#385632','#526831','#66803e','#839b49','#a6b560'];
    const base=ctx.createLinearGradient(center-9,0,center+9,0);
    base.addColorStop(0,'#978266');base.addColorStop(.4,'#5d503b');base.addColorStop(1,'#2e2a23');
    ctx.fillStyle=base;
    ctx.beginPath();ctx.moveTo(center-10,512);ctx.lineTo(center+9,512);
    ctx.lineTo(center+2,64);ctx.closePath();ctx.fill();
    const clumps=[];
    const fir=trackId==='eifel'&&conifer;
    const layers=fir?24:conifer?16:11;
    for(let i=0;i<layers;i++) {
      const f=i/(layers-1), y=(fir?438:conifer?401:338)-f*(fir?378:conifer?354:254);
      const r=fir?(1-f)*(t===0?184:148)+4:conifer?(1-f)*(italy?110:169)+11:176*Math.sin(.49+f*2.34);
      for(let j=0;j<=8;j++){
        const slope=j/4-1;
        const x=center+r*slope+(random()-.5)*44;
        const cy=y+(random()-.5)*51+Math.abs(slope)*(conifer?31:0);
        const size=fir?(1-f*.75)*(16+random()*23):conifer?12+random()*20:25+random()*27;
        ctx.strokeStyle='#423c2d';ctx.lineWidth=2+random()*5;
        ctx.beginPath();ctx.moveTo(center,y+(conifer?20:97));
        ctx.quadraticCurveTo(center+(x-center)*.62,cy+(conifer?-13:64),x,cy);
        ctx.stroke();
        clumps.push({x,y:cy,size,k:f*2.4+random()*1.85-.6*slope});
      }
    }
    // Coherent shaded masses make a readable silhouette at long range;
    // smaller sprays of leaves break up its edges up close.
    for(const {x,y,size,k} of clumps) {
      const h=conifer?.71:1;
      ctx.fillStyle=colors[Math.max(0,(k*.55)|0)];
      ctx.beginPath();ctx.ellipse(x,y,size*.8,size*.72*h,0,0,Math.PI*2);ctx.fill();
      for(let j=0;j<14;j++){
        const a=random()*Math.PI*2,r=Math.sqrt(random());
        const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
        const light=k-dy*1.45-dx*1.15+random()-.5;
        const u=x+dx*size,v=y+dy*size*h;
        for(let i=0;i<12;i++) {
          const ox=random()-.5,oy=random()-.5;
          const color=Math.max(0,Math.min(6,(light+random()*2-1-ox-oy)|0));
          ctx.fillStyle=colors[color];
          const w=1.2+random()*size*.218;
          ctx.fillRect(u+ox*size*.64,v+oy*size*.64*h,w,w*.81);
        }
      }
    }
    ctx.restore();
  }
  const map=texture(ctx,1);
  if(trackId==='eifel')map.wrapT=THREE.ClampToEdgeWrapping;
  return staticSheet(map);
}

export function canopyShadow() {
  const ctx=canvas(128,128);
  const fill=ctx.createRadialGradient(64,64,0,64,64,64);
  fill.addColorStop(0,'#101b2baa');
  fill.addColorStop(.62,'#17211f82');
  fill.addColorStop(.85,'#17211f3b');
  fill.addColorStop(1,'#17211f00');
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,128,128);
  // Irregular crowns break up the light reaching the forest straights.
  const random=randomSequence(807);
  for(let i=0;i<530;i++){
    const a=random()*Math.PI*2,r=54*Math.sqrt(random());
    ctx.globalCompositeOperation=random()<.56?'destination-out':'source-over';
    ctx.fillStyle='#11213236';
    ctx.beginPath();
    ctx.arc(64+r*Math.cos(a),64+r*Math.sin(a),1+random()*7,0,2*Math.PI);
    ctx.fill();
  }
  return texture(ctx,1);
}

// One atlas for legible wayfinding at speed, the start bridge, sponsor
// panels and spectator seating. All markings are drawn locally.
export function graphics(trackId='tsukuba',highResolution=false) {
  const italy=trackId==='monza',desert=trackId==='bahrain';
  const forest=trackId==='eifel',drift=trackId==='drift';
  const monaco=trackId==='monaco';
  const title=monaco?'MONACO':drift?'KIRISAME HILLS':forest?'EIFELRING':italy?'MONZA':desert?'BAHRAIN':'TSUKUBA';
  const subtitle=monaco?'P R I N C I P A U T É    D E    M O N A C O':forest?'N O R T H   L O O P    /    E I F E L':italy?'A U T O D R O M O   /   I T A L I A':desert?'G R A N D   P R I X   /   S A K H I R':'C  I  R  C  U  I  T    /    2  0  0  0';
  const N=2048, size=highResolution?3072:N, ctx=canvas(size,size);
  if(highResolution)ctx.scale(size/N,size/N);
  const regions={};
  const navy='#131927', white='#f7f6ed', red=drift?'#ff522b':'#f13037';
  function tile(key,x,y,w,h,color,draw) {
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle=color;
    ctx.fillRect(0,0,w,h);
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    draw(w,h);
    regions[key]=[(x+3)/N,1-(y+h-3)/N,(x+w-3)/N,1-(y+3)/N];
    ctx.restore();
  }
  function type(str,x,y,width,height,color,italic=true) {
    ctx.save();
    ctx.fillStyle=color;
    ctx.textBaseline='middle';
    ctx.textAlign='center';
    ctx.font=(italic?'italic ':'')+'900 100px Arial, sans-serif';
    ctx.translate(x,y);
    ctx.scale(width/ctx.measureText(str).width,height/75);
    ctx.fillText(str,0,3);
    ctx.restore();
  }
  function stripes(x,y,w,n,color) {
    ctx.save();
    ctx.transform(1,0,-.37,1,x,y);
    ctx.fillStyle=color;
    for(let i=0;i<n;i++)ctx.fillRect(i*w*.63,0,w*.47,w);
    ctx.restore();
  }
  function flag(w,h) {
    if(monaco){
      ctx.fillStyle='#e51039';ctx.fillRect(0,0,w,h/2);
    }else if(forest){
      for(const [i,color] of ['#111','#e41a25','#ffcb0e'].entries()){
        ctx.fillStyle=color;ctx.fillRect(0,h*i/3,w,h/3);
      }
    }else if(italy){
      ctx.fillStyle='#008754';ctx.fillRect(0,0,w/3,h);
      ctx.fillStyle='#ce2b37';ctx.fillRect(w*2/3,0,w/3,h);
    }else if(desert){
      ctx.fillStyle='#d71a28';ctx.beginPath();ctx.moveTo(w,0);ctx.lineTo(.26*w,0);
      for(let i=0;i<5;i++){
        ctx.lineTo(.43*w,h*(i+.5)/5);
        ctx.lineTo(.26*w,h*(i+1)/5);
      }
      ctx.lineTo(w,h);ctx.fill();
    }else{
      ctx.fillStyle=red;
      ctx.beginPath();ctx.arc(w/2,h/2,h*.294,0,2*Math.PI);ctx.fill();
    }
  }
  if(drift){
    // Reuse the start bridge and distance-board space for two-sided gates.
    for(const [key,label,y,w,h] of [['course','DRIFT COURSE',0,2048,256],['pad','DONUT PAD',832,1280,208]]){
      tile(key,0,y,w,h,navy,()=>{
        type(label,w*.5,h*.51,w*.655,h*.56,white);
        for(const side of [-1,1]) {
          const x=w*(.5+side*.408);
          ctx.fillStyle='#ffc036';
          ctx.beginPath();
          ctx.moveTo(x,h*.18);ctx.lineTo(x+w*.046,h*.77);
          ctx.lineTo(x,h*.51);ctx.lineTo(x-w*.046,h*.77);ctx.fill();
        }
      });
    }
  }else tile('bridge',0,0,2048,256,navy,(w,h)=>{
    ctx.fillStyle=red;
    ctx.fillRect(0,h-17,w,17);
    ctx.fillRect(0,0,w,10);
    stripes(83,53,137,2,red);
    type('VELOCITY',545,127,606,137,white);
    type(title,1335,103,italy?618:735,92,white);
    type(subtitle,1329,184,718,32,white,false);
    for(let y=0;y<5;y++)for(let x=0;x<6;x++) {
      ctx.fillStyle=(x+y)%2===1?'#ebece9':'#2c3647';
      ctx.fillRect(1860+x*47-13*y,9+y*46,47,46);
    }
  });
  tile('velocity',0,256,1024,192,navy,()=>{
    stripes(110,39,115,2,red);
    type('VELOCITY',585,100,678,118,white);
  });
  tile('kaze',1024,256,1024,192,red,()=>{
    type(monaco?'AZUR':forest?'BLITZ':italy?'VELA':desert?'MIRA':'KAZE',395,96,648,129,white);
    stripes(782,39,111,3,white);
  });
  tile('circuit',0,448,1024,192,white,()=>{
    ctx.save();ctx.translate(21,29);flag(187,134);ctx.restore();
    type(monaco?'MONTE CARLO':drift?'KIRISAME':forest?'EIFELRING':italy?'AUTODROMO':desert?'SAKHIR':'筑波サーキット',604,97,734,98,navy,false);
  });
  tile('tsukuba',1024,448,1024,192,white,()=>{
    type(title,519,98,italy?711:860,115,navy);
    ctx.fillStyle=red;ctx.fillRect(0,175,1024,17);
  });
  tile('tire',0,640,1024,192,'#ffc72b',()=>{
    stripes(109,44,103,2,navy);
    type(monaco?'RIVIERA':forest?'KURVE':italy?'CURVA':desert?'DUNE':'KANTO',568,100,695,120,navy);
  });
  tile('garage',1024,640,1024,192,'#1c2942',()=>{
    type('PIT',171,93,212,100,white,false);
    type(italy||desert||forest||monaco?'PADDOCK':'パドック',649,93,586,87,white,false);
  });
  if(!drift)for(const [i,num] of ['50','100','150','200','250','300'].entries()) {
    tile(num,i*213,832,213,208,navy,(w,h)=>{
      ctx.fillStyle=white;
      ctx.fillRect(10,10,w-20,h-20);
      type(num,w/2,h/2,w*.77,h*.58,navy,false);
    });
  }
  for(let j=0;j<2;j++) {
    tile('turn'+j,1280+384*j,832,384,208,'#f7efcc',()=>{
      ctx.fillStyle=red;
      for(let i=0;i<2;i++) {
        const X=192*i;
        const x=t=>X+(j?192-t:t);
        ctx.beginPath();ctx.moveTo(x(0),0);ctx.lineTo(x(93),0);
        ctx.lineTo(x(184),104);ctx.lineTo(x(93),208);
        ctx.lineTo(x(0),208);ctx.lineTo(x(91),104);
        ctx.fill();
      }
    });
  }
  tile('flag',0,1040,384,256,white,flag);
  tile('signal',384,1040,1024,256,'#151721',()=>{
    for(let i=0;i<5;i++) {
      const x=114+i*199;
      ctx.fillStyle='#353d48';ctx.fillRect(x-90,13,180,230);
      for(let j=0;j<2;j++) {
        ctx.fillStyle='#000';ctx.beginPath();ctx.arc(x,63+j*122,61,0,2*Math.PI);ctx.fill();
        ctx.fillStyle=j?'#27ff84':'#812d2f';ctx.beginPath();ctx.arc(x,71+j*120,47,0,2*Math.PI);ctx.fill();
      }
    }
  });
  tile('number',1408,1040,640,256,red,()=>{
    type(forest?'EIFEL':italy?'ITALIA':desert?'SAKHIR':'2000',320,132,545,170,white);
  });
  if(monaco) {
    // Replace the flat crowd texture with enamel street signs and gantry banners.
    const names=['STE DÉVOTE','BEAU RIVAGE','CASINO','MIRABEAU','GRAND HÔTEL','PORTIER',
      'TUNNEL LOUIS II','NOUVELLE CHICANE','TABAC','PISCINE','LA RASCASSE','ANTONY NOGHÈS'];
    for(const [i,name] of names.entries()){
      tile(name,i%3*682,1296+112*Math.floor(i/3),682,112,i%2?'#073849':'#c6163a',(w,h)=>{
        ctx.lineWidth=3;ctx.strokeStyle='#fff7e9';ctx.strokeRect(10,10,w-20,h-20);
        type(name,w/2,h/2,Math.min(w-84,40*name.length),52,white,false);
      });
    }
  }else tile('crowd',0,1296,2048,448,'#343c4e',(w,h)=>{
    const random=randomSequence(1114);
    const wardrobe=['#ecf1eb','#c2cbc4','#556785','#213966','#302f2f','#374b55','#ffc03a','#c93831','#505160','#28303c'];
    for(let i=0;i<10;i++) {
      const y=i*45;
      ctx.fillStyle=i%2?'#282e3a':'#2c3240';ctx.fillRect(0,y,w,45);
      ctx.fillStyle='#525c6f';ctx.fillRect(0,y+37,w,4);
      for(let j=0;j<60;j++) {
        const x=j*34+(i%2)*12+(random()-.5)*7;
        ctx.fillStyle=italy?'#a13b46':'#617aa1';ctx.fillRect(x-14,y+9,28,21);
        if(random()>.91)continue;
        const head=y+9+random()*5,lean=(random()-.5)*9;
        ctx.fillStyle='#141a23';ctx.fillRect(x-13,y+32,26,10);
        ctx.fillStyle=italy&&random()<.48?'#df2c32':wardrobe[(random()*wardrobe.length)|0];
        ctx.beginPath();ctx.ellipse(x,head+14,10+random()*3,13,.03*lean,0,Math.PI*2);ctx.fill();
        if(random()<.13){
          ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=4;
          ctx.beginPath();ctx.moveTo(x-6,head+10);ctx.lineTo(x-15,y+1);
          ctx.moveTo(x+6,head+10);ctx.lineTo(x+14,y+2);ctx.stroke();
        }
        ctx.fillStyle=random()>.5?'#dbb38f':'#a27860';
        ctx.beginPath();ctx.arc(x+lean,head,6,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=random()>.74?'#dddbde':'#29272c';
        ctx.beginPath();ctx.ellipse(x+lean,head-3,7,4,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#1516204d';ctx.fillRect(x+3,head+6,7,15);
      }
    }
    ctx.fillStyle='#10162948';ctx.fillRect(0,0,w,h);
  });
  if(forest) {
    // Use the otherwise unused pit tile for local wayfinding.
    for(const [i,name] of ['Fichtenwald','Fuchstal','Steilhang','Burghöhe','Wiesenweg'].entries()){
      tile('sector'+i,1024+i*204,640,204,92,'#174279',()=>{
        ctx.lineWidth=2;ctx.strokeStyle=white;ctx.strokeRect(6,6,192,80);
        type(name,102,46,166,32,white,false);
      });
    }
    for(let i=0;i<10;i++){
      tile('km'+(i+1),1024+i*102,735,102,96,'#f1f2ef',()=>{
        type(String(i+1),51,35,i===9?59:34,41,navy,false);
        type('km',51,73,34,16,navy,false);
      });
    }
  }
  tile('glass',0,1744,2048,304,navy,(w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,desert?'#48384a':'#2b4158');
    g.addColorStop(.4,desert?'#ce896a':italy?'#b5bac5':'#7ca3ba');
    g.addColorStop(.79,desert?'#533f4b':'#334351');
    g.addColorStop(1,'#28313c');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    for(let i=0;i<14;i++) {
      ctx.fillStyle=i%2?'#b8d2ef18':'#1116241e';ctx.fillRect(i*w/14,0,w/14,h);
      ctx.fillStyle='#1d2631';ctx.fillRect(i*w/14,0,7,h);
      ctx.fillStyle='#87929e';ctx.fillRect(i*w/14-3,0,3,h);
    }
    ctx.fillStyle='#161f2b';ctx.fillRect(0,82,w,8);
  });
  return {regions, map:texture(ctx,highResolution?8:4)};
}
