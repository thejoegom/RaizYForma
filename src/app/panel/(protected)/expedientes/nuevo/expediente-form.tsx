"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { construirMensajeWhatsApp } from "@/lib/enlaces-shared";
import {
  detectarDuplicadosActores,
  formatearMensajeDuplicado,
  mapearErroresZod,
  sumarMeses,
} from "@/lib/expedientes-form";
import { formatCurrency, formatDateTime, rolActorLabels } from "@/lib/format";
import { parseExpedienteFormData } from "@/lib/validations/expediente";
import { crearExpediente, marcarEnviadoPorWhatsApp } from "../actions";
import {
  CREAR_EXPEDIENTE_INICIAL,
  type EnlaceCreado,
  type RolActor,
} from "../types";
import { CotizadorPoliza, useCotizacionPoliza } from "./cotizador";

const actores = [
  {
    key: "arrendador",
    eyebrow: "Actor 1 · Propietario",
    titulo: "Arrendador (propietario)",
  },
  {
    key: "inquilino",
    eyebrow: "Actor 2 · Arrendatario",
    titulo: "Inquilino (arrendatario)",
  },
  {
    key: "fiador",
    eyebrow: "Actor 3 · Garantía",
    titulo: "Fiador u obligado solidario",
  },
] as const;

type AsesorOption = { nombre: string };
type TipoPersona = "fisica" | "moral";
type ContactoActor = { correo: string; celular: string };

function descritos(...ids: Array<string | false | null | undefined>) {
  const activos = ids.filter((id): id is string => Boolean(id));
  return activos.length > 0 ? activos.join(" ") : undefined;
}

function MensajeError({
  campo,
  mensaje,
}: {
  campo: string;
  mensaje?: string;
}) {
  if (!mensaje) {
    return null;
  }

  return (
    <p
      id={`${campo}-error`}
      className="text-xs font-medium text-destructive"
    >
      {mensaje}
    </p>
  );
}

function MensajeAdvertencia({
  campo,
  mensaje,
}: {
  campo: string;
  mensaje: string | null;
}) {
  if (!mensaje) {
    return null;
  }

  return (
    <p
      id={`${campo}-duplicado`}
      className="rounded-md border border-brand-secondary/40 bg-status-warning px-2.5 py-2 text-xs text-status-warning-foreground"
    >
      {mensaje}
    </p>
  );
}

function leerContactos(form: HTMLFormElement): Record<RolActor, ContactoActor> {
  const formData = new FormData(form);
  const texto = (key: string) => {
    const valor = formData.get(key);
    return typeof valor === "string" ? valor : "";
  };

  return {
    arrendador: {
      correo: texto("arrendador_correo"),
      celular: texto("arrendador_celular"),
    },
    inquilino: {
      correo: texto("inquilino_correo"),
      celular: texto("inquilino_celular"),
    },
    fiador: {
      correo: texto("fiador_correo"),
      celular: texto("fiador_celular"),
    },
  };
}

