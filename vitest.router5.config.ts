import { defineConfig, mergeConfig } from 'vitest/config'
import base from './vite.config.js'

export default mergeConfig(base, defineConfig({
  resolve: { alias: [{ find: /^vue-router$/, replacement: 'vue-router-v5' }] },
}))