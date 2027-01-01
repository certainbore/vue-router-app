import { inject, onScopeDispose } from 'vue'
import { viewKey } from './context.js'
import type { ViewCallback } from './cache.js'
import type { ViewEvent } from './types.js'

function register(event: ViewEvent, callback: ViewCallback): void {
  const view = inject(viewKey, null)
  // Web mode uses the regular RouterView and has no native view lifecycle.
  if (!view) return
  view.hooks[event].add(callback)
  onScopeDispose(() => view.hooks[event].delete(callback))
}

export const onViewWillEnter = (callback: ViewCallback) => register('willEnter', callback)
export const onViewDidEnter = (callback: ViewCallback) => register('didEnter', callback)
export const onViewWillLeave = (callback: ViewCallback) => register('willLeave', callback)
export const onViewDidLeave = (callback: ViewCallback) => register('didLeave', callback)
