# Memoria del proyecto

## 2026-12-11 — Paso 1: fundación

- Stack: Next.js 16.5.1 (App Router, Turbopack), React 19.3.1, TypeScript, Tailwind 4.3.3, shadcn/ui (Base UI).
- Pruebas: Vitest 5 + Testing Library (jsdom) y Playwright 1.66 (chromium).
- Health: `GET /api/health` responde `{ status: "ok", service: "raiz-y-forma", timestamp }`.
- Home placeholder en `/` con metadata de Raíz y Forma.
- `.env.example` con placeholders de Supabase, Resend y URL pública. Sin secretos.
- Verificación 2026-12-11: lint, typecheck, Vitest (1/1), build y Playwright (2/2) en verde.
- Comandos: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.
- Siguiente: Paso 2 — crear proyecto Supabase, migraciones del modelo v0.1, RLS y seeds.
- Pendientes del cliente: tabulador, checklist, aviso de privacidad y aprobador.

## 2026-12-11 — Tabulador 2027 recibido

- Archivo: `docs/costos 2027.xlsx` (una hoja, 10 rangos de renta × habitacional/comercial × básica/plus).
- Plus = básica + 2,000 (habitacional) y +3,000 (comercial), según las fórmulas del archivo.
- Pendiente confirmar con el cliente: topes de los rangos, renta > 50,000, IVA, vigencia 2027 y renovaciones.
- Supabase desbloqueado (2026-12-14): pendiente crear proyecto y cargar credenciales en `.env.local`; luego migraciones y seeds.

## 2026-12-14 — Paso 2: preparación de base de datos

- Clientes instalados: `@supabase/supabase-js`, `@supabase/ssr`; CLI `supabase` 3.6.0 como devDependency.
- `supabase init` hecho; config local con signup deshabilitado y site_url `http://localhost:3000`.
- Migraciones listas en `supabase/migrations/`: esquema (11 tablas, enums, RLS, triggers), catálogos provisionales (12 tipos de documento y 40 filas de tabulador) y bucket privado `documentos`.
- `.env.local` creado vacío; falta que el usuario cargue URL, anon, service_role y DB URL.
- Al cargar: aplicar con `db push --remote=<DB_URL> --yes`, verificar RLS y crear el primer usuario admin.

## 2026-12-14 — Paso 2 completado: Supabase + migraciones

- Proyecto Supabase creado (`ybfnmkuhswmcfaolqbab`, us-west-2), Postgres 17.12; credenciales en `.env.local` (ignorado).
- 3 migraciones aplicadas con `supabase db push --remote=... --yes` (CLI 3.6.0).
- 11 tablas con RLS activo, 15 políticas públicas y 4 de Storage; bucket privado `documentos` (10 MB; PDF/JPG/PNG/WEBP).
- Seeds: 12 `tipos_documento` y 40 filas de `tabulador_poliza` (2027 provisional).
- `calcular_monto_poliza` verificada con 7 casos. RLS probada de punta a punta: anon 401; perfil inactivo ve 0 catálogos; admin activo ve 12 tipos, 40 tabulador y 0 expedientes; usuario de prueba eliminado.
- Auth users: 0. Siguiente: crear usuario admin en dashboard, deshabilitar signups y activar su perfil; luego Paso 3 (login + panel).

## 2026-12-14 — Paso 3 completado: auth + panel base

- Usuario `admin@raizyforma.com` creado y perfil activado como `admin`.
- Clientes Supabase en `src/lib/supabase/{server,client,admin}.ts`; tipos generados en `database.types.ts`.
- `src/proxy.ts` refresca la sesión y protege `/panel/*` (redirige a `/panel/login`).
- Login con Server Action + `useActionState`; layout protegido con header, navegación, perfil, rol y logout.
- `/panel` redirige a `/panel/expedientes` (placeholder para el Paso 4).
- Verificación: lint, typecheck, Vitest 1/1, build y Playwright 4/4. Flujo real de login/logout y credenciales inválidas probado con usuario temporal (eliminado).
- Siguiente: Paso 4 — alta de expediente, actores y enlaces tokenizados.

## 2026-12-14 — Paso 4 completado: alta, actores y enlaces

