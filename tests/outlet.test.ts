import { afterEach, describe, expect, it } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import type { Animator } from '../src'
import { createMemoryHistory, createRouter, useRoute } from 'vue-router'
import {
  createNavigation, NativeRouterOutlet, onViewWillEnter, onViewDidEnter,
  onViewWillLeave, onViewDidLeave,
} from '../src'

const wrappers: VueWrapper[] = []
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()) })
async function setup(limit = 50, animator?: Animator) {
  const mounts: string[] = []
  const events: string[] = []
  const Page = defineComponent({
    props: { id: String },
    setup(props) {
      const route = useRoute()
      const id = props.id ?? 'home'
      mounts.push(id)
      onViewWillEnter(() => events.push('willEnter:' + id))
      onViewDidEnter(() => events.push('didEnter:' + id))
      onViewWillLeave(() => events.push('willLeave:' + id))
      onViewDidLeave(() => events.push('didLeave:' + id))
      return () => h('p', { 'data-page': id }, id + ':' + route.fullPath)
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/product', name: 'product', component: Page,
        meta: { navigation: { type: 'child', parent: 'home', instanceQuery: ['id'], props: ['id'] } } },
      { path: '/item/:id', name: 'item', component: Page,
        meta: { navigation: { type: 'parent', props: ['id'] } } },
    ],
  })
  const nav = createNavigation(router, { mode: 'native', root: '/', maxCachedViews: limit, animator })
  await router.push('/')
  const wrapper = mount(NativeRouterOutlet, { global: { plugins: [router, nav] }, attachTo: document.body })
  wrappers.push(wrapper)
  await flushPromises()
  const settle = async () => { await nextTick(); await flushPromises() }
  return { nav, router, wrapper, mounts, events, settle }
}
describe('native outlet', () => {
  it('shares instances for repeated identities while retaining distinct entries and local routes', async () => {
    const { nav, wrapper, mounts, events, settle } = await setup()
    await nav.push({ name: 'product', query: { id: '1' } }); await settle()
    await nav.push({ name: 'product', query: { id: '2' } }); await settle()
    await nav.push({ name: 'product', query: { id: '1' } }); await settle()
    expect(nav.stack.childEntries).toHaveLength(3)
    expect(mounts.filter(id => id === '1')).toHaveLength(1)
    expect(mounts.filter(id => id === '2')).toHaveLength(1)
    expect(wrapper.find('[data-page="2"]').text()).toBe('2:/product?id=2')
    expect(events.filter(event => event === 'willEnter:1')).toHaveLength(2)
    await nav.back(); await settle()
    expect(nav.getQuery().id).toBe('2')
    nav.destroy()
  })
  it('rebuilds evicted views without losing the history', async () => {
    const { nav, mounts, settle } = await setup(2)
    for (const id of ['1', '2', '3']) {
      await nav.push({ name: 'product', query: { id } }); await settle()
    }
    expect(nav.cache.views.value.length).toBeLessThanOrEqual(2)
    expect(nav.stack.childEntries).toHaveLength(3)
    await nav.back(); await settle()
    await nav.back(); await settle()
    expect(nav.getQuery().id).toBe('1')
    expect(mounts.filter(id => id === '1')).toHaveLength(2)
    nav.destroy()
  })
  it('passes path parameters as props', async () => {
    const { nav, wrapper, settle } = await setup()
    await nav.push({ name: 'item', params: { id: '42' } }); await settle()
    expect(wrapper.find('[data-page="42"]').text()).toBe('42:/item/42')
    nav.destroy()
  })
})

describe('custom transitions', () => {
  it('keeps both views until the animation completes and cancels superseded transitions', async () => {
    const signals: AbortSignal[] = []
    const finishes: (() => void)[] = []
    const { nav, settle } = await setup(1, ({ signal }) => {
      signals.push(signal)
      return new Promise<void>(resolve => {
        finishes.push(resolve)
        signal.addEventListener('abort', () => resolve(), { once: true })
      })
    })
    await nav.push({ name: 'product', query: { id: '1' } }); await settle()
    expect(nav.cache.views.value.length).toBe(2)
    await nav.push({ name: 'product', query: { id: '2' } }); await settle()
    expect(signals[0].aborted).toBe(true)
    finishes.at(-1)!()
    await settle()
    expect(nav.cache.views.value).toHaveLength(1)
    expect(nav.getQuery().id).toBe('2')
    nav.destroy()
  })
})

describe('view lifetime', () => {
  it('unmounts a popped view and mounts a fresh one on a later push', async () => {
    const { nav, mounts, settle } = await setup()
    await nav.push({ name: 'product', query: { id: '1' } }); await settle()
    await nav.back(); await settle()
    await nav.push({ name: 'product', query: { id: '1' } }); await settle()
    expect(mounts.filter(id => id === '1')).toHaveLength(2)
    nav.destroy()
  })
})
