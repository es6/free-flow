import react from '@vitejs/plugin-react'
import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import { makePreview } from './preview/eclipse.ts'

const serveFixture = async (server: ViteDevServer | PreviewServer) => {
  const { video, poster } = await makePreview()
  server.middlewares.use('/fixture', (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.url === '/poster.jpg') {
      res.setHeader('Content-Type', 'image/jpeg')
      return res.end(poster)
    }
    res.setHeader('Content-Type', 'video/mp4')
    // A misleading success, like the failure in experiments/playback-check.mjs.
    if (req.url === '/primary.mp4') return res.end('<html>Temporarily unavailable</html>')
    if (req.url !== '/backup.mp4') return res.writeHead(404).end()

    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    const first = range ? Number(range[1]) : 0
    const last = Math.min(Number(range?.[2] || video.length - 1), video.length - 1)
    if (first > last) return res.writeHead(416).end()
    if (range) res.setHeader('Content-Range', 'bytes ' + first + '-' + last + '/' + video.length)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Content-Length', last - first + 1)
    res.writeHead(range ? 206 : 200)
    res.end(req.method === 'HEAD' ? undefined : video.subarray(first, last + 1))
  })
}

export default defineConfig({
  // The preview middleware generates the poster at startup.
  build: { rolldownOptions: { external: ['/fixture/poster.jpg'] } },
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.FREE_FLOW_API_PORT ?? '3817') },
  },
  preview: { host: '127.0.0.1' },
  plugins: [react(), {
    name: 'local-playback-fixture',
    configureServer: serveFixture,
    configurePreviewServer: serveFixture,
  }],
})
