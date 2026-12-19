import assert from 'node:assert/strict'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {lobbyServer} from '../lobby-server.mjs'
import {localSignaling} from './local-signaling.mjs'

// Exercise the real room, motion packets and rendering on one GPU. Peers
// run the game's Lobby in other browser contexts without a second canvas.
// Keep signed distances along the course, including through bends.
async function drivePeer({code,info,seat,me,gap}){
  const {Lobby}=await import('./multiplayer.js')
  const {layoutFor}=await import('./layout.js')
  const {motionIntervals}=await import('./tests/motion-intervals.js')
  const sends=motionIntervals(),arrivals=motionIntervals()
  const track=layoutFor(info.track)
  let latest,received=0,first,last,frames=0
  function beat(t){
    if(first===undefined)first=t
    else frames++
    last=t
    requestAnimationFrame(beat)
  }
  const lobby=new Lobby({
    onState(state,from){
      if(from===me){
        arrivals.mark(performance.now())
        latest=state;received++
      }
    },
    onStart(deadline){
      requestAnimationFrame(beat)
      setInterval(()=>{
        const elapsed=(performance.now()-deadline)/1000
        if(elapsed<0)return
        const speed=latest?.speed??0
        const age=Math.max(0,Math.min(.15,elapsed-(latest?.elapsed??elapsed)))
        // No-contact starts exercise the overlap silhouette and the
        // transition back to the imported full-detail model.
        const lead=info.contact?gap:gap*Math.min(1,elapsed/2)
        const distance=(latest?.distance??0)+age*speed+lead
        const s=(distance%track.length+track.length)%track.length
        const p=track.sample(s),next=track.sample((s+1)%track.length)
        const turn=Math.sin(next.yaw-p.yaw),side=seat===2?1.4:-1.4
        const sent=lobby.send({elapsed,distance,lap:Math.max(1,Math.floor(distance/track.length)+1),
          x:p.x+p.nx*side,z:p.z+p.nz*side,yaw:p.yaw,speed,
          vx:-Math.sin(p.yaw)*speed,vz:-Math.cos(p.yaw)*speed,yawRate:turn*speed,
          steering:Math.max(-.55,Math.min(.55,turn*2.5)),braking:!!latest?.braking})
        if(sent)sends.mark(lobby.lastSent)
      },25)
    }
  })
  window.peer=lobby
  window.readPeer=()=>{
    const fps=last>first?+(frames*1000/(last-first)).toFixed(2):null
    frames=0
    first=last
    return {seat,received,sent:lobby.sent,fps,intervals:{sent:sends.sample(),received:arrivals.sample()}}
  }
  if(seat===0)return lobby.create(info)
  await lobby.join(code,info)
}

function checkMotion(network,previous,host,contact,count){
  assert.ok(network.connected&&network.host===host&&network.contact===contact)
  assert.equal(Object.keys(network.received).length,count)
  assert.ok(network.sent>(previous?.sent??0),'Driver stopped sending')
  for(const [seat,n] of Object.entries(network.received)){
    assert.ok(n>(previous?.received[seat]??0),'Missing motion from seat '+seat)
  }
}

// In the shared-GPU test every driver runs the full game. Wait for all
// pages before opening the lobby and exchange counters once per window.
// There is no frame-by-frame coordination between the games.
function gather(count,combine){
  let values=[],waiting=[]
  return (seat,value)=>new Promise(resolve=>{
    values[seat]=value
    waiting.push(resolve)
    if(waiting.length!==count)return
    const result=Promise.resolve(values).then(combine)
    for(const ready of waiting)ready(result)
    values=[]
    waiting=[]
  })
}

export function renderedDrivers(room,count,contact=false){
  const start=gather(count,pages=>room.start(pages[0],pages))
  const exchange=gather(count)
  return Array.from({length:count},(_,seat)=>{
    let previous
    return {
      seat,site:room.site,useLan:room.useLan,
      setup:page=>room.setup(page,seat),
      start:page=>start(seat,page),
      async sample(network){
        checkMotion(network,previous,seat===0,contact,count-1)
        previous=network
        const drivers=await exchange(seat,network)
        return drivers.flatMap((peer,i)=>i===seat?[]:[{
          seat:i,sent:peer.sent,received:peer.received[seat],
          intervals:{sent:peer.intervals.sent,received:peer.intervals.received[seat]}
        }])
      }
    }
  })
}

