import {
  cloneVNode, computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, provide,
  ref, watch, type PropType,
} from 'vue'
import { RouterView, routeLocationKey, viewDepthKey, type RouteLocationNormalizedLoaded } from 'vue-router'
import { navigationKey, viewKey } from './context.js'
import { useNativeRouter } from './navigation.js'
import { viewProps } from './identity.js'
import type { CachedView } from './cache.js'
import type { StackEntry, ViewEvent } from './types.js'

const ViewFrame = defineComponent({
  name: 'NavigationViewFrame',
  props: {
    view: { type: Object as PropType<CachedView>, required: true },
    active: Boolean,
    leaving: Boolean,
    register: { type: Function as PropType<(key: string, el: HTMLElement | null) => void>, required: true },
  },
  setup(props) {
    const element = ref<HTMLElement | null>(null)
    provide(viewKey, props.view)
    // A native page renders the leaf record, even when records are nested.
    provide(viewDepthKey, computed(() => Math.max(0, props.view.entry.value.route.matched.length - 1)))
    // Each cached page sees its own route, even while another page is active.
    const localRoute = {} as RouteLocationNormalizedLoaded
    for (const key of Object.keys(props.view.entry.value.route) as (keyof RouteLocationNormalizedLoaded)[]) {
      Object.defineProperty(localRoute, key, { enumerable: true, get: () => props.view.entry.value.route[key] })
    }
    provide(routeLocationKey, localRoute)
    onMounted(() => props.register(props.view.key, element.value))
    onBeforeUnmount(() => props.register(props.view.key, null))
    return () => h('div', {
      ref: element,
      'data-navigation-view': props.view.key,
      'aria-hidden': props.active ? undefined : 'true',
      inert: props.active ? undefined : '',
      style: {
        display: props.active || props.leaving ? undefined : 'none',
        position: props.leaving && !props.active ? 'absolute' : 'relative',
        inset: props.leaving && !props.active ? '0' : undefined,
        pointerEvents: props.active ? undefined : 'none',
      },
    }, [
      h(RouterView, { route: props.view.entry.value.route }, {
        default: ({ Component }: { Component: Parameters<typeof cloneVNode>[0] | undefined }) =>
          Component ? cloneVNode(Component, viewProps(props.view.entry.value.route)) : null,
      }),
    ])
  },
})

export const NativeRouterOutlet = defineComponent({
  name: 'NativeRouterOutlet',
  setup() {
    const navigation = useNativeRouter()
    if (navigation.mode === 'web') return () => h(RouterView, null, {
      default: ({ Component }: { Component: Parameters<typeof cloneVNode>[0] | undefined }) =>
        Component ? cloneVNode(Component, viewProps(navigation.getCurrentRoute())) : null,
    })
    const detach = navigation.attachOutlet()
    const elements = new Map<string, HTMLElement>()
    const leavingKey = ref<string | null>(null)
    let mounted = false
    let running: AbortController | null = null
    let complete: (() => void) | null = null
    const register = (key: string, el: HTMLElement | null) => {
      if (el) elements.set(key, el)
      else elements.delete(key)
    }
    const emit = (key: string | undefined, event: ViewEvent) => {
      if (!key) return
      const view = navigation.cache.views.value.find(item => item.key === key)
      if (view) for (const callback of [...view.hooks[event]]) {
        try { callback() } catch (error) { console.error(error) }
      }
    }
    const transition = async (to: StackEntry | null, from: StackEntry | null) => {
      running?.abort()
      running = null
      complete?.()
      if (!to) return
      const controller = new AbortController()
      running = controller
      leavingKey.value = from?.key ?? null
      await nextTick()
      if (controller.signal.aborted) return
      const entering = elements.get(to.key)
      if (!entering) { navigation.finishTransition(); return }
      emit(from?.key, 'willLeave')
      emit(to.key, 'willEnter')
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        emit(from?.key, 'didLeave')
        emit(to.key, 'didEnter')
        if (running === controller) {
          leavingKey.value = null
          complete = null
          navigation.finishTransition()
        }
      }
      complete = finish
      try {
        if (from && from.key !== to.key) await navigation.animator({
          entering, leaving: elements.get(from.key) ?? null,
          direction: navigation.direction.value, signal: controller.signal,
        })
      } catch (error) {
        if (!controller.signal.aborted) console.error(error)
      } finally { finish() }
    }
    watch(navigation.current, (to, from) => {
      if (mounted) void transition(to, from)
    }, { flush: 'sync' })
    onMounted(() => {
      mounted = true
      void transition(navigation.current.value, null)
    })
    onBeforeUnmount(() => {
      mounted = false
      running?.abort()
      running = null
      complete?.()
      detach()
    })
    return () => h('div', { style: { position: 'relative', minHeight: '100%' } },
      navigation.cache.views.value.map(view => h(ViewFrame, {
        key: view.key, view, register,
        active: navigation.current.value?.key === view.key,
        leaving: leavingKey.value === view.key,
      })),
    )
  },
})
