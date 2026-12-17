import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

let updated = false
const prefix = '/coffee-journal/'
const types = { '.woff': 'font/woff', '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname
  if (path === '/test-build' && request.method === 'POST') {
    updated = new URL(request.url, 'http://localhost').searchParams.get('updated') === 'yes'
    response.writeHead(204).end()
    return
  }
  const file = path.slice(prefix.length) || 'index.html'
  if (!path.startsWith(prefix) || !/^(assets\/)?[\w.-]+$/.test(file) || !types[extname(file)]) {
    response.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(new URL('../' + (updated ? 'dist-update/' : 'dist/') + file, import.meta.url))
    response.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': file === 'sw.js' ? 'no-store' : 'public, max-age=600' }).end(body)
  } catch {
    response.writeHead(404).end()
  }
}).listen(4179, '127.0.0.1')
