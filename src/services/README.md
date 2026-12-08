# Servicios de infraestructura

Los servicios de almacenamiento local, sincronización en nube y gestión de archivos se separarán de las reglas de negocio. Los módulos solicitarán estas operaciones mediante interfaces; no accederán directamente a Supabase o IndexedDB.
