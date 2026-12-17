import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { strict: { type: 'boolean' } } })
const server = await createServer({
  configFile: false,
  plugins: [vue()],
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
})
try {
  const { audit } = await server.ssrLoadModule('/tests/handoff.ts')
  const report = await audit()
  console.log(JSON.stringify({ scenario: '退回后的补充资格', ...report, strict: !!values.strict }))
  if (report.failed) {
    console.error('发现退回后的办理提示或入口问题。核对待办、详情与授权，按实际产品约定复核。')
    if (values.strict) process.exitCode = 1
  }
} finally {
  await server.close()
}