- Migraciones nuevas: `crear_expediente_completo` (alta atómica de expediente + 3 actores + 3 enlaces) y `ahora()` (hora de BD para vigencias).
- Rutas: `/panel/expedientes` (lista), `/panel/expedientes/nuevo` (alta), `/panel/expedientes/[id]` (detalle y enlaces) y `/c/[token]` (validación del enlace; formulario en Paso 5).
- Enlaces: token aleatorio de 32 bytes en base64url, solo se guarda SHA-256; expira a 30 días; regenerar revoca el anterior; revocar lo invalida; copiar y WhatsApp manual con registro en `enlaces_captura`/`notificaciones`.
- Seguridad: los tokens solo se muestran al generarse; tras el alta se navega con carga completa para no dejarlos en el DOM (Cache Components conserva rutas ocultas).
- Next 16: las páginas que crean cliente Supabase llaman `await io()` antes para evitar `Date.now()` en prerender; las vigencias usan `ahora()` de la BD.
- Verificación: lint, typecheck, Vitest 5/5, build, Playwright 5/5 y flujo real completo con usuario/expediente temporales (alta, portal válido, revocar y regenerar). Datos de prueba eliminados; solo queda el admin.
- Nota: el warning de hidratación en los e2e viene de una extensión del navegador (`bis_skin_checked`), no del código.
- Siguiente: Paso 5 — portal de captura del actor (aviso de privacidad, formularios PF/PM y autosave).

## 2026-12-14 — Paso 5 completado: portal de captura

- Portal `/c/[token]`: aviso de privacidad provisional `v0.1-preliminar-2026-12` con aceptación obligatoria antes de capturar; guarda `aviso_privacidad_aceptado_at`/`version` y auditoría.
- Formularios por rol/tipo: arrendador (contacto, datos del arrendador, inmueble y otros), inquilino/fiador PF (general, financieros, 3 referencias y extranjero) y PM (general y extranjero). El resto vive en `actores.datos` JSONB.
- Validación Zod cliente + servidor (`src/lib/validations/captura.ts`); autosave con debounce de 1.2 s y botón “Guardar cambios”; estado visible; al recargar persisten los datos.
- El arrendador actualiza `expedientes.tipo_inmueble`, `monto_renta` y recalcula `monto_poliza` con `calcular_monto_poliza` (probado: comercial/básica 20,000 → 5,600).
- Las acciones del portal validan el token en servidor con `service_role` y `ahora()`; no confían en IDs del cliente; auditan aceptación y guardado.
- Verificación: lint, typecheck, Vitest 12/12, build, Playwright 5/5 y flujo real completo con usuario/expediente temporales (aviso, arrendador PM con autosave/recarga/recálculo, inquilino PF con referencias/extranjero/validación). Datos temporales eliminados.
- Pendiente del cliente: texto legal final del aviso de privacidad y checklist definitivo de documentos.
- Siguiente: Paso 6 — carga de documentos, checklist y revisión.

## 2026-12-14 — Paso 6 completado: documentos

- Migración: `documentos.nombre_archivo` y `documentos.nota_revision`.
- Checklist por actor según rol, tipo de persona y `extranjero` (`aplicaDocumento` sobre `tipos_documento`).
- Portal `/c/[token]`: sección Documentos con subida al bucket privado `documentos` (10 MB; PDF/JPG/PNG/WEBP), validación por firma binaria, reemplazo, URLs firmadas de 5 min, estados y nota de corrección.
- Panel `/panel/expedientes/[id]/documentos`: revisión por actor; validar o marcar por corregir con nota; URLs firmadas de 15 min; enlace desde el detalle.
- Auditoría de subir/reemplazar/revisar; al reemplazar se conserva el archivo anterior y se registra `archivo_path_anterior`.
- Verificación: lint, typecheck, Vitest 22/22, build, Playwright 5/5 y flujo real completo con datos temporales (PDF/PNG, archivo inválido rechazado, reemplazo, URL firmada, validar, por corregir con nota y corrección desde el portal). Datos y archivos temporales eliminados.
- Siguiente: Paso 7 — estatus/CRM, historial, auditoría y cierre del flujo.

## 2026-12-14 — Fix: límite de subida de archivos

- Causa: las Server Actions de Next limitan el cuerpo a 1 MB por defecto; los documentos reales mayores a 1 MB se rechazaban antes de llegar a la validación de 10 MB.
- Fix: `experimental.serverActions.bodySizeLimit = "12mb"` en `next.config.ts` (10 MB + overhead multipart), pre-check de tamaño en el cliente (`documentos-actor.tsx`) y logs de error de Storage/BD en `subirDocumento`.
- Verificación: subida de PDF de 2 MB correcta y URL firmada con el tamaño completo; archivo de 11 MB rechazado en cliente con mensaje claro; Playwright 6/6 (5 smoke + regresión de subida grande). Datos y archivos temporales eliminados.

