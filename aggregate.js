// Red Mesa gravel. RGB is prelit for the static stage material. Alpha spans
// ten centimetres, with the undisturbed surface halfway through that range.
const tau = 2 * Math.PI

// Tile in both axes, using longer cells in the direction of travel for
// loose material dragged out by the tyres.
function noise(field, n, across, along, gain, random) {
  const grid = new Float32Array(across*along)
  for (let i=0; i<grid.length; i++) grid[i] = (random()-.5)*gain
  const row = new Float32Array(across+1)
  const cell = new Uint16Array(n), blend = new Float32Array(n)
  for (let x=0; x<n; x++) {
    const t = x*across/n
    cell[x] = Math.floor(t)
    const f = t-cell[x]
    blend[x] = f*f*(3-2*f)
  }
  const rows = field.length/n
  for (let y=0; y<rows; y++) {
    const t = y*along/rows, j = Math.floor(t), f = t-j
    const a = j*across, b = ((j+1)%along)*across
    for (let k=0; k<across; k++) row[k] = grid[a+k]+(grid[b+k]-grid[a+k])*f*f*(3-2*f)
    row[across] = row[0]
    for (let x=0; x<n; x++) {
      const i = cell[x]
      field[y*n+x] += row[i]+(row[i+1]-row[i])*blend[x]
    }
  }
}

export {noise as layerNoise}

// A translucent print over the actual road grain. Leave the crest in
// broken clumps and let the tread fade in and out as the surface packs down.
// A repeat spans about two metres. Both axles can cross the same grains.
export function tirePrintPixels(random, surface='dirt') {
  const snow=surface==='snow'
  const shadow=snow?[63,100,148]:surface==='gravel'?[68,50,32]:[68,33,19]
  const crest=snow?[238,249,255]:surface==='gravel'?[246,204,140]:[246,187,127]
  const width=128, height=512, n=width*height
  const rgba=new Uint8ClampedArray(n*4)
  const coarse=new Float32Array(n), grit=new Float32Array(n)
  noise(coarse,width,5,11,1,random)
  noise(coarse,width,14,39,.68,random)
  noise(grit,width,32,122,1,random)
  noise(grit,width,91,357,.83,random)
  for(let y=0; y<height; y++) {
    const v=y/height, phase=tau*v
    for(let x=0; x<width; x++) {
      const i=y*width+x, grain=grit[i]+(random()-.5)*.92
      const clump=coarse[i]+.46*grain
      const d=Math.abs((x+.5)/width-.5)
      const edge=d-.282+.077*clump+.012*Math.sin(phase*7)
      const bed=Math.max(0,Math.min(1,-edge*12))
      // Broken, offset blocks rather than a continuous chevron stamp.
      const phaseShift=x<width/2?.7:-.7
      const tread=Math.max(0,Math.sin(phase*16+d*15+phaseShift+1.6*coarse[i]+grain)-.2)
      const shoulder=Math.max(0,1-Math.abs(edge+.065)*18)
      const lip=Math.max(0,1-Math.abs(edge-.039)*11)
      // Powder gathers in a brighter rim around the blue compressed tread.
      const lit=lip*Math.max(0,(snow?.55:.3)+clump*1.6)
      const shade=bed*(.145+.08*grain+.09*coarse[i]+tread*.21)+.12*shoulder
        +lip*Math.max(0,.045-clump*.18)
      const bright=lit>shade, rgb=bright?crest:shadow
      rgba[4*i]   = rgb[0]+grain*36
      rgba[4*i+1] = rgb[1]+grain*29
      rgba[4*i+2] = rgb[2]+grain*20
      rgba[4*i+3] = 255*Math.min(.34,bright?.3*lit:shade)
    }
  }
  return {pixels:new Uint8Array(rgba.buffer),width,height}
}

// A smooth hollow, a narrow groove, and a pair of small outward berms.
// There are several overlapping paths through the loose, wind-blown sand.
function rut(x, width) {
  const t = Math.abs(x)/width
  if (t>1.4) return 0
  const hollow = Math.max(0,1-t*t)
  return .7*hollow*hollow+.3*Math.max(0,1-3*t)-.3*Math.max(0,1-3*Math.abs(t-1.04))
}

