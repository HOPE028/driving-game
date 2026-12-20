import * as T from 'three'

// An HDR light tent, including two rows of overhead strips, horizon fill
// and broad bounce cards. PMREM prefilters it once per lighting change.
// The game and the phone's menu share it.
export function environment(renderer,studio) {
  const w=768,h=384, pixels=new Uint16Array(w*h*4),half=T.DataUtils.toHalfFloat
  for(let j=0;j<h;j++) {
    const lat=((j+.5)/h-.5)*Math.PI,y=Math.sin(lat),c=Math.cos(lat)
    for(let i=0;i<w;i++) {
      const angle=(i/w-.5)*Math.PI*2,x=Math.cos(angle)*c,z=Math.sin(angle)*c
      const k=(j*w+i)*4
      let r,g,b
      if(studio){
        const a=x/y, d=z/y
        let l=y>0?.23+.08*Math.cos(angle*5):.13+y*.08
        if(y>0 && Math.abs(d)<2.05) {
          if(Math.abs(a+.67)<.17 || Math.abs(a-1.23)<.16) l=6
          if(Math.abs(a+.67)<.1 || Math.abs(a-1.23)<.105) l=12
          if(Math.abs(d-1.45)<.25 && Math.abs(a)<1.18) l=5
        }
        if(y>.09 && y<.27 && Math.abs(Math.cos(angle*3.5+.35))>.28) l=2.6
        if(y>.08 && y<.107) l=6.1
        if(y>.21 && y<.72 && Math.abs(angle+.8)<.23) l=9.8
        if(y>-.46 && y<-.28 && Math.cos(angle*4)>.38) l=.48
        r=l*.83;g=l*.93;b=l*1.12
      }else{
        const sky=y>0, trees=y<.045+.06*Math.sin(angle*8)+.02*Math.cos(angle*25)
        // The directional light supplies the circuit's sun glint. Keep the
        // shared reflection map for the sky, tree line and diffuse fill.
        r=sky?1.42-y:.26;g=sky?1.54-y*.86:.26;b=sky?1.7-y*.60:.25
        if(sky&&trees){r=.13;g=.17;b=.16}
        if(sky&&y<.17&&Math.abs(Math.sin(angle*3))>.78){r=.65;g=.68;b=.76}
      }
      pixels[k]=half(r);pixels[k+1]=half(g);pixels[k+2]=half(b);pixels[k+3]=half(1)
    }
  }
  const panorama=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType)
  panorama.mapping=T.EquirectangularReflectionMapping
  panorama.needsUpdate=true
  const pm=new T.PMREMGenerator(renderer)
  const result=pm.fromEquirectangular(panorama)
  pm.dispose();panorama.dispose()
  return result.texture
}

// Share the studio rig so the same paint and trim catch the same highlights
// when the driver rotates the car on either screen.
export const studioExposure = .83
export function lightShowroom(scene, renderer) {
  scene.environment = environment(renderer, true)
  scene.environmentIntensity = .72
  scene.add(new T.HemisphereLight(0xf3f8ff, 0xa3b5d3, .44))
  for (const [x, y, z, color, strength] of [[-4, 6, 3, 0xf6f8ff, 1.8], [2, 3, -2, 0xd6eaff, 1.8], [5, 2, 4, 0xfcfaff, .65]]) {
    const light = new T.DirectionalLight(color, strength)
    light.position.set(x, y, z)
    scene.add(light)
  }
}