## 2026-12-14 — Paso 7 completado: estatus, CRM, historial, notas y filtros

- Migración `estatus_crm`: funciones `expediente_esta_completo`, `recalcular_estatus_expediente` y `cambiar_estatus_expediente` (transiciones inválidas rechazadas; historial y auditoría con nota vía `app.nota_estatus`).
- Completitud provisional: 3 actores con aviso de privacidad aceptado + todos los documentos obligatorios aplicables en estado recibido o validado.
- Automático: `recibiendo_informacion` → `en_revision` con la primera actividad; → `completo_por_aprobar` al completar; `completo_por_aprobar`/`listo_para_investigacion` → `en_revision` si falta un documento o queda por corregir. Se recalcula tras aceptar aviso, guardar captura, subir/reemplazar o revisar documentos.
- Manual: `completo_por_aprobar` → `listo_para_investigacion` → `en_investigacion` → `aprobado`/`observado`; `observado` → `en_revision` (con recálculo posterior).
- CRM: 4 estatus contractuales visibles (Incompleta, En investigación, Aprobada, Rechazada) + estatus interno como control; filtros por folio y estatus contractual; acciones de estatus con nota; notas internas editables; historial de estatus en el detalle.
- Verificación: lint, typecheck, Vitest 24/24, build y flujo real completo con datos temporales (8 documentos, 3 avisos, transiciones automáticas y manuales, observar/reabrir, historial, notas y filtros). Datos y archivos temporales eliminados; expediente y documentos del usuario intactos.
- Siguiente: Paso 8 — paquete ZIP + ficha PDF y correo transaccional con Resend.

## 2026-12-14 — Paso 8 completado: paquete ZIP/PDF y correo con Resend

- Paquete: página `/panel/expedientes/[id]/paquete` y descarga `/panel/expedientes/[id]/paquete/descargar` (solo personal activo). ZIP con `ficha.pdf` (pdf-lib), `datos.json`, `historial_estatus.json` y documentos vigentes; omite tokens/rutas internas; registra `incidencias.txt` si falta un archivo y audita `descargar_paquete`.
- Correo: `src/lib/email.ts` con Resend y plantilla HTML/texto; `EMAIL_FROM` con fallback `onboarding@resend.dev`. En el alta se envía un correo por actor y se registra en `notificaciones` + `enlaces_captura`; el panel muestra el estado y el último correo por actor.
- Botón “Enviar/Reenviar por correo” en cada actor: rota el enlace, envía y devuelve estado; si falta configuración no revoca el enlace y muestra error.
- Verificación: lint, typecheck, Vitest 30/30, build y flujo real con datos temporales (descarga del ZIP, ficha PDF, datos/documentos, bloqueo sin sesión, auditoría y manejo de correo sin configurar). Datos temporales eliminados; expediente y 9 documentos del usuario intactos.
- Pendiente para correo real: agregar `RESEND_API_KEY` y `EMAIL_FROM` en `.env.local` (dominio verificado en Resend o `onboarding@resend.dev` para prueba).
- Siguiente: Paso 9 — hardening final, rate limiting/MFA, deploy en Railway y UAT.

## 2026-12-14 — Ajustes de formularios y catálogo (feedback del cliente)

- Alta: checkbox “¿El expediente tiene asesor?”; los campos de asesor solo se muestran y se marcan requeridos al activarlo.
- Portal: datos de cónyuge ocultos si el estado civil está vacío o es soltero; CLABE agrupada de 4 en 4 (se guarda sin espacios); montos con formato MXN (`$10,000`); tiempos de vivir ahí y antigüedad con fecha inicio/fin o “Hasta la actualidad”, guardando la duración calculada.
- Catálogo: `predial_escritura` desactivado; nuevos documentos obligatorios `predial` y `escritura` para arrendador. Comprobantes de ingresos (PF y PM) en un solo archivo con recomendación visible de iLovePDF (`https://www.ilovepdf.com/merge_pdf`).
- Verificación: lint, typecheck, Vitest 42/42, build y prueba real temporal en puerto 3100 (asesor, cónyuge dinámico, CLABE, moneda, fechas/duración, catálogo e iLovePDF). Datos temporales eliminados; los expedientes del usuario intactos.
- Nota: los documentos combinados `predial_escritura` ya subidos dejan de mostrarse; hay que subir Predial y Escritura por separado.