function sand(rgb, height, n, road, random) {
  const detail = new Float32Array(n*n)
  const untracked = road ? 0 : 1
  noise(height,n,7,9,.027,random)
  noise(height,n,21,24,.016,random)
  noise(height,n,61,74,.007,random)
  noise(detail,n,101,road?21:118,1,random)
  noise(detail,n,282,road?44:271,.83,random)
  noise(detail,n,510,490,.79,random)
  // Cache one period of the sand ripples. Warping their phase by the
  // underlying relief breaks up the crests at different wavelengths.
  const ripples = new Float32Array(1024)
  for (let i=0; i<1024; i++) {
    const phase = i*tau/1024
    ripples[i] = Math.sin(phase)+.26*Math.sin(phase*2)
  }
  const rx = 1024*(road?12:16)/n, ry = 1024*(road?53:22)/n
  for (let y=0; y<n; y++) {
    const phase = tau*y/n
    const drift = .11*Math.sin(phase)+.057*Math.cos(3*phase)
    const drift2 = .13*Math.cos(2*phase)+.08*Math.sin(3*phase)
    const depth = .82+.14*Math.cos(phase)+.1*Math.sin(4*phase)
    for (let x=0; x<n; x++) {
      const i = y*n+x, base = height[i], cut = detail[i]
      const d = Math.abs(12*(x/n-.5))
      let track = 0
      if (road && d<5) {
        const u = 12*(x/n-.5)+drift+.027*cut
        track = depth*rut(Math.abs(u)-.86,.53)
          + .52*rut(Math.abs(u+drift2)-1.23,.29)
          + .47*rut(Math.abs(u-drift2)-2.62,.47)
          + .26*rut(Math.abs(u+drift2)-4.24,.42)
      }
      const exposure = Math.min(1,Math.max(.08,.56+.34*untracked-.47*track+base*23+.18*cut))
      const rib = ripples[(x*rx+y*ry+base*(480*1024/tau))&1023]
      const grain = random()-.5
      height[i] = base*.81-.015*track+.0058*rib*exposure+.0021*cut+.003*grain
      const tone = base*760+cut*14+rib*exposure*4.4+grain*42-22*track
      rgb[i*4]   = 184+untracked*32+tone
      rgb[i*4+1] = 117+untracked*41+tone
      rgb[i*4+2] =  73+untracked*29+tone*.87
      // Temporary density map. Compacted lanes shed their larger stones.
      rgb[i*4+3] = exposure*255
    }
  }
}

// Scatter clusters of split shale and river gravel. Intersect oblique
// planes to chip the outline of each stone, then bevel its exposed face.
// A dark contact ring beds it into the sand even at low mip levels.
function gravel(rgb, height, n, road, random) {
  const count = road ? 29000 : 18000
  for (let k=0; k<count; k++) {
    const cx = random()*n, cy = random()*n
    const coverage = rgb[4*(Math.floor(cy)*n+Math.floor(cx))+3]/255
    if (random()>coverage) continue
    const cluster = 1+Math.floor(random()**2*8)
    for (let m=0; m<cluster; m++) {
      const x = m ? cx+(random()-.5)*41 : cx
      const y = m ? cy+(random()-.5)*54 : cy
      const f = random()
      const r = .8+f*f*f*(m?2.7:5.7)*(.43+.72*coverage)
      const h = r*(.0026+.0035*random()), tilt = random()-.5
      const angle = random()*tau, c = Math.cos(angle)/r, s = Math.sin(angle)/r
      const aspect = 1.03+random()*.77
      const tint = random(), light = random()*56-28
      const red = (tint<.39?145:tint<.78?196:222)+light
      const green = red-(tint<.39?46:tint<.78?70:34)
      const blue = green-(tint<.39?26:tint<.78?41:39)
      const size = Math.ceil(1.25*r), col = Math.floor(x)+n, line = Math.floor(y)+n
      for (let dy=-size; dy<=size; dy++) {
        const row = ((line+dy)%n)*n
        for (let dx=-size; dx<=size; dx++) {
          const u = c*dx+s*dy, v = (c*dy-s*dx)*aspect
          const dist = Math.max(Math.abs(v),Math.abs(.88*u+.49*v),Math.abs(.91*u-.4*v+tilt*.26))
          if (dist>1.23) continue
          const i = row+(col+dx)%n
          const blend = Math.max(0,Math.min(1,(1-dist)*r+.17))
          const facet = Math.min(.9+tilt*v,(1.11-dist)*1.72)
          const shadow = Math.max(0,1-3*Math.abs(.96-dist))*31
          height[i] += h*blend*facet
          const p = i*4
          rgb[p]   += (red-rgb[p])*blend-shadow
          rgb[p+1] += (green-rgb[p+1])*blend-shadow
          rgb[p+2] += (blue-rgb[p+2])*blend-shadow*.72
        }
      }
    }
  }
}

export function aggregatePixels(road, random) {
  const size = road ? 1536 : 1024
  const height = new Float32Array(size*size), rgb = new Uint8ClampedArray(size*size*4)
  sand(rgb,height,size,road,random)
  gravel(rgb,height,size,road,random)
  // At the grid the sun lies to the left and ahead of the driver.
  const across = .75*size/(2*(road?12:9)), along = -.55*size/(2*(road?16:9))
  for (let y=0; y<size; y++) {
    const prev = ((y+size-1)%size)*size, next = ((y+1)%size)*size
    for (let x=0; x<size; x++) {
      const i = y*size+x
      const dx = height[x===size-1?i+1-size:i+1]-height[x?i-1:i+size-1]
      const dy = height[next+x]-height[prev+x]
      const sun = Math.min(72,Math.max(-79,95*(across*dx+along*dy)))
      rgb[i*4] += sun
      rgb[i*4+1] += sun*.94
      rgb[i*4+2] += sun*.76
      rgb[i*4+3] = 128+height[i]*2550
    }
  }
  return {pixels:new Uint8Array(rgb.buffer),size}
}
