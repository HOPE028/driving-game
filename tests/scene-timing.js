// Count the scenes actually submitted to Three. The canvas stays fixed in
// automatic mode, and a boost can change the size without changing level.
// Read the renderer's own target pointer, never wait for GPU completion.
export function sceneTiming({renderer,scene,track,rear},canvas){
  const render=renderer.render
  const passes=['none','rear','road','rear+road','cube','rear+cube','road+cube','rear+road+cube']
  let mask=0,current,previous,bucket,changes=0,drawn=false
  let sizes=[],reflections={}
  function observe(object,camera){
    const target=renderer.getRenderTarget()
    if(target===rear.target)mask|=1
    else if(object===track.reflected)mask|=2
    else if(target?.isWebGLCubeRenderTarget)mask|=4
    else if(object===scene&&(!target||target.isCityView)){
      const q=scene.userData.quality
      const {width,height}=target??canvas
      if(width!==(q?.width??canvas.width)||height!==(q?.height??canvas.height))
        throw Error('Rendered scene size disagrees with selected quality')
      // samples counts the requested offscreen samples. A browser can
      // provide more, and the default framebuffer has no such setting.
      const level=q?.level??null,samples=target?.samples??null
      if(!current||current.width!==width||current.height!==height||
          current.level!==level||current.samples!==samples)
        current={width,height,level,samples}
      drawn=true
    }
    return render.call(this,object,camera)
  }
  renderer.render=observe
  return {
    // A timer query can resolve several frames later, even after a size
    // change. Tag it when the corresponding WebGL commands are submitted.
    gpuLabel(){
      const {width,height,level}=current
      return width+'x'+height+'/'+(level??'fixed')+'/'+passes[mask]
    },
    // Charge each interval to the scene that began it. By now the game
    // may already have resized the next frame or changed its level.
    interval(ms){
      if(!drawn)throw Error('Missing scene draw')
      if(previous&&previous!==current)changes++
      if(!bucket||previous!==current){
        const {width,height,level,samples}=current
        bucket=sizes.find(s=>s.width===width&&s.height===height&&s.level===level&&s.samples===samples)
        if(!bucket)sizes.push(bucket={...current,frames:0})
      }
      previous=current
      bucket.frames++
      const counts=reflections[passes[mask]]??={frames:0,stalls:0}
      counts.frames++
      if(ms>30)counts.stalls++
      mask=0
      drawn=false
    },
    sample(last){
      const result={sizes,reflections,changes,internal:previous}
      sizes=[]
      bucket=null
      reflections={}
      changes=0
      if(last)renderer.render=render
      return result
    }
  }
}

// A bridge and an avenue can differ by thousands of resident surfaces.
// Three registers a disposal listener at the first GPU upload. Watch
// this during a county benchmark only, without keeping the blocks alive.
export function countyInventory(Geometry){
  const prototype=Geometry.prototype
  const add=prototype.addEventListener,own=Object.hasOwn(prototype,'addEventListener')
  const uploaded=new WeakSet()
  function retired(){
    uploaded.delete(this)
    this.removeEventListener('dispose',retired)
  }
  prototype.addEventListener=function(type,listener){
    if(type==='dispose'&&!uploaded.has(this)){
      uploaded.add(this)
      add.call(this,type,retired)
    }
    return add.call(this,type,listener)
  }
  return (scene,last)=>{
    const blocks=new Set()
    scene.traverse(({userData,geometry})=>{
      if(userData.countyBlock&&uploaded.has(geometry))blocks.add(geometry)
    })
    if(last){
      if(own)prototype.addEventListener=add
      else delete prototype.addEventListener
    }
    return blocks.size
  }
}

export function gpuSamples(){
  const durations=[]
  let groups={}
  return {
    record(label,ms){
      durations.push(ms)
      const group=groups[label]??={samples:0,totalMs:0}
      group.samples++
      group.totalMs+=ms
    },
    sample(){
      durations.sort((a,b)=>a-b)
      const samples=durations.length
      const result={samples,medianMs:durations[samples>>1],p95Ms:durations[Math.ceil(samples*.95)-1],groups}
      durations.length=0
      groups={}
      return result
    }
  }
}