## 2026-12-15 — Respuestas del cliente: tabulador 2027

- Rangos confirmados como intervalos `(min, max]`: `$0–$7,000`, `$7,000.01–$10,000`, etc.; no mostrar "Hasta".
- Montos de la tabla sin IVA; no se suma 16%. Etiquetas de plataforma y ficha PDF actualizadas a "sin IVA".
- Vigencia desde 2027-01-01 para pólizas nuevas y renovaciones; no se aclara en la plataforma.
- Renta mensual en MXN confirmada.
- Pendiente del cliente: tarifa para rentas mayores a $50,000 (la enviarán). Hasta entonces `calcular_monto_poliza` devuelve `null` y no se aplica el último renglón como fallback.
- Microcopy: cambios de etiquetas "sin IVA" y rangos `(min, max]` sin "Hasta" solicitados en panel, ficha PDF y formularios; su aplicación no está verificada en este registro.

## 2026-12-15 — Favicon e iconos de app con el símbolo de Raíz y Forma

- Generados con sharp desde el símbolo del logo stacked (recorte superior, trim sobre blanco, centrado en cuadrado blanco con ~9% de margen, sin texto): `src/app/icon.png` (512x512), `src/app/apple-icon.png` (180x180) y `src/app/favicon.ico` multi-tamaño (16/32/48, PNG incrustado). No se tocó `layout.tsx`.
- Verificación: `file` OK, lint, typecheck, Vitest 42/42, build; HTML servido incluye `/favicon.ico?...`, `/icon.png?...` y `/apple-icon.png?...` y los tres responden 200.
- Nota: si el navegador conserva el favicon anterior, hacer recarga forzada o limpiar caché del sitio.

## 2026-12-15 — Mejoras UX/UI del listado de expedientes

- Layout protegido sin barra lateral: header max-w-7xl con nav horizontal "Expedientes", CTA único sólido "Nuevo expediente" y menú de perfil accesible (Escape/click fuera, avatar con iniciales, identidad sin duplicar correo y logout con Server Action existente).
- Listado server-side ampliado: búsqueda por folio, nombre de actores, dirección del arrendador (`datos->>inmueble_direccion`) y asesor; KPI reales (Total + 4 contractuales) con count head solo por `q`; orden por folio/renta/creado, paginación de 10 y clamp de página fuera de rango.
- UX: búsqueda con debounce 300 ms + Enter, limpieza con ×, filtros sin submit, tarjetas KPI clicables con estado activo suave, tabla operativa con fila clicable (link "Ver" estirado), tarjetas móviles, badges contractuales suaves AA (token `--status-approved`) y estatus interno con punto de color.
- Estados: vacío real vs. vacío por filtros, `loading.tsx` y skeleton en resultados con `aria-busy`/sr-only durante transiciones de URL con `useOptimistic` + `useTransition`.
- Helpers puros y pruebas en `src/lib/expedientes-listado.ts` / `.test.ts`; prueba de componente en `expedientes-vista.test.tsx`.
- Pendiente/limitación: la dirección del inmueble solo existe si el arrendador la capturó en el portal; si falta se muestra "Propietario: <nombre>" o "Sin dirección registrada". Búsqueda JSON y `.or()` no se probaron contra Supabase real en esta sesión (solo build/lint/typecheck/Vitest/Playwright smoke).

## 2026-12-15 — Mejoras UX/UI del alta de expediente

- Header: CTA "Nuevo expediente" oculto solo en `/panel/expedientes/nuevo` con cliente `cta-nuevo-expediente.tsx` + `usePathname` dentro de Suspense; layout conserva auth.
- Alta: encabezado movido al cliente para proteger "← Expedientes" y "Cancelar" con confirmación si hay cambios, `beforeunload` mientras dirty y guard desactivado en success.
- Formulario: validación cliente con `parseExpedienteFormData` + `mapearErroresZod` (más asesor_nombre requerido si aplica), errores inline con `aria-invalid`/`aria-describedby`, foco/scroll al primer campo inválido en orden DOM, bloques de asesor y notas separados, labels "(opcional)" y placeholders realistas.
- Cotizador en vivo (tercera columna de Datos del expediente): Server Action `nuevo/cotizador-actions.ts` valida personal activo/argumentos, llama RPC `cotizar_poliza` y si la función no existe (PGRST202) usa fallback a `calcular_monto_poliza` solo con monto. Debounce 300 ms, descarte de respuestas obsoletas y estados de carga/mensaje/sin tarifa/resultado con rango y vigencia.
- Fecha de terminación autocálculo con `sumarMeses` (UTC, fin de mes/bisiesto) y modo manual respetado; tres actores con tarjetas consistentes, etiquetas dinámicas física/moral, avisos no bloqueantes de correo/celular duplicados y barra sticky inferior con resumen + spinner.
- Helpers puros en `src/lib/expedientes-form.ts` con pruebas (`sumarMeses`, duplicados, mapeo Zod, rango, fechas, fallback RPC) y prueba de `MoneyInput`.
- Verificación: lint, typecheck, Vitest 81/81, build y Playwright smoke 5/5 en verde.
- Limitación: la migración `20261215120000_cotizar_poliza.sql` aún no está aplicada en Supabase remoto; el cotizador funciona con el fallback `calcular_monto_poliza` (sin rango ni vigencia) hasta aplicarla.

