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
