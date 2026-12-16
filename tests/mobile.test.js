import test from 'node:test'
import assert from 'node:assert/strict'
import { steering, tiltAngle } from '../mobile.js'

test('lowering the left edge steers left in either landscape orientation', () => {
  // Screen angles are counterclockwise from the device's natural orientation.
  for (const [angle, beta, gamma] of [[90,-18,60],[270,18,-60],[-90,18,-60],[0,35,-22],[180,-35,22]]) {
    const left = tiltAngle({beta,gamma},angle)
    const right = tiltAngle({beta:-beta,gamma:-gamma},angle)
    assert.ok(left > 17 && left < 19)
    assert.equal(left,-right)
    assert.ok(steering(left,0)>0)
    assert.ok(steering(right,0)<0)
  }
})

test('turning the screen past vertical does not reverse steering at the Euler angle wrap', () => {
  const left = tiltAngle({beta:-12,gamma:89},90)
  const upright = tiltAngle({beta:-168,gamma:-89},90)
  assert.ok(Math.abs(left-upright)<1e-6)
})

test('calibrated neutral, tremor rejection, progressive steering and full lock', () => {
  for (const center of [-8,0,6]) {
    for (const delta of [-1.8,0,1.8]) assert.equal(steering(center+delta,center),0)
    const gentle = steering(center+8,center)
    const medium = steering(center+17,center)
    assert.ok(0 < gentle && gentle < medium && medium < 1)
    assert.equal(steering(center-17,center),-medium)
    assert.equal(steering(center+45,center),1)
    assert.equal(steering(center-45,center),-1)
  }
})

test('unavailable sensor readings cannot calibrate or steer', () => {
  for (const beta of [null,undefined,NaN,Infinity]) {
    assert.equal(tiltAngle({beta,gamma:0},90),null)
    assert.equal(tiltAngle({beta:0,gamma:beta},0),null)
  }
  assert.equal(steering(null,10),0)
  assert.equal(steering(-10,null),0)
})
