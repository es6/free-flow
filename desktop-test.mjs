// Node 18+. Synthetic video only. All HTTP traffic is on 127.0.0.1.
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile, unlink, rmdir, access } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import assert from 'node:assert/strict'

const ff = process.argv[2] || 'C:\\Program Files\\ShareX\\ffmpeg.exe'
await access(ff)
const dir = await mkdtemp(join(tmpdir(), 'free-flow-lab-'))
const movie = 'test.mkv', sub = 'test.en.srt'
const track = '1\n00:00:00,100 --> 00:00:06,000\nFirst English cue\n\n2\n00:00:06,200 --> 00:00:11,900\nSecond English cue\n'

async function run(args) {
  const proc = spawn(ff, ['-hide_banner', '-nostdin', '-n', '-v', 'error', ...args], {
    cwd: dir, windowsHide: true, stdio: ['ignore','pipe','pipe']
  })
  let stdout = '', stderr = ''
  proc.stdout.on('data', chunk => { stdout += chunk })
  proc.stderr.on('data', chunk => { stderr += chunk })
  const timer = setTimeout(() => proc.kill(), 120000)
  try {
    const [code] = await once(proc, 'close')
    if (code !== 0) throw Error(stderr || 'FFmpeg failed or timed out')
    return stdout
  } finally { clearTimeout(timer) }
}

async function testStreams(n, burn) {
  const filter = 'scale_cuda=1920:1080:format=nv12' +
    (burn ? ',hwdownload,format=nv12,format=yuv420p,subtitles=' + sub : '')
  const start = performance.now()
  const tasks = Array.from({length:n}, () => run([
    '-stream_loop','4','-hwaccel','cuda','-hwaccel_output_format','cuda','-i',movie,
    '-map','0:v:0','-vf',filter,'-c:v','h264_nvenc','-preset','p4','-b:v','8M',
    '-progress','pipe:1','-nostats','-f','null','-'
  ]))
  const results = await Promise.allSettled(tasks)
  const seconds = (performance.now()-start)/1000
  const rates = results.map(result => {
    if (result.status === 'rejected') throw result.reason
    assert.match(result.value, /^frame=1440\s*$/m)
    return [...result.value.matchAll(/^speed=\s*([\d.]+)x/gm)].at(-1)?.[1]
  })
  console.log(n, burn ? 'SRT burn-in' : 'plain', '60 s per job, elapsed', seconds.toFixed(2), 's, FFmpeg speed', rates)
}

async function testReads() {
  const video = await readFile(join(dir,movie))
  const captions = Buffer.from(track)
  const stats = new Map()
  const server = createServer((req,res) => {
    const log = stats.get(req.url)
    if (!log || req.method !== 'GET') { res.writeHead(404).end(); return }
    const bytes = req.url.endsWith('.srt') ? captions : video
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    const a = range ? Number(range[1]) : 0
    const b = range?.[2] ? Math.min(Number(range[2]),bytes.length-1) : bytes.length-1
    if (a>b) { res.writeHead(416).end(); return }
    log.starts.push(a)
    res.setHeader('Accept-Ranges','bytes')
    res.setHeader('Content-Length',b-a+1)
    if (range) res.setHeader('Content-Range','bytes '+a+'-'+b+'/'+bytes.length)
    res.writeHead(range ? 206 : 200)
    let pos=a
    // Pace writes so a closed connection stops the simulated source promptly.
    function send() {
      if (res.destroyed) return
      const chunk=bytes.subarray(pos, Math.min(b+1,pos+32768))
      log.queued+=chunk.length
      pos+=chunk.length
      const ok=res.write(chunk)
      if (pos>b) res.end()
      else if (ok) setTimeout(send,1)
      else res.once('drain',send)
    }
    send()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    console.log('Movie bytes',video.length,'SRT bytes',captions.length)
    for (const name of ['seek.mkv','embedded.mkv','external.srt']) {
      const url = 'http://127.0.0.1:'+server.address().port+'/'+name
      const log = {queued:0,starts:[]}
      stats.set('/'+name,log)
      if (name==='seek.mkv') {
        const frame = await run(['-ss','9','-i',url,'-map','0:v:0','-frames:v','1','-f','framemd5','-'])
        assert.match(frame,/^0,/m)
      } else {
        const srt=await run(['-i',url,'-map','0:s:0','-c:s','srt','-f','srt','-'])
        assert.ok(srt.includes('First English cue') && srt.includes('Second English cue'))
      }
      console.log(name,'body bytes queued',log.queued,'request offsets',log.starts)
    }
  } finally { server.close(); server.closeAllConnections() }
}

try {
  await writeFile(join(dir,sub),track,{flag:'wx'})
  await run(['-f','lavfi','-i','testsrc2=size=3840x2160:rate=24:duration=12','-i',sub,
    '-map','0:v','-map','1:s','-c:v','hevc_nvenc','-preset','p4','-pix_fmt','p010le',
    '-profile:v','main10','-b:v','30M','-g','48','-c:s','srt','-metadata:s:s:0','language=eng',movie])
  await testReads()
  await testStreams(1,false)
  await testStreams(1,true)
  await testStreams(3,true)
} finally {
  for (const file of [movie,sub]) {
    try { await unlink(join(dir,file)) } catch(e) { if(e.code!=='ENOENT') throw e }
  }
  await rmdir(dir)
}
