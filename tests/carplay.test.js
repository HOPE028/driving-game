import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {CarPlay,apps,songTime} from '../carplay.js'
import {songs} from '../songs.js'
import {Stereo} from '../stereo.js'
import {screenLayout,screenSize,hitButton} from '../carplay-layout.js'

test('every song is bundled, credited and has a unique ID',()=>{
  const credits=readFileSync(new URL('../CREDITS.md',import.meta.url),'utf8')
  assert.equal(new Set(songs.map(s=>s.id)).size,songs.length)
  for(const song of songs){
    assert.ok(existsSync(new URL('../'+song.file,import.meta.url)),song.file)
    assert.ok(credits.includes('music/'+song.id+'.mp3'),song.id)
  }
})

test('the playlist wraps, keeps its play state and restarts a song before going back',()=>{
  const p=new CarPlay()
  p.dispatch('previous')
  assert.equal(p.index,songs.length-1)
  assert.equal(p.playing,false)
  p.dispatch('toggle');p.dispatch('next')
  assert.equal(p.index,0)
  assert.equal(p.playing,true)
  p.progress(40,100);p.dispatch('previous')
  assert.deepEqual([p.index,p.position],[0,0])
  p.dispatch('seek',.5)
  assert.equal(p.position,50)
  p.dispatch('seek',9)
  assert.equal(p.position,100)
  p.dispatch('song',99)
  assert.equal(p.index,0)
  assert.equal(songTime(125.9),'2:05')
})

test('shuffle plays every song once before repeating',()=>{
  const p=new CarPlay()
  p.dispatch('song',3);p.dispatch('shuffle')
  const heard=new Set([p.index])
  for(let i=1;i<songs.length;i++){p.dispatch('next');heard.add(p.index)}
  assert.equal(heard.size,songs.length)
  p.dispatch('next')
  assert.equal(p.index,3)
})

test('only registered apps open, and switching off stops everything',()=>{
  const p=new CarPlay()
  p.dispatch('open','maps');p.dispatch('open','nothing')
  assert.equal(p.app,'maps')
  p.dispatch('toggle');p.setEnabled(false)
  assert.equal(p.playing,false)
  p.dispatch('toggle');p.dispatch('home')
  assert.deepEqual([p.playing,p.app],[false,'maps'])
  p.setEnabled(true);p.dispatch('home')
  assert.equal(p.app,'home')
})

test('dash buttons stay on screen without overlap in all three shapes',()=>{
  for(const [aspect,kind] of [[16/9,'landscape'],[2.7,'strip'],[.76,'portrait']]){
    const [w,h]=screenSize(aspect)
    for(const app of ['home',...apps.map(a=>a.id)]){
      const layout=screenLayout(w,h,app),{buttons}=layout
      assert.equal(layout.kind,kind)
      for(const b of buttons){
        assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=w+.01&&b.y+b.h<=h+.01,kind+app+b.action)
        assert.equal(hitButton(layout,b.x+b.w/2,b.y+b.h/2),b,kind+app+b.action)
      }
      assert.ok(buttons.some(b=>b.action==='home'))
      // Every app can be reached from home, and songs controlled in Spootify.
      const reach=buttons.map(b=>b.value??b.action)
      if(app==='home')for(const a of apps)assert.ok(reach.includes(a.id))
      if(app==='spootify')for(const a of ['previous','toggle','next','expand'])assert.ok(reach.includes(a))
    }
  }
})

function player(){
  const made=[]
  const p=new CarPlay()
  const stereo=new Stereo(p,()=>{
    const audio={paused:true,readyState:1,seekable:{length:1,end:()=>100},currentTime:0,plays:0,
      play(){this.paused=false;this.plays++;return Promise.resolve()},pause(){this.paused=true},
      addEventListener(){}}
    made.push(audio)
    return audio
  })
  const context=()=>({createGain:()=>({gain:{}}),createMediaElementSource:()=>({connect(){},disconnect(){}})})
  return {p,stereo,made,context}
}

test('nothing downloads until play, and pausing the game holds the song',()=>{
  const {p,stereo,made,context}=player()
  stereo.connect(context());stereo.allow(true)
  assert.equal(made.length,0)
  p.dispatch('toggle')
  const [audio]=made
  assert.equal(audio.src,songs[0].file)
  stereo.allow(false)
  assert.deepEqual([audio.paused,p.playing],[true,true])
  stereo.allow(true)
  assert.equal(audio.paused,false)
  p.dispatch('toggle');stereo.allow(false);stereo.allow(true)
  assert.equal(audio.paused,true)
  p.dispatch('toggle');p.setEnabled(false)
  assert.equal(audio.paused,true)
})

test('songs advance at the end and seek in place',()=>{
  const {p,stereo,made,context}=player()
  stereo.connect(context());stereo.allow(true);p.dispatch('toggle')
  const [audio]=made
  p.progress(5,100);p.dispatch('seek',.25)
  assert.equal(audio.currentTime,25)
  audio.onended()
  assert.equal(audio.src,songs[1].file)
  assert.equal(made.length,1)
})

test('a failed download shows a message and play tries again',()=>{
  const {p,stereo,made,context}=player()
  stereo.connect(context());stereo.allow(true);p.dispatch('toggle')
  made[0].onerror()
  assert.equal(p.playing,false)
  assert.match(p.notice,/load this song/)
  p.dispatch('toggle')
  assert.deepEqual([p.notice,made[0].src,made[0].plays],['',songs[0].file,2])
})

test('a rebuilt audio context gets a new element at the same position',()=>{
  const {p,stereo,made,context}=player()
  stereo.connect(context());stereo.allow(true);p.dispatch('toggle')
  p.progress(42,100);stereo.connect(context())
  assert.deepEqual([made.length,made[0].paused,made[1].currentTime],[2,true,42])
})
