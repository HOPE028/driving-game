// Single-seat public trial. PeerServer carries connection descriptions, never media.
// No VM control plane is reachable from the page. An open link does not reserve a seat.
export const keys = ['KeyW','KeyS','KeyA','KeyD','Space','KeyJ','KeyK','KeyC','KeyR','KeyV','KeyM']
const maskLimit = 1 << keys.length
const tracks = new Set(['tsukuba','monza','bahrain','eifel'])
const prefix = 'velocity-stream-v1-'
const hex = bytes => Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(12)))
const iceServers = [{urls:'stun:stun.cloudflare.com:3478'}]
const normalize = fp => fp.replaceAll(':','').toLowerCase()
const unavailable = 'The cloud session is offline. You can still drive locally.'
const failed = 'Direct video connection failed. Try a different network or drive locally.'

export function parseLink(hash) {
  const match = /^#gpu=([a-f0-9]{24})\.([a-f0-9]{64})$/.exec(hash)
  return match ? {id:prefix+match[1],pin:match[2]} : null
}

export function validSelection(value) {
  return value && Number.isInteger(value.car) && value.car>=0 && value.car<5 &&
    tracks.has(value.track) && typeof value.ai==='boolean'
}

// Direct public IPv4 candidates only. Drop local addresses, mDNS, TCP, TURN,
// and untrusted routing extensions. The guest egress filter is an independent limit.
function candidate(line) {
  const m = /^a=candidate:([\w+/.-]{1,48}) 1 UDP (\d{1,10}) ([\d.]+) (\d{4,5}) typ (srflx|host)(?: .*)?$/i.exec(line)
  if(!m || +m[4]<1024 || +m[4]>65535 || +m[2]>4294967295)return ''
  const octets=m[3].split('.').map(Number)
  if(octets.length!==4 || octets.join('.')!==m[3] || octets.some(n=>n>255))return ''
  const [a,b,c]=octets
  if(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||
    a===172&&b>=16&&b<32||a===192&&(b===168||b===0||b===88&&c===99)||
    a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113)return ''
  return 'a=candidate:'+m[1]+' 1 udp '+m[2]+' '+m[3]+' '+m[4]+' typ '+m[5]+
    (m[5]==='srflx'?' raddr 0.0.0.0 rport 0':'')
}

export function description(raw,type,pin) {
  const s=raw?.sdp
  if(raw?.type!==type || typeof s!=='string' || s.length>24000 || !s.startsWith('v=0\r\n') ||
    /[^\x20-\x7e\r\n]|\r(?!\n)|(?<!\r)\n/.test(s))throw Error(failed)
  const lines=s.split('\r\n')
  const sections=lines.filter(l=>l.startsWith('m=')).map(l=>l.split(' ')[0]).sort().join()
  if(sections!=='m=application,m=audio,m=video')throw Error(failed)
  const fingerprints=lines.filter(l=>/^a=fingerprint:/i.test(l))
  if(!fingerprints.length || fingerprints.some(l=>!/^a=fingerprint:sha-256 ([0-9a-f]{2}:){31}[0-9a-f]{2}$/i.test(l) ||
       pin && normalize(l.split(' ')[1])!==pin))throw Error(failed)
  let count=0
  const filtered=[]
  let media=false,directed=false
  for(const line of lines) {
    if(line.startsWith('m=')){
      if(media&&!directed)throw Error(failed)
      media=/^m=(video|audio) /.test(line)
      directed=false
    }
    if(/candidate/i.test(line)&&line!=='a=end-of-candidates'){
      const clean=candidate(line)
      if(clean && count++<12)filtered.push(clean)
    } else {
      if(/^a=ice-lite/i.test(line))throw Error(failed)
      if(media && /^a=(?:sendrecv|recvonly|sendonly|inactive)/i.test(line)){
        if(directed || line!==(type==='offer'?'a=recvonly':'a=sendonly'))throw Error(failed)
        directed=true
      }
      if(/^a=rtcp:/.test(line))filtered.push('a=rtcp:9 IN IP4 0.0.0.0')
      else if(/^c=IN IP/.test(line))filtered.push('c=IN IP4 0.0.0.0')
      else if(/^o=/.test(line))filtered.push(line.replace(/ IN IP[46] .+$/,' IN IP4 127.0.0.1'))
      else filtered.push(line)
    }
  }
  if(!count||media&&!directed)throw Error(failed)
  return {type,sdp:filtered.join('\r\n')}
}

