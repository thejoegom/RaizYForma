-- Ajustes de captura y documentos:
-- - celular obligatorio en actores (validado en aplicación)
-- - catálogo condicionado por datos del actor
-- - múltiples archivos por requisito
-- - completitud del expediente evaluando condiciones y todos los archivos

alter table public.tipos_documento
  add column if not exists condicion text,
  add column if not exists permite_multiples boolean not null default false;

-- Identificación oficial: INE solo para no extranjeros; pasaporte solo para extranjeros.
update public.tipos_documento
set condicion = 'no_extranjero'
where codigo = 'ine_pasaporte';

insert into public.tipos_documento (
  codigo,
  nombre,
  descripcion,
  roles_aplicables,
  tipos_persona_aplicables,
  obligatorio,
  requiere_extranjero,
  activo,
  orden,
  condicion,
  permite_multiples
)
values (
  'pasaporte',
  'Pasaporte',
  'Pasaporte vigente del inquilino o fiador extranjero.',
  array['inquilino', 'fiador']::public.rol_actor[],
  array['fisica']::public.tipo_persona[],
  true,
  true,
  true,
  15,
  null,
  false
)
on conflict (codigo) do update
set nombre = excluded.nombre,
    descripcion = excluded.descripcion,
    roles_aplicables = excluded.roles_aplicables,
    tipos_persona_aplicables = excluded.tipos_persona_aplicables,
    obligatorio = excluded.obligatorio,
    requiere_extranjero = excluded.requiere_extranjero,
    activo = excluded.activo,
    orden = excluded.orden,
    condicion = excluded.condicion,
    permite_multiples = excluded.permite_multiples;

update public.tipos_documento
set activo = false
where codigo = 'forma_migratoria';

-- Predial y escritura también aplican al fiador cuando garantiza con propiedad.
update public.tipos_documento
set roles_aplicables = array['arrendador', 'fiador']::public.rol_actor[],
    condicion = 'fiador_propiedad',
    permite_multiples = false
where codigo in ('predial', 'escritura');

-- Propiedad en garantía queda reemplazada por predial/escritura condicionados.
update public.tipos_documento
set activo = false
where codigo = 'propiedad_en_garantia';

-- Comprobantes de ingresos: varios archivos y condicionados para fiador.
update public.tipos_documento
set condicion = 'fiador_ingresos',
    permite_multiples = true,
    descripcion = 'Sube los archivos con todos los recibos de nómina y estados de cuenta que comprueben los ingresos de los últimos 3 meses. Puedes adjuntar varios archivos.'
where codigo = 'comprobante_ingresos';

update public.tipos_documento
set permite_multiples = true,
    descripcion = 'Sube los archivos con los estados de cuenta de la empresa de los últimos 3 meses. Puedes adjuntar varios archivos.'
where codigo = 'estados_cuenta_empresa';

-- Inquilino persona física independiente: CSF actualizada.
insert into public.tipos_documento (
  codigo,
  nombre,
  descripcion,
  roles_aplicables,
  tipos_persona_aplicables,
  obligatorio,
  requiere_extranjero,
  activo,
  orden,
  condicion,
  permite_multiples
)
values (
  'constancia_situacion_fiscal_independiente',
  'Constancia de situación fiscal actualizada',
  'Constancia de situación fiscal (CSF) actualizada del inquilino independiente.',
  array['inquilino']::public.rol_actor[],
  array['fisica']::public.tipo_persona[],
  true,
  false,
  true,
  112,
  'ocupacion_independiente',
  false
)
on conflict (codigo) do update
set nombre = excluded.nombre,
    descripcion = excluded.descripcion,
    roles_aplicables = excluded.roles_aplicables,
    tipos_persona_aplicables = excluded.tipos_persona_aplicables,
    obligatorio = excluded.obligatorio,
    requiere_extranjero = excluded.requiere_extranjero,
    activo = excluded.activo,
    orden = excluded.orden,
    condicion = excluded.condicion,
    permite_multiples = excluded.permite_multiples;

-- Permitir varios documentos por actor y tipo de documento.
alter table public.documentos
  drop constraint if exists documentos_actor_tipo_unique;

create index if not exists documentos_actor_tipo_idx
  on public.documentos (actor_id, tipo_documento_id);

-- Completitud: evaluar condiciones con actor.datos y exigir que todos los
-- archivos de cada requisito obligatorio estén recibidos o validados.
create or replace function public.expediente_esta_completo(p_expediente_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  with actores_exp as (
    select
      a.id,
      a.rol,
      a.tipo_persona,
      a.extranjero,
      a.datos,
      a.aviso_privacidad_aceptado_at
    from public.actores a
    where a.expediente_id = p_expediente_id
  ),
  requeridos as (
    select a.id as actor_id, td.id as tipo_documento_id
    from actores_exp a
    join public.tipos_documento td
      on td.activo
     and a.rol = any(td.roles_aplicables)
     and a.tipo_persona = any(td.tipos_persona_aplicables)
     and (not td.requiere_extranjero or a.extranjero)
     and (
       nullif(td.condicion, '') is null
       or (td.condicion = 'no_extranjero' and not a.extranjero)
       or (
         td.condicion = 'ocupacion_independiente'
         and coalesce(a.datos ->> 'ocupacion', '') = 'independiente'
       )
       or (
         td.condicion = 'fiador_propiedad'
         and (
           a.rol <> 'fiador'
           or coalesce(a.datos ->> 'garantia_tipo', '') = 'propiedad'
         )
       )
       or (
         td.condicion = 'fiador_ingresos'
         and (
           a.rol <> 'fiador'
           or coalesce(a.datos ->> 'garantia_tipo', '') = 'ingresos'
         )
       )
     )
    where td.obligatorio
  )
  select
    exists (select 1 from public.expedientes e where e.id = p_expediente_id)
    and (select count(*) from actores_exp) = 3
    and coalesce(
      (
        select bool_and(aviso_privacidad_aceptado_at is not null)
        from actores_exp
      ),
      false
    )
    and not exists (
      select 1
      from requeridos r
      left join public.documentos d
        on d.actor_id = r.actor_id
       and d.tipo_documento_id = r.tipo_documento_id
      where d.id is null
         or d.estado not in (
           'recibido'::public.estado_documento,
           'validado'::public.estado_documento
         )
    );
$$;

revoke all on function public.expediente_esta_completo(uuid) from public;
grant execute on function public.expediente_esta_completo(uuid) to authenticated, service_role;
