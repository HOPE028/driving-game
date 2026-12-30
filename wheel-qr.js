// Local fallback for cameras without BarcodeDetector. The pairing card uses
// one byte segment at level M. Versions 2–6 share one alignment target,
// equal-length interleaved blocks, and an eight-bit length (up to 106 bytes).
// [side in modules, block count, bytes per block, data bytes per block]
const sizes = [[25, 1, 44, 28], [29, 1, 70, 44], [33, 2, 50, 32], [37, 2, 67, 43], [41, 4, 43, 27]]

// Otsu's threshold separates the dark and light pixels in each frame.
function threshold({ width, height, data }) {
  const pixels = new Uint8Array(width * height), bins = new Uint32Array(256)
  let sum = 0
  for (let i = 0, j = 0; i < pixels.length; i++, j += 4) {
    const luma = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2
    pixels[i] = luma
    bins[luma]++
    sum += luma
  }
  let count = 0, part = 0, best = 0, cut = 0
  for (let i = 0; i < 255; i++) {
    if (!bins[i]) continue
    count += bins[i]
    part += i * bins[i]
    const rest = pixels.length - count
    if (!rest) break
    const score = count * rest * (part / count - (sum - part) / rest) ** 2
    if (score > best) { best = score; cut = i }
  }
  if (!best) return null
  for (let i = 0; i < pixels.length; i++) pixels[i] = +(pixels[i] > cut)
  return pixels
}

// Find the white rings around isolated dark squares. Measuring by area
// keeps the same proportions as the phone rotates. A finder has 16 white
// and 9 dark modules, the small alignment target has 8 white and 1 dark.
function targets(pixels, width) {
  const finders = [], alignment = []
  const labels = new Int32Array(pixels.length), queue = new Int32Array(pixels.length)
  const rings = new Map()
  // Flood-fill in reading order. When a center is reached its enclosing
  // white ring has already been labeled, just above its topmost pixel.
  for (let start = 0; start < pixels.length; start++) {
    if (labels[start]) continue
    const white = pixels[start]
    labels[start] = start + 1
    queue[0] = start
    let area = 1, sx = 0, sy = 0
    const visit = next => {
      if (pixels[next] !== white || labels[next]) return
      labels[next] = start + 1
      queue[area++] = next
    }
    for (let j = 0; j < area; j++) {
      const i = queue[j], x = i % width
      sx += x
      sy += i - x
      visit(i - width)
      visit(i + width)
      if (x) visit(i - 1)
      if (x + 1 < width) visit(i + 1)
    }
    if (area < 4) continue
    const x = sx / area, y = sy / width / area
    if (white) {
      if (area >= 32) rings.set(start + 1, { x, y, area })
      continue
    }
    const ring = rings.get(labels[start - width])
    if (!ring || Math.hypot(ring.x - x, ring.y - y) > Math.sqrt(ring.area) * .14) continue
    const ratio = ring.area / area
    const point = { x, y, size: Math.sqrt(area + ring.area) }
    if (ratio > .85 && ratio < 3.5) finders.push(point)
    if (ratio > 3.5 && ratio < 20) alignment.push(point)
  }
  return { finders, alignment }
}

// Project finder centers (0,0), (1,0), (0,1) and the fourth, inset target
// (t,t) onto the camera image. With no fourth target try a straight-on view.
function sampleGrid(pixels, width, size, a, b, c, alignment) {
  const span = size - 7, t = (span - 3) / span
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y
  const det = bx * cy - by * cx
  let p = 1, q = 1, best = .3
  for (const d of alignment) {
    const dx = d.x - a.x, dy = d.y - a.y
    const u = (dx * cy - dy * cx) / det, v = (dy * bx - dx * by) / det
    const distance = Math.hypot(u - t, v - t)
    if (distance >= best) continue
    const scale = (1 / t - 2) / (1 - u - v)
    p = u * scale
    q = v * scale
    best = distance
  }
  return (x, y) => {
    const u = x - 3, v = y - 3, z = span + (p - 1) * u + (q - 1) * v
    const col = Math.round(a.x + (bx * p * u + cx * q * v) / z)
    const row = Math.round(a.y + (by * p * u + cy * q * v) / z)
    return pixels[row * width + col] === 0
  }
}

