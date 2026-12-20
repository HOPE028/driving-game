// Development only. Use the real Worker handler, a disposable SQLite
// database and the same static asset allowlist as the LAN lobby.
import { once } from 'node:events'
import { createServer } from 'node:http'
import { gamePage, serve } from '../lobby-server.mjs'
import { localDatabase } from './local-db.mjs'
import worker from './worker.js'

const loopback = '127.0.0.1'
const html = gamePage('<meta name="velocity-online" content="enabled">')

export async function localServer(db, port = 0) {
  const server = createServer(async (req, res) => {
    const host = loopback + ':' + req.socket.localPort
    if (req.headers.host !== host) return res.writeHead(403).end()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    if (!req.url.startsWith('/api/velocity/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
      return serve(req.url.split('?')[0].slice(1), res, req.headers.range, html)
    }

    const origin = 'http://' + host
    try {
      const request = new Request(origin + req.url, {
        method: req.method,
        headers: {...req.headers, 'cf-connecting-ip': req.socket.remoteAddress},
        body: req.method === 'POST' ? req : undefined,
        duplex: 'half'
      })
      const response = await worker.fetch(request, { DB: db, ORIGIN: origin })
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  server.listen(port, loopback)
  await once(server, 'listening')
  return server
}

if (import.meta.main) {
  const server = await localServer(localDatabase(), Number(process.env.PORT ?? 8087))
  console.log('Velocity at http://127.0.0.1:' + server.address().port + '/')
  console.log('Use test accounts only. All online data disappears when this server stops.')
}
