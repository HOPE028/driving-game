import assert from 'node:assert/strict'
import {once} from 'node:events'
import {lobbyServer} from '../lobby-server.mjs'
import {localSignaling} from './local-signaling.mjs'

// Exercise the real room, motion packets and rendering on one GPU. Peers
// run the game's Lobby in other browser contexts without a second canvas.
// Keep them just ahead of the test driver, including through bends.
async function drivePeer({code,info,seat,me,gap}){
  const {Lobby}=await import('./multiplayer.js')
  const {layoutFor}=await import('./layout.js')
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
      if(from===me){latest=state;received++}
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
        lobby.send({elapsed,distance,lap:Math.max(1,Math.floor(distance/track.length)+1),
          x:p.x+p.nx*side,z:p.z+p.nz*side,yaw:p.yaw,speed,
          vx:-Math.sin(p.yaw)*speed,vz:-Math.cos(p.yaw)*speed,yawRate:turn*speed,
          steering:Math.max(-.55,Math.min(.55,turn*2.5)),braking:!!latest?.braking})
      },25)
    }
  })
  window.peer=lobby
  window.readPeer=()=>{
    const fps=last>first?+(frames*1000/(last-first)).toFixed(2):null
    frames=0
    first=last
    return {received,sent:lobby.sent,fps}
  }
  if(seat===0)return lobby.create(info)
  await lobby.join(code,info)
}

export async function localRace(browser,{trackId,opponents,guest,contact=false,rain=false,transport='lan'}){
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
    async setup(page){
      if(connect)await connect(page,relay(me))
      else await page.routeWebSocket('**/*',socket=>socket.close())
    },
    async start(page){
      const drivers=[]
      await page.click('#multiplayer')
      let code
      for(let seat=0;seat<=opponents.length;seat++){
        if(seat===me){
          drivers.push(page)
          if(guest){
            await page.fill('#lobbyInput',code)
            await page.click('#lobbyJoin')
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
            return url.startsWith(site)?route.continue():route.abort()
          })
          await p.goto(site)
          const result=await p.evaluate(drivePeer,{code,info,seat,me,gap:14*peers.length})
          if(seat===0)code=result
        }
        if(seat)await Promise.all(drivers.map(p=>p===page
          ?page.waitForSelector('#lobbyStatus[data-phase="ready"]',{timeout:90000})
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
      await page.waitForFunction(()=>!document.getElementById('duel').hidden)
    },
    async sample(network){
      const rows=await Promise.all(peers.map(p=>p.evaluate(()=>readPeer())))
      assert.ok(network.connected&&network.host===!guest&&network.contact===contact)
      assert.equal(Object.keys(network.received).length,peers.length)
      assert.ok(network.sent>(previous?.sent??0),'Driver stopped sending')
      for(const [seat,n] of Object.entries(network.received)){
        assert.ok(n>(previous?.received[seat]??0),'Missing motion from seat '+seat)
      }
      for(const [i,p] of rows.entries()){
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
