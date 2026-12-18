import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import {
  ArrowRight,
  Bot,
  FileText,
  FolderArchive,
  User,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  estatusBadgeClasses,
  estatusContractualBadgeClasses,
  estatusContractualLabels,
  estatusLabels,
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  obtenerEstatusContractual,
  rolActorLabels,
  tipoInmuebleLabels,
  tipoPersonaLabels,
  tipoPolizaLabels,
} from "@/lib/format";
import {
  calcularProgresoActor,
  calcularProgresoActores,
  progresoActorBadgeClasses,
  resumenDocumentosExpediente,
  textoResumenDocumentos,
} from "@/lib/progreso-actores";
import { createClient } from "@/lib/supabase/server";
import type { EnlaceActivo, EstadoEnlace } from "../types";
import { AlertaErrorCorreo } from "./alerta-error-correo";
import { ChecklistActor } from "./checklist-actor";
import { EliminarExpediente } from "./eliminar-expediente";
import { EnlaceActor } from "./enlace-actor";
import { NotasExpediente } from "./notas-expediente";
import { ProgresoExpediente } from "./progreso-expediente";

export const instant = false;

export const metadata: Metadata = {
  title: "Expediente — Raíz y Forma",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ExpedientePage({ params }: Props) {
  const { id } = await params;

  if (!UUID_RE.test(id)) {
    notFound();
  }

  // La vigencia de los enlaces se evalúa con la hora de la base de datos en request time.
  await io();

  const supabase = await createClient();

  const { data: ahoraDb } = await supabase.rpc("ahora");
  const ahora = ahoraDb
    ? new Date(ahoraDb).getTime()
    : Number.MAX_SAFE_INTEGER;

  const { data: expediente } = await supabase
    .from("expedientes")
    .select(
      "id, folio, tipo_inmueble, tipo_poliza, duracion_meses, fecha_inicio, fecha_terminacion, fecha_firma, periodo_gracia_dias, monto_renta, monto_poliza, estatus, notas, created_at, asesor:asesores(id, nombre, celular, correo)",
    )
    .eq("id", id)
    .maybeSingle();

  if (!expediente) {
    notFound();
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let esAdmin = false;

  if (user) {
    const { data: perfil } = await supabase
      .from("profiles")
      .select("rol, activo")
      .eq("user_id", user.id)
      .maybeSingle();

    esAdmin = perfil?.activo === true && perfil.rol === "admin";
  }

  const [{ data: actores }, { data: tiposDocumento }] = await Promise.all([
    supabase
      .from("actores")
      .select(
        "id, rol, tipo_persona, nombre, celular, correo, extranjero, aviso_privacidad_aceptado_at, datos, enlaces_captura(id, expira_at, revoked_at, last_used_at, canal, sent_at, created_at), notificaciones(id, canal, estado, destinatario, error, sent_at, created_at), documentos(id, tipo_documento_id, estado)",
      )
      .eq("expediente_id", id),
    supabase
      .from("tipos_documento")
      .select(
        "id, codigo, nombre, descripcion, roles_aplicables, tipos_persona_aplicables, obligatorio, requiere_extranjero, activo, orden, condicion, permite_multiples",
      )
      .eq("activo", true)
      .order("orden", { ascending: true }),
  ]);

  const tiposDocumentoActivos = tiposDocumento ?? [];
  const progresoActores = calcularProgresoActores(
    actores ?? [],
    tiposDocumentoActivos,
  );
  const resumenDocumentos = resumenDocumentosExpediente(actores ?? []);
  const textoDocumentos = textoResumenDocumentos(resumenDocumentos);

  const rolOrden: Record<string, number> = {
    arrendador: 0,
    inquilino: 1,
    fiador: 2,
  };

  const actoresOrdenados = [...(actores ?? [])].sort(
    (a, b) => (rolOrden[a.rol] ?? 99) - (rolOrden[b.rol] ?? 99),
  );

  const { data: historial, count: totalHistorial } = await supabase
    .from("historial_estatus")
    .select("id, estatus_anterior, estatus_nuevo, nota, user_id, created_at", {
      count: "exact",
    })
    .eq("expediente_id", id)
    .order("created_at", { ascending: false })
    .limit(50);

  const userIds = Array.from(
    new Set(
      (historial ?? [])
        .map((movimiento) => movimiento.user_id)
        .filter((userId): userId is string => Boolean(userId)),
    ),
  );

  let nombresUsuarios: Record<string, string> = {};

  if (userIds.length > 0) {
    const { data: perfiles } = await supabase
      .from("profiles")
      .select("user_id, nombre")
      .in("user_id", userIds);

    nombresUsuarios = Object.fromEntries(
      (perfiles ?? []).map((perfil) => [perfil.user_id, perfil.nombre]),
    );
  }

  const contractual = obtenerEstatusContractual(expediente.estatus);
  const resumenEliminacion = {
    documentos: actoresOrdenados.reduce(
      (total, actor) => total + (actor.documentos?.length ?? 0),
      0,
    ),
    enlaces: actoresOrdenados.reduce(
      (total, actor) => total + (actor.enlaces_captura?.length ?? 0),
      0,
    ),
    notificaciones: actoresOrdenados.reduce(
      (total, actor) => total + (actor.notificaciones?.length ?? 0),
      0,
    ),
    historial: totalHistorial ?? historial?.length ?? 0,
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href="/panel/expedientes"
          className="text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          ← Expedientes
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              {expediente.folio}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="estatus-contractual"
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${estatusContractualBadgeClasses[contractual]}`}
              >
                {estatusContractualLabels[contractual]}
              </span>
              <span
                data-testid="estatus-interno"
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                  estatusBadgeClasses[expediente.estatus] ?? ""
                }`}
              >
                Interno: {estatusLabels[expediente.estatus] ?? expediente.estatus}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/panel/expedientes/${expediente.id}/documentos`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "border-primary/25 bg-secondary text-primary hover:bg-secondary/80 hover:text-primary",
              )}
            >
              <FileText aria-hidden="true" className="size-4" />
              Revisar documentos
              {textoDocumentos ? (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
                  {textoDocumentos}
                </span>
              ) : null}
            </Link>
            <Link
              href={`/panel/expedientes/${expediente.id}/paquete`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <FolderArchive aria-hidden="true" className="size-4" />
              Paquete
            </Link>
            {esAdmin ? (
              <EliminarExpediente
                expediente={{
                  id: expediente.id,
                  folio: expediente.folio,
                  estatus: expediente.estatus,
                  tipoInmueble: expediente.tipo_inmueble,
                  tipoPoliza: expediente.tipo_poliza,
                  createdAt: expediente.created_at,
                  actores: actoresOrdenados.map((actor) => ({
                    rol: actor.rol,
                    nombre: actor.nombre,
                    tipoPersona: actor.tipo_persona,
                  })),
                }}
                resumen={resumenEliminacion}
              />
            ) : null}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Creado {formatDateTime(expediente.created_at)}
        </p>
      </div>

      <ProgresoExpediente
        expedienteId={expediente.id}
        estatus={expediente.estatus}
        actores={progresoActores}
      />

      <section className="space-y-4" aria-labelledby="actores-expediente">
        <div className="space-y-1">
          <h2
            id="actores-expediente"
            className="font-heading text-xl font-semibold"
          >
            Actores y enlaces
          </h2>
          <p className="text-sm text-muted-foreground">
            Cada actor tiene un enlace personal. Al generar uno nuevo, el
            anterior queda revocado.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {actoresOrdenados.map((actor) => {
            const enlaces = [...(actor.enlaces_captura ?? [])].sort(
              (a, b) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime(),
            );
            const ultimo = enlaces[0] ?? null;

            const correos = [...(actor.notificaciones ?? [])]
              .filter((notificacion) => notificacion.canal === "correo")
              .sort(
                (a, b) =>
                  new Date(b.created_at).getTime() -
                  new Date(a.created_at).getTime(),
              );
            const ultimoCorreo = correos[0] ?? null;

            let estadoEnlace: EstadoEnlace = "ninguno";
            let enlaceActivo: EnlaceActivo | null = null;

            if (ultimo) {
              if (ultimo.revoked_at) {
                estadoEnlace = "revocado";
              } else if (new Date(ultimo.expira_at).getTime() <= ahora) {
                estadoEnlace = "expirado";
              } else {
                estadoEnlace = "activo";
                enlaceActivo = {
                  id: ultimo.id,
                  expiraAt: ultimo.expira_at,
                  lastUsedAt: ultimo.last_used_at,
                };
              }
            }

            const progresoActor = calcularProgresoActor(
              actor,
              tiposDocumentoActivos,
            );

            return (
              <section
                key={actor.id}
                data-actor-rol={actor.rol}
                className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-card"
                aria-labelledby={`actor-${actor.id}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3
                      id={`actor-${actor.id}`}
                      className="font-heading text-xl font-semibold"
                    >
                      {rolActorLabels[actor.rol] ?? actor.rol}
                    </h3>
                    <p className="text-sm font-medium break-words">
                      {actor.nombre}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {tipoPersonaLabels[actor.tipo_persona] ??
                        actor.tipo_persona}
                      {actor.extranjero ? " · Extranjero" : ""}
                    </p>
                  </div>
                  <span
                    data-testid="estado-actor"
                    className={cn(
                      "inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                      progresoActorBadgeClasses[progresoActor.estado],
                    )}
                  >
                    {progresoActor.estadoLabel}
                  </span>
                </div>

                <ChecklistActor progreso={progresoActor} />

                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Celular</dt>
                    <dd>{actor.celular || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Correo</dt>
                    <dd className="text-right break-all">
                      {actor.correo || "—"}
                    </dd>
                  </div>
                </dl>

                {!ultimoCorreo ? (
                  <p className="text-xs text-muted-foreground">
                    Sin correos enviados.
                  </p>
                ) : ultimoCorreo.estado === "enviada" ? (
                  <p className="text-xs text-muted-foreground">
                    Último correo enviado el{" "}
                    {formatDateTime(
                      ultimoCorreo.sent_at ?? ultimoCorreo.created_at,
                    )}
                    .
                  </p>
                ) : ultimoCorreo.estado === "pendiente" ? (
                  <p className="text-xs text-muted-foreground">
                    Último correo pendiente de envío.
                  </p>
                ) : (
                  <AlertaErrorCorreo
                    error={ultimoCorreo.error}
                    titulo="Último correo fallido"
                  />
                )}

                <EnlaceActor
                  actorId={actor.id}
                  actorNombre={actor.nombre}
                  actorCorreo={actor.correo}
                  expedienteFolio={expediente.folio}
                  enlaceActivo={enlaceActivo}
                  estadoEnlace={estadoEnlace}
                />
              </section>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] lg:items-start">
        <section
          className="rounded-xl border bg-card p-4 shadow-card sm:p-6"
          aria-labelledby="datos-expediente"
        >
          <h2
            id="datos-expediente"
            className="font-heading text-xl font-semibold"
          >
            Datos del expediente
          </h2>

          <dl className="mt-4 grid gap-4 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Renta mensual (MXN)
              </dt>
              <dd className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                {formatCurrency(expediente.monto_renta)}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Monto de póliza (sin IVA)
              </dt>
              <dd className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                {formatCurrency(expediente.monto_poliza)}
              </dd>
            </div>
          </dl>

          <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Dato
              label="Tipo de inmueble"
              valor={
                tipoInmuebleLabels[expediente.tipo_inmueble] ??
                expediente.tipo_inmueble
              }
            />
            <Dato
              label="Tipo de póliza"
              valor={
                tipoPolizaLabels[expediente.tipo_poliza] ??
                expediente.tipo_poliza
              }
            />
            <Dato
              label="Duración"
              valor={`${expediente.duracion_meses} meses`}
            />
            <Dato
              label="Periodo de gracia"
              valor={`${expediente.periodo_gracia_dias} días`}
            />
            <Dato
              label="Fecha de inicio"
              valor={formatDateOnly(expediente.fecha_inicio)}
            />
            <Dato
              label="Fecha de terminación"
              valor={formatDateOnly(expediente.fecha_terminacion)}
            />
            <Dato
              label="Fecha de firma"
              valor={formatDateOnly(expediente.fecha_firma)}
            />
            <Dato
              label="Asesor"
              valor={expediente.asesor?.nombre ?? "—"}
              className="xl:col-span-2"
            />
          </dl>
        </section>

        <NotasExpediente
          expedienteId={expediente.id}
          notas={expediente.notas ?? ""}
        />
      </div>

      <section className="space-y-4" aria-labelledby="historial-expediente">
        <div className="space-y-1">
          <h2
            id="historial-expediente"
            className="font-heading text-xl font-semibold"
          >
            Historial de estatus
          </h2>
          <p className="text-sm text-muted-foreground">
            Cambios automáticos y manuales del expediente.
          </p>
        </div>

        {!historial || historial.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Sin movimientos registrados.
          </p>
        ) : (
          <ol className="relative">
            {historial.map((movimiento, index) => {
              const esReciente = index === 0;
              const etiquetaNuevo =
                estatusLabels[movimiento.estatus_nuevo] ??
                movimiento.estatus_nuevo;
              const etiquetaAnterior = movimiento.estatus_anterior
                ? (estatusLabels[movimiento.estatus_anterior] ??
                  movimiento.estatus_anterior)
                : null;
              const usuario = movimiento.user_id
                ? (nombresUsuarios[movimiento.user_id] ?? "Personal")
                : "Sistema";

              return (
                <li
                  key={movimiento.id}
                  className="relative flex gap-3 pb-6 last:pb-0 sm:gap-4"
                >
                  {index < historial.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-5 bottom-0 left-[7px] w-px bg-border"
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative z-10 mt-1 size-4 shrink-0 rounded-full border-2",
                      esReciente
                        ? "border-primary bg-primary ring-4 ring-primary/15"
                        : "border-primary/40 bg-card",
                    )}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        {etiquetaAnterior ? (
                          <>
                            <span className="text-xs text-muted-foreground">
                              {etiquetaAnterior}
                            </span>
                            <ArrowRight
                              aria-hidden="true"
                              className="size-3.5 shrink-0 text-muted-foreground"
                            />
                          </>
                        ) : null}
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                            estatusBadgeClasses[movimiento.estatus_nuevo] ??
                              "bg-status-neutral text-status-neutral-foreground",
                          )}
                        >
                          {etiquetaNuevo}
                        </span>
                      </div>
                      <time
                        dateTime={movimiento.created_at}
                        className="shrink-0 text-xs text-muted-foreground tabular-nums"
                      >
                        {formatDateTime(movimiento.created_at)}
                      </time>
                    </div>
                    {movimiento.nota ? (
                      <p className="text-sm break-words text-muted-foreground">
                        {movimiento.nota}
                      </p>
                    ) : null}
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {movimiento.user_id ? (
                        <User
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                      ) : (
                        <Bot aria-hidden="true" className="size-3.5 shrink-0" />
                      )}
                      <span>{usuario}</span>
                      {esReciente ? (
                        <span className="sr-only">
                          {" "}
                          (movimiento más reciente)
                        </span>
                      ) : null}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

function Dato({
  label,
  valor,
  className,
}: {
  label: string;
  valor: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="text-sm font-medium">{valor}</dd>
    </div>
  );
}
