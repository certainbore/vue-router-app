import { shallowRef, type ShallowRef } from 'vue'
import type { StackEntry, ViewEvent } from './types.js'

export type ViewCallback = () => void
export interface CachedView {
  key: string
  entry: ShallowRef<StackEntry>
  hooks: Record<ViewEvent, Set<ViewCallback>>
  used: number
}

export class ViewCache {
  readonly views = shallowRef<CachedView[]>([])
  private records = new Map<string, CachedView>()
  private clock = 0
  constructor(readonly limit: number) {}

  touch(entry: StackEntry): void {
    let view = this.records.get(entry.key)
    if (!view) {
      view = {
        key: entry.key,
        entry: shallowRef(entry),
        hooks: { willEnter: new Set(), didEnter: new Set(), willLeave: new Set(), didLeave: new Set() },
        used: 0,
      }
      this.records.set(entry.key, view)
      this.views.value = [...this.records.values()]
    }
    view.entry.value = entry
    view.used = ++this.clock
  }

  trim(protectedKeys: string[], retainedKeys: string[]): void {
    const protectedSet = new Set(protectedKeys)
    const retained = new Set(retainedKeys)
    let changed = false
    for (const key of this.records.keys()) {
      if (!retained.has(key) && !protectedSet.has(key)) {
        this.records.delete(key)
        changed = true
      }
    }
    const candidates = [...this.records.values()]
      .filter(view => !protectedSet.has(view.key))
      .sort((a, b) => a.used - b.used)
    for (const view of candidates) {
      if (this.records.size <= this.limit) break
      this.records.delete(view.key)
      changed = true
    }
    if (changed) this.views.value = [...this.records.values()]
  }

  clear(): void {
    this.records.clear()
    this.views.value = []
  }
}
