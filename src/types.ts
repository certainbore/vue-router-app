import type { RouteLocationNormalizedLoaded, RouteLocationRaw, RouteRecordName, Router } from 'vue-router'
import type { Ref } from 'vue'

export type NavigationMode = 'native' | 'web' | 'auto'
export type Direction = 'forward' | 'back' | 'switch' | 'replace'
export type ViewEvent = 'willEnter' | 'didEnter' | 'willLeave' | 'didLeave'
export interface NavigationMeta {
  type: 'parent' | 'child'
  parent?: string | symbol
  instanceParams?: string[]
  instanceQuery?: string[]
  props?: string[]
}
declare module 'vue-router' {
  interface RouteMeta {
    navigation?: NavigationMeta
  }
}
export interface StackEntry {
  id: number
  key: string
  route: RouteLocationNormalizedLoaded
}
export interface AnimationContext {
  entering: HTMLElement
  leaving: HTMLElement | null
  direction: Direction
  signal: AbortSignal
}
export type Animator = (context: AnimationContext) => void | Promise<void>
export interface NavigationOptions {
  mode?: NavigationMode
  root?: RouteLocationRaw
  maxCachedViews?: number
  animator?: Animator
}
export interface NavigationApi {
  readonly router: Router
  readonly mode: 'native' | 'web'
  readonly current: Readonly<Ref<StackEntry | null>>
  push(to: RouteLocationRaw): Promise<unknown>
  replace(to: RouteLocationRaw): Promise<unknown>
  back(): Promise<unknown>
  canBack(): boolean
  getCurrentRoute(): RouteLocationNormalizedLoaded
  getParams(): RouteLocationNormalizedLoaded['params']
  getQuery(): RouteLocationNormalizedLoaded['query']
  getRoutes(): ReturnType<Router['getRoutes']>
  getRouteName(): RouteRecordName | null | undefined
  destroy(): void
}
