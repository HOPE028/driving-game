import api from './worker.js'
import { geometryRanges } from '../model-loading.js'

// The Raptor is larger than one static asset. The four asset boundaries
// line up with the original views. Only the two exact ranges used by the
// loader take a shortcut. Never pass client headers or paths to ASSETS.
async function raptor(request, assets) {
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, {status:405, headers:{Allow:'GET, HEAD'}})
  const headers = {
    'Content-Type':'model/gltf-binary',
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':'public, max-age=3600',
    'Cross-Origin-Resource-Policy':'same-origin',
    'Vary':'Range'
  }
  const load = n => assets.fetch(new URL('/models/raptor.part' + n, request.url), {method:request.method})
  const {size,indexEnd,start,end} = geometryRanges['sketchfab-raptor']
  if (request.method === 'GET' && !request.headers.has('If-Range')) {
    const range = request.headers.get('Range')
    for (const [n,from,to] of [[1,0,indexEnd],[3,start,end]]) {
      if (range !== `bytes=${from}-${to-1}`) continue
      const piece = await load(n)
      if (piece.status !== 200) return new Response(null, {status:502})
      headers['Content-Range'] = `bytes ${from}-${to-1}/${size}`
      return new Response(piece.body, {status:206,headers})
    }
  }
  const parts = await Promise.all([1,2,3,4].map(load))
  if (parts.some(part => part.status !== 200)) return new Response(null, {status:502})
  if (request.method === 'HEAD') return new Response(null, {headers})
  const stream = typeof FixedLengthStream !== 'undefined'
    ? new FixedLengthStream(size) : new TransformStream()
  async function join() {
    for (const [i,part] of parts.entries())
      await part.body.pipeTo(stream.writable, {preventClose:i < parts.length-1})
  }
  join().catch(() => {
    for (const part of parts) part.body.cancel().catch(() => {})
  })
  return new Response(stream.readable, {headers})
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.origin !== env.ORIGIN || url.protocol !== 'https:') return new Response(null, {status:403})
    if (url.pathname === '/models/raptor.glb') return raptor(request, env.ASSETS)
    if (!url.pathname.startsWith('/api/velocity/')) return new Response(null, {status:404})
    const ip = request.headers.get('cf-connecting-ip')
    if (ip && !(await env.REQUESTS.limit({key:'velocity:' + ip})).success)
      return Response.json({error:'Too many requests. Try again later.'},
        {status:429, headers:{'Cache-Control':'no-store', 'Retry-After':'60'}})
    return api.fetch(request, env)
  }
}
