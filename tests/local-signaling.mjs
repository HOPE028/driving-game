// Playwright endpoints for an isolated race. Chrome still creates the
// data channels and the game handles negotiation, encryption and motion.
// Keep offers, candidates and packet contents in memory and out of logs.
import assert from 'node:assert/strict'

export function localSignaling(){
  const clients=new Map(),channels=new Map()
  let next=0
  function connect(socket){
    const {hostname,pathname,searchParams}=new URL(socket.url())
    if(hostname==='0.peerjs.com'){
      const src=searchParams.get('id')
      if(clients.has(src))return socket.send('{"type":"ID-TAKEN"}')
      clients.set(src,socket)
      socket.onClose(()=>clients.delete(src))
      socket.onMessage(data=>{
        const {type,dst,payload}=JSON.parse(data)
        if(type==='HEARTBEAT')return
        // Cloud signaling closes the socket on extra negotiation fields.
        if(type==='OFFER'||type==='ANSWER'){
          assert.deepEqual(Object.keys(payload).sort(),type==='OFFER'
            ? ['connectionId','label','reliable','sdp','serialization','type']
            : ['connectionId','sdp','type'])
        }
        const target=clients.get(dst)
        if(target)target.send(JSON.stringify({src,type,payload}))
        else if(type==='OFFER')socket.send('{"type":"EXPIRE"}')
      })
      socket.send('{"type":"OPEN"}')
    }else if(hostname==='itty.ws'){
      if(!channels.has(pathname))channels.set(pathname,new Set())
      const group=channels.get(pathname),uid=String(++next)
      function announce(type){
        for(const peer of group)peer.send(JSON.stringify({uid,type,total:group.size}))
      }
      group.add(socket)
      socket.onClose(()=>{
        group.delete(socket)
        announce('leave')
        if(!group.size)channels.delete(pathname)
      })
      socket.onMessage(data=>{
        for(const peer of group){
          if(peer!==socket)peer.send(JSON.stringify({uid,message:JSON.parse(data)}))
        }
      })
      announce('join')
    }else socket.close()
  }
  return async(page,relay)=>{
    await page.routeWebSocket('**/*',connect)
    // Do not contact a public STUN server. A relay-only guest with no
    // TURN servers cannot establish a direct path, triggering fallback.
    await page.addInitScript(relay=>{
      window.RTCPeerConnection=class extends window.RTCPeerConnection{
        constructor(config){
          super({...config,iceServers:[],iceTransportPolicy:relay?'relay':'all'})
        }
      }
    },relay)
  }
}
