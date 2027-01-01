# Contrato de navegación

## Modos
- native usa stacks, vistas en memoria y transiciones.
- web delega en Vue Router.
- auto elige native si Capacitor.isNativePlatform() o la app está instalada como PWA; en otro caso web.

## Padres e hijos
- Los padres comparten un stack con raíz anclada. Al visitar un padre existente se mueve al final activo del stack.
- La raíz tiene como máximo dos entradas, la original y una referencia. Al promoverla se mueve la referencia existente al final. Las raíces adyacentes se consolidan en una sola.
- Cada padre conserva su stack de hijos y su última vista activa. Al volver al padre se recupera esa vista.
- back() retrocede primero en el stack de hijos activo y después según el orden actual de padres.
- Las rutas sin metadatos se tratan como independientes en el stack principal.
- En la raíz canBack() es false; la salida de la app queda a cargo de la integración con la plataforma.

Ejemplo confirmado:
```text
Visitas: [A, B, C, D, B, D]
Stack:   [A, C, B, D]
Back:    [A, C, B] → [A, C] → [A]
```

Ejemplos de hijos:
```text
[A, B, B1, C, back] → B1
[A, B, B1, C, C1, C2, B, C] → C2
```

## Identidad y memoria
- Una entrada del historial tiene su propio identificador. Una vista se identifica por ruta y parámetros de identidad configurados, incluidos los de query.
- Un push a una identidad existente crea otra entrada y reutiliza la instancia montada si sigue disponible. Se ejecutan eventos de entrada sin repetir setup().
- El límite configurable de instancias es 50 por defecto. Expulsar instancias poco utilizadas conserva las entradas del historial.
- Al regresar a una vista expulsada se reconstruye sin garantizar su estado local anterior.
- No expulsar la vista activa ni las vistas necesarias para una transición.

## API prevista
- Outlet propio y composable de navegación con push, back, canBack, replace y consultas de ruta, parámetros y rutas registradas.
- Hooks de vista WillEnter, DidEnter, WillLeave y DidLeave.
- Metadatos opcionales para tipo de ruta, padre y parámetros de identidad. Exponer parámetros seleccionados como props.
- Transiciones predeterminadas y animator personalizable.
- Enlaces externos deben poder inicializar el stack con raíz y padre de una hija.

Los nombres definitivos de la API y los detalles de integración se fijarán durante la implementación. Cubrir las reglas de raíz con pruebas antes de dar por cerrado el algoritmo.
