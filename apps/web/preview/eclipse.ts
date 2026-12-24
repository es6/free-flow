import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { existsSync } from 'node:fs'

const width = 1280
const height = 720
const fps = 24
const duration = 24
const radius = 145
const center = Math.round(width * 0.68)
const bundled = 'C:\\Program Files\\ShareX\\ffmpeg.exe'
const ffmpeg = process.env.FFMPEG_PATH ?? (existsSync(bundled) ? bundled : 'ffmpeg')
const shadow = Buffer.from([5, 5, 9])

// A deterministic solar corona. The light field stays fixed as the Moon moves.
const sky = () => {
  const pixels = Buffer.alloc(width * height * 3)
  let seed = 173
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - center, dy = y - height / 2
      const angle = Math.atan2(dy, dx)
      const d = Math.max(0, Math.hypot(dx, dy) - radius)
      const streamers = 1 + 0.18 * Math.cos(6 * angle) + 0.1 * Math.sin(37 * angle)
        + 0.07 * Math.cos(79 * angle) + 0.04 * Math.sin(341 * angle)
      const intensity = (d === 0 ? 4 : 0) + 1.5 * Math.exp(-d / 6)
        + 0.59 * Math.exp(-d / 47) * streamers + 0.23 * Math.exp(-d / 180) * streamers
      const flare = Math.hypot(dx - 122, dy + 80)
      const light = intensity + 3.5 * Math.exp(-flare / 18) + 0.45 * Math.exp(-flare / 76)
      const dust = random() * 5 + (random() < 0.0014 ? random() * 150 : 0)
      const offset = (y * width + x) * 3
      pixels[offset] = Math.min(255, 4 + dust + 250 * light)
      pixels[offset + 1] = Math.min(255, 5 + dust + 128 * light ** 1.35)
      pixels[offset + 2] = Math.min(255, 10 + dust + 62 * light ** 1.6)
    }
  }
  return pixels
}

const frame = (background: Buffer, seconds: number) => {
  const pixels = Buffer.from(background)
  const moon = center + Math.round((seconds - duration / 2) * 28)
  const r = radius + 6
  for (let y = -r; y <= r; y++) {
    const half = Math.round(Math.sqrt(r * r - y * y))
    const row = (y + height / 2) * width
    pixels.fill(shadow, (row + moon - half) * 3, (row + Math.min(width, moon + half + 1)) * 3)
  }
  return pixels
}

function* frames() {
  const background = sky()
  for (let i = 0; i < fps * duration; i++) yield frame(background, i / fps)
}

// Encode once at preview startup. Keep only the encoded bytes in memory.
export const makePreview = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'free-flow-eclipse-'))
  const movie = join(dir, 'sample.mp4')
  const poster = join(dir, 'cover.jpg')
  try {
    const child = spawn(ffmpeg, [
      '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', width + 'x' + height,
      '-r', String(fps), '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
      '-crf', '17', '-pix_fmt', 'yuv420p', '-g', String(fps), '-movflags', '+faststart', movie,
      '-ss', '12', '-frames:v', '1', '-q:v', '2', poster,
    ], { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'], timeout: 45000 })
    const closed = once(child, 'close')
    try {
      const [[code]] = await Promise.all([closed, pipeline(frames(), child.stdin)])
      if (code !== 0) throw Error('Preview encoding failed. Check FFMPEG_PATH and libx264 support.')
    } finally {
      if (child.exitCode === null) child.kill()
      await closed
    }
    return { video: await readFile(movie), poster: await readFile(poster) }
  } finally {
    for (const file of [movie, poster]) {
      await unlink(file).catch(err => { if (err.code !== 'ENOENT') throw err })
    }
    await rmdir(dir)
  }
}
