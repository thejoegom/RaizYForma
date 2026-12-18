"use client";

import { cn } from "cn";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RotateCcw,
  Save,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type InputHTMLAttributes,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AVISO_PRIVACIDAD_VERSION } from "@/lib/aviso-privacidad";
import { datoReferencias, datoTexto } from "@/lib/captura-datos";
import { formatearClabe, limpiarClabe } from "@/lib/cuenta";
import { calcularDuracion } from "@/lib/fecha";
import { formatDateTime } from "@/lib/format";
import { limpiarMoneda } from "@/lib/moneda";
import {
  evaluarObligatoriosCaptura,
  formatHoraPortal,
  type EstadoFormularioPortal,
} from "@/lib/portal-captura";
import {
  validarCaptura,
  type CapturaPayloadInput,
} from "@/lib/validations/captura";
import { guardarCaptura } from "./actions";
import { AvisoParrafos } from "./aviso-parrafos";
import type { ActorPortal, ExpedientePortal } from "./portal-tipos";
import { scrollASeccion } from "./scroll-seccion";

type Opcion = { value: string; label: string };

const ESTADO_CIVIL_OPTIONS: Opcion[] = [
  { value: "", label: "Selecciona…" },
  { value: "soltero", label: "Soltero(a)" },
  { value: "casado", label: "Casado(a)" },
  { value: "divorciado", label: "Divorciado(a)" },
  { value: "viudo", label: "Viudo(a)" },
  { value: "union_libre", label: "Unión libre" },
];

const MANTENIMIENTO_OPTIONS: Opcion[] = [
  { value: "", label: "Selecciona…" },
  { value: "incluido", label: "Incluido en la renta" },
  { value: "adicional", label: "Adicional a la renta" },
];

const SERVICIOS_OPTIONS: Opcion[] = [
  { value: "", label: "Selecciona…" },
  { value: "inquilino", label: "Los paga el inquilino" },
  { value: "renta", label: "Los cubre la renta" },
];

const TIPO_OCUPACION_OPTIONS: Opcion[] = [
  { value: "", label: "Selecciona…" },
  { value: "casa_familiar", label: "Casa familiar" },
  { value: "rentada", label: "Rentada" },
];

const OCUPACION_OPTIONS: Opcion[] = [
  { value: "", label: "Selecciona…" },
  { value: "empleado", label: "Empleado(a)" },
  { value: "independiente", label: "Independiente" },
];

const INMUEBLE_OPTIONS: Opcion[] = [
  { value: "habitacional", label: "Habitacional" },
  { value: "comercial", label: "Comercial" },
];

const GARANTIA_OPTIONS: Opcion[] = [
  { value: "", label: "Selecciona…" },
  { value: "propiedad", label: "Propiedad en garantía" },
  { value: "ingresos", label: "Ingresos" },
];

type CampoTextoProps = {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  type?: "text" | "email" | "tel" | "number" | "date";
  required?: boolean;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number | string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  mayusculas?: boolean;
};

