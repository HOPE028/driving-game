import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutFor } from '../layout.js'

for (const id of ['tsukuba', 'monza', 'bahrain']) {
  const {centerline, kerb, kerbStrip, locate, heightNear} = layoutFor(id)
  const n = centerline.length

  test(id + ' has level run ends and shared vertices on adjoining kerbs', () => {
    for (const side of [-1, 1]) {
      let runs = 0
      for (let i = 0; i < n; i++) {
        const strip = kerbStrip(i, side)
        assert.equal(Boolean(strip), kerb(centerline[i].s, side))
        if (!strip) continue
        const previous = kerbStrip((i+n-1)%n, side)
        const next = kerbStrip((i+1)%n, side)
        if (previous) assert.equal(previous.end, strip.start)
        else {
          runs++
          assert.ok(strip.start.every(p => p[1] === 0))
        }
        if (!next) assert.ok(strip.end.every(p => p[1] === 0))
        for (const row of [strip.start, strip.end]) {
          assert.equal(row[0][1], 0)
          assert.equal(row.at(-1)[1], 0)
        }
      }
      assert.ok(runs > 0)
    }
  })

  test(id + ' tires meet both rendered triangles of every kerb face and taper', () => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const strip = kerbStrip(i, side)
        if (!strip) continue
        const {start, end} = strip
        const check = (a, b, c) => {
          const x = (a[0]+b[0]+c[0])/3, z = (a[2]+b[2]+c[2])/3
          const q = locate(x, z, i, true)
          assert.equal(q.surface, 'kerb')
          assert.equal(q.grip, .86)
          for (const hint of [(i+n-3)%n, (i+3)%n]) {
            assert.ok(Math.abs(heightNear(x,z,hint)-q.height)<1e-8)
          }
          assert.ok(Math.abs(q.height - (a[1]+b[1]+c[1])/3) < 1e-8)
        }
        for (let j = 0; j < start.length-1; j++) {
          check(start[j], end[j], end[j+1])
          check(start[j], end[j+1], start[j+1])
        }
      }
    }
  })

  test(id + ' has a 68 mm crown, beveled approach and flush drain', () => {
    for (const side of [-1, 1]) {
      const i = centerline.findIndex((_, i) =>
        kerbStrip(i, side) && kerbStrip((i+n-1)%n, side) && kerbStrip((i+1)%n, side))
      const p = centerline[i]
      const contact = edge => {
        const offset = side * (p.halfWidth + edge)
        return locate(p.x + offset*p.nx, p.z + offset*p.nz)
      }
      const toe = contact(.10), ramp = contact(.32), crown = contact(.65), back = contact(.98)
      assert.ok(toe.height > 0 && toe.height < ramp.height && ramp.height < crown.height)
      assert.ok(Math.abs(crown.height - .068) < 1e-8)
      assert.ok(back.height > 0 && back.height < crown.height)
      assert.equal(contact(-.1).height, 0)
      assert.equal(contact(.01).height, 0)
      assert.equal(contact(1.3).surface, 'asphalt')
      assert.equal(contact(1.3).height, 0)
      assert.equal(contact(2.5).height, 0)
    }
  })
}