export async function localRace(browser,{trackId,opponents,gaps,guest,contact=false,rain=false,transport='lan'}){
  const modes={lan:'LAN',direct:'Direct',relay:'Encrypted relay',mixed:'Direct + relay'}
  assert.ok(Object.hasOwn(modes,transport),'Use lan, direct, relay or mixed transport')
  assert.ok(transport!=='mixed'||opponents.length===2,'Mixed routes require two opponents')
  const connect=transport!=='lan'&&localSignaling()
  const relay=seat=>seat>0&&(transport==='relay'||transport==='mixed'&&seat===2)
  const server=lobbyServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const site='http://127.0.0.1:'+server.address().port+'/'
  const peers=[],me=guest?1:0
  let previous
  return {
    site,
    // The LAN server adds an opt-in meta tag to index.html. Load the
    // public version from disk when testing the other connection paths.
    useLan:!connect,
    async setup(page,seat=me){
      if(connect)await connect(page,relay(seat))
      else await page.routeWebSocket('**/*',socket=>socket.close())
    },
    async start(page,rendered){
      const drivers=[]
      await Promise.all((rendered??[page]).map(p=>p.click('#multiplayer')))
      let code
      for(let seat=0;seat<=opponents.length;seat++){
        const player=rendered?.[seat]??(seat===me?page:null)
        if(player){
          drivers.push(player)
          if(seat){
            await player.fill('#lobbyInput',code)
            await player.click('#lobbyJoin')
          }else{
            await page.fill('#lobbyLaps','99')
            if(contact)await page.selectOption('#lobbyContact','on')
            await page.click('#lobbyHost')
            await page.waitForSelector('#lobbyOutput')
            code=await page.inputValue('#lobbyOutput')
          }
        }else{
          const p=await browser.newPage()
          const info={track:trackId,car:opponents[peers.length],paint:seat+1,laps:99,contact,rain}
          peers.push(p)
          drivers.push(p)
          if(connect)await connect(p,relay(seat))
          await p.route('**/*',route=>{
            const url=route.request().url()
            if(url===site)return route.fulfill({contentType:'text/html',
              body:'<!doctype html>'+(connect?'':'<meta name="apex-lobby">')+'<link rel="icon" href="data:,">'})
            if(url===site+'tests/motion-intervals.js')
              return route.fulfill({path:fileURLToPath(new URL('./motion-intervals.js',import.meta.url))})
            return url.startsWith(site)?route.continue():route.abort()
          })
          await p.goto(site)
          const gap=gaps?.[peers.length-1]??14*peers.length
          const result=await p.evaluate(drivePeer,{code,info,seat,me,gap})
          if(seat===0)code=result
        }
        if(seat)await Promise.all(drivers.map(p=>rendered||p===page
          ?p.waitForSelector('#lobbyStatus[data-phase="ready"]',{timeout:90000})
          :p.waitForFunction(n=>peer.connected&&peer.players.size===n,drivers.length,{timeout:90000})))
      }
      await page.bringToFront()
      if(connect){
        const mode=guest?await drivers[0].evaluate(()=>peer.link.mode):await page.textContent('#lobbyRoute')
        assert.equal(mode,modes[transport],'Unexpected connection path on the host')
        console.log('Local connections',mode)
      }
      if(guest)assert.ok(await drivers[0].evaluate(()=>peer.start()))
      else await page.click('#lobbySubmit')
      await Promise.all((rendered??[page]).map(p=>p.waitForFunction(()=>!document.getElementById('duel').hidden)))
    },
    async sample(network){
      const rows=await Promise.all(peers.map(p=>p.evaluate(()=>readPeer())))
      checkMotion(network,previous,!guest,contact,peers.length)
      for(const [i,p] of rows.entries()){
        assert.ok(p.sent>(previous?.peers[i].sent??0),'Peer stopped sending motion')
        assert.ok(p.received>(previous?.peers[i].received??0),'Peer stopped receiving motion')
      }
      previous={sent:network.sent,received:network.received,peers:rows}
      return rows
    },
    async close(){
      try{await Promise.all(peers.map(p=>p.context().close()))}
      finally{server.close();server.closeAllConnections()}
    }
  }
}