## 2026-12-15 — Mejoras UX/UI del detalle del expediente

- Header: acciones "Revisar documentos" (secundaria enfatizada con contador real de documentos recibidos/subidos) y "Paquete" con iconos; badges contractual/interno y datos base intactos.
- Progreso del expediente (`progreso-expediente.tsx` + `stepper-expediente.tsx`): stepper editorial de 6 fases reales (01–06) con `observado` como excepción en nodo final "Observado" (no "Aprobado"), conectores animados con CSS y respeto a `prefers-reduced-motion`, microdescripción por estatus reutilizada y franja de 3 actores con barra/hitos.
- Avance de actores (`src/lib/progreso-actores.ts`): 3 hitos reales (aviso aceptado, `datos` con claves, documentos obligatorios aplicables vía `aplicaDocumento` en `recibido`/`validado`); estados Completado/En captura/Pendiente, contempla actores faltantes y documentos `por_corregir`.
- Acciones: "Recalcular" ghost con loading en esquina superior; controles manuales, nota opcional y transiciones reales conservados en pie de la tarjeta.
- Actores: badge de estado, checklist compacto, último correo con alerta resumida y `<details>` técnico (`src/lib/correo-errores.ts`), enlaces con confirmación modal accesible antes de regenerar/revocar, jerarquía outline/secondary y panel de URL de un solo uso sin persistencia.
- Datos/notas/historial: montos destacados, grid equilibrado, notas con baseline/dirty y feedback sin duplicar label, timeline vertical con usuario/sistema y `<time>`.
- Verificación: lint, typecheck, Vitest 108/108 (27 nuevos), build y Playwright smoke 5/5 en verde.

## 2026-12-15 — Mejoras UX/UI del portal /c/[token]

- Wrapper cliente `portal-actor.tsx`: stepper sticky de 3 etapas (Aviso, Tus datos, Documentos) con bloqueo antes de aceptar, conteo live de obligatorios y scroll suave a `#tus-datos`/`#documentos` (respeta reduced motion); banner de cierre con texto exacto y variante para expediente aprobado.
- Header: se quitó la duplicación de rol/tipo/folio dentro de "Tus datos" y se agregó candado "Enlace personal y seguro".
- Aviso de privacidad: resumen visual de 3 puntos, cláusulas con encabezados en negrita (parser en `aviso-privacidad.ts` sin alterar textos), versión discreta, casilla en label con foco visible y botón deshabilitado real hasta marcar; carga "Registrando aceptación...".
- Tus datos: indicador de autoguardado con icono/rol status ("Guardado a las HH:MM" en CDMX), botón coherente (Guardar cambios/Guardar ahora), Reintentar en error, "Continuar a Documentos ↓"; mantenimiento reordenado y monto deshabilitado con hidden `""` en payload; CLABE con contador y validación onBlur bloqueando guardado mientras hay error; RFC en mayúsculas con placeholder; teléfonos con placeholder; textareas más bajas; aviso colapsable compacto; "Otros datos" renombrado a "Información adicional (opcional)" (se conservan campos: sí aplican al propietario y son opcionales).
- Documentos: barra de progreso de obligatorios, pistas nuevas para `ine_pasaporte` y `escritura`, dropzone accesible con drag & drop, confirmación modal antes de reemplazar, tarjeta con icono/truncado, modal de vista previa PDF/imagen, validación cliente de tamaño/formato/MIME, barra indeterminada + éxito inmediato y refresh.
- Helpers puros en `src/lib/portal-captura.ts` y `aviso-privacidad.ts` con pruebas (`portal-captura.test.ts`, `aviso-privacidad.test.ts`). Sin cambios en backend/actions/validaciones/migraciones.
- Verificación: lint, typecheck, Vitest 128/128, build y Playwright smoke 5/5 en verde.

