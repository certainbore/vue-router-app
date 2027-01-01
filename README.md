# @certainbore/vue-router-app

Navegación por stacks para Vue 3 y Vue Router 4 y 5, con detección de Capacitor y PWA. El paquete se distribuye como ESM con declaraciones TypeScript y se puede consumir desde JavaScript.

## Demo

Explora la [demo interactiva en GitHub](https://github.com/certainbore/vue-router-app-demo) para ver ejemplos de navegación, caché y transiciones.

## Instalación y uso

```sh
npm install @certainbore/vue-router-app
```

```ts
import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { createNavigation, NativeRouterOutlet } from '@certainbore/vue-router-app'
import App from './App.vue'
import Home from './Home.vue'
import Catalog from './Catalog.vue'
import Product from './Product.vue'
import Login from './Login.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: Home,
      meta: { navigation: { type: 'parent' } } },
    { path: '/catalog', name: 'catalog', component: Catalog,
      meta: { navigation: { type: 'parent' } } },
    { path: '/product/:id', name: 'product', component: Product,
      meta: { navigation: {
        type: 'child', parent: 'catalog', instanceParams: ['id'], props: ['id'],
      } } },
    { path: '/login', name: 'login', component: Login },
  ],
})
// Crear la navegación antes de instalar Vue Router.
const navigation = createNavigation(router, {
  mode: 'auto',
  root: { name: 'home' },
  maxCachedViews: 50,
})
createApp(App)
  .use(router)
  .use(navigation)
  .component('NativeRouterOutlet', NativeRouterOutlet)
  .mount('#app')
```

En App.vue

```vue
<template>
  <NativeRouterOutlet />
</template>
```

Usa un outlet por controlador. Los padres e hijos son relaciones lógicas definidas mediante meta. Pueden ser registros hermanos de Vue Router. En modo native se muestra el último registro de la ruta coincidente. En modo web se usa RouterView convencional.

## Navegación

```ts
import { useNativeRouter, onViewWillEnter, onViewDidEnter,
  onViewWillLeave, onViewDidLeave } from '@certainbore/vue-router-app'

const nav = useNativeRouter()
await nav.push({ name: 'product', params: { id: '42' } })
if (nav.canBack()) await nav.back()
await nav.replace({ name: 'home' })
nav.getCurrentRoute()
nav.getRouteName()
nav.getParams()
nav.getQuery()
nav.getRoutes()

onViewWillEnter(() => { /* la vista va a entrar */ })
onViewDidEnter(() => { /* terminó la transición */ })
onViewWillLeave(() => { /* la vista va a salir */ })
onViewDidLeave(() => { /* terminó la salida */ })
```

Registra los hooks durante setup. Se ejecutan en modo native, incluso cuando se reutiliza una instancia. En modo web se conserva el ciclo de vida habitual de Vue y estos hooks no se emiten. Para leer la ruta propia de una vista en caché, usa `useRoute()` dentro de esa vista. Los métodos getCurrentRoute, getParams y getQuery consultan la ruta global activa.

## Parámetros y caché

Para parámetros de query, configura `instanceQuery` y `props` en la ruta.

```ts
{
  path: '/products', name: 'products', component: Product,
  meta: { navigation: {
    type: 'child', parent: 'catalog',
    instanceQuery: ['id'], props: ['id'],
  } },
}
```

```vue
<script setup lang="ts">
defineProps<{ id: string }>()
</script>
```

`/products?id=1` y `/products?id=2` tienen instancias diferentes. Un push a id=1 después de id=2 crea otra entrada de historial y reutiliza la instancia de id=1 si sigue en caché. Por defecto todos los parámetros de path forman parte de la identidad. Solo las claves de query incluidas en instanceQuery forman parte de ella. Las props se obtienen primero del path y después de query. También se respeta la opción props de Vue Router.

El límite predeterminado es 50 vistas. La caché expulsa las menos recientemente usadas y conserva el historial. Una vista expulsada se monta de nuevo al volver y pierde su estado local. Las entradas eliminadas del historial liberan sus vistas si no hay otras referencias. Durante una transición pueden existir temporalmente más vistas que el límite.

## Modos y transiciones

- `native` usa stacks, caché y transiciones.
- `web` delega en Vue Router.
- `auto` usa native en Capacitor o en una PWA en modo standalone y web en los demás casos.

Para una transición personalizada, pasa un animator al crear el controlador.

```ts
const navigation = createNavigation(router, {
  mode: 'native',
  root: { name: 'home' },
  animator: async ({ entering, leaving, direction, signal }) => {
    if (signal.aborted || !entering.animate) return
    const animation = entering.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 180 }
    )
    const cancel = () => animation.cancel()
    signal.addEventListener('abort', cancel, { once: true })
    try { await animation.finished } catch {
      // Una navegación posterior puede cancelar la transición.
    } finally {
      signal.removeEventListener('abort', cancel)
      animation.cancel()
    }
  },
})
```

direction puede ser forward, back, switch o replace. El animator predeterminado usa Web Animations API y respeta la preferencia de movimiento reducido.

## Enlaces y botón de retroceso

Configura `root` para reconstruir la base al abrir una hija directamente. Su padre debe tener nombre y sus parámetros requeridos deben estar presentes en la ruta hija. La integración de enlaces de iOS/Android depende de la aplicación anfitriona. Cuando recibas una URL de la app, pásale su ruta y query al router.

En Capacitor, conecta el evento del botón físico mediante el plugin @capacitor/app de tu aplicación. Si `navigation.canBack()` es true, llama a `navigation.back()`. Si es false, la aplicación decide si debe salir. Este paquete no instala ese plugin ni cierra la aplicación automáticamente.

El botón atrás del navegador se reconcilia con el stack cuando coincide con una entrada conocida. Las transiciones programáticas siguen el orden lógico del stack, que puede diferir del historial cronológico del navegador.

## Desarrollo

```sh
npm ci
npm run check
```

Consulta [el contrato](docs/navigation-contract.md) para las reglas de navegación. Vue, Vue Router y @capacitor/core son dependencias peer. La detección automática importa Capacitor Core, por lo que también debe estar instalado en aplicaciones web.
