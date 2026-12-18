import { evaluarCompletitudDatos } from "@/lib/captura-completitud";
import {
  aplicaDocumento,
  type TipoDocumentoAplicable,
} from "@/lib/documentos";

export const ROLES_ACTORES_ORDEN = [
  "arrendador",
  "inquilino",
  "fiador",
] as const;

export type DocumentoActorProgreso = {
  id?: string;
  tipo_documento_id: string;
  estado: string;
};

export type ActorProgresoEntrada = {
  id: string;
  rol: string;
  nombre: string;
  tipo_persona: string;
  extranjero: boolean;
  aviso_privacidad_aceptado_at: string | null;
  datos?: unknown;
  enlaces_captura?: ReadonlyArray<{ last_used_at: string | null }> | null;
  documentos?: ReadonlyArray<DocumentoActorProgreso> | null;
};

export type EstadoProgresoActor = "completado" | "en_captura" | "pendiente";

export type EstadoDatosCapturados =
  | "completo"
  | "en_proceso"
  | "pendiente";

export const progresoActorLabels: Record<EstadoProgresoActor, string> = {
  completado: "Completado",
  en_captura: "En captura",
  pendiente: "Pendiente",
};

export const progresoActorBadgeClasses: Record<EstadoProgresoActor, string> = {
  completado: "bg-status-approved text-status-approved-foreground",
  en_captura: "bg-status-warning text-status-warning-foreground",
  pendiente: "bg-status-neutral text-status-neutral-foreground",
};

export const progresoActorBarClasses: Record<EstadoProgresoActor, string> = {
  completado: "bg-status-approved-foreground",
  en_captura: "bg-status-warning-foreground",
  pendiente: "bg-status-neutral-foreground/40",
};

export type ProgresoActor = {
  actorId: string | null;
  rol: string;
  nombre: string;
  existe: boolean;
  estado: EstadoProgresoActor;
  estadoLabel: string;
  avisoAceptado: boolean;
  avisoAceptadoAt: string | null;
  datosCapturados: boolean;
  estadoDatos: EstadoDatosCapturados;
  enlaceUsado: boolean;
  documentos: {
    total: number;
    listos: number;
    porCorregir: number;
    cargados: number;
  };
  hitos: {
    aviso: boolean;
    datos: boolean;
    documentos: boolean;
  };
  hitosCompletados: number;
};

export function evaluarDatosCapturados(
  actor: ActorProgresoEntrada,
): EstadoDatosCapturados {
  if (
    !actor.datos ||
    typeof actor.datos !== "object" ||
    Array.isArray(actor.datos) ||
    Object.keys(actor.datos).length === 0
  ) {
    return "pendiente";
  }

  const resultado = evaluarCompletitudDatos({
    rol: actor.rol,
    tipo_persona: actor.tipo_persona,
    datos: actor.datos,
  });

  return resultado.completos ? "completo" : "en_proceso";
}

export function calcularProgresoActor(
  actor: ActorProgresoEntrada,
  tiposDocumento: ReadonlyArray<TipoDocumentoAplicable>,
): ProgresoActor {
  const avisoAceptado = Boolean(actor.aviso_privacidad_aceptado_at);
  const estadoDatos = evaluarDatosCapturados(actor);
  const datosCapturados = estadoDatos === "completo";
  const documentosActor = actor.documentos ?? [];

  const obligatorios = tiposDocumento.filter(
    (tipo) => tipo.activo && tipo.obligatorio && aplicaDocumento(tipo, actor),
  );

  let listos = 0;
  let porCorregir = 0;

  for (const tipo of obligatorios) {
    const documentosTipo = documentosActor.filter(
      (documento) => documento.tipo_documento_id === tipo.id,
    );

    if (
      documentosTipo.length > 0 &&
      documentosTipo.every(
        (documento) =>
          documento.estado === "recibido" || documento.estado === "validado",
      )
    ) {
      listos += 1;
    }

    if (documentosTipo.some((documento) => documento.estado === "por_corregir")) {
      porCorregir += 1;
    }
  }

  const documentosCompletos =
    obligatorios.length === 0 || listos === obligatorios.length;
  const enlaceUsado = (actor.enlaces_captura ?? []).some((enlace) =>
    Boolean(enlace.last_used_at),
  );
  const algunDocumentoCargado = documentosActor.length > 0;
  const hayAvance =
    avisoAceptado ||
    estadoDatos !== "pendiente" ||
    algunDocumentoCargado ||
    enlaceUsado;

  const hitos = {
    aviso: avisoAceptado,
    datos: datosCapturados,
    documentos: documentosCompletos,
  };
  const hitosCompletados = [
    hitos.aviso,
    hitos.datos,
    hitos.documentos,
  ].filter(Boolean).length;

  let estado: EstadoProgresoActor = "pendiente";

  if (hitos.aviso && hitos.datos && hitos.documentos) {
    estado = "completado";
  } else if (hayAvance) {
    estado = "en_captura";
  }

  return {
    actorId: actor.id,
    rol: actor.rol,
    nombre: actor.nombre,
    existe: true,
    estado,
    estadoLabel: progresoActorLabels[estado],
    avisoAceptado,
    avisoAceptadoAt: actor.aviso_privacidad_aceptado_at,
    datosCapturados,
    estadoDatos,
    enlaceUsado,
    documentos: {
      total: obligatorios.length,
      listos,
      porCorregir,
      cargados: documentosActor.length,
    },
    hitos,
    hitosCompletados,
  };
}

function progresoActorFaltante(rol: string): ProgresoActor {
  return {
    actorId: null,
    rol,
    nombre: "Sin registrar",
    existe: false,
    estado: "pendiente",
    estadoLabel: progresoActorLabels.pendiente,
    avisoAceptado: false,
    avisoAceptadoAt: null,
    datosCapturados: false,
    estadoDatos: "pendiente",
    enlaceUsado: false,
    documentos: {
      total: 0,
      listos: 0,
      porCorregir: 0,
      cargados: 0,
    },
    hitos: {
      aviso: false,
      datos: false,
      documentos: false,
    },
    hitosCompletados: 0,
  };
}

export function calcularProgresoActores(
  actores: ReadonlyArray<ActorProgresoEntrada>,
  tiposDocumento: ReadonlyArray<TipoDocumentoAplicable>,
): ProgresoActor[] {
  const actorPorRol = new Map(actores.map((actor) => [actor.rol, actor]));

  return ROLES_ACTORES_ORDEN.map((rol) => {
    const actor = actorPorRol.get(rol);

    if (!actor) {
      return progresoActorFaltante(rol);
    }

    return calcularProgresoActor(actor, tiposDocumento);
  });
}

export type ResumenDocumentosExpediente = {
  total: number;
  porRevisar: number;
};

export function resumenDocumentosExpediente(
  actores: ReadonlyArray<{
    documentos?: ReadonlyArray<{ estado: string }> | null;
  }>,
): ResumenDocumentosExpediente {
  let total = 0;
  let porRevisar = 0;

  for (const actor of actores) {
    const documentos = actor.documentos ?? [];
    total += documentos.length;
    porRevisar += documentos.filter(
      (documento) => documento.estado === "recibido",
    ).length;
  }

  return { total, porRevisar };
}

export function textoResumenDocumentos({
  total,
  porRevisar,
}: ResumenDocumentosExpediente): string | null {
  if (porRevisar > 0) {
    return `${porRevisar} por revisar`;
  }

  if (total > 0) {
    return total === 1 ? "1 subido" : `${total} subidos`;
  }

  return null;
}