## 2026-12-15 — Sección Tabulador: consulta, búsqueda y edición admin

- Ruta `/panel/tabulador` en el layout protegido (personal activo); nav horizontal con `nav-panel.tsx` (`usePathname`) y enlaces Expedientes/Tabulador, sin `aria-current` fijo.
- Vista server (`page.tsx`) lee `tabulador_poliza` completa (sin filtrar por fecha actual; aplica vigencia 2027), agrupa en 4 bloques (Habitacional/Comercial × Básica/Plus), tabla en desktop y tarjetas en móvil. Rangos `(min, max]` como `$0.00–$7,000.00` / `$7,000.01–$10,000.00` sin "Hasta"; montos sin IVA.
- Buscador `?q=` con debounce 300 ms + Enter y filtros `inmueble`/`poliza` en URL (compartible). Coincide por texto sin acentos (tipo, póliza, vigencia) y por número: renta dentro del rango `(min, max]` o monto exacto. Sin resultados con "Limpiar búsqueda y filtros".
- Edición solo `admin`: Server Action `actualizarTarifa` valida sesión, perfil activo, rol admin, datos (rango máx > mín, montos ≥ 0, fechas ISO, hasta ≥ desde), traslapes de rango y vigencia (el unique de BD solo bloquea duplicados exactos), actualiza con cliente de sesión (RLS `is_admin()`), audita `actualizar_tabulador` con antes/después y llama `revalidatePath`. Operador ve solo lectura. Sin alta/baja ni exportación (fuera de alcance).
- Helpers puros en `src/lib/tabulador.ts` (normalización, formato, filtro, agrupación, validación, parseo de formulario, traslapes, mapeo de errores) + `acciones.test.ts` con Supabase mockeado. Spec en `docs/specs/tabulador-vista.md`.
- Verificación 2026-12-15: lint, typecheck, Vitest 161/161 (23 archivos), build (ruta `/panel/tabulador` dinámica) y Playwright 6/6 en verde.
- Limitación/riesgo: edición real contra Supabase con sesión admin no se probó en esta sesión (solo mocks y smoke sin sesión). `formatearRangoRenta` del cotizador sigue usando "hasta" (microcopy pendiente fuera de este alcance).

## 2026-12-15 — Revisión de documentos y paquete de investigación (UX + carga manual admin)

- Paso 0: no existía carga manual desde panel; se creó la Server Action `subirDocumentoManual` en `documentos/actions.ts`, protegida por sesión + perfil activo + rol `admin`, replicando la lógica del portal (`detectarTipoArchivo`, 10 MB, bucket `documentos`, ruta `expediente/actor/codigo/uuid.ext`, 1 registro por actor+tipo, actualización en reemplazo conservando archivo anterior, auditoría `subir_documento_manual`/`reemplazar_documento_manual` con `origen: "carga_manual_admin"`, recálculo de estatus y bloqueo en expediente aprobado).
- Revisión `/panel/expedientes/[id]/documentos`: `page.tsx` ahora arma el checklist con `construirActorRevision` y lo pasa a `documentos-revision.tsx`. Encabezado con subtítulo "Revisión y validación de documentos por actor." y botón "Ir a Paquete →". Barra compacta con progreso de obligatorios y filtros clicables por estatus y actor (con conteos), ocultando requisitos que no coinciden y estado vacío con "Ver todos".
- Filas: documentos cargados con ícono PDF/imagen, nombre truncado con `title`, peso/fecha `tabular-nums`, badge de estado, chips de motivos frecuentes en `Nota para el actor` (inline y visor); requisitos sin archivo en fila compacta y discreta. Descripciones limpiadas por `descripcionDocumentoVisible` (quita "(pendiente de confirmar)" y oculta la nota de propiedad en garantía fuera de fiador) en panel, portal y datos/ficha del paquete.
- Visor integrado (`visor-revision.tsx`): modal amplio con vista previa PDF embebida o imagen con zoom 100–200%, "Abrir en nueva pestaña", panel lateral con actor/requisito/metadatos/estatus, `Validar`, `Por corregir` con nota y chips, y navegación `Anterior` / `Siguiente por revisar` entre documentos cargados.
- Carga manual (admin): menú `⋯` discreto por requisito con "Carga manual (excepción)" / "Reemplazar manualmente (excepción)", modal compacto con aviso de uso excepcional y selector validado en cliente/servidor. Operador no ve el menú.
- Paquete `/panel/expedientes/[id]/paquete`: banner ámbar/verde según estado real de documentos con enlace a Revisar documentos; manifiesto visual con `ficha.pdf`, documentos agrupados por actor con badges suaves (`Validado`, `Sin validar`, `Por corregir`) y faltantes "No se incluye — sin archivo"; bloque colapsable de archivos técnicos (`datos.json`, `historial_estatus.json`); botón "Revisar documentos" junto a la descarga y eliminado "Volver al expediente". `DescargarPaqueteBoton` descarga vía fetch/blob con estado "Generando paquete ZIP..." y errores claros; Route Handler del ZIP intacto (solo descripción saneada).
- Helpers nuevos en `src/lib/revision-documentos.ts` + `src/lib/documentos.ts`; pruebas nuevas: helpers, `documentos-revision.test.tsx`, `documentos/actions.test.ts`, `descargar-paquete.test.tsx`.
- Verificación 2026-12-15: lint, typecheck, Vitest 194/194 (27 archivos), build y Playwright 6/6 en verde.
- Limitación: carga manual y visor no se probaron contra Supabase real con sesión (cubiertos con mocks/componentes); la limpieza de copy es en runtime, el catálogo en BD conserva las descripciones antiguas.

