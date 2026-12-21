import {hash} from './gotham-design.js'

// Only old street fixtures between junctions. A tile returning to the
// camera gets exactly the same bulb and phase as it had on the way out.
export function agingLamp(road,s,p){
  if(road.level||road.kind!=='street'||p.y>.18)return 0
  const seed=hash(Math.round(p.x),Math.round(p.z))
  if(seed%100>=(road.service?26:15))return 0
  if(road.cuts?.some(c=>Math.abs(c.s-s)<30))return 0
  return seed
}

export function lampDip(seed,time){
  const cycle=12+seed%11
  const t=(time+(seed>>>8)%2300*.01)%cycle
  if(t>=2.75)return 0
  const f=Math.min(1,t/.68,(2.75-t)/1.39)
  return f*f*(3-2*f)*(.7+.18*((seed>>>16)%11)/10)
}

// Keep a slot until its cycle ends. Selecting new lamps by distance
// every frame would make two bulbs swap states as the driver passes.
export function lamplight(preference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')){
  const slots=[null,null],value=new Float32Array(8)
  let last=0
  return {value,update(x,z,tiles,time){
    const step=Math.min(.13,Math.max(0,time-last))*1.7
    last=time
    if(preference?.matches){
      value.fill(0)
      slots.fill(null)
      return
    }
    for(let i=0;i<2;i++){
      const lamp=slots[i],k=4*i
      if(lamp){
        const d=(lamp.x-x)**2+(lamp.z-z)**2
        const dim=lampDip(lamp.seed,time)*Math.min(1,Math.max(0,(30000-d)/18000))
        value[k+2]=Math.min(dim,value[k+2]+step)
        if(dim>0)continue
        slots[i]=null
      }
      let best=30000
      for(const tile of tiles.values()){
        if(!tile.aging||tile.distance>360)continue
        for(const p of tile.aging){
          if(slots[1-i]?.seed===p.seed)continue
          const d=(p.x-x)**2+(p.z-z)**2
          if(d<best&&lampDip(p.seed,time)>0){slots[i]=p;best=d}
        }
      }
      const p=slots[i]
      if(p){
        value[k]=p.x;value[k+1]=p.z;value[k+3]=1/(p.r*p.r)
      }
    }
  }}
}

// The small local correction shares two uniforms across the lens,
// bloom and pavement. Keep the 1K static lighting atlas on the GPU.
export function lampShader(shader,control){
  if(!control)return ''
  shader.uniforms.fault=control
  return `
    uniform vec4 fault[2];
    float voltage(vec2 pos,bool lens){
      float level=1.;
      for(int i=0;i<2;i++){
        vec4 f=fault[i];
        if(f.z>0.){
          vec2 d=pos-f.xy;
          float d2=dot(d,d);
          float a=max(0.,1.-d2*f.w);
          level-=f.z*(lens?1.-step(1.,d2):a*a*a);
        }
      }
      return max(.08,level);
    }
  `
}
