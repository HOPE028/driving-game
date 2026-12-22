import {MeshBasicMaterial,Vector2,StaticDrawUsage,CustomBlending,OneFactor} from 'three'

// The skyline and the lit shells are the first two ranges. Add to these
// walls rather than swapping complete buildings as the camera moves in.
// Each closer layer has a runway for construction before its first pixel
// and a second buffer on departure, so a short reversal needs no rebuild.
export function buildingRanges(max,open=0){
  const shell=max?945:685
  const horizon=shell+(max?160+open*1620:212+open*235)
  const layer=(size,outer,inner,lead)=>({size,outer,inner,load:outer+lead,drop:outer+lead+52})
  const form=max?layer(120,460,345,86):layer(120,310,231,65)
  const street=max?layer(80,275,203,67):layer(80,188,131,55)
  const fine=max?layer(40,168,101,53):layer(60,107,66,45)
  return {horizon,shell,form,street,fine}
}

// A group owns just one additive layer. Measure the distance to its
// actual walls, including rotated corners and projecting entrances.
export function buildingGroups(tile,ranges,features,innerBlocks=false){
  const groups=[]
  for(const layer of [ranges.form,ranges.street,ranges.fine]){
    const cells=new Map()
    function add(lot,key){
      const {x,z,width,depth,rx,rz}=lot
      const i=Math.floor(x/layer.size),j=Math.floor(z/layer.size)
      const k=i+65536*j
      let row=cells.get(k)
      // A single Plus apartment can contribute tens of thousands of
      // small faces. Keep even a packed shop row to two builds at a
      // time. Its neighbours still fade at the same distance.
      if(!row||innerBlocks&&layer===ranges.fine&&key==='lots'&&row.lots.length>=2){
        row={layer,lots:[],sites:[],courts:[],meshes:[],ready:false,
          left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
        cells.set(k,row)
        groups.push(row)
      }
      const pad=key==='sites'&&!lot.busStop?lot.approach+14:6
      // Bays, medians and flower beds can reach the clipped edge beyond the
      // inscribed rectangle. Include the whole outline in streaming.
      if(key==='courts'&&lot.outline)for(const [u,v] of lot.outline){
        row.left=Math.min(row.left,x+u-pad)
        row.right=Math.max(row.right,x+u+pad)
        row.top=Math.min(row.top,z+v-pad)
        row.bottom=Math.max(row.bottom,z+v+pad)
      }
      const dx=(Math.abs(rx)*width+Math.abs(rz)*depth)*.5+pad
      const dz=(Math.abs(rz)*width+Math.abs(rx)*depth)*.5+pad
      row.left=Math.min(row.left,x-dx)
      row.right=Math.max(row.right,x+dx)
      row.top=Math.min(row.top,z-dz)
      row.bottom=Math.max(row.bottom,z+dz)
      if(key==='terminal')row.terminal??=[]
      row[key].push(lot)
    }
    // Courtyard walls share the existing second and third groups only
    // on the top preset. They have no pavements or shopfronts.
    for(const lot of tile.lots)if(!lot.inner||innerBlocks&&layer!==ranges.form)add(lot,'lots')
    if(layer===ranges.form)for(const site of features??[])if(site.kind||site.busStop)add(site,'sites')
    // Keep the rail sleepers, locks and crane ladders in independently
    // fading groups. Their contacts live on the permanent shells.
    if(layer===ranges.fine&&tile.terminal)for(const p of tile.terminal){
      const width=p.w??(p.type==='stacks'?76:p.type==='gate'?26:p.type==='wagon'?12:75)
      const depth=p.d??(p.type==='stacks'?12:p.type==='gate'?27:p.type==='wagon'?4:60)
      add({...p,rx:1,rz:0,width,depth},'terminal')
    }
    for(const court of tile.courts){
      if(layer===ranges.fine||layer===ranges.form&&court.fleet?.length)add(court,'courts')
    }
  }
  return groups
}

export function groupDistance(row,x,z){
  return Math.hypot(Math.max(0,row.left-x,x-row.right),Math.max(0,row.top-z,z-row.bottom))
}

// Fixed screen coverage for opaque detail preserves the normal depth
// test. Glass and contact shadows already blend, so fade their alpha.
// Use the true camera distance per vertex, independently of the group
// used to schedule work. No frame counter noise on signs or thin rails.
export function fadeBuilding(material,layer,streamed=false,trim=false){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey()
  // An unusually slow download can finish after the car has arrived.
  // Give that exterior a short dissolve over its permanent foundation.
  const arrival={value:1}
  if(streamed){
    const born=performance.now()
    material.onBeforeRender=()=>{arrival.value=Math.min(1,(performance.now()-born)/420)}
  }
  material.userData.buildingBand=layer
  const uniform={value:new Vector2(layer.inner,layer.outer)}
  material.customProgramCacheKey=()=>key+'-county-layer-'+(trim?'trim':material.transparent)
  material.onBeforeCompile=(shader,renderer)=>{
    before.call(material,shader,renderer)
    shader.uniforms.buildingBand=uniform
    shader.uniforms.streetArrival=arrival
    const varying='varying float streetCoverage;\n'
    shader.vertexShader=varying+'uniform vec2 buildingBand;uniform float streetArrival;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        float metres=distance(cameraPosition.xz,(instanceMatrix*vec4(position,1.)).xz);
      #else
        float metres=distance(cameraPosition.xz,${trim?'(modelMatrix*vec4(position,1.)).xz':'position.xz'});
      #endif
      streetCoverage=streetArrival*(1.-smoothstep(buildingBand.x,buildingBand.y,metres));
    `)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>',`
      ${trim?'if(streetCoverage<=.003)discard;':
        material.transparent?'diffuseColor.a*=streetCoverage;':`
        if(streetCoverage<1.){
          float threshold=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(streetCoverage<=threshold)discard;
        }`}
      #include <opaque_fragment>
      ${trim?'gl_FragColor.a*=streetCoverage;':''}
    `)
  }
}

// Only static streamed geometry takes this path.
// By now the CPU has computed all clip boxes. Different cameras share
// the same WebGL buffers and context recovery reloads the whole scene.
// Keep count and type for indexed draws, release the large CPU copy.
const empty=new Map()
function uploaded(){
  const Type=this.array.constructor
  if(!empty.has(Type))empty.set(Type,new Type(0))
  this.array=empty.get(Type)
}
export function keepOnGPU(geometry){
  if(!geometry.boundingBox||!geometry.boundingSphere)return
  for(const a of [geometry.index,...Object.values(geometry.attributes)]){
    if(a?.usage===StaticDrawUsage&&a.array?.byteLength>=1024&&!Object.hasOwn(a,'onUploadCallback'))a.onUpload(uploaded)
  }
}

// Only the county's own immutable canvases and pixel buffers go through
// this path. Mirrors, building materials and weather share one GL
// context. Its loss reloads the page, just as for the geometry above.
// Keep dimensions for inspection and leave the GPU texture/version alone.
function uploadedSheet(texture){
  const {width,height}=texture.image
  if(texture.isCanvasTexture){
    // Reset the backing store now, even when the paint closure survives.
    texture.image.width=1
    texture.image.height=1
  }
  texture.image={width,height}
  texture.onUpdate=null
}

export function staticSheet(texture){
  if(!texture||texture.onUpdate||texture.isRenderTargetTexture)return
  if(texture.isCanvasTexture||texture.isDataTexture)texture.onUpdate=uploadedSheet
}

// A material per finish and range, never per building or tile. Reuse
// the light map, clock, paint probe and weather bindings of the original.
export function buildingFinishes(joinery){
  const variants=new Map()
  function apply(mesh,layer){
    const source=mesh.material
    if(!source.isMeshBasicMaterial)return
    let mats=variants.get(layer)
    if(!mats)variants.set(layer,mats=new Map())
    let mat=mats.get(source)
    if(!mat){
      // The live reflection cube in userData must not be JSON-cloned.
      mat=new MeshBasicMaterial().copy(Object.create(source,{userData:{value:{}}}))
      mat.defines=source.defines
      mat.defaultAttributeValues=source.defaultAttributeValues
      const key=source.customProgramCacheKey()
      mat.customProgramCacheKey=()=>key
      mat.onBeforeCompile=(shader,renderer)=>source.onBeforeCompile(shader,renderer)
      // A stipple turns slender railings and mullions into sparkling
      // dots. Blend their finish over the permanent masonry. Keep the
      // solid depth pass and section culling. A closed surface still
      // needs to mask the glass and rain that follow it.
      if(source===joinery){
        mat.blending=CustomBlending
        mat.blendSrcAlpha=OneFactor
      }
      fadeBuilding(mat,layer,false,source===joinery)
      mats.set(source,mat)
    }
    if(source===joinery)mesh.renderOrder=1
    mesh.material=mat
  }
  return {apply,dispose(){
    for(const mats of variants.values())for(const mat of mats.values())mat.dispose()
    variants.clear()
  }}
}