// Use a single bounded offer/answer pair. No late unvalidated trickle candidates.
async function gather(pc,type) {
  await pc.setLocalDescription(type==='offer'?await pc.createOffer():await pc.createAnswer())
  const until=performance.now()+3600
  while(pc.iceGatheringState!=='complete' && performance.now()<until && pc.signalingState!=='closed')
    await new Promise(resolve=>setTimeout(resolve,60))
  return description(pc.localDescription,type)
}
function signal(id,onOpen,onMessage,onLost) {
  const socket=new WebSocket('wss://0.peerjs.com/peerjs?'+new URLSearchParams({id,key:'peerjs',token:random()}))
  let ready=false,finished=false
  const timer=setInterval(()=>{
    if(ready && socket.readyState===1)socket.send('{"type":"HEARTBEAT"}')
  },5000)
  const timeout=setTimeout(fail,10000)
  function close(){
    finished=true
    clearInterval(timer)
    clearTimeout(timeout)
    socket.close()
  }
  function fail(){if(!finished){close();onLost()}}
  socket.onclose=fail
  socket.onmessage=({data})=>{
    if(finished||typeof data!=='string'||data.length>30000)return
    let packet
    try{packet=JSON.parse(data)}catch{return}
    if(!packet || ['ID-TAKEN','ERROR'].includes(packet.type))return fail()
    if(packet.type==='EXPIRE'){
      if(id.startsWith(prefix+'guest-'))fail()
      return
    }
    if(!ready && packet.type==='OPEN'){
      ready=true
      clearTimeout(timeout)
      Promise.resolve().then(onOpen).catch(fail)
    }else if(ready && typeof packet.src==='string' && packet.payload)onMessage(packet)
  }
  return {close,send(type,dst,payload){
    if(socket.readyState===1 && socket.bufferedAmount<65536)
      socket.send(JSON.stringify({type,dst,payload:{type:'media',...payload}}))
  }}
}
function channel(pc) {
  return pc.createDataChannel('game',{negotiated:true,id:2,ordered:false,maxRetransmits:0})
}
function send(dc,value) {
  if(dc.readyState==='open' && dc.bufferedAmount<4096)dc.send(JSON.stringify(value))
}

export function join(link,choice,events) {
  const pc=new RTCPeerConnection({iceServers})
  pc.addTransceiver('video',{direction:'recvonly'})
  pc.addTransceiver('audio',{direction:'recvonly'})
  const dc=channel(pc), stream=new MediaStream(), connectionId=random()
  let ended=false,accepted=false,mask=0,seq=0,lastFrame=performance.now(),lastHud=-1
  function close(reason){
    if(ended)return
    ended=true
    clearInterval(tick)
    ws.close()
    dc.close()
    pc.close()
    for(const t of stream.getTracks())t.stop()
    if(reason)events.end(reason)
  }
  function transmit(){send(dc,[++seq,mask])}
  const tick=setInterval(()=>{
    if(performance.now()-lastFrame>(lastHud<0?35000:6500))return close(failed)
    transmit()
  },65)
  const ws=signal(prefix+'guest-'+random(),async()=>{
    events.status('Checking the driver seat…')
    ws.send('OFFER',link.id,{connectionId,choice,sdp:await gather(pc,'offer')})
  },msg=>{
    const p=msg.payload
    if(accepted||msg.src!==link.id||msg.type!=='ANSWER'||p.connectionId!==connectionId)return
    if(p.busy)return close('Someone is driving. Try again when they exit.')
    accepted=true
    try{
      const desc=description(p.sdp,'answer',link.pin)
      events.status('Connecting to the circuit…')
      pc.setRemoteDescription(desc).catch(()=>close(failed))
    }catch{close(failed)}
  },()=>close(unavailable))
  pc.ontrack=({track})=>{stream.addTrack(track);events.media(stream)}
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')close(failed)}
  dc.onclose=()=>close('This turn has ended.')
  dc.onopen=()=>{ws.close();transmit()}
  dc.onmessage=({data})=>{
    if(typeof data!=='string'||data.length>600)return
    let frame
    try{frame=JSON.parse(data)}catch{return}
    if(ended || !Number.isInteger(frame?.seq)||frame.seq<=lastHud)return
    lastHud=frame.seq
    lastFrame=performance.now()
    events.hud(frame)
  }
  return {close:()=>close(),input(bits){
    if(!ended && Number.isInteger(bits) && bits>=0 && bits<maskLimit){mask=bits;transmit()}
  }}
}

