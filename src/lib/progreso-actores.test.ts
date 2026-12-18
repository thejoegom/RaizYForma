import { describe, expect, it } from "vitest";
import type { TipoDocumentoAplicable } from "./documentos";
import {
  calcularProgresoActor,
  calcularProgresoActores,
  resumenDocumentosExpediente,
  textoResumenDocumentos,
  type ActorProgresoEntrada,
} from "./progreso-actores";

const TIPOS_DOCUMENTO: TipoDocumentoAplicable[] = [
  {
    id: "ine",
    codigo: "ine",
    nombre: "INE",
    descripcion: null,
    roles_aplicables: ["arrendador", "inquilino", "fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: true,
    requiere_extranjero: false,
    activo: true,
    orden: 1,
    condicion: null,
    permite_multiples: false,
  },
  {
    id: "escritura",
    codigo: "escritura",
    nombre: "Escritura",
    descripcion: null,
    roles_aplicables: ["arrendador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: true,
    requiere_extranjero: false,
    activo: true,
    orden: 2,
    condicion: null,
    permite_multiples: false,
  },
  {
    id: "comprobante_opcional",
    codigo: "comprobante_opcional",
    nombre: "Comprobante opcional",
    descripcion: null,
    roles_aplicables: ["arrendador", "inquilino", "fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: false,
    requiere_extranjero: false,
    activo: true,
    orden: 3,
    condicion: null,
    permite_multiples: false,
  },
  {
    id: "extranjero",
    codigo: "extranjero",
    nombre: "Documento migratorio",
    descripcion: null,
    roles_aplicables: ["arrendador", "inquilino", "fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: true,
    requiere_extranjero: true,
    activo: true,
    orden: 4,
    condicion: null,
    permite_multiples: false,
  },
  {
    id: "inactivo",
    codigo: "inactivo",
    nombre: "Inactivo",
    descripcion: null,
    roles_aplicables: ["arrendador", "inquilino", "fiador"],
    tipos_persona_aplicables: ["fisica"],
    obligatorio: true,
    requiere_extranjero: false,
    activo: false,
    orden: 5,
    condicion: null,
    permite_multiples: false,
  },
];

const TIPO_MULTIPLE: TipoDocumentoAplicable = {
  id: "comprobante_multiple",
  codigo: "comprobante_multiple",
  nombre: "Comprobante múltiple",
  descripcion: null,
  roles_aplicables: ["arrendador"],
  tipos_persona_aplicables: ["fisica"],
  obligatorio: true,
  requiere_extranjero: false,
  activo: true,
  orden: 6,
  condicion: null,
  permite_multiples: true,
};

function crearActor(
  overrides: Partial<ActorProgresoEntrada> = {},
): ActorProgresoEntrada {
  return {
    id: "actor-1",
    rol: "arrendador",
    nombre: "Ana López",
    tipo_persona: "fisica",
    extranjero: false,
    aviso_privacidad_aceptado_at: null,
    datos: {},
    enlaces_captura: [],
    documentos: [],
    ...overrides,
  };
}

describe("calcularProgresoActor", () => {
  it("marca completado cuando aviso, datos y documentos obligatorios están listos", () => {
    const actor = crearActor({
      aviso_privacidad_aceptado_at: "2026-12-01T10:00:00.000Z",
      datos: { nombre: "Ana" },
      documentos: [
        { id: "d1", tipo_documento_id: "ine", estado: "recibido" },
        { id: "d2", tipo_documento_id: "escritura", estado: "validado" },
        { id: "d3", tipo_documento_id: "comprobante_opcional", estado: "recibido" },
      ],
    });

    const progreso = calcularProgresoActor(actor, TIPOS_DOCUMENTO);

    expect(progreso.estado).toBe("completado");
    expect(progreso.estadoLabel).toBe("Completado");
    expect(progreso.hitosCompletados).toBe(3);
    expect(progreso.hitos).toEqual({
      aviso: true,
      datos: true,
      documentos: true,
    });
    expect(progreso.documentos).toEqual({
      total: 2,
      listos: 2,
      porCorregir: 0,
      cargados: 3,
    });
  });

  it("marca en captura cuando hay avance parcial (solo aviso)", () => {
    const actor = crearActor({
      aviso_privacidad_aceptado_at: "2026-12-01T10:00:00.000Z",
    });

    const progreso = calcularProgresoActor(actor, TIPOS_DOCUMENTO);

    expect(progreso.estado).toBe("en_captura");
    expect(progreso.hitosCompletados).toBe(1);
    expect(progreso.documentos.listos).toBe(0);
  });

  it("considera el uso del enlace como avance aunque no haya capturado datos", () => {
    const actor = crearActor({
      enlaces_captura: [{ last_used_at: "2026-12-02T09:00:00.000Z" }],
    });

    const progreso = calcularProgresoActor(actor, TIPOS_DOCUMENTO);

    expect(progreso.enlaceUsado).toBe(true);
    expect(progreso.estado).toBe("en_captura");
    expect(progreso.hitosCompletados).toBe(0);
  });

  it("marca pendiente cuando no hay ningún avance real", () => {
    const actor = crearActor({
      datos: {},
      enlaces_captura: [{ last_used_at: null }],
      documentos: [],
    });

    const progreso = calcularProgresoActor(actor, TIPOS_DOCUMENTO);

    expect(progreso.estado).toBe("pendiente");
    expect(progreso.hitosCompletados).toBe(0);
  });

  it("cuenta por corregir y no lo considera listo ni completo", () => {
    const actor = crearActor({
      aviso_privacidad_aceptado_at: "2026-12-01T10:00:00.000Z",
      datos: { nombre: "Ana" },
      documentos: [
        { id: "d1", tipo_documento_id: "ine", estado: "por_corregir" },
        { id: "d2", tipo_documento_id: "escritura", estado: "validado" },
      ],
    });

    const progreso = calcularProgresoActor(actor, TIPOS_DOCUMENTO);

    expect(progreso.estado).toBe("en_captura");
    expect(progreso.hitosCompletados).toBe(2);
    expect(progreso.documentos.listos).toBe(1);
    expect(progreso.documentos.porCorregir).toBe(1);
  });

  it("solo incluye documentos obligatorios aplicables según actor", () => {
    const actor = crearActor({
      tipo_persona: "moral",
    });

    const progreso = calcularProgresoActor(actor, TIPOS_DOCUMENTO);

    expect(progreso.documentos.total).toBe(0);
    expect(progreso.hitos.documentos).toBe(true);
    expect(progreso.estado).toBe("pendiente");
  });

  it("considera listo un requisito múltiple solo si todos sus archivos están listos", () => {
    const incompleto = crearActor({
      aviso_privacidad_aceptado_at: "2026-12-01T10:00:00.000Z",
      datos: { nombre: "Ana" },
      documentos: [
        { id: "d1", tipo_documento_id: "ine", estado: "recibido" },
        { id: "d2", tipo_documento_id: "escritura", estado: "recibido" },
        { id: "d3", tipo_documento_id: "comprobante_multiple", estado: "validado" },
        { id: "d4", tipo_documento_id: "comprobante_multiple", estado: "por_corregir" },
      ],
    });

    const progresoIncompleto = calcularProgresoActor(incompleto, [
      TIPO_MULTIPLE,
    ]);

    expect(progresoIncompleto.documentos.total).toBe(1);
    expect(progresoIncompleto.documentos.listos).toBe(0);
    expect(progresoIncompleto.documentos.porCorregir).toBe(1);
    expect(progresoIncompleto.hitos.documentos).toBe(false);

    const completo = crearActor({
      aviso_privacidad_aceptado_at: "2026-12-01T10:00:00.000Z",
      datos: { nombre: "Ana" },
      documentos: [
        { id: "d1", tipo_documento_id: "ine", estado: "recibido" },
        { id: "d2", tipo_documento_id: "escritura", estado: "validado" },
        { id: "d3", tipo_documento_id: "comprobante_multiple", estado: "recibido" },
        { id: "d4", tipo_documento_id: "comprobante_multiple", estado: "validado" },
      ],
    });

    const progresoCompleto = calcularProgresoActor(completo, [TIPO_MULTIPLE]);

    expect(progresoCompleto.documentos.listos).toBe(1);
    expect(progresoCompleto.hitos.documentos).toBe(true);
    expect(progresoCompleto.estado).toBe("completado");
  });

  it("aplica documento de extranjero solo cuando el actor es extranjero", () => {
    const extranjero = crearActor({
      extranjero: true,
      documentos: [
        { id: "d1", tipo_documento_id: "ine", estado: "recibido" },
        { id: "d2", tipo_documento_id: "escritura", estado: "recibido" },
        { id: "d3", tipo_documento_id: "extranjero", estado: "recibido" },
      ],
    });

    const progreso = calcularProgresoActor(extranjero, TIPOS_DOCUMENTO);

    expect(progreso.documentos.total).toBe(3);
    expect(progreso.documentos.listos).toBe(3);
    expect(progreso.hitos.documentos).toBe(true);
  });
});

describe("calcularProgresoActores", () => {
  it("devuelve siempre el orden arrendador, inquilino y fiador incluyendo faltantes", () => {
    const actores = [
      crearActor({ id: "a-inq", rol: "inquilino", nombre: "Luis" }),
      crearActor({
        id: "a-arr",
        rol: "arrendador",
        nombre: "Ana",
        aviso_privacidad_aceptado_at: "2026-12-01T10:00:00.000Z",
        datos: { nombre: "Ana" },
        documentos: [
          { tipo_documento_id: "ine", estado: "validado" },
          { tipo_documento_id: "escritura", estado: "recibido" },
        ],
      }),
    ];

    const progreso = calcularProgresoActores(actores, TIPOS_DOCUMENTO);

    expect(progreso.map((actor) => actor.rol)).toEqual([
      "arrendador",
      "inquilino",
      "fiador",
    ]);
    expect(progreso[0]?.estado).toBe("completado");
    expect(progreso[1]?.estado).toBe("pendiente");
    expect(progreso[2]).toMatchObject({
      actorId: null,
      existe: false,
      nombre: "Sin registrar",
      estado: "pendiente",
      hitosCompletados: 0,
    });
  });
});

describe("resumenDocumentosExpediente", () => {
  it("cuenta total subido y pendientes por revisar", () => {
    const resumen = resumenDocumentosExpediente([
      {
        documentos: [
          { estado: "recibido" },
          { estado: "validado" },
          { estado: "por_corregir" },
        ],
      },
      { documentos: [{ estado: "recibido" }] },
      { documentos: null },
    ]);

    expect(resumen).toEqual({ total: 4, porRevisar: 2 });
    expect(textoResumenDocumentos(resumen)).toBe("2 por revisar");
  });

  it("muestra subidos cuando no hay pendientes por revisar", () => {
    expect(
      textoResumenDocumentos({ total: 3, porRevisar: 0 }),
    ).toBe("3 subidos");
    expect(
      textoResumenDocumentos({ total: 1, porRevisar: 0 }),
    ).toBe("1 subido");
  });

  it("devuelve null cuando no hay documentos", () => {
    expect(textoResumenDocumentos({ total: 0, porRevisar: 0 })).toBeNull();
  });
});
