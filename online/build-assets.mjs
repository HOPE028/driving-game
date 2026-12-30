// Run from the repository root with node online/build-assets.mjs.
// Build only the LAN server's public allowlist. Never publish the checkout.
import { createHash } from 'node:crypto'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { geometryRanges } from '../model-loading.js'
import { allowed, gamePage } from '../lobby-server.mjs'

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)))
const dist = join(root, 'online/dist')
const staging = join(root, 'online/build')
const MiB = 1024 * 1024

function source(name) {
  const file = join(root, name)
  const publicPath = /^(?:(?:models|previews|vendor|textures|music)\/(?:[\w-]+\/)*)?[\w-][\w.-]*$/
  const publicType = /(?:\.(?:js|css|html|glb|bin|woff2|svg|jpg|png|webp|mp3|webmanifest|md)|LICENSE)$/
  if (!publicPath.test(name) || /\.(?:test|local)\./.test(name) ||
      (!publicType.test(name) && name !== 'vendor/qrcode.mjs') ||
      realpathSync(file) !== file || !statSync(file).isFile()) {
    throw Error('Invalid public asset path: ' + name)
  }
  return file
}

// Cloudflare serves both HTML pages at extensionless URLs. Hash the
// browser's exact inline source, including import maps and whitespace.
function pageHeaders(html, paths, camera = '()') {
  const hashes = []
  for (const [,attributes,body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attributes)) continue
    const hash = createHash('sha256').update(body.replace(/\r\n?/g, '\n')).digest('base64')
    hashes.push("'sha256-" + hash + "'")
  }
  const policy = [
    "default-src 'self'", "base-uri 'none'", "frame-ancestors 'none'", "frame-src 'none'",
    "object-src 'none'", "form-action 'none'",
    "script-src 'self' 'wasm-unsafe-eval' " + hashes.join(' '),
    "style-src 'self'", "style-src-attr 'unsafe-inline'",
    "worker-src 'self' blob:", "img-src 'self' data: blob:", "media-src 'self' blob:",
    "connect-src 'self' blob: wss://0.peerjs.com wss://itty.ws"
  ].join('; ')
  return paths.map(path => `${path}
  X-Frame-Options: DENY
  Cache-Control: no-cache
  Permissions-Policy: camera=${camera}, microphone=(), geolocation=()
  Content-Security-Policy: ${policy}
`).join('')
}

if (!allowed.has('steering.html') || !allowed.has('models/raptor.glb')) throw Error('Incomplete game allowlist')
source('index.html')
const index = gamePage('<meta name="velocity-online" content="enabled">')
if (/analytics\.js|setupAnalytics|posthogToken|phc_/.test(index) || allowed.has('analytics.js')) {
  throw Error('Check production analytics isolation before building')
}
const steering = readFileSync(source('steering.html'), 'utf8')
// The public garage can embed only the account form. Reuse the dedicated
// game's markup without its bootstrap, analytics, or WebGL dependencies.
const form = index.match(/<form method="post" id="accountForm" hidden>[\s\S]*?<\/form>/)?.[0]
if (!form) throw Error('Missing driver account form')
const styles = index.match(/<link rel="stylesheet" href="(?:velocity|style|records)\.css[^"]*">/g)
if (styles?.length !== 3) throw Error('Missing driver account styles')
const account = `<!doctype html>
<html lang="en" class="accountPage">
<head>
<meta charset="utf-8">
<title>Driver account</title>
${styles.join('\n')}
<script type="module" src="/account-frame.js?v=accounts3"></script>
</head>
<body id="profilePanel">${form}</body>
</html>`
const accountHeaders = ['/account','/account/','/account.html'].map(path => `${path}
  Cache-Control: no-cache
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'none'; frame-ancestors https://hope028.github.io; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'self'; connect-src 'self'
`).join('')
const headers = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
` + pageHeaders(index, ['/', '/index', '/index.html']) +
  pageHeaders(steering, ['/steering', '/steering/', '/steering.html'], '(self)') + accountHeaders

mkdirSync(staging, {recursive:true})
if (realpathSync(staging) !== staging) throw Error('Unexpected build directory symlink')
const output = mkdtempSync(join(staging, 'assets-'))
writeFileSync(join(output, 'index.html'), index, {flag:'wx'})
writeFileSync(join(output, 'account.html'), account, {flag:'wx'})
writeFileSync(join(output, '_headers'), headers, {flag:'wx'})
for (const name of allowed) {
  const input = source(name), target = join(output, name)
  mkdirSync(dirname(target), {recursive:true})
  if (name === 'models/raptor.glb') {
    // Keep both ranges used by the garage in their own original pieces.
    const bytes = readFileSync(input)
    const {size,indexEnd,start,end} = geometryRanges['sketchfab-raptor']
    const offsets = [0,indexEnd,start,end,size]
    if (bytes.length !== size) throw Error('Check the Raptor asset layout')
    for (let n=1; n<offsets.length; n++) {
      const part = bytes.subarray(offsets[n-1],offsets[n])
      if (!part.length || part.length > 25 * MiB) throw Error('Check the Raptor asset split')
      writeFileSync(join(output, 'models/raptor.part'+n), part, {flag:'wx'})
    }
  } else {
    if (statSync(input).size > 25 * MiB) throw Error('Oversized static asset: ' + name)
    copyFileSync(input, target, constants.COPYFILE_EXCL)
  }
}

// Publish a fresh tree only after every asset has been prepared. Keep
// previous builds outside the upload directory, including any stale files.
if (existsSync(dist)) {
  if (!lstatSync(dist).isDirectory()) throw Error('Expected a directory at online/dist')
  const previous = join(mkdtempSync(join(staging, 'previous-')), 'dist')
  renameSync(dist, previous)
  try { renameSync(output, dist) }
  catch (error) { renameSync(previous, dist); throw error }
} else renameSync(output, dist)
console.log('Prepared Velocity static assets in online/dist/')
