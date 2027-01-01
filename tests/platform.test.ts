import { describe, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createNavigation, detectMode, NativeRouterOutlet } from '../src'

describe('platform and web outlet', () => {
  it('detects native and installed PWA environments', () => {
    const native = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    expect(detectMode()).toBe('native')
    native.mockReturnValue(false)
    const match = vi.fn().mockReturnValue({ matches: true })
    vi.stubGlobal('matchMedia', match)
    expect(detectMode()).toBe('native')
    match.mockReturnValue({ matches: false })
    expect(detectMode()).toBe('web')
    vi.unstubAllGlobals()
    native.mockRestore()
  })

  it('renders conventional views with configured query props in web mode', async () => {
    const Page = defineComponent({
      props: { id: String },
      setup: props => () => h('p', props.id),
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/product', name: 'product', component: Page,
        meta: { navigation: { type: 'parent', props: ['id'], instanceQuery: ['id'] } } }],
    })
    const nav = createNavigation(router, { mode: 'web' })
    await router.push('/product?id=1')
    const wrapper = mount(NativeRouterOutlet, { global: { plugins: [router, nav] } })
    await flushPromises()
    expect(wrapper.text()).toBe('1')
    await nav.push({ name: 'product', query: { id: '2' } })
    await flushPromises()
    expect(wrapper.text()).toBe('2')
    wrapper.unmount()
    nav.destroy()
  })
})

describe('nested route records', () => {
  it('renders the leaf page in native mode', async () => {
    const Page = defineComponent({ setup: () => () => h('p', 'parent') })
    const Child = defineComponent({ setup: () => () => h('p', 'child') })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/parent', name: 'parent', component: Page,
        meta: { navigation: { type: 'parent' } },
        children: [{ path: 'child', name: 'child', component: Child,
          meta: { navigation: { type: 'child', parent: 'parent' } } }],
      }],
    })
    const nav = createNavigation(router, { mode: 'native' })
    await router.push('/parent/child')
    const wrapper = mount(NativeRouterOutlet, { global: { plugins: [router, nav] } })
    await flushPromises()
    expect(wrapper.text()).toBe('child')
    await nav.back()
    await flushPromises()
    expect(wrapper.find('[aria-hidden="true"]').exists()).toBe(false)
    expect(wrapper.text()).toBe('parent')
    wrapper.unmount()
    nav.destroy()
  })
})
