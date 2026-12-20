import api from './worker.js'

// Both original models exceed the single-asset limit. Serve only these
// two fixed internal paths, without cookies, ranges or client URL data.
// Stream the original byte sequence. The model loader requests it whole.
async function largeModel(request, assets, base) {
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, {status:405, headers:{Allow:'GET, HEAD'}})
  const parts = await Promise.all([1, 2].map(n =>
    assets.fetch(new URL(base + '.part' + n, request.url), {method:request.method})))
  if (parts.some(part => part.status !== 200)) return new Response(null, {status:502})
  const headers = {
    'Content-Type':'model/gltf-binary',
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':'public, max-age=3600',
    'Cross-Origin-Resource-Policy':'same-origin'
  }
  if (request.method === 'HEAD') return new Response(null, {headers})
  const lengths = parts.map(part => Number(part.headers.get('content-length')))
  const stream = lengths.every(n => n > 0) && typeof FixedLengthStream !== 'undefined'
    ? new FixedLengthStream(lengths[0] + lengths[1]) : new TransformStream()
  const [first, last] = parts
  first.body.pipeTo(stream.writable, {preventClose:true})
    .then(() => last.body.pipeTo(stream.writable))
    .catch(() => last.body.cancel().catch(() => {}))
  return new Response(stream.readable, {headers})
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.origin !== env.ORIGIN || url.protocol !== 'https:') return new Response(null, {status:403})
    if (url.pathname === '/models/raptor.glb' || url.pathname === '/models/batmobile.glb')
      return largeModel(request, env.ASSETS, url.pathname.slice(0, -4))
    if (!url.pathname.startsWith('/api/velocity/')) return new Response(null, {status:404})
    const ip = request.headers.get('cf-connecting-ip')
    if (ip && !(await env.REQUESTS.limit({key:'velocity:' + ip})).success)
      return Response.json({error:'Too many requests. Try again later.'},
        {status:429, headers:{'Cache-Control':'no-store', 'Retry-After':'60'}})
    return api.fetch(request, env)
  }
}