function EnlaceCreadoCard({
  enlace,
  folio,
}: {
  enlace: EnlaceCreado;
  folio: string;
}) {
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace.url);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      setError("No se pudo copiar. Selecciona el enlace y cópialo manualmente.");
    }
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    construirMensajeWhatsApp({
      nombre: enlace.nombre,
      folio,
      url: enlace.url,
    }),
  )}`;

  return (
    <li className="space-y-3 rounded-xl border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">
          {rolActorLabels[enlace.rol] ?? enlace.rol} · {enlace.nombre}
        </p>
        <p className="text-xs text-muted-foreground">
          Vence {formatDateTime(enlace.expiraAt)}
        </p>
      </div>

      <p
        className={`text-xs ${
          enlace.emailEnviado ? "text-primary" : "text-accent-foreground"
        }`}
      >
        {enlace.emailEnviado
          ? `Correo enviado a ${enlace.correo}.`
          : `No se pudo enviar el correo a ${enlace.correo}${
              enlace.emailError ? `: ${enlace.emailError}` : ""
            }. Puedes compartir el enlace manualmente.`}
      </p>

      <Input
        readOnly
        value={enlace.url}
        aria-label={`Enlace de captura para ${enlace.rol}`}
        onFocus={(event) => event.currentTarget.select()}
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={copiar}
        >
          {copiado ? "Copiado" : "Copiar enlace"}
        </Button>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", size: "sm" })}
          onClick={() => {
            if (enlace.id) {
              void marcarEnviadoPorWhatsApp(enlace.id);
            }
          }}
        >
          Compartir por WhatsApp
        </a>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function ExpedienteForm({ asesores }: { asesores: AsesorOption[] }) {
  const [state, formAction, isPending] = useActionState(
    crearExpediente,
    CREAR_EXPEDIENTE_INICIAL,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tieneAsesor, setTieneAsesor] = useState(false);
  const [tipoInmueble, setTipoInmueble] = useState<
    "habitacional" | "comercial"
  >("habitacional");
  const [tipoPoliza, setTipoPoliza] = useState<"basica" | "plus">("basica");
  const [duracionMeses, setDuracionMeses] = useState("12");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaTerminacion, setFechaTerminacion] = useState("");
  const [fechaTerminacionManual, setFechaTerminacionManual] = useState(false);
  const [montoRentaRaw, setMontoRentaRaw] = useState("");
  const [tiposPersona, setTiposPersona] = useState<Record<RolActor, TipoPersona>>(
    {
      arrendador: "fisica",
      inquilino: "fisica",
      fiador: "fisica",
    },
  );
  const [contactos, setContactos] = useState<
    Record<RolActor, ContactoActor>
  >({
    arrendador: { correo: "", celular: "" },
    inquilino: { correo: "", celular: "" },
    fiador: { correo: "", celular: "" },
  });

  const guardActivo = dirty && state.status !== "success";
  const cotizador = useCotizacionPoliza({
    tipoInmueble,
    tipoPoliza,
    montoRentaRaw,
    fechaInicio,
  });

  useEffect(() => {
    if (!guardActivo) {
      return;
    }

    function manejarBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", manejarBeforeUnload);
    return () => window.removeEventListener("beforeunload", manejarBeforeUnload);
  }, [guardActivo]);

  const duplicados = useMemo(
    () =>
      detectarDuplicadosActores(
        actores.map((actor) => ({
          key: actor.key,
          etiqueta: rolActorLabels[actor.key] ?? actor.key,
          correo: contactos[actor.key].correo,
          celular: contactos[actor.key].celular,
        })),
      ),
    [contactos],
  );

  function confirmarSalida(): boolean {
    if (!guardActivo) {
      return true;
    }

    return window.confirm(
      "Tienes datos sin guardar en el nuevo expediente. ¿Seguro que quieres salir? Se perderán los cambios capturados.",
    );
  }

  function handleSalir(event: MouseEvent<HTMLAnchorElement>) {
    if (!confirmarSalida()) {
      event.preventDefault();
    }
  }

  function validar(form: HTMLFormElement): Record<string, string> {
    const formData = new FormData(form);
    const resultado = parseExpedienteFormData(formData);
    const mapa: Record<string, string> = resultado.success
      ? {}
      : mapearErroresZod(resultado.error.issues);

    if (tieneAsesor) {
      const valorAsesor = formData.get("asesor_nombre");
      if (
        (typeof valorAsesor !== "string" || valorAsesor.trim() === "") &&
        !mapa.asesor_nombre
      ) {
        mapa.asesor_nombre = "El nombre del asesor es obligatorio.";
      }
    } else {
      delete mapa.asesor_nombre;
      delete mapa.asesor_celular;
      delete mapa.asesor_correo;
    }

    return mapa;
  }

  function revalidarCampos(
    campos: string[],
    form: HTMLFormElement | null = formRef.current,
  ) {
    if (!form) {
      return;
    }

    const resultado = validar(form);
    setErrors((previos) => {
      const siguientes = { ...previos };
      let cambio = false;

      for (const campo of campos) {
        if (resultado[campo]) {
          if (siguientes[campo] !== resultado[campo]) {
            siguientes[campo] = resultado[campo];
            cambio = true;
          }
        } else if (campo in siguientes) {
          delete siguientes[campo];
          cambio = true;
        }
      }

      return cambio ? siguientes : previos;
    });
  }

  function handleFormInteraction(event: FormEvent<HTMLFormElement>) {
    if (state.status === "success") {
      return;
    }

    setDirty(true);

    const target = event.target;
    if (
      !(
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      )
    ) {
      return;
    }

    const name = target.name;
    if (!name) {
      return;
    }

    const form = formRef.current;
    if (!form) {
      return;
    }

    if (
      name.endsWith("_correo") ||
      name.endsWith("_celular")
    ) {
      if (
        name.startsWith("arrendador_") ||
        name.startsWith("inquilino_") ||
        name.startsWith("fiador_")
      ) {
        const nuevos = leerContactos(form);
        setContactos((previos) =>
          JSON.stringify(previos) === JSON.stringify(nuevos)
            ? previos
            : nuevos,
        );
      }
    }

    if (errors[name]) {
      const campos = [name];
      if (name === "fecha_inicio" && errors.fecha_terminacion) {
        campos.push("fecha_terminacion");
      }
      revalidarCampos(campos, form);
    }
  }

  function handleFormBlur(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (
      !(
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      )
    ) {
      return;
    }

    const name = target.name;
    if (!name) {
      return;
    }

    const campos = [name];
    if (name === "fecha_inicio") {
      campos.push("fecha_terminacion");
    }
    revalidarCampos(campos);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const resultado = validar(form);

    if (Object.keys(resultado).length > 0) {
      event.preventDefault();
      setErrors(resultado);

      const controles = Array.from(
        form.querySelectorAll<HTMLElement>("[name]"),
      );
      const primero = controles.find((control) => {
        const name = control.getAttribute("name");
        return name !== null && name in resultado;
      });

      if (primero) {
        const reduceMotion =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        primero.scrollIntoView?.({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "center",
        });
        primero.focus({ preventScroll: true });
      }
      return;
    }

    setErrors({});
  }

  if (state.status === "success") {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <Link
            href="/panel/expedientes"
            className="text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover"
          >
            ← Expedientes
          </Link>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Nuevo expediente
          </h1>
          <p className="text-sm text-muted-foreground">
            Captura los datos básicos y los contactos de los tres actores; los
            tres son obligatorios. Se generará un enlace personal para cada uno.
          </p>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-primary/20 bg-secondary p-4">
            <p className="font-medium text-primary">Expediente creado</p>
            <p className="text-sm text-secondary-foreground">
              Folio <span className="font-medium">{state.folio}</span>. Los
              enlaces personales ya están generados.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="font-heading text-xl font-semibold">
              Enlaces de captura
            </h2>
            <p className="text-sm text-muted-foreground">
              Por seguridad, estos enlaces solo se muestran ahora. Si se pierden,
              genera uno nuevo desde el expediente.
            </p>
          </div>

          <ul className="space-y-3">
            {state.enlaces.map((enlace) => (
              <EnlaceCreadoCard
                key={enlace.rol}
                enlace={enlace}
                folio={state.folio}
              />
            ))}
          </ul>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={() => {
                // Navegación completa para descartar los tokens del DOM:
                // Cache Components conserva la ruta anterior oculta en Activity.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign(`/panel/expedientes/${state.expedienteId}`);
              }}
            >
              Ver expediente
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign("/panel/expedientes");
              }}
            >
              Ir a expedientes
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const errorServidor = state.status === "error" ? state.error : null;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/panel/expedientes"
          onClick={handleSalir}
          className="text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          ← Expedientes
        </Link>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Nuevo expediente
        </h1>
        <p className="text-sm text-muted-foreground">
          Captura los datos básicos y los contactos de los tres actores; los
          tres son obligatorios. Se generará un enlace personal para cada uno.
        </p>
      </div>

      <form
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        onInput={handleFormInteraction}
        onChange={handleFormInteraction}
        onBlur={handleFormBlur}
        noValidate
        className="space-y-8 pb-4"
      >
        {errorServidor ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {errorServidor}
          </p>
        ) : null}

        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
          <div className="space-y-1">
            <h2 className="font-heading text-xl font-semibold">
              Datos del expediente
            </h2>
            <p className="text-sm text-muted-foreground">
              Datos generales de la póliza y del inmueble.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="tipo_inmueble">Tipo de inmueble</Label>
              <Select
                id="tipo_inmueble"
                name="tipo_inmueble"
                value={tipoInmueble}
                onChange={(event) =>
                  setTipoInmueble(
                    event.target.value as "habitacional" | "comercial",
                  )
                }
                disabled={isPending}
                required
                aria-required="true"
                aria-invalid={errors.tipo_inmueble ? true : undefined}
                aria-describedby={descritos(
                  errors.tipo_inmueble && "tipo_inmueble-error",
                )}
              >
                <option value="habitacional">Habitacional</option>
                <option value="comercial">Comercial</option>
              </Select>
              <MensajeError
                campo="tipo_inmueble"
                mensaje={errors.tipo_inmueble}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tipo_poliza">Tipo de póliza</Label>
              <Select
                id="tipo_poliza"
                name="tipo_poliza"
                value={tipoPoliza}
                onChange={(event) =>
                  setTipoPoliza(event.target.value as "basica" | "plus")
                }
                disabled={isPending}
                required
                aria-required="true"
                aria-invalid={errors.tipo_poliza ? true : undefined}
                aria-describedby={descritos(
                  errors.tipo_poliza && "tipo_poliza-error",
                )}
              >
                <option value="basica">Básica</option>
                <option value="plus">Plus</option>
              </Select>
              <MensajeError
                campo="tipo_poliza"
                mensaje={errors.tipo_poliza}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="duracion_meses">Duración (meses)</Label>
              <Input
                id="duracion_meses"
                name="duracion_meses"
                type="number"
                min={1}
                max={240}
                value={duracionMeses}
                onChange={(event) => {
                  const valor = event.target.value;
                  setDuracionMeses(valor);
                  if (!fechaTerminacionManual) {
                    setFechaTerminacion(sumarMeses(fechaInicio, valor));
                  }
                }}
                required
                aria-required="true"
                disabled={isPending}
                aria-invalid={errors.duracion_meses ? true : undefined}
                aria-describedby={descritos(
                  errors.duracion_meses && "duracion_meses-error",
                )}
              />
              <MensajeError
                campo="duracion_meses"
                mensaje={errors.duracion_meses}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fecha_inicio">
                Fecha de inicio (opcional)
              </Label>
              <Input
                id="fecha_inicio"
                name="fecha_inicio"
                type="date"
                value={fechaInicio}
                onChange={(event) => {
                  const valor = event.target.value;
                  setFechaInicio(valor);
                  if (!fechaTerminacionManual) {
                    setFechaTerminacion(sumarMeses(valor, duracionMeses));
                  }
                }}
                disabled={isPending}
                aria-invalid={errors.fecha_inicio ? true : undefined}
                aria-describedby={descritos(
                  errors.fecha_inicio && "fecha_inicio-error",
                )}
              />
              <MensajeError
                campo="fecha_inicio"
                mensaje={errors.fecha_inicio}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fecha_terminacion">
                Fecha de terminación (opcional)
              </Label>
              <Input
                id="fecha_terminacion"
                name="fecha_terminacion"
                type="date"
                value={fechaTerminacion}
                onChange={(event) => {
                  const valor = event.target.value;
                  setFechaTerminacion(valor);
                  setFechaTerminacionManual(valor !== "");
                }}
                disabled={isPending}
                aria-invalid={errors.fecha_terminacion ? true : undefined}
                aria-describedby={descritos(
                  errors.fecha_terminacion && "fecha_terminacion-error",
                  fechaTerminacionManual && "fecha_terminacion-hint",
                )}
              />
              {fechaTerminacionManual ? (
                <p
                  id="fecha_terminacion-hint"
                  className="text-xs text-muted-foreground"
                >
                  Fecha manual: no se ajusta automáticamente con la duración.
                </p>
              ) : null}
              <MensajeError
                campo="fecha_terminacion"
                mensaje={errors.fecha_terminacion}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fecha_firma">Fecha de firma (opcional)</Label>
              <Input
                id="fecha_firma"
                name="fecha_firma"
                type="date"
                disabled={isPending}
                aria-invalid={errors.fecha_firma ? true : undefined}
                aria-describedby={descritos(
                  errors.fecha_firma && "fecha_firma-error",
                )}
              />
              <MensajeError campo="fecha_firma" mensaje={errors.fecha_firma} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="periodo_gracia_dias">
                Periodo de gracia (días, opcional)
              </Label>
              <Input
                id="periodo_gracia_dias"
                name="periodo_gracia_dias"
                type="number"
                min={0}
                max={365}
                defaultValue={0}
                disabled={isPending}
                aria-invalid={errors.periodo_gracia_dias ? true : undefined}
                aria-describedby={descritos(
                  errors.periodo_gracia_dias && "periodo_gracia_dias-error",
                )}
              />
              <MensajeError
                campo="periodo_gracia_dias"
                mensaje={errors.periodo_gracia_dias}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="monto_renta">
                Monto de renta mensual (opcional)
              </Label>
              <MoneyInput
                id="monto_renta"
                name="monto_renta"
                prefix="$"
                suffix="MXN"
                placeholder="10,000"
                disabled={isPending}
                onValueChange={setMontoRentaRaw}
                aria-invalid={errors.monto_renta ? true : undefined}
                aria-describedby={descritos(
                  errors.monto_renta && "monto_renta-error",
                )}
              />
              <MensajeError
                campo="monto_renta"
                mensaje={errors.monto_renta}
              />
            </div>

            <CotizadorPoliza
              estado={cotizador.estado}
              tipoInmueble={tipoInmueble}
              tipoPoliza={tipoPoliza}
              montoRenta={cotizador.montoRenta}
            />
          </div>

          <div className="space-y-4 rounded-xl border border-border bg-muted/40 p-4">
            <div className="flex items-center gap-3">
              <input
                id="tiene_asesor"
                type="checkbox"
                checked={tieneAsesor}
                onChange={(event) => {
                  const marcado = event.target.checked;
                  setTieneAsesor(marcado);
                  if (!marcado) {
                    setErrors((previos) => {
                      const siguientes = { ...previos };
                      delete siguientes.asesor_nombre;
                      delete siguientes.asesor_celular;
                      delete siguientes.asesor_correo;
                      return siguientes;
                    });
                  }
                }}
                disabled={isPending}
                className="size-5 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              />
              <Label
                htmlFor="tiene_asesor"
                className="min-h-11 cursor-pointer md:min-h-0"
              >
                ¿El expediente tiene asesor?
              </Label>
            </div>

            {tieneAsesor ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="asesor_nombre">Nombre del asesor</Label>
                  <Input
                    id="asesor_nombre"
                    name="asesor_nombre"
                    list="asesores-lista"
                    placeholder="Ej. Ana Martínez"
                    autoComplete="off"
                    maxLength={200}
                    required
                    aria-required="true"
                    disabled={isPending}
                    aria-invalid={errors.asesor_nombre ? true : undefined}
                    aria-describedby={descritos(
                      errors.asesor_nombre && "asesor_nombre-error",
                    )}
                  />
                  <datalist id="asesores-lista">
                    {asesores.map((asesor, index) => (
                      <option
                        key={`${asesor.nombre}-${index}`}
                        value={asesor.nombre}
                      />
                    ))}
                  </datalist>
                  <MensajeError
                    campo="asesor_nombre"
                    mensaje={errors.asesor_nombre}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="asesor_celular">
                    Celular del asesor (opcional)
                  </Label>
                  <Input
                    id="asesor_celular"
                    name="asesor_celular"
                    type="tel"
                    maxLength={30}
                    placeholder="55 1234 5678"
                    autoComplete="off"
                    disabled={isPending}
                    aria-invalid={errors.asesor_celular ? true : undefined}
                    aria-describedby={descritos(
                      errors.asesor_celular && "asesor_celular-error",
                    )}
                  />
                  <MensajeError
                    campo="asesor_celular"
                    mensaje={errors.asesor_celular}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="asesor_correo">
                    Correo del asesor (opcional)
                  </Label>
                  <Input
                    id="asesor_correo"
                    name="asesor_correo"
                    type="email"
                    maxLength={200}
                    placeholder="nombre@correo.com"
                    autoComplete="off"
                    disabled={isPending}
                    aria-invalid={errors.asesor_correo ? true : undefined}
                    aria-describedby={descritos(
                      errors.asesor_correo && "asesor_correo-error",
                    )}
                  />
                  <MensajeError
                    campo="asesor_correo"
                    mensaje={errors.asesor_correo}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <Label htmlFor="notas">Notas (opcional)</Label>
            <Textarea
              id="notas"
              name="notas"
              rows={3}
              maxLength={2000}
              placeholder="Contexto o indicaciones internas"
              disabled={isPending}
              aria-invalid={errors.notas ? true : undefined}
              aria-describedby={descritos(errors.notas && "notas-error")}
            />
            <MensajeError campo="notas" mensaje={errors.notas} />
          </div>
        </section>

        {actores.map((actor) => {
          const esMoral = tiposPersona[actor.key] === "moral";
          const campoNombre = `${actor.key}_nombre`;
          const campoCelular = `${actor.key}_celular`;
          const campoCorreo = `${actor.key}_correo`;
          const campoCorreoDup = formatearMensajeDuplicado(
            "correo",
            duplicados[actor.key]?.correo ?? [],
          );
          const campoCelularDup = formatearMensajeDuplicado(
            "celular",
            duplicados[actor.key]?.celular ?? [],
          );

          return (
            <fieldset
              key={actor.key}
              data-actor={actor.key}
              className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6"
            >
              <legend className="sr-only">{actor.titulo}</legend>

              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  {actor.eyebrow}
                </p>
                <h2 className="font-heading text-xl font-semibold">
                  {actor.titulo}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Recibirá su enlace personal para completar documentación.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor={`${actor.key}_tipo_persona`}>
                    Tipo de persona
                  </Label>
                  <Select
                    id={`${actor.key}_tipo_persona`}
                    name={`${actor.key}_tipo_persona`}
                    value={tiposPersona[actor.key]}
                    onChange={(event) =>
                      setTiposPersona((previos) => ({
                        ...previos,
                        [actor.key]: event.target.value as TipoPersona,
                      }))
                    }
                    disabled={isPending}
                    required
                    aria-required="true"
                    aria-invalid={
                      errors[`${actor.key}_tipo_persona`] ? true : undefined
                    }
                    aria-describedby={descritos(
                      errors[`${actor.key}_tipo_persona`] &&
                        `${actor.key}_tipo_persona-error`,
                    )}
                  >
                    <option value="fisica">Persona física</option>
                    <option value="moral">Persona moral</option>
                  </Select>
                  <MensajeError
                    campo={`${actor.key}_tipo_persona`}
                    mensaje={errors[`${actor.key}_tipo_persona`]}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor={campoNombre}>
                    {esMoral ? "Razón social" : "Nombre completo"}
                  </Label>
                  <Input
                    id={campoNombre}
                    name={campoNombre}
                    placeholder={
                      esMoral
                        ? "Ej. Inmobiliaria del Valle S.A. de C.V."
                        : "Ej. Mariana López García"
                    }
                    required
                    aria-required="true"
                    maxLength={200}
                    autoComplete="off"
                    disabled={isPending}
                    aria-invalid={errors[campoNombre] ? true : undefined}
                    aria-describedby={descritos(
                      errors[campoNombre] && `${campoNombre}-error`,
                    )}
                  />
                  <MensajeError
                    campo={campoNombre}
                    mensaje={errors[campoNombre]}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor={campoCelular}>Celular</Label>
                  <Input
                    id={campoCelular}
                    name={campoCelular}
                    type="tel"
                    placeholder="55 1234 5678"
                    required
                    aria-required="true"
                    maxLength={30}
                    autoComplete="off"
                    disabled={isPending}
                    aria-invalid={errors[campoCelular] ? true : undefined}
                    aria-describedby={descritos(
                      errors[campoCelular] && `${campoCelular}-error`,
                      campoCelularDup && `${campoCelular}-duplicado`,
                    )}
                  />
                  <MensajeError
                    campo={campoCelular}
                    mensaje={errors[campoCelular]}
                  />
                  <MensajeAdvertencia
                    campo={campoCelular}
                    mensaje={campoCelularDup}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor={campoCorreo}>Correo electrónico</Label>
                  <Input
                    id={campoCorreo}
                    name={campoCorreo}
                    type="email"
                    placeholder="nombre@correo.com"
                    required
                    aria-required="true"
                    maxLength={200}
                    autoComplete="off"
                    disabled={isPending}
                    aria-invalid={errors[campoCorreo] ? true : undefined}
                    aria-describedby={descritos(
                      errors[campoCorreo] && `${campoCorreo}-error`,
                      campoCorreoDup && `${campoCorreo}-duplicado`,
                    )}
                  />
                  <MensajeError
                    campo={campoCorreo}
                    mensaje={errors[campoCorreo]}
                  />
                  <MensajeAdvertencia
                    campo={campoCorreo}
                    mensaje={campoCorreoDup}
                  />
                </div>
              </div>
            </fieldset>
          );
        })}

        <div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-card/95 px-4 py-3 shadow-bar backdrop-blur sm:-mx-6 sm:px-6 sm:py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="space-y-1 text-sm">
              <p className="font-medium">3 enlaces personales obligatorios</p>
              {cotizador.cotizacion ? (
                <p className="tabular-nums text-muted-foreground">
                  Póliza estimada:{" "}
                  {formatCurrency(cotizador.cotizacion.monto)} MXN (sin IVA)
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Link
                href="/panel/expedientes"
                onClick={handleSalir}
                className={buttonVariants({
                  variant: "outline",
                  className: "h-11 w-full justify-center sm:h-10 sm:w-auto",
                })}
              >
                Cancelar
              </Link>
              <Button
                type="submit"
                disabled={isPending}
                className="h-auto min-h-11 w-full whitespace-normal px-4 py-2 text-center sm:w-auto"
              >
                {isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                    Creando expediente…
                  </>
                ) : (
                  "Crear expediente y generar enlaces"
                )}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
