// Face markings for the supplied single-seater. Project in millimetres
// from the steering spindle, positive right and down from the seat.
import * as T from 'three'

const tau = Math.PI * 2
const white = '#f0f4ff', dark = '#07090d'
const green = '#1cf59e', red = '#ff3641', blue = '#2eb9ff', yellow = '#ffd339'

function canvas(width, height, scale) {
  const element = document.createElement('canvas')
  element.width = width * scale
  element.height = height * scale
  const ctx = element.getContext('2d')
  ctx.scale(scale, scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  return ctx
}

function texture(ctx) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function box(ctx, x, y, w, h, radius, color) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.fillStyle = color
  ctx.fill()
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fillStyle = color
  ctx.fill()
}

function label(ctx, value, x, y, size, color, width) {
  ctx.fillStyle = color
  ctx.font = '900 ' + size + 'px Arial, sans-serif'
  ctx.fillText(value, x, y + size * .045, width)
}

function metal(ctx, y, r) {
  const edge = ctx.createLinearGradient(0, y - r, 0, y + r)
  edge.addColorStop(0, '#afbbcb')
  edge.addColorStop(.3, '#3b4148')
  edge.addColorStop(.72, '#0a0b0e')
  edge.addColorStop(1, '#69717d')
  return edge
}

function button(ctx, relief, x, y, text, color) {
  // Recess, protective bezel, collar and rounded cap.
  disc(ctx, x, y + 1.4, 9.3, '#010206c9')
  disc(ctx, x, y, 8.9, metal(ctx, y, 9))
  disc(ctx, x, y, 8.1, dark)
  disc(ctx, x, y, 6.8, color)
  disc(ctx, x, y, 6, '#0000006e')
  disc(ctx, x, y - .8, 5.55, color)
  const glass = ctx.createRadialGradient(x - 1.5, y - 4, .2, x, y - 1, 6)
  glass.addColorStop(0, '#ffffffab')
  glass.addColorStop(.55, '#ffffff04')
  glass.addColorStop(1, '#00000060')
  disc(ctx, x, y - .8, 5.6, glass)
  label(ctx, text, x, y - .7, text.length > 1 ? 4.4 : 6.5, dark, 9.5)
  disc(relief, x, y, 9, '#888')
  disc(relief, x, y, 7, '#111')
  disc(relief, x, y, 5.8, '#bbb')
}

// Three octagonal rotaries already protrude from the source mesh. The
// scales stay on the plate, the index lines land on the actual caps.
function rotary(ctx, x, y, color, setting, title) {
  ctx.save()
  ctx.translate(x, y)
  disc(ctx, 0, 0, 14.9, '#070a0e')
  disc(ctx, 0, 0, 14.2, color)
  disc(ctx, 0, 0, 13.45, '#14171e')
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    label(ctx, i + 1, 11.7 * Math.sin(a), -11.7 * Math.cos(a), 3.1, white, 4.2)
  }
  disc(ctx, 0, 0, 9.7, dark)
  disc(ctx, 0, 0, 8.8, metal(ctx, 0, 9))
  disc(ctx, 0, 0, 7.6, '#1a2027')
  ctx.rotate((setting - 1) * tau / 12)
  box(ctx, -3.3, -8, 6.6, 16, 2, color)
  box(ctx, -1.2, -8.5, 2.4, 6, .5, white)
  ctx.restore()
  box(ctx, x - 7, y - 19.2, 14, 4.7, .8, dark)
  label(ctx, title, x, y - 16.8, 3.5, white, 13)
}

