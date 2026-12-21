import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const port = Number(process.env.PORT) || 3000
const host = '0.0.0.0'
const pages = new Map([
  ['/', 'AEGIS.html'],
  ['/index.html', 'AEGIS.html'],
  ['/AEGIS.html', 'AEGIS.html'],
  ['/lab', 'Motion Lab.html'],
  ['/Motion%20Lab.html', 'Motion Lab.html']
])

const server = createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0]
  if (path === '/favicon.ico') {
    return res.writeHead(204).end()
  }
  const name = pages.get(path)
  if (!name || !['GET', 'HEAD'].includes(req.method)) {
    return res.writeHead(404).end()
  }
  try {
    const data = await readFile(new URL('./dist/' + name, import.meta.url))
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': data.length,
      'Cache-Control': 'no-store'
    })
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch {
    res.writeHead(503).end('Build the game first with npm run build.')
  }
})

server.listen(port, host, () => {
  console.log(`AEGIS server listening on http://${host}:${port}/   Motion Lab /lab`)
})
