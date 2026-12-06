import { cpSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const assets = resolve('node_modules/cesium/Build/Cesium')
const directories = ['Assets', 'ThirdParty', 'Widgets', 'Workers']

export default defineConfig({
  base: './',
  define: { CESIUM_BASE_URL: JSON.stringify('./cesium/') },
  plugins: [{
    name: 'cesium-assets',
    configResolved() {
      cpSync(resolve('node_modules/flag-icons/flags/4x3'), resolve('public/flags'), { recursive: true })
      cpSync(resolve('node_modules/flag-icons/LICENSE'), resolve('public/flags/LICENSE'))
      for (const directory of directories) {
        cpSync(resolve(assets, directory), resolve('public/cesium', directory), {
          recursive: true,
        })
      }
    },
  }],
})
