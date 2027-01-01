import type { RouteLocationNormalizedLoaded, RouteLocationRaw } from 'vue-router'
import type { StackEntry } from './types.js'
import { viewKey } from './identity.js'

type Resolve = (to: RouteLocationRaw) => RouteLocationNormalizedLoaded

/** Pure history state. Mounted views are managed separately. */
export class NavigationStack {
  private serial = 0
  private parents: StackEntry[] = []
  private children = new Map<string, StackEntry[]>()
  constructor(private resolve: Resolve) {}

  private entry(route: RouteLocationNormalizedLoaded): StackEntry {
    return { id: ++this.serial, key: viewKey(route), route }
  }

  private parentRoute(route: RouteLocationNormalizedLoaded): RouteLocationNormalizedLoaded {
    const parent = route.meta.navigation?.parent
    if (parent == null) throw new Error('A child route requires navigation.parent')
    return this.resolve({ name: parent, params: route.params })
  }

  private normalizeRoot(): void {
    const rootKey = this.parents[0]?.key
    if (!rootKey) return
    let rootCount = 0
    const normalized: StackEntry[] = []
    for (const entry of this.parents) {
      if (entry.key === rootKey) {
        if (normalized.at(-1)?.key === rootKey || rootCount >= 2) continue
        rootCount++
      }
      normalized.push(entry)
    }
    this.parents = normalized
  }

  private selectParent(route: RouteLocationNormalizedLoaded): void {
    this.normalizeRoot()
    const key = viewKey(route)
    const root = this.parents[0]
    const existing = this.parents.find(entry => entry.key === key)
    if (this.parents.at(-1)?.key === key) {
      const last = this.parents.at(-1)!
      this.parents[this.parents.length - 1] = { ...last, route }
      return
    }
    if (root?.key === key) {
      // Move the root reference to the active end, keeping the original anchored.
      this.parents = this.parents.filter((entry, index) => index === 0 || entry.key !== key)
      if (this.parents.length > 1) this.parents.push(this.entry(route))
      return
    }
    if (existing) this.parents = this.parents.filter(entry => entry.key !== key)
    this.normalizeRoot()
    this.parents.push(existing ? { ...existing, route } : this.entry(route))
  }
  initialize(route: RouteLocationNormalizedLoaded, root?: RouteLocationNormalizedLoaded): void {
    if (root) this.selectParent(root)
    this.visit(route)
  }

  visit(route: RouteLocationNormalizedLoaded): void {
    if (route.meta.navigation?.type === 'child') {
      const parent = this.parentRoute(route)
      this.selectParent(parent)
      const key = viewKey(parent)
      const stack = this.children.get(key) ?? []
      stack.push(this.entry(route))
      this.children.set(key, stack)
    } else this.selectParent(route)
    this.pruneChildren()
  }

  replace(route: RouteLocationNormalizedLoaded): void {
    if (this.previous) this.pop()
    this.visit(route)
  }
  restore(route: RouteLocationNormalizedLoaded): void {
    const parent = this.parentRoute(route)
    this.selectParent(parent)
    const stack = this.children.get(viewKey(parent))
    if (stack?.length) stack[stack.length - 1] = { ...stack[stack.length - 1], route }
  }
  private pruneChildren(): void {
    const keys = new Set(this.parents.map(entry => entry.key))
    for (const key of this.children.keys()) if (!keys.has(key)) this.children.delete(key)
  }

  get active(): StackEntry | null {
    const parent = this.parents.at(-1)
    return parent ? this.children.get(parent.key)?.at(-1) ?? parent : null
  }

  get retainedKeys(): string[] {
    return [...new Set([
      ...this.parents.map(entry => entry.key),
      ...[...this.children.values()].flatMap(stack => stack.map(entry => entry.key)),
    ])]
  }

  get parentEntries(): readonly StackEntry[] { return [...this.parents] }
  get childEntries(): readonly StackEntry[] {
    const parent = this.parents.at(-1)
    return parent ? [...(this.children.get(parent.key) ?? [])] : []
  }

  restoredParent(route: RouteLocationNormalizedLoaded): StackEntry | undefined {
    if (route.meta.navigation?.type === 'child') return undefined
    return this.children.get(viewKey(route))?.at(-1)
  }

  get previous(): StackEntry | null {
    const childStack = this.childEntries
    if (childStack.length > 1) return childStack.at(-2)!
    if (childStack.length === 1) return this.parents.at(-1) ?? null
    const parent = this.parents.at(-2)
    return parent ? this.children.get(parent.key)?.at(-1) ?? parent : null
  }

  pop(): void {
    const parent = this.parents.at(-1)
    if (!parent) return
    const childStack = this.children.get(parent.key)
    if (childStack?.length) {
      childStack.pop()
      if (!childStack.length) this.children.delete(parent.key)
      return
    }
    if (this.parents.length > 1) {
      this.parents.pop()
      if (this.parents.length > 1 && this.parents.at(-1)?.key === this.parents[0].key && this.parents.at(-2)?.key === this.parents[0].key)
        this.parents.pop()
      this.pruneChildren()
    }
  }

  /** Reconcile browser history traversal with the closest matching stack entry. */
  rewind(route: RouteLocationNormalizedLoaded): boolean {
    const key = viewKey(route)
    const matches = (entry: StackEntry) => entry.route.fullPath === route.fullPath
    const parent = this.parents.at(-1)
    const childStack = parent && this.children.get(parent.key)
    if (childStack) {
      const index = childStack.findLastIndex(matches)
      if (index >= 0) { childStack.splice(index + 1); return true }
    }
    for (let i = this.parents.length - 1; i >= 0; i--) {
      const candidate = this.parents[i]
      const children = this.children.get(candidate.key)
      const childIndex = children?.findLastIndex(matches) ?? -1
      if (childIndex >= 0 || (candidate.key === key && matches(candidate))) {
        this.parents.splice(i + 1)
        if (childIndex >= 0) children!.splice(childIndex + 1)
        else this.children.delete(candidate.key)
        this.pruneChildren()
        return true
      }
    }
    return false
  }
}
