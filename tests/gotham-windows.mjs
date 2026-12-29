import assert from 'node:assert/strict'

// Look at one actual wall texture head-on. Avoid traffic, street lamps and
// exposure so a repeated eight-storey pattern cannot hide in scene motion.
export async function windowTest(page){
  const stats=await page.evaluate(async()=>{
    const T=await import('three')
    const {nightAtlas,panel}=await import('./gotham-art.js')
    const {windowGlass}=await import('./gotham-skyline.js')
    const {skylineReach}=await import('./gotham-haze.js')
    const {renderer,camera:driver}=window.blurGame.world
    if(driver.far<skylineReach)throw Error('Camera clips the skyline before it can fade')
    const walls=nightAtlas(false)
    windowGlass(walls.mat)
    const scene=new T.Scene()
    const camera=new T.OrthographicCamera(-48,48,48,-48,.1,700)
    camera.position.z=500
    walls.quad([-48,-48,0],[48,-48,0],[48,48,0],[-48,48,0],0xffffff,panel(5,4,4))
    const mesh=walls.finish(scene)
    const last=renderer.getRenderTarget()
    function floors(pitch){
      const n=32*pitch
      const target=new T.WebGLRenderTarget(n,n,{colorSpace:T.SRGBColorSpace})
      const pixels=new Uint8Array(n*n*4)
      try{
        renderer.setRenderTarget(target)
        renderer.render(scene,camera)
        renderer.readRenderTargetPixels(target,0,0,n,n,pixels)
      }finally{
        renderer.setRenderTarget(last)
        target.dispose()
      }
      const rooms=new Float64Array(32*32)
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const i=4*(y*n+x)
        rooms[32*Math.floor(y/pitch)+Math.floor(x/pitch)]+=
          (pixels[i]+2*pixels[i+1]+pixels[i+2])/(4*pitch*pitch)
      }
      return rooms
    }
    function correlation(a,b){
      const average=v=>v.reduce((n,x)=>n+x,0)/v.length
      const x=average(a),y=average(b)
      let xy=0,xx=0,yy=0
      for(let i=0;i<a.length;i++){
        const u=a[i]-x,v=b[i]-y
        xy+=u*v
        xx+=u*u
        yy+=v*v
      }
      return xy/Math.sqrt(xx*yy)
    }
    try{
      const near=floors(10),far=floors(4)
      return {repeat:correlation(near.slice(256),near.slice(0,-256)),match:correlation(near,far)}
    }finally{
      mesh.geometry.dispose()
      walls.mat.map.dispose()
      walls.mat.dispose()
    }
  })
  assert.ok(Math.abs(stats.repeat)<.45,'Different tenants eight floors apart')
  assert.ok(stats.match>.78,'Keep the same windows lit as the driver gets closer')
}

// Use the live Plus material, including the uploaded facade and room
// sheets. Keep fog and the projected window size fixed while the camera
// moves through the distance at which the furnished rooms fade in.
export async function officeTest(page){
  const stats=await page.evaluate(async()=>{
    const T=await import('three')
    const {wallMap}=await import('./gotham-facades.js')
    const {scene,renderer}=window.blurGame.world
    let material
    scene.traverse(node=>{
      if(node.material?.defines?.COUNTY_SUITES)material=node.material
    })
    if(!material)throw Error('Missing furnished Gotham walls')
    const wall=new T.PlaneGeometry(51.2,51.2)
    const [u,v,U,V]=wallMap(3,16,16,913342)
    wall.attributes.uv.array.set([u,V,U,V,u,v,U,v])
    wall.setAttribute('color',new T.BufferAttribute(new Float32Array(12).fill(.8),3))
    const mesh=new T.Mesh(wall,material)
    mesh.position.y=60
    const test=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.1,700)
    test.add(mesh)
    const last=renderer.getRenderTarget()
    const target=new T.WebGLRenderTarget(384,384,{colorSpace:T.SRGBColorSpace})
    function mean(distance,shift=0){
      const n=target.width
      camera.position.set(shift*51.2/n,60,distance)
      camera.fov=Math.atan(25.6/distance)*360/Math.PI
      camera.updateProjectionMatrix()
      renderer.setRenderTarget(target)
      renderer.render(test,camera)
      const w=n*14/16,pixels=new Uint8Array(w*w*4)
      renderer.readRenderTargetPixels(target,n/16,n/16,w,w,pixels)
      let light=0
      for(let i=0;i<pixels.length;i+=4)light+=pixels[i]+2*pixels[i+1]+pixels[i+2]
      return light/(4*w*w)
    }
    try{
      const near=mean(80),far=mean(310)
      renderer.setRenderTarget(last)
      target.setSize(64,64)
      const pan=Array.from({length:9},(_,i)=>mean(310,i/9))
      return {near,far,pan}
    }finally{
      renderer.setRenderTarget(last)
      target.dispose()
      wall.dispose()
    }
  })
  const {near,far,pan}=stats
  assert.ok(far>15,'Office wall is visible')
  assert.ok(Math.abs(near-far)<.12*far,'Furnished rooms retain their distant exposure')
  assert.ok(Math.max(...pan)-Math.min(...pan)<.04*pan[0],'Small windows hold their brightness during a pan')
}