function CampoTexto({
  id,
  name,
  label,
  defaultValue = "",
  type = "text",
  required,
  placeholder,
  hint,
  maxLength,
  min,
  max,
  step,
  inputMode,
  autoComplete,
  mayusculas = false,
}: CampoTextoProps) {
  const [valor, setValor] = useState(() =>
    mayusculas ? defaultValue.toUpperCase() : defaultValue,
  );
  const hintId = `${id}-hint`;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Input
        id={id}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        maxLength={maxLength}
        min={min}
        max={max}
        step={step}
        inputMode={inputMode}
        autoComplete={autoComplete}
        aria-describedby={hint ? hintId : undefined}
        className="text-base md:text-sm"
        {...(mayusculas
          ? {
              value: valor,
              autoCapitalize: "characters",
              onChange: (event: ChangeEvent<HTMLInputElement>) =>
                setValor(event.target.value.toUpperCase()),
            }
          : { defaultValue })}
      />
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function CampoSelect({
  id,
  name,
  label,
  defaultValue = "",
  options,
  hint,
  required,
  onValueChange,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  options: Opcion[];
  hint?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const hintId = `${id}-hint`;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Select
        id={id}
        name={name}
        defaultValue={defaultValue}
        required={required}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onValueChange?.(event.target.value)}
        className="text-base md:text-sm"
      >
        {options.map((opcion) => (
          <option key={opcion.value} value={opcion.value}>
            {opcion.label}
          </option>
        ))}
      </Select>
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function CampoTextarea({
  id,
  name,
  label,
  defaultValue = "",
  placeholder,
  hint,
  maxLength,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
}) {
  const hintId = `${id}-hint`;

  return (
    <div className="space-y-2 sm:col-span-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={2}
        aria-describedby={hint ? hintId : undefined}
        className="min-h-16 text-base md:text-sm"
      />
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function CampoMoneda({
  id,
  name,
  label,
  defaultValue = "",
  hint,
  placeholder,
  disabled = false,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  hint?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const hintId = `${id}-hint`;

  return (
    <div className="space-y-2">
      <Label htmlFor={id} className={disabled ? "opacity-60" : undefined}>
        {label}
      </Label>
      <MoneyInput
        id={id}
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
        className="text-base tabular-nums md:text-sm"
      />
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function CampoClabe({
  id,
  name,
  label,
  defaultValue = "",
  hint,
  onValidezChange,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  hint?: string;
  onValidezChange?: (invalida: boolean) => void;
}) {
  const [valor, setValor] = useState(() => formatearClabe(defaultValue));
  const [error, setError] = useState<string | null>(null);
  const digitos = limpiarClabe(valor).length;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function validarEnBlur(valorActual: string) {
    const cantidad = limpiarClabe(valorActual).length;
    const invalida = cantidad > 0 && cantidad !== 18;
    setError(invalida ? "La CLABE debe tener 18 dígitos." : null);
    onValidezChange?.(invalida);
  }

  function manejarCambio(event: ChangeEvent<HTMLInputElement>) {
    const siguiente = formatearClabe(event.target.value);
    setValor(siguiente);
    const cantidad = limpiarClabe(siguiente).length;

    if (error && (cantidad === 0 || cantidad === 18)) {
      setError(null);
      onValidezChange?.(false);
    }
  }

  const descritoPor =
    [hint ? hintId : null, error ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={valor}
        onChange={manejarCambio}
        onBlur={(event) => validarEnBlur(event.currentTarget.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor}
        className="text-base tabular-nums md:text-sm"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        {hint ? (
          <p id={hintId} className="text-muted-foreground">
            {hint}
          </p>
        ) : (
          <span />
        )}
        <p className="shrink-0 tabular-nums text-muted-foreground">
          {digitos} / 18 dígitos
        </p>
      </div>
      {error ? (
        <p id={errorId} className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CampoPeriodo({
  idPrefix,
  label,
  hint,
  defaultInicio = "",
  defaultFin = "",
  defaultDuracion = "",
  hoy,
}: {
  idPrefix: string;
  label: string;
  hint?: string;
  defaultInicio?: string;
  defaultFin?: string;
  defaultDuracion?: string;
  hoy: string;
}) {
  const [inicio, setInicio] = useState(defaultInicio);
  const [fin, setFin] = useState(defaultFin);
  const [hastaActualidad, setHastaActualidad] = useState(
    Boolean(defaultInicio) && !defaultFin,
  );
  const [touched, setTouched] = useState(false);

  const fechaFinEfectiva = hastaActualidad ? hoy : fin;
  const duracion =
    inicio && fechaFinEfectiva
      ? calcularDuracion(inicio, fechaFinEfectiva)
      : "";
  const inicioMayorQueFin = Boolean(
    inicio && fin && !hastaActualidad && fin < inicio,
  );

  const textoMostrado = inicio
    ? inicioMayorQueFin
      ? "La fecha de fin es anterior a la fecha de inicio."
      : duracion
        ? `Duración: ${duracion}`
        : hastaActualidad
          ? "No se pudo calcular la duración."
          : "Selecciona la fecha de fin o marca “Hasta la actualidad”."
    : !touched && defaultDuracion
      ? `Duración registrada: ${defaultDuracion}`
      : "Selecciona la fecha de inicio.";

  const valorGuardado = inicio
    ? inicioMayorQueFin
      ? ""
      : duracion
    : touched
      ? ""
      : defaultDuracion;

  const nameInicio = `datos_${idPrefix}_inicio`;
  const nameFin = `datos_${idPrefix}_fin`;
  const nameDuracion = `datos_${idPrefix}`;

  return (
    <fieldset className="space-y-3 rounded-lg border bg-muted/30 p-4 sm:col-span-2">
      <legend className="px-1 text-sm font-medium">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}_inicio`}>Fecha de inicio</Label>
          <Input
            id={`${idPrefix}_inicio`}
            name={nameInicio}
            type="date"
            value={inicio}
            max={fin || undefined}
            onChange={(event) => {
              setTouched(true);
              setInicio(event.target.value);
            }}
            className="text-base md:text-sm"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}_fin`}>Fecha de fin</Label>
          <Input
            id={`${idPrefix}_fin`}
            name={nameFin}
            type="date"
            value={hastaActualidad ? "" : fin}
            min={inicio || undefined}
            disabled={hastaActualidad}
            onChange={(event) => {
              setTouched(true);
              setFin(event.target.value);
            }}
            className="text-base md:text-sm"
          />
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={hastaActualidad}
          onChange={(event) => {
            setTouched(true);
            setHastaActualidad(event.target.checked);
            if (event.target.checked) {
              setFin("");
            }
          }}
          className="size-5 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        />
        Hasta la actualidad (hoy {hoy})
      </label>
      <input type="hidden" name={nameDuracion} value={valorGuardado} />
      <p
        className={
          inicioMayorQueFin
            ? "text-xs text-destructive"
            : "text-xs text-muted-foreground"
        }
      >
        {textoMostrado}
      </p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </fieldset>
  );
}

const CAMPOS_MONEDA = new Set([
  "mantenimiento_monto",
  "ingresos_mensuales",
  "otros_ingresos",
]);

function valorFormulario(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function construirPayload(
  form: HTMLFormElement,
  actor: ActorPortal,
): CapturaPayloadInput {
  const formData = new FormData(form);
  const datos: Record<string, unknown> = {};

  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || !key.startsWith("datos_")) {
      continue;
    }

    const clave = key.slice("datos_".length);
    let dato = value.trim();

    if (CAMPOS_MONEDA.has(clave)) {
      dato = limpiarMoneda(dato);
    } else if (clave === "cuenta_clabe") {
      dato = limpiarClabe(dato);
    } else if (clave === "rfc") {
      dato = dato.toUpperCase();
    }

    datos[clave] = dato;
  }

  if (actor.rol !== "arrendador" && actor.tipo_persona === "fisica") {
    datos.referencias = [1, 2, 3].map((numero) => ({
      nombre: valorFormulario(formData, `referencia_${numero}_nombre`),
      telefono: valorFormulario(formData, `referencia_${numero}_telefono`),
      relacion: valorFormulario(formData, `referencia_${numero}_relacion`),
    }));
  }

  const payload: CapturaPayloadInput = {
    nombre: valorFormulario(formData, "nombre"),
    celular: valorFormulario(formData, "celular"),
    correo: valorFormulario(formData, "correo"),
    extranjero: formData.get("extranjero") === "on",
    datos,
  };

  if (actor.rol === "arrendador") {
    const montoRaw = limpiarMoneda(valorFormulario(formData, "monto_renta"));
    const montoNumero = montoRaw === "" ? null : Number(montoRaw);

    payload.inmueble = {
      tipo_inmueble: valorFormulario(formData, "inmueble_tipo"),
      monto_renta:
        montoNumero === null || Number.isNaN(montoNumero)
          ? null
          : montoNumero,
    };
  }

  return payload;
}

export function FormularioCaptura({
  token,
  actor,
  expediente,
  hoy,
  onEstadoChange,
}: {
  token: string;
  actor: ActorPortal;
  expediente: ExpedientePortal;
  hoy: string;
  onEstadoChange?: (estado: EstadoFormularioPortal) => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const timerRef = useRef<number | null>(null);
  const enVueloRef = useRef(false);
  const clabeInvalidaRef = useRef(false);
  const ultimoGuardadoRef = useRef({
    extranjero: actor.extranjero,
    ocupacion: datoTexto(actor.datos, "ocupacion"),
    garantiaTipo: datoTexto(actor.datos, "garantia_tipo"),
  });

  const [estado, setEstado] = useState<
    "idle" | "dirty" | "saving" | "saved" | "error"
  >("idle");
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardadoAt, setGuardadoAt] = useState<string | null>(null);
  const [estadoCivil, setEstadoCivil] = useState(() =>
    datoTexto(actor.datos, "estado_civil"),
  );
  const [mantenimientoIncluido, setMantenimientoIncluido] = useState(() =>
    datoTexto(actor.datos, "mantenimiento_incluido"),
  );
  const [garantiaTipo, setGarantiaTipo] = useState(() =>
    datoTexto(actor.datos, "garantia_tipo"),
  );
  const [clabeInvalida, setClabeInvalida] = useState(false);
  const [obligatorios, setObligatorios] = useState(() =>
    evaluarObligatoriosCaptura({
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      nombre: actor.nombre,
      celular: actor.celular ?? "",
      correo: actor.correo ?? "",
      datos: actor.datos,
    }),
  );

  const sincronizado =
    (estado === "idle" || estado === "saved") && !clabeInvalida;

  useEffect(() => {
    onEstadoChange?.({ obligatorios, sincronizado });
  }, [obligatorios, sincronizado, onEstadoChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function actualizarObligatorios() {
    if (!formRef.current) {
      return;
    }

    const payload = construirPayload(formRef.current, actor);
    const siguiente = evaluarObligatoriosCaptura({
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      nombre: payload.nombre,
      celular: payload.celular,
      correo: payload.correo,
      datos: payload.datos,
    });

    setObligatorios((previo) =>
      previo.llenos === siguiente.llenos &&
      previo.total === siguiente.total &&
      previo.completos === siguiente.completos &&
      previo.faltantes.join(",") === siguiente.faltantes.join(",")
        ? previo
        : siguiente,
    );
  }

  function manejarValidezClabe(invalida: boolean) {
    clabeInvalidaRef.current = invalida;
    setClabeInvalida(invalida);

    if (invalida) {
      setEstado((previo) => (previo === "saving" ? previo : "dirty"));
      setMensaje("La CLABE debe tener 18 dígitos.");
    }
  }

  async function guardar(autosave: boolean) {
    if (!formRef.current) {
      return;
    }

    if (clabeInvalidaRef.current) {
      setEstado(autosave ? "dirty" : "error");
      setMensaje("La CLABE debe tener 18 dígitos.");
      return;
    }

    const payload = construirPayload(formRef.current, actor);
    const validacion = validarCaptura(actor.rol, actor.tipo_persona, payload);

    if (!validacion.ok) {
      setEstado(autosave ? "dirty" : "error");
      setMensaje(validacion.error);
      return;
    }

    if (enVueloRef.current) {
      if (autosave) {
        if (timerRef.current) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          void guardar(true);
        }, 1200);
      }
      return;
    }

    enVueloRef.current = true;
    setEstado("saving");
    setMensaje(null);

    try {
      const result = await guardarCaptura(token, payload, { autosave });

      if (!result.ok) {
        setEstado("error");
        setMensaje(result.error);
        return;
      }

      setGuardadoAt(result.guardadoAt);

      const valoresGuardados = {
        extranjero: payload.extranjero ?? false,
        ocupacion:
          typeof payload.datos.ocupacion === "string"
            ? payload.datos.ocupacion
            : "",
        garantiaTipo:
          typeof payload.datos.garantia_tipo === "string"
            ? payload.datos.garantia_tipo
            : "",
      };
      const anterior = ultimoGuardadoRef.current;
      const cambioChecklist =
        anterior.extranjero !== valoresGuardados.extranjero ||
        anterior.ocupacion !== valoresGuardados.ocupacion ||
        anterior.garantiaTipo !== valoresGuardados.garantiaTipo;
      ultimoGuardadoRef.current = valoresGuardados;

      if (cambioChecklist) {
        router.refresh();
      }

      if (timerRef.current !== null || clabeInvalidaRef.current) {
        setEstado("dirty");
      } else {
        setEstado("saved");
      }
    } catch {
      setEstado("error");
      setMensaje("No se pudo guardar. Revisa tu conexión e intenta de nuevo.");
    } finally {
      enVueloRef.current = false;
    }
  }

  function programarAutoguardado() {
    actualizarObligatorios();
    setEstado((previo) => (previo === "saving" ? previo : "dirty"));
    setMensaje(clabeInvalidaRef.current ? "La CLABE debe tener 18 dígitos." : null);

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void guardar(true);
    }, 1200);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    actualizarObligatorios();
    void guardar(false);
  }

  function reintentar() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    void guardar(false);
  }

  const datos = actor.datos;
  const valor = (key: string) => datoTexto(datos, key);
  const referencias = datoReferencias(datos);

  const esArrendador = actor.rol === "arrendador";
  const esFiador = actor.rol === "fiador";
  const esPersonaFisica = actor.tipo_persona === "fisica";
  const esMoral = actor.tipo_persona === "moral";
  const mostrarConyuge =
    estadoCivil !== "" && estadoCivil !== "soltero";
  const nombreLabel =
    actor.tipo_persona === "moral" ? "Razón social" : "Nombre completo";
  const mantenimientoAdicional = mantenimientoIncluido === "adicional";
  const pendienteGuardar = estado === "dirty" || estado === "error";
  const horaGuardado = formatHoraPortal(guardadoAt);

  let textoEstado = "Sin cambios pendientes";
  let claseEstado = "text-muted-foreground";
  let IconoEstado: LucideIcon = CheckCircle2;

  if (estado === "saving") {
    textoEstado = "Guardando…";
    claseEstado = "text-muted-foreground";
    IconoEstado = Loader2;
  } else if (estado === "saved") {
    textoEstado = horaGuardado
      ? `Guardado a las ${horaGuardado}`
      : "Guardado";
    claseEstado = "text-primary";
    IconoEstado = CheckCircle2;
  } else if (estado === "error") {
    textoEstado = mensaje ?? "No se pudo guardar.";
    claseEstado = "text-destructive";
    IconoEstado = AlertCircle;
  } else if (estado === "dirty") {
    textoEstado = mensaje ?? "Tienes cambios sin guardar";
    claseEstado = mensaje ? "text-destructive" : "text-muted-foreground";
    IconoEstado = mensaje ? AlertCircle : Save;
  }

  return (
    <form
      ref={formRef}
      id="tus-datos"
      onSubmit={handleSubmit}
      onChange={programarAutoguardado}
      noValidate
      className="scroll-mt-24 space-y-8 sm:scroll-mt-28"
    >
      <div className="space-y-2">
        <h2 className="font-heading text-2xl font-semibold tracking-tight">
          Tus datos
        </h2>
        <p className="text-sm text-muted-foreground">
          Los campos marcados con * son obligatorios.
        </p>
        <details className="group rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-0.5 rounded text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1 font-medium text-primary">
              Ver aviso de privacidad
              <ChevronDown
                className="size-3.5 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </span>
            <span className="text-muted-foreground">
              Aceptado el{" "}
              {formatDateTime(actor.aviso_privacidad_aceptado_at)} · versión{" "}
              {actor.aviso_privacidad_version ?? AVISO_PRIVACIDAD_VERSION}
            </span>
          </summary>
          <div className="mt-2 border-t border-border pt-2">
            <AvisoParrafos className="space-y-2 text-xs leading-relaxed text-muted-foreground" />
          </div>
        </details>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
        <h2 className="font-heading text-xl font-semibold">
          Datos de contacto
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto
            id="nombre"
            name="nombre"
            label={nombreLabel}
            defaultValue={actor.nombre}
            required
            maxLength={200}
            autoComplete="name"
          />
          <CampoTexto
            id="celular"
            name="celular"
            label="Teléfono celular"
            type="tel"
            defaultValue={actor.celular ?? ""}
            required
            placeholder="55 1234 5678"
            maxLength={30}
            inputMode="tel"
            autoComplete="tel"
          />
          <CampoTexto
            id="correo"
            name="correo"
            label="Correo electrónico"
            type="email"
            defaultValue={actor.correo ?? ""}
            required
            maxLength={200}
            inputMode="email"
            autoComplete="email"
          />
        </div>

        {!esArrendador ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
            <input
              type="checkbox"
              name="extranjero"
              defaultChecked={actor.extranjero}
              className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            />
            <span>
              <span className="font-medium">
                Soy extranjero(a) o la empresa es extranjera
              </span>
              <span className="block text-xs text-muted-foreground">
                Si marcas esta opción, se solicitará tu pasaporte en la carga de
                documentos.
              </span>
            </span>
          </label>
        ) : null}
      </section>

      {esArrendador ? (
        <>
          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
            <h2 className="font-heading text-xl font-semibold">
              Datos del arrendador
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoTexto
                id="datos_rfc"
                name="datos_rfc"
                label="RFC con homoclave"
                defaultValue={valor("rfc")}
                placeholder="ABCD850101XXX"
                mayusculas
                maxLength={20}
              />
              {esMoral ? (
                <CampoTexto
                  id="datos_representante_legal"
                  name="datos_representante_legal"
                  label="Nombre completo del representante legal"
                  defaultValue={valor("representante_legal")}
                  maxLength={200}
                />
              ) : null}
              <CampoTextarea
                id="datos_direccion_actual"
                name="datos_direccion_actual"
                label="Dirección actual completa"
                defaultValue={valor("direccion_actual")}
                maxLength={500}
              />
              <CampoSelect
                id="datos_estado_civil"
                name="datos_estado_civil"
                label="Estado civil"
                defaultValue={valor("estado_civil")}
                options={ESTADO_CIVIL_OPTIONS}
                onValueChange={setEstadoCivil}
              />
              {mostrarConyuge ? (
                <>
                  <CampoTexto
                    id="datos_conyuge_nombre"
                    name="datos_conyuge_nombre"
                    label="Nombre de tu cónyuge o pareja"
                    defaultValue={valor("conyuge_nombre")}
                    maxLength={200}
                  />
                  <CampoTexto
                    id="datos_conyuge_telefono"
                    name="datos_conyuge_telefono"
                    label="Teléfono de tu cónyuge o pareja"
                    type="tel"
                    defaultValue={valor("conyuge_telefono")}
                    placeholder="55 1234 5678"
                    maxLength={30}
                    inputMode="tel"
                  />
                </>
              ) : null}
              <CampoClabe
                id="datos_cuenta_clabe"
                name="datos_cuenta_clabe"
                label="CLABE para depositar la renta"
                defaultValue={valor("cuenta_clabe")}
                hint="18 dígitos; se agrupan de 4 en 4."
                onValidezChange={manejarValidezClabe}
              />
              <CampoTexto
                id="datos_cuenta_banco"
                name="datos_cuenta_banco"
                label="Banco"
                defaultValue={valor("cuenta_banco")}
                maxLength={100}
              />
              <CampoTexto
                id="datos_cuenta_titular"
                name="datos_cuenta_titular"
                label="Titular de la cuenta"
                defaultValue={valor("cuenta_titular")}
                maxLength={200}
              />
            </div>
          </section>

          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
            <h2 className="font-heading text-xl font-semibold">
              Datos del inmueble
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSelect
                id="inmueble_tipo"
                name="inmueble_tipo"
                label="Tipo de inmueble"
                defaultValue={expediente.tipo_inmueble}
                options={INMUEBLE_OPTIONS}
              />
              <CampoMoneda
                id="monto_renta"
                name="monto_renta"
                label="Monto de la renta mensual (MXN)"
                defaultValue={
                  expediente.monto_renta !== null
                    ? String(expediente.monto_renta)
                    : ""
                }
                hint="Si lo actualizas, recalculamos el monto de la póliza con el tabulador por rango de renta mensual (sin IVA)."
              />
              <CampoTextarea
                id="datos_inmueble_direccion"
                name="datos_inmueble_direccion"
                label="Dirección del inmueble a rentar"
                defaultValue={valor("inmueble_direccion")}
                maxLength={500}
              />
              <CampoSelect
                id="datos_mantenimiento_incluido"
                name="datos_mantenimiento_incluido"
                label="Mantenimiento"
                defaultValue={valor("mantenimiento_incluido")}
                options={MANTENIMIENTO_OPTIONS}
                onValueChange={setMantenimientoIncluido}
              />
              <CampoMoneda
                id="datos_mantenimiento_monto"
                name="datos_mantenimiento_monto"
                label="Monto de mantenimiento (si aplica)"
                defaultValue={valor("mantenimiento_monto")}
                disabled={!mantenimientoAdicional}
                hint={
                  mantenimientoAdicional
                    ? undefined
                    : "Solo aplica cuando el mantenimiento es adicional a la renta."
                }
              />
              {!mantenimientoAdicional ? (
                <input
                  type="hidden"
                  name="datos_mantenimiento_monto"
                  value=""
                />
              ) : null}
              <CampoSelect
                id="datos_servicios_pagados_por"
                name="datos_servicios_pagados_por"
                label="Servicios (agua, luz, gas, etc.)"
                defaultValue={valor("servicios_pagados_por")}
                options={SERVICIOS_OPTIONS}
              />
              <CampoTexto
                id="datos_estacionamientos"
                name="datos_estacionamientos"
                label="Estacionamientos"
                placeholder="Cantidad o 'No'"
                defaultValue={valor("estacionamientos")}
                maxLength={100}
              />
              <CampoTextarea
                id="datos_mascotas"
                name="datos_mascotas"
                label="Mascotas (cantidad y características; si no permite, indica 'No')"
                defaultValue={valor("mascotas")}
                maxLength={500}
              />
            </div>
          </section>

        </>
      ) : null}

      {!esArrendador && esPersonaFisica ? (
        <>
          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
            <h2 className="font-heading text-xl font-semibold">
              Información general
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoTexto
                id="datos_rfc"
                name="datos_rfc"
                label="RFC con homoclave"
                defaultValue={valor("rfc")}
                placeholder="ABCD850101XXX"
                mayusculas
                maxLength={20}
              />
              <CampoSelect
                id="datos_tipo_ocupacion"
                name="datos_tipo_ocupacion"
                label="Tipo de ocupación"
                defaultValue={valor("tipo_ocupacion")}
                options={TIPO_OCUPACION_OPTIONS}
              />
              <CampoTextarea
                id="datos_direccion_actual"
                name="datos_direccion_actual"
                label="Dirección actual completa"
                defaultValue={valor("direccion_actual")}
                maxLength={500}
              />
              <CampoPeriodo
                idPrefix="tiempo_viviendo"
                label="Tiempo de vivir ahí"
                defaultInicio={valor("tiempo_viviendo_inicio")}
                defaultFin={valor("tiempo_viviendo_fin")}
                defaultDuracion={valor("tiempo_viviendo")}
                hoy={hoy}
              />
              {!esFiador ? (
                <CampoTexto
                  id="datos_motivo_cambio"
                  name="datos_motivo_cambio"
                  label="Motivo de cambio"
                  defaultValue={valor("motivo_cambio")}
                  maxLength={300}
                />
              ) : null}
              <CampoSelect
                id="datos_estado_civil"
                name="datos_estado_civil"
                label="Estado civil"
                defaultValue={valor("estado_civil")}
                options={ESTADO_CIVIL_OPTIONS}
                onValueChange={setEstadoCivil}
              />
              {mostrarConyuge ? (
                <>
                  <CampoTexto
                    id="datos_conyuge_nombre"
                    name="datos_conyuge_nombre"
                    label="Nombre de tu cónyuge o pareja"
                    defaultValue={valor("conyuge_nombre")}
                    maxLength={200}
                  />
                  <CampoTexto
                    id="datos_conyuge_telefono"
                    name="datos_conyuge_telefono"
                    label="Teléfono de tu cónyuge o pareja"
                    type="tel"
                    defaultValue={valor("conyuge_telefono")}
                    placeholder="55 1234 5678"
                    maxLength={30}
                    inputMode="tel"
                  />
                </>
              ) : null}
              {!esFiador ? (
                <>
                  <CampoTexto
                    id="datos_personas_ocuparan"
                    name="datos_personas_ocuparan"
                    label="Cantidad de personas que ocuparán el inmueble"
                    type="number"
                    defaultValue={valor("personas_ocuparan")}
                    min={1}
                    max={99}
                    inputMode="numeric"
                  />
                  <CampoTextarea
                    id="datos_mascotas"
                    name="datos_mascotas"
                    label="Mascotas (cantidad y características; si no tienes, indica 'No')"
                    defaultValue={valor("mascotas")}
                    maxLength={500}
                  />
                </>
              ) : null}
            </div>
          </section>

          {esFiador ? (
            <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
              <h2 className="font-heading text-xl font-semibold">Garantía</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoSelect
                  id="datos_garantia_tipo"
                  name="datos_garantia_tipo"
                  label="Tipo de garantía"
                  defaultValue={valor("garantia_tipo")}
                  options={GARANTIA_OPTIONS}
                  required
                  onValueChange={setGarantiaTipo}
                />
              </div>
            </section>
          ) : null}

          {esFiador && garantiaTipo === "propiedad" ? (
            <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
              <h2 className="font-heading text-xl font-semibold">
                Propiedad en garantía
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoTexto
                  id="datos_propiedad_garantia_direccion"
                  name="datos_propiedad_garantia_direccion"
                  label="Dirección de la propiedad en garantía"
                  defaultValue={valor("propiedad_garantia_direccion")}
                  required
                  maxLength={500}
                />
              </div>
            </section>
          ) : null}

          {!esFiador || garantiaTipo === "ingresos" ? (
          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
            <h2 className="font-heading text-xl font-semibold">
              Datos financieros
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSelect
                id="datos_ocupacion"
                name="datos_ocupacion"
                label="Ocupación"
                defaultValue={valor("ocupacion")}
                options={OCUPACION_OPTIONS}
                hint={
                  actor.rol === "inquilino"
                    ? "Si eres Independiente, se solicitará tu constancia de situación fiscal actualizada."
                    : undefined
                }
              />
              <CampoTexto
                id="datos_lugar_trabajo"
                name="datos_lugar_trabajo"
                label="Lugar de trabajo (nombre de la empresa)"
                defaultValue={valor("lugar_trabajo")}
                maxLength={200}
              />
              <CampoTextarea
                id="datos_direccion_empresa"
                name="datos_direccion_empresa"
                label="Dirección de la empresa"
                defaultValue={valor("direccion_empresa")}
                maxLength={500}
              />
              <CampoTexto
                id="datos_cargo"
                name="datos_cargo"
                label="Cargo o puesto que desempeña"
                defaultValue={valor("cargo")}
                maxLength={200}
              />
              <CampoPeriodo
                idPrefix="antiguedad"
                label="Tiempo o antigüedad en el trabajo"
                defaultInicio={valor("antiguedad_inicio")}
                defaultFin={valor("antiguedad_fin")}
                defaultDuracion={valor("antiguedad")}
                hoy={hoy}
              />
              <CampoMoneda
                id="datos_ingresos_mensuales"
                name="datos_ingresos_mensuales"
                label="Ingresos mensuales comprobables"
                defaultValue={valor("ingresos_mensuales")}
              />
              <CampoMoneda
                id="datos_otros_ingresos"
                name="datos_otros_ingresos"
                label="Otros ingresos"
                defaultValue={valor("otros_ingresos")}
              />
              <CampoTexto
                id="datos_jefe_inmediato_nombre"
                name="datos_jefe_inmediato_nombre"
                label="Nombre del jefe inmediato"
                defaultValue={valor("jefe_inmediato_nombre")}
                maxLength={200}
              />
              <CampoTexto
                id="datos_jefe_inmediato_telefono"
                name="datos_jefe_inmediato_telefono"
                label="Teléfono del jefe inmediato"
                type="tel"
                defaultValue={valor("jefe_inmediato_telefono")}
                placeholder="55 1234 5678"
                maxLength={30}
                inputMode="tel"
              />
            </div>
          </section>
          ) : null}

          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
            <h2 className="font-heading text-xl font-semibold">
              Referencias
            </h2>
            <p className="text-sm text-muted-foreground">
              Se verificarán tus referencias y tu historial crediticio.
            </p>
            {[1, 2, 3].map((numero) => {
              const referencia = referencias[numero - 1];

              return (
                <div
                  key={numero}
                  className="space-y-3 rounded-lg border bg-muted/30 p-4"
                >
                  <h3 className="text-sm font-semibold">
                    Referencia {numero}
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <CampoTexto
                      id={`referencia_${numero}_nombre`}
                      name={`referencia_${numero}_nombre`}
                      label="Nombre completo"
                      defaultValue={referencia.nombre}
                      maxLength={200}
                    />
                    <CampoTexto
                      id={`referencia_${numero}_telefono`}
                      name={`referencia_${numero}_telefono`}
                      label="Teléfono"
                      type="tel"
                      defaultValue={referencia.telefono}
                      placeholder="55 1234 5678"
                      maxLength={30}
                      inputMode="tel"
                    />
                    <CampoTexto
                      id={`referencia_${numero}_relacion`}
                      name={`referencia_${numero}_relacion`}
                      label="Relación"
                      defaultValue={referencia.relacion}
                      placeholder="Familiar, laboral, etc."
                      maxLength={100}
                    />
                  </div>
                </div>
              );
            })}
          </section>
        </>
      ) : null}

      {!esArrendador && esMoral ? (
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
          <h2 className="font-heading text-xl font-semibold">
            Información general
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoTexto
              id="datos_rfc"
              name="datos_rfc"
              label="RFC con homoclave"
              defaultValue={valor("rfc")}
              placeholder="ABCD850101XXX"
              mayusculas
              maxLength={20}
            />
            <CampoTexto
              id="datos_representante_legal"
              name="datos_representante_legal"
              label="Nombre del representante legal"
              defaultValue={valor("representante_legal")}
              maxLength={200}
            />
            <CampoTextarea
              id="datos_direccion_csf"
              name="datos_direccion_csf"
              label="Dirección según la Constancia de Situación Fiscal"
              defaultValue={valor("direccion_csf")}
              maxLength={500}
            />
            <CampoTextarea
              id="datos_utilidad_inmueble"
              name="datos_utilidad_inmueble"
              label="¿Qué utilidad se le dará al inmueble?"
              defaultValue={valor("utilidad_inmueble")}
              maxLength={500}
            />
          </div>
        </section>
      ) : null}

      <div className="sticky bottom-0 z-20 rounded-t-xl border border-b-0 bg-card/95 px-3 py-3 shadow-bar backdrop-blur sm:px-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <IconoEstado
              className={cn(
                "mt-0.5 size-4 shrink-0",
                claseEstado,
                estado === "saving" && "animate-spin",
              )}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p
                role="status"
                aria-live="polite"
                data-testid="captura-status"
                className={cn("text-sm", claseEstado)}
              >
                {textoEstado}
              </p>
              {estado === "error" ? (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={reintentar}
                  className="mt-1 h-auto px-0 text-xs"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Reintentar
                </Button>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="px-2 text-muted-foreground hover:text-foreground"
              onClick={() => scrollASeccion("documentos")}
            >
              Continuar a Documentos ↓
            </Button>
            <Button
              type="submit"
              variant={pendienteGuardar ? "default" : "outline"}
              className="px-5"
              disabled={estado === "saving"}
            >
              {estado === "saving"
                ? "Guardando…"
                : pendienteGuardar
                  ? "Guardar cambios"
                  : "Guardar ahora"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
