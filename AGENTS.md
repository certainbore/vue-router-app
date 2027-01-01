# vue-router-app

Paquete npm de navegación por stacks para Vue 3 y Vue Router 4+, con integración opcional de Capacitor.

## Trabajo
- Usa TypeScript para el paquete; conserva compatibilidad de consumo desde JavaScript.
- Mantén Vue y Vue Router como dependencias peer y evita incluirlos en el bundle.
- Antes de cambiar navegación, consulta docs/navigation-contract.md y sus pruebas.
- Para tareas del dominio, consulta skills/navigation/SKILL.md. El índice está en skills.md.
- Ejecuta npm run typecheck, npm test y npm run build después de cambios de código.
- Actualiza el contrato y las pruebas cuando cambie un comportamiento acordado.
- Lee archivos específicos y evita cargar node_modules, dist o registros completos en contexto.
- No publiques el paquete ni hagas cambios globales de entorno sin autorización.
