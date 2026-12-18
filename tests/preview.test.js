import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tracks,mapStart,driftCourse} from '../tracks.js'
import {layoutFor} from '../layout.js'

// Link crawlers see the initial HTML, without the game or its import map.
const read = file => readFileSync(new URL('../'+file, import.meta.url))
const head = read('index.html').toString().split('</head>')[0]
const title = head.match(/<title>([^<]+)<\/title>/)[1]
const tags = new Map()
for (const [,kind,key,value] of head.matchAll(/<meta (name|property)="([^"]+)" content="([^"]+)">/g)) {
  assert.equal(kind, key.startsWith('og:') ? 'property' : 'name', key)
  assert.ok(!tags.has(key), 'Duplicate '+key)
  tags.set(key,value)
}

test('search and social cards describe the same game at the published play URL', () => {
  const play = read('README.md').toString().match(/\[Play [^\]]+\]\((https:\/\/[^)]+)\)/)[1]
  const url = new URL('.',play).href
  const description = tags.get('description')
  assert.equal(title,'Velocity – Race to Win')
  assert.equal(description,'Race against your friends, AI, or yourself in this realistic driving simulator. Free and ready to play in your browser.')
  assert.deepEqual([...head.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m=>m[1]),[url])
  assert.equal(tags.get('og:url'),url)
  assert.equal(tags.get('og:type'),'website')
  assert.equal(tags.get('twitter:card'),'summary_large_image')
  for (const prefix of ['og:', 'twitter:']) {
    assert.equal(tags.get(prefix+'title'),title)
    assert.equal(tags.get(prefix+'description'),description)
    assert.equal(tags.get(prefix+'image'),url+'velocity-preview.jpg')
    assert.match(tags.get(prefix+'image:alt'), /GT-R/)
  }
  const game = JSON.parse(head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  assert.equal(game['@type'],'VideoGame')
  assert.equal(game.name,'Velocity')
  assert.equal(game.isAccessibleForFree,true)
  assert.equal(game.url,url)
  assert.equal(game.image,tags.get('og:image'))
  assert.equal(game.description,description)
})

test('the shared JPEG matches its declared dimensions', () => {
  const image = read('velocity-preview.jpg')
  assert.equal(tags.get('og:image:type'),'image/jpeg')
  assert.equal(image.readUInt16BE(0),0xffd8)
  assert.equal(image.readUInt16BE(image.length-2),0xffd9)
  // Skip JPEG metadata and quantization tables to the start of frame.
  let offset = 2
  while (![0xffc0,0xffc2].includes(image.readUInt16BE(offset))) {
    offset += 2 + image.readUInt16BE(offset+2)
  }
  const width = image.readUInt16BE(offset+7), height = image.readUInt16BE(offset+5)
  assert.deepEqual([width,height],[1200,630])
  assert.equal(tags.get('og:image:width'),String(width))
  assert.equal(tags.get('og:image:height'),String(height))
})

test('switching circuits keeps the game title and replaces just the circuit name', async t => {
  globalThis.document = {title, querySelectorAll:()=>[], getElementById:()=>({children:[]})}
  t.after(()=>{ delete globalThis.document })
  const {displayTrack} = await import('../track-menu.js')
  for (const track of tracks) {
    displayTrack(track)
    assert.equal(document.title,title+' · '+track.name)
  }
})

test('the map tick crosses station zero perpendicular to each timed route', () => {
  for(const {id} of tracks){
    const track=layoutFor(id),p=track.sample(0)
    const [[x1,y1],[x2,y2]]=mapStart(track,12)
    assert.ok(Math.hypot((x1+x2)/2+p.z,(y1+y2)/2-p.x)<1e-6,id)
    assert.ok(Math.abs((x2-x1)*p.nx+(y2-y1)*p.nz)<1e-6,id)
    assert.ok(Math.abs(Math.hypot(x2-x1,y2-y1)-24)<1e-6,id)
  }
  // Today's grids all face -Z at the origin. Also cover rotated starts.
  assert.deepEqual(mapStart({centerline:[{x:7,z:-3,nx:0,nz:1}]},4),[[7,7],[-1,7]])
  assert.deepEqual(mapStart(layoutFor(driftCourse.id),12),[])
})
