# Código fuente modular

Esta carpeta es la estructura objetivo de la aplicación. La extracción del código existente se hará de forma gradual para no romper funciones que ya están en producción.

Consulta ARCHITECTURE.md para conocer los límites entre módulos, el orden de migración y las reglas de trabajo.

Importante: no conectar todavía estos directorios al arranque de la aplicación ni duplicar lógica existente. Cada módulo se activa cuando su implementación y sus pruebas estén listas.