// One temporary browser DTLS identity for the lifetime of this room. The public
// URL pins the fingerprint. No persistent key, VM login or cloud token is shared.
export async function serve(game) {
  const cert=await RTCPeerConnection.generateCertificate({name:'ECDSA',namedCurve:'P-256'})
  const pin=normalize(cert.getFingerprints().find(x=>x.algorithm==='sha-256').value)
  const room=random()
  let seat=null,dead=false,nextOffer=0,roomEnd=0
  async function release(s){
    if(s!==seat||s.closing)return
    s.closing=true
    clearInterval(s.tick)
    s.pc.close()
    game.input(0)
    const deadline=setTimeout(die,12000)
    try{
      await s.starting
      if(s.starting)await game.stop()
      seat=null
    }catch{die()}finally{clearTimeout(deadline)}
  }
  function die(){
    if(dead)return
    dead=true
    ws.close()
    if(seat)release(seat)
    game.fatal()
  }
  async function offer(msg) {
    const {choice,sdp,connectionId}=msg.payload
    if(dead||msg.type!=='OFFER'||!/^velocity-stream-v1-guest-[a-f0-9]{24}$/.test(msg.src)||
       typeof connectionId!=='string'||!/^[a-f0-9]{24}$/.test(connectionId)||!validSelection(choice))return
    if(seat || performance.now()>=roomEnd || performance.now()<nextOffer){
      ws.send('ANSWER',msg.src,{connectionId,busy:true})
      return
    }
    nextOffer=performance.now()+1000
    const desc=description(sdp,'offer')
    const pc=new RTCPeerConnection({iceServers,certificates:[cert]})
    const s=seat={pc,until:performance.now()+18000,last:performance.now(),seq:0,mask:0}
    const dc=channel(pc)
    let count=0,windowStart=s.last,frame=0
    dc.onmessage=({data})=>{
      if(s.closing)return
      const now=performance.now()
      if(now-windowStart>=1000){windowStart=now;count=0}
      if(++count>100 || typeof data!=='string'||data.length>28)return release(s)
      let input
      try{input=JSON.parse(data)}catch{return release(s)}
      if(!Array.isArray(input)||input.length!==2||!Number.isInteger(input[0])||
         input[0]<1||input[0]>1000000||!Number.isInteger(input[1])||input[1]<0||input[1]>=maskLimit)return release(s)
      if(input[0]<=s.seq)return
      s.seq=input[0]
      s.last=now
      s.mask=input[1]
      if(s.active)game.input(s.mask)
    }
    dc.onopen=async()=>{
      if(s.closing)return
      s.last=performance.now()
      s.until=s.last+30000
      try{
        s.starting=Promise.resolve(game.start({car:choice.car,track:choice.track,ai:choice.ai}))
        await s.starting
        if(s.closing)return
        s.until=roomEnd
        if(performance.now()>=roomEnd)return release(s)
        s.active=true
        game.input(s.mask)
      }catch{die()}
    }
    dc.onclose=()=>release(s)
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')release(s)}
    s.tick=setInterval(()=>{
      const now=performance.now()
      if(now>=roomEnd || now>=s.until || dc.readyState==='open' && now-s.last>4000)return release(s)
      if(!s.active)return
      if(now-s.last>250 && s.mask){s.mask=0;game.input(0)}
      send(dc,{...game.hud(),remaining:Math.ceil((s.until-now)/1000),seq:++frame})
    },50)
    try{
      await pc.setRemoteDescription(desc)
      for(const t of pc.getTransceivers()){
        const track=game.stream.getTracks().find(x=>x.kind===t.receiver.track.kind)
        t.direction='sendonly'
        await t.sender.replaceTrack(track)
      }
      const answer=await gather(pc,'answer')
      for(const sender of pc.getSenders()){
        const params=sender.getParameters()
        if(!params.encodings?.length)continue
        const video=sender.track?.kind==='video'
        params.encodings[0].maxBitrate=video?18000000:128000
        if(video){
          params.encodings[0].maxFramerate=60
          params.degradationPreference='maintain-resolution'
        }
        await sender.setParameters(params)
      }
      if(!s.closing)ws.send('ANSWER',msg.src,{connectionId,sdp:answer})
    }catch{release(s)}
  }
  const ws=signal(prefix+room,()=>{
    roomEnd=performance.now()+30*60*1000
    return game.ready('#gpu='+room+'.'+pin)
  },msg=>offer(msg).catch(()=>{}),die)
}