## 2026-12-15 — Rediseño UX del tabulador + sistema global de loaders en 3 capas

- Tabulador: pestañas Habitacional/Comercial/Todos (default Habitacional, URL `inmueble=comercial|todos`, habitacional omitido, `q` preservado); comparativa Básica/Plus por rango con tabla desktop y tarjetas móvil; fallback de dos listas por póliza si los rangos difieren; vigencia general por sección con excepciones por celda; nota única "Montos en MXN sin IVA · Rangos (mín, máx]"; edición admin en modal accesible con título contextual, nota de alcance, mismas validaciones/payload, `router.refresh()` y toast.
- Simulador: `interpretarConsultaTabulador` distingue monto de texto (año 1900–2100 sin formato = vigencia); monto no filtra filas del servidor, resalta rangos `(min, max]` y muestra resumen Básica/Plus + IVA 16% solo referencia; sin coincidencia muestra aviso. Server Action `tabulador/actions.ts` y validaciones intactas.
- Loaders: capa 1 `TopNavigationLoader` en root layout (Suspense, barra 3px primary, decisión pura `debeMostrarLoaderNavegacion`, seguridad 9s, popstate, status sr-only); capa 2 primitiva `Skeleton` cálida con shimmer CSS + `loading.tsx` para expedientes (actualizado), nuevo, [id], documentos, paquete y tabulador; capa 3 `BrandLoader` reutilizable con isotipo real `public/raiz-y-forma-isotipo.png` (generado con sharp desde el logo stacked, fondo transparente), anillo SVG primary y `delayMs` 150 ms; usado en `app/loading.tsx` y `c/[token]/loading.tsx`.
- Spec actualizada: `docs/specs/tabulador-vista.md` (no existía `docs/specs/tabulador.md`).
- Verificación 2026-12-15: lint, typecheck, Vitest 228/228 (29 archivos), build (Cache Components/Partial Prefetching) y Playwright smoke 6/6 en verde. No se probó visualmente el tabulador con sesión admin real (cubierto con mocks/componentes).

## 2026-12-16 — Fix descarga del paquete ZIP

- Síntoma: el botón mostraba "No se pudo generar el paquete. Revisa tu conexión e intenta de nuevo." aunque el Route Handler respondía 200 con el ZIP.
- Causa: la descarga vía `fetch` + `Response.blob()` fallaba en Edge con la extensión Urban VPN (parchea `window.fetch` y clona/lee el cuerpo binario completo); además el `catch` genérico ocultaba cualquier fallo como error de conexión.
- Fix: `DescargarPaqueteBoton` vuelve a enlace nativo al Route Handler (descarga directa con `Content-Disposition`, sin fetch/blob ni límite de memoria en cliente); el Route Handler agrega `Content-Length`. Prueba actualizada para verificar el enlace nativo.
- Verificación: Vitest del componente (1/1) y `paquete.test.ts` (4/4) con `--pool=threads`, `tsc --noEmit` en verde; prueba real en navegador de los 5 expedientes existentes con descarga 200.

