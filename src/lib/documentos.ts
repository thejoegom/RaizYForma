export type TipoDocumentoAplicable = {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  roles_aplicables: string[];
  tipos_persona_aplicables: string[];
  obligatorio: boolean;
  requiere_extranjero: boolean;
  activo: boolean;
  orden: number;
  condicion: string | null;
  permite_multiples: boolean;
};

export type ActorAplicabilidad = {
  rol: string;
  tipo_persona: string;
  extranjero: boolean;
  datos?: unknown;
};

function datoActor(datos: unknown, key: string): string {
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
    return "";
  }

  const valor = (datos as Record<string, unknown>)[key];
  return typeof valor === "string" ? valor : "";
}

export function aplicaDocumento(
  tipo: TipoDocumentoAplicable,
  actor: ActorAplicabilidad,
): boolean {
  if (!tipo.activo) {
    return false;
  }

  if (!tipo.roles_aplicables.includes(actor.rol)) {
    return false;
  }

  if (!tipo.tipos_persona_aplicables.includes(actor.tipo_persona)) {
    return false;
  }

  if (tipo.requiere_extranjero && !actor.extranjero) {
    return false;
  }

  const condicion = tipo.condicion?.trim() ?? "";

  if (condicion) {
    switch (condicion) {
      case "no_extranjero":
        if (actor.extranjero) {
          return false;
        }
        break;
      case "ocupacion_independiente":
        if (datoActor(actor.datos, "ocupacion") !== "independiente") {
          return false;
        }
        break;
      case "fiador_propiedad":
        if (
          actor.rol === "fiador" &&
          datoActor(actor.datos, "garantia_tipo") !== "propiedad"
        ) {
          return false;
        }
        break;
      case "fiador_ingresos":
        if (
          actor.rol === "fiador" &&
          datoActor(actor.datos, "garantia_tipo") !== "ingresos"
        ) {
          return false;
        }
        break;
      default:
        return false;
    }
  }

  return true;
}

export const estadoDocumentoLabels: Record<string, string> = {
  pendiente: "Pendiente",
  recibido: "Recibido",
  por_corregir: "Por corregir",
  validado: "Validado",
};

export const estadoDocumentoBadgeClasses: Record<string, string> = {
  pendiente: "bg-status-neutral text-status-neutral-foreground",
  recibido: "bg-status-info text-status-info-foreground",
  por_corregir: "bg-status-warning text-status-warning-foreground",
  validado: "bg-status-success text-status-success-foreground",
};

/**
 * Limpia descripciones del catálogo para mostrarlas al usuario:
 * - quita notas internas de desarrollo como "(pendiente de confirmar)";
 * - la nota de sustitución por propiedad en garantía solo se muestra al fiador.
 */
export function descripcionDocumentoVisible(
  descripcion: string | null | undefined,
  rol?: string | null,
): string | null {
  if (!descripcion) {
    return null;
  }

  let texto = descripcion.replace(/\s*\(pendiente de confirmar\)/gi, "");

  if (rol && rol !== "fiador") {
    texto = texto.replace(
      /\s*Para fiador puede sustituirse por propiedad en garantía\.?/gi,
      "",
    );
  }

  texto = texto
    .replace(/\s+([.,;])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  return texto || null;
}
