import { defineConfig, type ProxyOptions } from 'vite'
import vue from '@vitejs/plugin-vue'

const target = 'http://127.0.0.1:' + Number(process.env.HUB_API_PORT || 4173)
const proxy: Record<string, ProxyOptions> = {
  '/api': {
    target,
    changeOrigin: true,
    // Only translate a verified local origin. Mark any other origin as untrusted.
    configure(server) {
      server.on('proxyReq', (out, req) => {
        const { host, origin } = req.headers
        const port = req.socket.localPort
        if (host !== 'localhost:' + port && host !== '127.0.0.1:' + port) {
          out.setHeader('Origin', 'null')
        } else if (origin) {
          out.setHeader('Origin', origin === 'http://' + host ? target : 'null')
        }
      })
    },
  },
}
export default defineConfig({
  plugins: [vue()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, cors: false, proxy },
  preview: { host: '127.0.0.1', port: 5174, strictPort: true, cors: false, proxy },
  build: { target: 'es2022' },
})
