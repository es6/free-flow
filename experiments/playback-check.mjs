// A repeatable comparison of HTTP and media checks, restricted to synthetic loopback data.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const ffmpeg = process.argv[2] ?? 'C:\\Program Files\\ShareX\\ffmpeg.exe'
const exec = promisify(execFile)
const dir = await mkdtemp(join(tmpdir(), 'free-flow-check-'))
const fixture = join(dir, 'sample.mp4')
const run = args => exec(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args],
  { cwd: dir, windowsHide: true, timeout: 15000 })

async function decode(url, seconds) {
  try {
    const { stdout } = await run([
      '-ss', String(seconds), '-i', url, '-t', '0.5', '-map', '0:v:0', '-map', '0:a:0',
      '-f', 'framecrc', 'pipe:1'
    ])
    // Demuxing can succeed with zero decoded frames. Require actual output from both streams.
    return /^0,/m.test(stdout) && /^1,/m.test(stdout)
  } catch (error) {
    if (error.killed || typeof error.code !== 'number') throw error
    return false
  }
}

const samples = new Map()
const server = createServer((req, res) => {
  const bytes = samples.get(req.url)
  if (!bytes || !['HEAD', 'GET'].includes(req.method)) {
    res.writeHead(404).end()
    return
  }
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1
  if (start > end) {
    res.writeHead(416).end()
    return
  }
  res.setHeader('Content-Type', 'video/mp4')
  res.setHeader('Content-Length', end - start + 1)
  res.setHeader('Accept-Ranges', 'bytes')
  if (range) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + bytes.length)
  res.writeHead(range ? 206 : 200)
  res.end(req.method === 'HEAD' ? undefined : bytes.subarray(start, end + 1))
})

try {
  await run([
    '-n', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=8',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8',
    '-c:v', 'libx264', '-preset', 'veryfast', '-g', '24', '-c:a', 'aac',
    '-movflags', '+faststart', fixture
  ])
  const file = await readFile(fixture)
  samples.set('/complete', file)
  samples.set('/truncated', file.subarray(0, Math.floor(file.length / 2)))
  samples.set('/error-page', Buffer.from('<html>Temporarily unavailable</html>'))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const results = []
  for (const path of samples.keys()) {
    const url = 'http://127.0.0.1:' + server.address().port + path
    const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(3000) })
    results.push({ path, status: head.status, start: await decode(url, 0), seek6s: await decode(url, 6) })
  }
  console.table(results)
  assert.deepEqual(results.map(r => [r.status, r.start, r.seek6s]), [
    [200, true, true], [200, true, false], [200, false, false]
  ])
} finally {
  if (server.listening) {
    server.close()
    server.closeAllConnections()
  }
  await unlink(fixture).catch(error => { if (error.code !== 'ENOENT') throw error })
  await rmdir(dir)
}
