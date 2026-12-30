import assert from 'node:assert/strict'
import test from 'node:test'
import qrcode from '../vendor/qrcode.mjs'
import { readWheelQR } from '../wheel-qr.js'
import { scannedCode } from '../wheel-scan.js'

const pages = 'https://hope028.github.io/driving-game/steering?join=012345'
const online = 'https://velocity-records.yaypasha.workers.dev/steering?join=987654'
const example = 'https://example.com/steering?join=010101'

test('scanning accepts only short-lived Wheel codes from the current or public wheel pages', () => {
  const local = 'https://example.com/steering.html'
  assert.equal(scannedCode(example, local), '010101')
  assert.equal(scannedCode(pages, local), '012345')
  assert.equal(scannedCode(online, pages), '987654')
  assert.equal(scannedCode(local + '?join=000012', example), '000012')
  for (const bad of ['012345', 'javascript:alert(1)', 'https://other.invalid/steering?join=123456',
    'https://example.com/profile?join=123456', local + '?join=12345', local + '?join=1234567',
    example + '&join=123456', example + '#wheel=' + 'a'.repeat(32), local + '#race=123456']) {
    assert.equal(scannedCode(bad, local), null)
  }
})

// Photograph the same encoder and quiet zone as WheelCard, in memory.
function frame(url, { angle = 0, skew = 0, scale = 5, damage = 0, scratch = false } = {}) {
  const qr = qrcode(0, 'M')
  qr.addData(url)
  qr.make()
  const size = qr.getModuleCount(), width = 640, height = 480
  const data = new Uint8ClampedArray(width * height * 4)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const dx = x - 297, dy = y - 213
    const z = scale + skew * (dx + dy) / size
    const col = Math.floor((dx * cos + dy * sin) / z + size / 2)
    const row = Math.floor((dy * cos - dx * sin) / z + size / 2)
    const margin = Math.min(col, row, size - 1 - col, size - 1 - row)
    const flip = col === size - 1 && row >= size - damage || scratch && col === 8 && row === 2
    const dark = margin >= 0 && qr.isDark(row, col) !== flip
    const value = (margin < -4 ? 47 : dark ? 20 : 214) + (x + y) % 19
    const i = 4 * (y * width + x)
    data[i] = data[i + 1] = data[i + 2] = value
    data[i + 3] = 255
  }
  return { width, height, data }
}

test('local scanner reads the game QR across both hosts, rotations and perspective', () => {
  for (const url of [pages, online, example]) {
    for (const angle of [0, .42, Math.PI / 2, Math.PI, -1.97]) {
      assert.equal(readWheelQR(frame(url, { angle, skew: .12 })), url)
    }
  }
})

test('local scanner handles the different masks chosen for different pairing codes', () => {
  const cards = [[pages, '000002'], [online, '000023'], [online, '987654'], [pages, '000000'],
    [example, '000032'], [example, '000019'], [pages, '000006'], [pages, '012345']]
  for (const [base, digits] of cards) {
    const url = base.slice(0, -6) + digits
    assert.equal(readWheelQR(frame(url, { scale: 3, scratch: true })), url)
  }
})

test('local scanner checks damaged cards and waits for a clear frame', () => {
  assert.equal(readWheelQR(frame(pages, { damage: 1 })), pages)
  assert.equal(readWheelQR(frame(pages, { damage: 18 })), null)
  assert.equal(readWheelQR({ width: 128, height: 128, data: new Uint8ClampedArray(128 * 128 * 4) }), null)
})
