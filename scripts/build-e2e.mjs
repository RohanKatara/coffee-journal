import { build } from 'vite'

process.env.COFFEE_BASE = '/coffee-journal/'
await build()
process.env.COFFEE_BUILD = 'updated'
await build({ build: { outDir: 'dist-update' }, define: { 'import.meta.env.COFFEE_TEST': JSON.stringify('updated') } })
