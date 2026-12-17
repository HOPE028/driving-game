import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {CARS} from '../cars.js'
import {downloadModel} from '../model-loading.js'

function response(chunks, headers) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    }
  }), {headers})
}

for (const {id, model} of CARS.filter(car => car.model)) {
  test(id + ' reports decoded model bytes across a split GLB header', async t => {
    const file = readFileSync(new URL('../' + model, import.meta.url))
    const quarter = file.length / 4
    // LAN streams omit Content-Length. A compressed transfer can report a
    // smaller length than the decoded chunks delivered by fetch.
    const headers = id === 'r35' ? {'Content-Length': String(quarter)} : {}
    t.mock.method(globalThis, 'fetch', async url => {
      assert.equal(url, model)
      return response([
        file.subarray(0, 3), file.subarray(3, 10), file.subarray(10, quarter),
        file.subarray(quarter, quarter * 2), file.subarray(quarter * 2, -1), file.subarray(-1)
      ], headers)
    })
    const values = []
    const data = await downloadModel(model, value => values.push(value))
    assert.deepEqual(values, [25, 50, 99, 100])
    assert.ok(file.equals(new Uint8Array(data)))
  })
}

test('failed or inconsistent downloads never report completion', async t => {
  const header = Buffer.alloc(12)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(16, 8)
  const cases = {
    missing: new Response(null, {status: 404}),
    invalid: response([new Uint8Array(12)]),
    shortHeader: response([header.subarray(0, 10)]),
    truncated: response([header, new Uint8Array(3)]),
    overrun: response([header, new Uint8Array(4), new Uint8Array(1)])
  }
  t.mock.method(globalThis, 'fetch', async url => cases[url])
  for (const url of Object.keys(cases)) {
    const values = []
    await assert.rejects(downloadModel(url, value => values.push(value)), url)
    assert.ok(!values.includes(100), url)
  }
})

test('without streaming, progress reports only the verified download', async t => {
  const {model} = CARS[1]
  const file = readFileSync(new URL('../' + model, import.meta.url))
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, arrayBuffer: () => file.buffer
  }))
  const values = []
  const data = await downloadModel(model, value => values.push(value))
  assert.deepEqual(values, [100])
  assert.ok(file.equals(new Uint8Array(data)))
})
