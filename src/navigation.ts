import { Capacitor } from '@capacitor/core'
import { inject, shallowRef, type App } from 'vue'
import type { RouteLocationNormalizedLoaded, RouteLocationRaw, Router } from 'vue-router'
import { NavigationStack } from './stack.js'
import { ViewCache } from './cache.js'
import { navigationKey } from './context.js'
import { defaultAnimator } from './animation.js'
import type { Direction, NavigationApi, NavigationOptions, StackEntry } from './types.js'

export const DEFAULT_MAX_CACHED_VIEWS = 50

export function detectMode(): 'native' | 'web' {
  if (Capacitor.isNativePlatform()) return 'native'
  if (typeof window !== 'undefined') {
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    if (standalone) return 'native'
  }
  return 'web'
}

type Intent = { kind: 'push' | 'replace' | 'back'; target: string }

export class NavigationController implements NavigationApi {
  readonly mode: 'native' | 'web'
  readonly current = shallowRef<StackEntry | null>(null)
  readonly direction = shallowRef<Direction>('replace')
  readonly cache: ViewCache
  readonly stack: NavigationStack
  readonly animator
  private intent: Intent | null = null
  private popDelta: number | null = null
  private restoringPath: string | null = null
  private outlets = 0
  private serial = 0
  private webDepth = 0
  private historyPaths: string[] = []
  private historyIndex = -1
  private queue: Promise<unknown> = Promise.resolve()
  private cleanups: (() => void)[] = []

  constructor(readonly router: Router, private options: NavigationOptions = {}) {
    this.mode = options.mode === 'auto' || !options.mode ? detectMode() : options.mode
    const limit = options.maxCachedViews ?? DEFAULT_MAX_CACHED_VIEWS
    if (!Number.isInteger(limit) || limit < 1) throw new Error('maxCachedViews must be a positive integer')
    this.cache = new ViewCache(limit)
    this.animator = options.animator ?? defaultAnimator
    this.stack = new NavigationStack(to => router.resolve(to) as RouteLocationNormalizedLoaded)
    this.cleanups.push(router.options.history.listen((_to, _from, info) => {
      this.popDelta = info.delta
    }))
    this.cleanups.push(router.beforeEach(to => {
      if (this.mode !== 'native' || this.intent?.kind === 'back' || this.popDelta !== null) return
      const restored = this.stack.restoredParent(to as RouteLocationNormalizedLoaded)
      if (restored && restored.route.fullPath !== to.fullPath) {
        this.restoringPath = restored.route.fullPath
        return restored.route.fullPath
      }
    }))
    this.cleanups.push(router.afterEach((to, _from, failure) => {
      const delta = this.popDelta
      this.popDelta = null
      const restoring = this.restoringPath === to.fullPath
      this.restoringPath = null
      if (!failure) {
        this.trackHistory(to.fullPath, delta)
        this.commit(to as RouteLocationNormalizedLoaded, delta, restoring)
      }
    }))
    const initial = router.currentRoute.value
    if (initial.matched.length) {
      this.trackHistory(initial.fullPath, null)
      this.commit(initial, null)
    }
  }

  install(app: App): void { app.provide(navigationKey, this) }

  private trackHistory(path: string, delta: number | null): void {
    if (delta !== null && this.historyIndex >= 0) {
      this.historyIndex = Math.max(0, Math.min(this.historyPaths.length - 1, this.historyIndex + delta))
      this.historyPaths[this.historyIndex] = path
    } else if ((this.intent?.kind === 'replace' || this.intent?.kind === 'back') && this.historyIndex >= 0) {
      this.historyPaths[this.historyIndex] = path
    } else {
      this.historyPaths.splice(this.historyIndex + 1)
      this.historyPaths.push(path)
      this.historyIndex = this.historyPaths.length - 1
    }
  }

