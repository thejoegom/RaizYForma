import { describe, expect, it } from "vitest";
import type { TipoDocumentoAplicable } from "./documentos";
import {
  agregarMotivoNota,
  construirActorRevision,
  contarRevision,
  filtrarActoresRevision,
  filtrarItemsPorActor,
  indiceAnteriorRevision,
  indiceSiguienteRevision,
  listaDocumentosCargados,
  ordenarActoresRevision,
  resumirRevision,
  textoResumenRevision,
  type DocumentoRevisionCrudo,
} from "./revision-documentos";

const TIPOS: TipoDocumentoAplicable[] = [
  {
    id: "t-ine",
    codigo: "ine_pasaporte",
    nombre: "INE o pasaporte",
    descripcion: "Identificación oficial vigente.",
    roles_aplicables: ["arrendador", "inquilino", "fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: true,
    requiere_extranjero: false,
    activo: true,
    orden: 10,
    condicion: null,
    permite_multiples: false,
  },
  {
    id: "t-ingresos",
    codigo: "comprobante_ingresos",
    nombre: "Comprobante de ingresos",
    descripcion:
      "Recibos de nómina y estados de cuenta. Para fiador puede sustituirse por propiedad en garantía (pendiente de confirmar).",
    roles_aplicables: ["inquilino", "fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: true,
    requiere_extranjero: false,
    activo: true,
    orden: 60,
    condicion: "fiador_ingresos",
    permite_multiples: true,
  },
  {
    id: "t-garantia",
    codigo: "propiedad_en_garantia",
    nombre: "Propiedad en garantía",
    descripcion:
      "Alternativa al comprobante de ingresos para fiador (pendiente de confirmar).",
    roles_aplicables: ["fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: false,
    requiere_extranjero: false,
    activo: true,
    orden: 70,
    condicion: null,
    permite_multiples: false,
  },
];

const ARRENDADOR = {
  id: "actor-arr",
  rol: "arrendador",
  tipo_persona: "fisica",
  nombre: "Ana Arrendadora",
  extranjero: false,
};

const INQUILINO = {
  id: "actor-inq",
  rol: "inquilino",
  tipo_persona: "fisica",
  nombre: "Bruno Inquilino",
  extranjero: false,
};

const FIADOR = {
  id: "actor-fia",
  rol: "fiador",
  tipo_persona: "fisica",
  nombre: "Carla Fiadora",
  extranjero: false,
  datos: { garantia_tipo: "ingresos" },
};

const DOC_INQ_INE: DocumentoRevisionCrudo = {
  id: "doc-1",
  actor_id: "actor-inq",
  tipo_documento_id: "t-ine",
  nombre_archivo: "ine-frente.pdf",
  mime: "application/pdf",
  tamano_bytes: 120000,
  estado: "recibido",
  nota_revision: null,
  updated_at: "2026-12-15T10:00:00Z",
  urlFirmada: "https://firma/doc-1",
};

const DOC_INQ_INGRESOS: DocumentoRevisionCrudo = {
  id: "doc-2",
  actor_id: "actor-inq",
  tipo_documento_id: "t-ingresos",
  nombre_archivo: "ingresos.pdf",
  mime: "application/pdf",
  tamano_bytes: 240000,
  estado: "validado",
  nota_revision: null,
  created_at: "2026-12-14T10:00:00Z",
};

const DOC_FIA_GARANTIA: DocumentoRevisionCrudo = {
  id: "doc-3",
  actor_id: "actor-fia",
  tipo_documento_id: "t-garantia",
  nombre_archivo: "garantia.jpg",
  mime: "image/jpeg",
  tamano_bytes: 90000,
  estado: "por_corregir",
  nota_revision: "Falta reverso",
  updated_at: "2026-12-15T11:00:00Z",
};

const DOCS: DocumentoRevisionCrudo[] = [
  DOC_INQ_INE,
  DOC_INQ_INGRESOS,
  DOC_FIA_GARANTIA,
];

const ACTORES = [
  construirActorRevision(ARRENDADOR, TIPOS, DOCS),
  construirActorRevision(INQUILINO, TIPOS, DOCS),
  construirActorRevision(FIADOR, TIPOS, DOCS),
];

describe("construirActorRevision", () => {
  it("arma el checklist aplicable por actor con estado y documento", () => {
    const inquilino = ACTORES[1];

    expect(inquilino.items.map((item) => item.codigo)).toEqual([
      "ine_pasaporte",
      "comprobante_ingresos",
    ]);
    expect(inquilino.items[0]).toMatchObject({
      id: "doc-1",
      grupoId: "actor-inq:t-ine",
      documentoId: "doc-1",
      estado: "recibido",
      nombreArchivo: "ine-frente.pdf",
      tamanoBytes: 120000,
      subidoAt: "2026-12-15T10:00:00Z",
      urlFirmada: "https://firma/doc-1",
    });
    expect(inquilino.items[1]).toMatchObject({
      grupoId: "actor-inq:t-ingresos",
      estado: "validado",
      subidoAt: "2026-12-14T10:00:00Z",
    });
  });

  it("marca sin archivo cuando el actor no tiene documento", () => {
    const arrendador = ACTORES[0];

    expect(arrendador.items).toHaveLength(1);
    expect(arrendador.items[0]).toMatchObject({
      grupoId: "actor-arr:t-ine",
      documentoId: null,
      estado: "pendiente",
      nombreArchivo: null,
    });
    expect(arrendador.items[0].id).toBe("actor-arr:t-ine");
  });

  it("genera un item por archivo cuando un requisito permite múltiples", () => {
    const docsMultiple: DocumentoRevisionCrudo[] = [
      DOC_INQ_INE,
      {
        ...DOC_INQ_INGRESOS,
        id: "doc-2-b",
        nombre_archivo: "ingresos-2.pdf",
        estado: "recibido",
        created_at: "2026-12-15T10:00:00Z",
      },
      DOC_INQ_INGRESOS,
    ];
    const inquilino = construirActorRevision(
      INQUILINO,
      TIPOS,
      docsMultiple,
    );

    expect(inquilino.items.map((item) => item.id)).toEqual([
      "doc-1",
      "doc-2",
      "doc-2-b",
    ]);
    expect(
      inquilino.items
        .filter((item) => item.grupoId === "actor-inq:t-ingresos")
        .map((item) => item.nombreArchivo),
    ).toEqual(["ingresos.pdf", "ingresos-2.pdf"]);
  });

  it("limpia descripciones y oculta la nota de fiador al inquilino", () => {
    const inquilino = ACTORES[1];
    const fiador = ACTORES[2];

    expect(inquilino.items[1].descripcion).toBe(
      "Recibos de nómina y estados de cuenta.",
    );
    expect(fiador.items[1].descripcion).toBe(
      "Recibos de nómina y estados de cuenta. Para fiador puede sustituirse por propiedad en garantía.",
    );
    expect(fiador.items[2].descripcion).toBe(
      "Alternativa al comprobante de ingresos para fiador.",
    );
  });
});

describe("resumen y conteos", () => {
  const items = ACTORES.flatMap((actor) => actor.items);

  it("resume obligatorios cargados, validados y estado completo", () => {
    const resumen = resumirRevision(items);

    expect(resumen.total).toBe(6);
    expect(resumen.totalObligatorios).toBe(5);
    expect(resumen.obligatoriosCargados).toBe(2);
    expect(resumen.obligatoriosValidados).toBe(1);
    expect(resumen.porRevisar).toBe(1);
    expect(resumen.validados).toBe(1);
    expect(resumen.porCorregir).toBe(1);
    expect(resumen.sinArchivo).toBe(3);
    expect(resumen.porcentajeObligatorios).toBe(40);
    expect(resumen.completoYValidado).toBe(false);
    expect(textoResumenRevision(resumen)).toBe(
      "2 de 5 obligatorios cargados · 1 validados",
    );
  });

  it("marca completo y validado solo si todos los obligatorios están validados y no hay pendientes", () => {
    const completos = items
      .filter((item) => item.obligatorio || item.documentoId !== null)
      .map((item) =>
        item.obligatorio
          ? { ...item, documentoId: item.documentoId ?? `doc-${item.id}`, estado: "validado" }
          : item,
      )
      .filter((item) => item.obligatorio || item.estado === "validado");

    expect(resumirRevision(completos).completoYValidado).toBe(true);

    const conRecibido = completos.map((item, indice) =>
      indice === 0 ? { ...item, estado: "recibido" } : item,
    );
    expect(resumirRevision(conRecibido).completoYValidado).toBe(false);
  });

  it("cuenta por filtro rápido", () => {
    expect(contarRevision(items)).toEqual({
      todos: 6,
      por_revisar: 1,
      validados: 1,
      por_corregir: 1,
      sin_archivo: 3,
    });
  });

  it("resume obligatorios por grupo sin inflar el total con varios archivos", () => {
    const itemsMultiple = [
      {
        ...ACTORES[1].items[0],
        id: "doc-1",
        grupoId: "grupo-ine",
        documentoId: "doc-1",
        estado: "validado",
        obligatorio: true,
      },
      {
        ...ACTORES[1].items[1],
        id: "doc-2a",
        grupoId: "grupo-ingresos",
        documentoId: "doc-2a",
        estado: "validado",
        obligatorio: true,
      },
      {
        ...ACTORES[1].items[1],
        id: "doc-2b",
        grupoId: "grupo-ingresos",
        documentoId: "doc-2b",
        estado: "recibido",
        obligatorio: true,
      },
    ];

    const resumen = resumirRevision(itemsMultiple);

    expect(resumen.total).toBe(2);
    expect(resumen.totalObligatorios).toBe(2);
    expect(resumen.obligatoriosCargados).toBe(2);
    expect(resumen.obligatoriosValidados).toBe(1);
    expect(resumen.porRevisar).toBe(1);
    expect(resumen.validados).toBe(2);
    expect(resumen.completoYValidado).toBe(false);
  });
});

describe("filtros de revisión", () => {
  it("filtra por estatus y oculta actores sin coincidencias", () => {
    const porRevisar = filtrarActoresRevision(ACTORES, "por_revisar", "todos");
    expect(porRevisar).toHaveLength(1);
    expect(porRevisar[0].rol).toBe("inquilino");
    expect(porRevisar[0].items.map((item) => item.codigo)).toEqual([
      "ine_pasaporte",
    ]);

    const validados = filtrarActoresRevision(ACTORES, "validados", "todos");
    expect(validados[0].items).toHaveLength(1);
    expect(validados[0].items[0].codigo).toBe("comprobante_ingresos");

    const sinArchivo = filtrarActoresRevision(ACTORES, "sin_archivo", "todos");
    expect(sinArchivo.map((actor) => actor.rol)).toEqual([
      "arrendador",
      "fiador",
    ]);

    const porCorregir = filtrarActoresRevision(ACTORES, "por_corregir", "todos");
    expect(porCorregir.map((actor) => actor.rol)).toEqual(["fiador"]);
  });

  it("combina filtro de actor y devuelve vacío si no coincide", () => {
    const soloFiador = filtrarActoresRevision(ACTORES, "todos", "fiador");
    expect(soloFiador.map((actor) => actor.rol)).toEqual(["fiador"]);
    expect(soloFiador[0].items).toHaveLength(3);

    expect(
      filtrarActoresRevision(ACTORES, "por_revisar", "fiador"),
    ).toEqual([]);
    expect(filtrarItemsPorActor(ACTORES, "todos")).toHaveLength(6);
    expect(filtrarItemsPorActor(ACTORES, "arrendador")).toHaveLength(1);
  });
});

describe("nota de corrección y navegación del visor", () => {
  it("agrega motivos sin duplicarlos y conserva puntuación", () => {
    expect(agregarMotivoNota("", "Documento vencido")).toBe(
      "Documento vencido",
    );
    expect(
      agregarMotivoNota("Revisar de nuevo", "Documento vencido"),
    ).toBe("Revisar de nuevo. Documento vencido");
    expect(
      agregarMotivoNota(
        "Documento vencido. Falta reverso o páginas",
        "Falta reverso o páginas",
      ),
    ).toBe("Documento vencido. Falta reverso o páginas");
    expect(
      agregarMotivoNota("Revisar de nuevo.", "Imagen borrosa o ilegible"),
    ).toBe("Revisar de nuevo. Imagen borrosa o ilegible");
  });

  it("ordena actores y lista solo documentos cargados", () => {
    const actores = ordenarActoresRevision([FIADOR, ARRENDADOR, INQUILINO]);
    expect(actores.map((actor) => actor.rol)).toEqual([
      "arrendador",
      "inquilino",
      "fiador",
    ]);

    const cargados = listaDocumentosCargados(ACTORES);
    expect(cargados.map(({ item }) => item.documentoId)).toEqual([
      "doc-1",
      "doc-2",
      "doc-3",
    ]);
  });

  it("navega al siguiente documento por revisar y luego al siguiente cargado", () => {
    expect(indiceSiguienteRevision(["validado", "validado", "recibido"], 0)).toBe(2);
    expect(indiceSiguienteRevision(["recibido", "validado"], 0)).toBe(1);
    expect(indiceSiguienteRevision(["recibido", "validado"], 1)).toBeNull();
    expect(indiceSiguienteRevision([], 0)).toBeNull();
    expect(indiceAnteriorRevision(2)).toBe(1);
    expect(indiceAnteriorRevision(0)).toBeNull();
  });
});
