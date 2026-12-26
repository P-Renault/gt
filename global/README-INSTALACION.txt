GEOTRACIA GLOBAL — NUEVO MÓDULO DE INSPECCIONES

Archivos de esta actualización:
  /global/global.js
  /global/inspeccion-embed.html
  /global/inspeccion-global.js  (archivo nuevo)

Implementación:
- El módulo Inspecciones de Global utiliza exclusivamente las tablas
  public.inspection_registers y public.inspection_register_details.
- No consulta ni modifica public.inspections ni el módulo heredado.
- Carga proyecto y caminos del proyecto activo.
- Permite crear registros con número, tipo, TMR, fecha hasta y camino.
- Permite agregar componentes: Faja vial, Saneamiento, Calzada, Verma,
  Señalización vertical y Demarcación.
- Captura GPS del dispositivo y admite fotografías desde cámara/galería.
- Sube fotografías al bucket existente geotracia-evidencias y guarda
  referencias en evidence_urls.
- Presenta hoja de detalle con exportación Excel y PDF.

Despliegue:
1. Reemplazar los dos archivos existentes en /global.
2. Agregar /global/inspeccion-global.js.
3. Mantener /app y el módulo antiguo sin cambios.
4. Publicar los archivos y abrir Geotracia Global con Ctrl+F5.

Requisitos previos:
- La migración SQL de inspection_registers y inspection_register_details
  debe estar aplicada.
- El bucket geotracia-evidencias debe existir y permitir a los usuarios
  autenticados cargar/consultar objetos bajo su organización, según las
  políticas de Storage existentes.
- El usuario debe tener rol owner, admin, manager o inspector para crear
  registros y detalles, además de una suscripción habilitada.

Nota:
La aplicación usa el cliente Supabase y la sesión persistente compartida
con Geotracia Global. No se incluyen claves secretas en estos archivos.