// Mirrored panels on the imported driver's gloves and suit. The UVs
// stay with the fabric as the cuffs move around the steering column.
export function fabric(sleeve) {
  const ctx = canvas(220, 200, 3)
  ctx.fillStyle = sleeve ? '#131720' : '#101117'
  ctx.fillRect(0, 0, 220, 200)
  function seam(x, y, w, h, color) {
    box(ctx, x, y, w, h, 5, color)
    ctx.setLineDash([1.6, 1])
    ctx.lineWidth = .55
    ctx.strokeStyle = '#727782'
    ctx.stroke()
  }
  if (sleeve) {
    ctx.translate(120, 28)
    ctx.rotate(-.15)
    seam(-65, -22, 130, 38, '#080a10')
    box(ctx, -65, 6, 130, 4, 0, white)
    box(ctx, -65, 12, 130, 2, 0, yellow)
    seam(-35, 21, 46, 125, '#232732')
  } else {
    ctx.translate(113, 85)
    ctx.rotate(-.57)
    seam(-17, -50, 34, 98, '#292d38')
    seam(-43, -20, 18, 61, '#20232a')
    for (const y of [-32, -27, -22]) box(ctx, -14, y, 28, 2, .9, '#090b10')
    for (const [y, color] of [[-10, white], [1, yellow]]) {
      ctx.beginPath()
      ctx.moveTo(-14, y + 6)
      ctx.lineTo(0, y)
      ctx.lineTo(14, y + 6)
      ctx.lineWidth = 5
      ctx.setLineDash([])
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }
  ctx.setTransform(3, 0, 0, 3, 0, 0)
  ctx.fillStyle = '#00000045'
  for (let i = 0; i < 200; i++) ctx.fillRect(0, i, 220, .42)
  return texture(ctx)
}

function faceplate(ctx, relief) {
  ctx.translate(150, 80)
  relief.translate(150, 80)
  box(ctx, -150, -80, 300, 160, 0, '#0c0f15')
  // Two-over-two carbon twill beneath the silk-screen printing.
  for (let j = -40; j < 40; j++) for (let i = -42; i < 42; i++) {
    const x = 4 * i + ((j + 40) % 4), y = 2 * j
    ctx.fillStyle = '#282c33'
    ctx.fillRect(x, y, 1.9, 1.85)
    ctx.fillStyle = '#191c22'
    ctx.fillRect(x + .15, y, .55, 1.85)
  }
  box(relief, -150, -80, 300, 160, 0, '#444')
  box(ctx, -58, -48, 116, 63, 4, metal(ctx, -17, 32))
  box(ctx, -57, -47, 114, 61, 3, dark)
  box(ctx, -54, -44, 108, 56, 1, '#010308')
  box(relief, -58, -48, 116, 63, 4, '#777')
  box(relief, -55, -45, 110, 58, 2, '#222')
  box(ctx, -56, -62, 112, 13, 5, '#04060a')
  for (let i = 0; i < 15; i++) {
    const x = (i - 7) * 7.1
    disc(ctx, x, -55.5, 3.35, metal(ctx, -55.5, 3))
    disc(ctx, x, -55.5, 2.85, '#161922')
    disc(ctx, x - .7, -56.5, 1, '#343b48')
  }
  for (const side of [-1, 1]) {
    const x = 67.5 * side
    button(ctx, relief, side * 89, -57, side < 0 ? 'N' : 'P', side < 0 ? green : yellow)
    button(ctx, relief, x, -55, side < 0 ? 'RAD' : 'DRS', side < 0 ? blue : green)
    button(ctx, relief, x, -34.5, side < 0 ? '−' : '+', side < 0 ? yellow : red)
    button(ctx, relief, x, -14, side < 0 ? 'BB−' : 'BB+', white)
    button(ctx, relief, x, 6.5, side < 0 ? 'ACK' : 'OT', side < 0 ? '#ef68e8' : blue)
    // Ribbed thumb roller and index.
    box(ctx, x - 6, 17, 12, 23, 2, '#040507')
    for (let i = 0; i < 8; i++) box(ctx, x - 4, 18 + i * 2.6, 8, 2.1, .4,
      i === 3 ? '#ffaf20' : metal(ctx, 19 + i * 2.6, 1.4))
    label(ctx, side < 0 ? 'DIFF' : 'MIG', x, 43, 3.5, white, 12)
    for (const y of [-56, -14, 31]) {
      const sx = side * (y === 31 ? 55 : 57)
      disc(ctx, sx, y, 2, metal(ctx, y, 2))
      disc(ctx, sx, y, 1, dark)
    }
  }
  rotary(ctx, -37.5, 34.8, blue, 11, 'STRAT')
  rotary(ctx, .4, 33.4, yellow, 1, 'MULTI')
  rotary(ctx, 38.2, 34.8, red, 3, 'ENG')
}

function controls() {
  const face = canvas(300, 160, 5), relief = canvas(300, 160, 3)
  faceplate(face, relief)
  return {map: texture(face), bumpMap: new T.CanvasTexture(relief.canvas)}
}

export function wheelFinish(material, layers) {
  Object.assign(material, layers(controls))
  material.bumpScale = .0013
  // Upload only the screen and rev strip during play. Their emission is
  // independent of sunlight, unlike the carbon, buttons and dial markings.
  const panel = canvas(120, 80, 5)
  const map = material.emissiveMap = texture(panel)
  map.repeat.set(300 / 120, 160 / 80)
  map.offset.set(-.75, -.8125)
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  material.emissive.setHex(0xffffff)
  material.roughness = .47
}

export function instruments(map, spec) {
  const ctx = map.image.getContext('2d')
  ctx.setTransform(5, 0, 0, 5, 300, 325)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  let next = 0, lastGear
  return car => {
    const now = performance.now()
    if (now < next && lastGear === car.gear) return
    next = now + 40
    lastGear = car.gear
    ctx.clearRect(-60, -65, 120, 80)
    const rpm = car.rpm / spec.redline
    for (let i = 0; i < 15; i++) {
      if (rpm < .68 + i * .021 && !car.limiterCut) break
      const x = (i - 7) * 7.1
      const color = car.limiterCut ? red : i < 5 ? green : i < 10 ? red : blue
      const bloom = ctx.createRadialGradient(x, -55.5, 2, x, -55.5, 7.5)
      bloom.addColorStop(0, color)
      bloom.addColorStop(1, '#000000')
      ctx.globalCompositeOperation = 'lighter'
      disc(ctx, x, -55.5, 7.5, bloom)
      disc(ctx, x, -55.5, 2.45, color)
      disc(ctx, x, -55.5, 1.25, white)
      ctx.globalCompositeOperation = 'source-over'
    }
    const drs = car.aeroOpen > .5
    box(ctx, -53, -43, 106, 54, 1, '#02060a')
    if (car.gear != null) {
      box(ctx, -53, -43, 37, 54, 1, '#101722')
      label(ctx, car.gear < 0 ? 'R' : car.gear, -34.5, -15.5, 55, yellow, 33)
    }
    label(ctx, Math.round(car.speed * 3.6), 14, -21, 26, white, 49)
    label(ctx, 'KM/H', 45, -16.5, 5.5, '#c0deea', 15)
    if (car.rpm) {
      box(ctx, -14, -43, 41, 9, .7, '#1b2838')
      label(ctx, Math.round(car.rpm / 10) * 10 + ' RPM', 6.5, -38.4, 6.7, white, 39)
      box(ctx, 28, -43, 25, 9, .7, drs ? green : '#202936')
      label(ctx, 'DRS', 40.5, -38.4, 7, drs ? dark : '#9ba7b8', 20)
      for (const [x, title, temp] of [[-14, 'F', car.frontTemp], [20, 'R', car.rearTemp]]) {
        const color = temp > 100 ? '#ff7035' : temp < 60 ? blue : '#80edc4'
        label(ctx, title + ' ' + Math.round(temp) + '°', x + 16, -3.5, 7.6, color, 30)
      }
      for (const [y, value, color] of [[2, car.throttle, green], [7, car.brake, red]]) {
        box(ctx, -14, y, 67, 3.6, .5, '#26303a')
        box(ctx, -14, y, 67 * value, 3.6, .5, color)
      }
    }
    map.needsUpdate = true
  }
}