// The eight level-M format words and their corresponding mask functions.
const formats = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0]
const masks = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2,
  (x, y) => x * y % 2 + x * y % 3,
  (x, y) => (x * y % 2 + x * y % 3) % 2,
  (x, y) => (x * y % 3 + (x + y) % 2) % 2,
]

// Check the QR Reed–Solomon parity in GF(256). Correct one wrong byte
// per block, otherwise wait for a clearer frame instead of guessing a digit.
const exp = [1], log = []
for (let i = 0; i < 255; i++) {
  log[exp[i]] = i
  exp[i + 1] = (exp[i] << 1) ^ (exp[i] & 128 ? 0x11d : 0)
}
function validBlock(block, dataSize) {
  function syndrome(power) {
    let sum = 0
    for (const byte of block) sum = byte ^ (sum ? exp[(log[sum] + power) % 255] : 0)
    return sum
  }
  const error = syndrome(0)
  if (error) {
    const next = syndrome(1)
    if (!next) return false
    const offset = (log[next] - log[error] + 255) % 255
    if (offset >= block.length) return false
    block[block.length - 1 - offset] ^= error
  }
  for (let i = 1; i < block.length - dataSize; i++) if (syndrome(i)) return false
  return true
}

function decode(dark, [size, count, length, dataSize]) {
  let vertical = 0, horizontal = 0
  for (let i = 0; i < 15; i++) {
    vertical |= dark(8, i < 6 ? i : i < 8 ? i + 1 : size - 15 + i) << i
    horizontal |= dark(i < 8 ? size - i - 1 : i === 8 ? 7 : 14 - i, 8) << i
  }
  const mask = masks[formats.indexOf(vertical)] ?? masks[formats.indexOf(horizontal)]
  if (!mask) return null
  const blocks = Array.from({ length: count }, () => new Uint8Array(length))
  let bit = 0, up = true
  // Alternating two-column stripes, skipping the printed landmarks.
  for (let right = size - 1; right > 0; right -= 2, up = !up) {
    if (right === 6) right--
    for (let row = 0; row < size; row++) {
      const y = up ? size - 1 - row : row
      for (let x = right; x >= right - 1; x--) {
        if (y === 6 || y < 9 && (x < 9 || x >= size - 8) || x < 9 && y >= size - 8 ||
            Math.abs(x - size + 7) <= 2 && Math.abs(y - size + 7) <= 2) continue
        const byte = bit >> 3
        if (byte < count * length && dark(x, y) !== (mask(x, y) === 0))
          blocks[byte % count][Math.floor(byte / count)] |= 128 >> (bit % 8)
        bit++
      }
    }
  }
  if (!blocks.every(block => validBlock(block, dataSize))) return null
  const bytes = blocks.flatMap(block => Array.from(block.slice(0, dataSize)))
  // Four mode bits, eight length bits, then the ASCII URL.
  const byte = i => ((bytes[i] & 15) << 4) | (bytes[i + 1] >> 4)
  if (bytes[0] >> 4 !== 4 || byte(0) > bytes.length - 2) return null
  return String.fromCharCode(...Array.from({ length: byte(0) }, (_, i) => byte(i + 1)))
}

export function readWheelQR(image) {
  const pixels = threshold(image)
  if (!pixels) return null
  const { finders, alignment } = targets(pixels, image.width)
  // Small round letters in nearby text can also look like rings. Bound
  // the number of triples and prefer the largest marks.
  if (finders.length > 12) {
    finders.sort((a, b) => b.size - a.size)
    finders.length = 12
  }
  for (const a of finders) for (const b of finders) for (const c of finders) {
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y
    const area = bx * cy - by * cx
    if (area <= 0 || Math.abs(bx * cx + by * cy) > .5 * area) continue
    // Finder centers are seven modules closer than the full side. Each
    // finder size covers the inner five modules including the white ring.
    const estimated = 7 + 15 * Math.sqrt(area) / (a.size + b.size + c.size)
    for (const version of sizes) {
      if (Math.abs(estimated - version[0]) > 6) continue
      const value = decode(sampleGrid(pixels, image.width, version[0], a, b, c, alignment), version)
      if (value) return value
    }
  }
  return null
}
