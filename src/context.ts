import type { InjectionKey } from 'vue'
import type { CachedView } from './cache.js'
import type { NavigationController } from './navigation.js'

export const navigationKey: InjectionKey<NavigationController> = Symbol('vue-router-app')
export const viewKey: InjectionKey<CachedView> = Symbol('vue-router-app-view')