## 2026-12-18 — Ajustes de captura, catálogo condicionado y documentos múltiples

- Celular obligatorio en los tres actores (schema base, `actorSchema`, `parseExpedienteFormData`, UI y `evaluarObligatoriosCaptura` con 3 obligatorios).
- Arrendador: eliminado el bloque “Información adicional (opcional)” y sus campos en `datosArrendadorSchema`; se conservan para persona física de inquilino/fiador.
- Catálogo: `tipos_documento` agrega `condicion` y `permite_multiples`. Extranjeros PF (inquilino/fiador) usan solo `pasaporte`; `ine_pasaporte` queda `no_extranjero`; `forma_migratoria` inactiva. Nuevo `constancia_situacion_fiscal_independiente` para inquilino independiente (`ocupacion_independiente`, orden 112). Fiador PF elige `garantia_tipo` (`propiedad`/`ingresos`): `predial`/`escritura` aplican con `fiador_propiedad`; `comprobante_ingresos` con `fiador_ingresos`; `propiedad_en_garantia` inactiva. `comprobante_ingresos` y `estados_cuenta_empresa` con `permite_multiples`.
- Fiador PF: `garantia_tipo` obligatorio y `propiedad_garantia_direccion` obligatoria si elige propiedad; se ocultan `motivo_cambio`, `personas_ocuparan` y `mascotas`; bloques condicionales “Propiedad en garantía”/“Datos financieros”. Al guardar cambios de extranjero, ocupación o garantía se hace `router.refresh()` comparando contra el último valor guardado.
- Documentos múltiples: eliminada la constraint única `documentos_actor_tipo_unique` y creado el índice `documentos_actor_tipo_idx`; `subirDocumento` y `subirDocumentoManual` aceptan `documentoObjetivoId` para reemplazar un archivo específico; el portal sube varios archivos secuencialmente y lista/reemplaza por archivo; resumen y progreso cuentan por requisito; admin revisa cada archivo individualmente y el ZIP incluye todos con sufijos `-2`, `-3` para rutas duplicadas.
- Migración `20261217120000_ajustes_captura_documentos.sql` creada; `expediente_esta_completo` evalúa condiciones con `actor.datos` y exige todos los archivos de requisitos obligatorios recibidos/validados.
- Migración aplicada en Supabase remoto: `supabase db push --remote="$SUPABASE_DB_URL" --yes` reportó remoto al día y `migration list` muestra `20261217120000` aplicada; catálogo remoto verificado con `condicion`, `permite_multiples`, `pasaporte`, CSF independiente y bajas de `forma_migratoria`/`propiedad_en_garantia`.
- Verificación 2026-12-18: `npm run typecheck` OK; ESLint sobre archivos TS/TSX modificados OK; Vitest 29/29 archivos y 247/247 pruebas con `--pool=threads --maxWorkers=2` (el primer intento con `--pool=threads` sin límite falló por timeout de arranque de 3 workers en el entorno). Flujo real con Playwright en dev server puerto 3100 y datos temporales: arrendador (celular required, sin información adicional, checklist), inquilino (CSF independiente, pasaporte al marcar extranjero, 2 archivos simultáneos en comprobante de ingresos), fiador (selector de garantía, dirección de propiedad, bloques condicionales y checklist) y revisión admin (2 archivos individuales y validación por archivo); datos temporales eliminados y verificados en 0.

## 2026-12-18 — Eliminación de expedientes con verificación en tres pasos

- Nuevo botón “Eliminar expediente” en el detalle, visible solo para administradores; la Server Action `eliminarExpediente` valida sesión, perfil activo admin, ID, aceptación de consecuencias, folio exacto y frase `ELIMINAR <FOLIO>`.
- Modal en 3 pasos: explicación de alcance irreversible (expediente, 3 actores, datos, documentos y archivos incluidas versiones anteriores, enlaces, notificaciones e historial; se conservan catálogo de asesores y auditoría) + dos checkboxes; resumen del expediente con folio a escribir; frase final de confirmación.
- Elimina archivos del bucket `documentos` bajo el prefijo del expediente (listado recursivo), notificaciones, expediente (cascada a actores/documentos/enlaces/historial) y registra auditoría `eliminar_expediente`; si falla Storage no borra el expediente.
- Verificación 2026-12-18: typecheck, ESLint, Vitest 31/31 archivos y 258/258 pruebas OK; flujo real Playwright con expediente/archivo/admin temporal y limpieza verificada en 0.
