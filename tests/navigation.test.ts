import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent, h } from 'vue'
import { createNavigation } from '../src'

const Page = defineComponent({ setup: () => () => h('div', 'page') })
function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      ...['A', 'B', 'C', 'D'].map(name => ({
        path: '/' + name.toLowerCase(), name, component: Page,
        meta: { navigation: { type: 'parent' as const } },
      })),
      ...[['B1', 'B'], ['C1', 'C'], ['C2', 'C']].map(([name, parent]) => ({
        path: '/' + name.toLowerCase(), name, component: Page,
        meta: { navigation: { type: 'child' as const, parent } },
      })),
      { path: '/login', name: 'login', component: Page },
    ],
  })
}
async function setup() {
  const router = makeRouter()
  const nav = createNavigation(router, { mode: 'native', root: { name: 'A' } })
  await router.push('/a')
  return { router, nav }
}
describe('parent and child stacks', () => {
  it('promotes parents and backs through the current order', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'C', 'D', 'B', 'D']) await nav.push({ name })
    expect(nav.stack.parentEntries.map(e => e.route.name)).toEqual(['A', 'C', 'B', 'D'])
    for (const name of ['B', 'C', 'A']) {
      await nav.back()
      expect(nav.getRouteName()).toBe(name)
    }
    expect(nav.canBack()).toBe(false)
    nav.destroy()
  })
  it('anchors root and permits a single root reference', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'C', 'A', 'B', 'D']) await nav.push({ name })
    expect(nav.stack.parentEntries.map(e => e.route.name)).toEqual(['A', 'C', 'A', 'B', 'D'])
    await nav.back()
    await nav.back()
    expect(nav.getRouteName()).toBe('A')
    await nav.back()
    expect(nav.getRouteName()).toBe('C')
    await nav.back()
    expect(nav.getRouteName()).toBe('A')
    expect(nav.canBack()).toBe(false)
    nav.destroy()
  })
  it('restores the previous parent child on back', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'B1', 'C']) await nav.push({ name })
    await nav.back()
    expect(nav.getRouteName()).toBe('B1')
    await nav.back()
    expect(nav.getRouteName()).toBe('B')
    nav.destroy()
  })
  it('restores a selected parent without duplicating its child', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'B1', 'C', 'C1', 'C2', 'B', 'C']) await nav.push({ name })
    expect(nav.getRouteName()).toBe('C2')
    expect(nav.stack.childEntries.map(e => e.route.name)).toEqual(['C1', 'C2'])
    await nav.back()
    expect(nav.getRouteName()).toBe('C1')
    nav.destroy()
  })
  it('preserves independent routes and ignores rejected navigation', async () => {
    const { router, nav } = await setup()
    await nav.push({ name: 'login' })
    router.beforeEach(to => to.name === 'B' ? false : true)
    await nav.push({ name: 'B' })
    expect(nav.getRouteName()).toBe('login')
    await nav.back()
    expect(nav.getRouteName()).toBe('A')
    nav.destroy()
  })
  it('initializes a direct child link with its declared parent', async () => {
    const router = makeRouter()
    const nav = createNavigation(router, { mode: 'native', root: { name: 'A' } })
    await router.push('/c2')
    expect(nav.stack.parentEntries.map(e => e.route.name)).toEqual(['A', 'C'])
    await nav.back()
    expect(nav.getRouteName()).toBe('C')
    await nav.back()
    expect(nav.getRouteName()).toBe('A')
    nav.destroy()
  })
  it('uses conventional navigation in web mode', async () => {
    const router = makeRouter()
    const nav = createNavigation(router, { mode: 'web' })
    await router.push('/a')
    await nav.push({ name: 'B' })
    expect(nav.canBack()).toBe(true)
    expect(nav.getRouteName()).toBe('B')
    expect(nav.cache.views.value).toHaveLength(0)
    nav.destroy()
  })
})

describe('history integration', () => {
  it('uses browser history for back and reconciles browser traversal', async () => {
    const { router, nav } = await setup()
    for (const name of ['B', 'B1', 'C', 'D', 'B']) await nav.push({ name })
    expect(nav.getRouteName()).toBe('B1')
    await nav.back()
    expect(nav.getRouteName()).toBe('B')
    await nav.back()
    expect(nav.getRouteName()).toBe('D')
    await new Promise<void>(resolve => {
      const remove = router.afterEach(() => { remove(); resolve() })
      router.go(-1)
    })
    expect(nav.getRouteName()).toBe('C')
    expect(nav.stack.active?.route.name).toBe('C')
    nav.destroy()
  })
  it('replaces the active child without discarding another parent stack', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'B1', 'C', 'C1']) await nav.push({ name })
    await nav.replace({ name: 'C2' })
    expect(nav.stack.childEntries.map(e => e.route.name)).toEqual(['C2'])
    await nav.back()
    await nav.back()
    expect(nav.getRouteName()).toBe('B1')
    nav.destroy()
  })
  it('rejects invalid cache limits', () => {
    expect(() => createNavigation(makeRouter(), { maxCachedViews: 0 })).toThrow()
  })
})

describe('root promotion limits', () => {
  it('keeps at most two root entries across repeated promotions', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'A', 'C', 'A', 'D', 'A']) {
      await nav.push({ name })
      const names = nav.stack.parentEntries.map(entry => entry.route.name)
      expect(names.filter(name => name === 'A').length).toBeLessThanOrEqual(2)
      expect(names[0]).toBe('A')
      expect(names.some((name, index) => name === 'A' && names[index - 1] === 'A')).toBe(false)
    }
    expect(nav.stack.parentEntries.map(entry => entry.route.name)).toEqual(['A', 'B', 'C', 'D', 'A'])
    nav.destroy()
  })
  it('removes adjacent roots when promoting the intervening parent', async () => {
    const { nav } = await setup()
    for (const name of ['B', 'A', 'C', 'B']) await nav.push({ name })
    expect(nav.stack.parentEntries.map(entry => entry.route.name)).toEqual(['A', 'C', 'B'])
    nav.destroy()
  })
})