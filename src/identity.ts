import type { RouteLocationNormalized } from 'vue-router'

const symbolNames = new Map<symbol, number>()

function routeIdentity(name: string | symbol): string {
  if (typeof name !== 'symbol') return 'name:' + name
  if (!symbolNames.has(name)) symbolNames.set(name, symbolNames.size + 1)
  return 'symbol:' + symbolNames.get(name)
}

export function viewKey(route: RouteLocationNormalized): string {
  const meta = route.meta.navigation
  const record = route.matched[route.matched.length - 1]
  const name = route.name ?? record?.path ?? route.path
  const identity = (values: Record<string, unknown>, keys: string[]) =>
    [...keys].sort().map(key => [key, values[key] ?? null])
  const params = meta?.instanceParams ?? Object.keys(route.params)
  return JSON.stringify([
    routeIdentity(name),
    identity(route.params, params),
    identity(route.query, meta?.instanceQuery ?? []),
  ])
}

export function viewProps(route: RouteLocationNormalized): Record<string, unknown> {
  return Object.fromEntries((route.meta.navigation?.props ?? []).map(key => [
    key, route.params[key] ?? route.query[key],
  ]))
}