  private commit(route: RouteLocationNormalizedLoaded, delta: number | null, restoring = false): void {
    if (this.mode === 'web') {
      if (delta !== null) this.webDepth = Math.max(0, this.webDepth + delta)
      else if (this.current.value && this.intent?.kind !== 'replace') this.webDepth++
      this.current.value = { id: ++this.serial, key: route.fullPath, route }
      return
    }
    const previous = this.current.value
    const previousParent = this.stack.parentEntries.at(-1)?.key
    let direction: Direction = 'forward'
    if (!previous) {
      const root = this.options.root ? this.router.resolve(this.options.root) as RouteLocationNormalizedLoaded : undefined
      this.stack.initialize(route, root)
      direction = 'replace'
    } else if (this.intent?.kind === 'back' && this.stack.previous?.route.fullPath === route.fullPath) {
      this.stack.pop()
      direction = 'back'
    } else if (delta !== null && delta < 0 && this.stack.rewind(route)) {
      direction = 'back'
    } else {
      if (restoring) {
        if (this.intent?.kind === 'replace' && this.stack.previous) this.stack.pop()
        this.stack.restore(route)
      }
      else if (this.intent?.kind === 'replace') this.stack.replace(route)
      else this.stack.visit(route)
      const nextParent = this.stack.parentEntries.at(-1)?.key
      direction = this.intent?.kind === 'replace' ? 'replace' :
        previousParent !== nextParent ? 'switch' : 'forward'
    }
    const active = this.stack.active
    if (!active) return
    // Keep the final URL's snapshot, including query changes.
    if (active.route.fullPath === route.fullPath) active.route = route
    this.cache.touch(active)
    this.direction.value = direction
    this.current.value = active
    if (!this.outlets) this.cache.trim([active.key], this.stack.retainedKeys)
  }

  attachOutlet(): () => void {
    this.outlets++
    return () => { this.outlets = Math.max(0, this.outlets - 1); this.finishTransition() }
  }

  finishTransition(): void {
    this.cache.trim(this.current.value ? [this.current.value.key] : [], this.stack.retainedKeys)
  }

  private enqueue(operation: () => Promise<unknown>): Promise<unknown> {
    const next = this.queue.then(operation, operation)
    this.queue = next.catch(() => undefined)
    return next
  }

  private navigate(to: RouteLocationRaw, kind: Intent['kind']): Promise<unknown> {
    return this.enqueue(async () => {
      const target = this.router.resolve(to).fullPath
      this.intent = { kind, target }
      try {
        return await (kind === 'push' ? this.router.push(to) : this.router.replace(to))
      } finally { this.intent = null }
    })
  }

  push(to: RouteLocationRaw): Promise<unknown> { return this.navigate(to, 'push') }
  replace(to: RouteLocationRaw): Promise<unknown> { return this.navigate(to, 'replace') }
  back(): Promise<unknown> {
    if (this.mode === 'web') {
      if (this.canBack()) this.router.back()
      return Promise.resolve()
    }
    return this.enqueue(async () => {
      const previous = this.stack.previous
      if (!previous) return
      this.intent = { kind: 'back', target: previous.route.fullPath }
      try {
        const index = this.historyPaths.slice(0, this.historyIndex).lastIndexOf(previous.route.fullPath)
        if (index >= 0 && index === this.historyIndex - 1) {
          return await new Promise<unknown>(resolve => {
            const remove = this.router.afterEach((_to, _from, failure) => {
              remove()
              resolve(failure)
            })
            this.router.go(index - this.historyIndex)
          })
        }
        return await this.router.replace(previous.route.fullPath)
      }
      finally { this.intent = null }
    })
  }

  canBack(): boolean { return this.mode === 'native' ? !!this.stack.previous : this.webDepth > 0 }
  getCurrentRoute() { return this.router.currentRoute.value }
  getParams() { return this.getCurrentRoute().params }
  getQuery() { return this.getCurrentRoute().query }
  getRoutes() { return this.router.getRoutes() }
  getRouteName() { return this.getCurrentRoute().name }

  destroy(): void {
    this.cleanups.splice(0).forEach(cleanup => cleanup())
    this.cache.clear()
  }
}

export function createNavigation(router: Router, options?: NavigationOptions): NavigationController {
  return new NavigationController(router, options)
}

export function useNativeRouter(): NavigationController {
  const navigation = inject(navigationKey)
  if (!navigation) throw new Error('Install createNavigation(router) before using useNativeRouter()')
  return navigation
}
