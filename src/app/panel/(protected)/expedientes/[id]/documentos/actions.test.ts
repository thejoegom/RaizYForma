import { beforeEach, describe, expect, it, vi } from "vitest";
import { subirDocumentoManual } from "./actions";

const { createClientMock, createAdminClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: createAdminClientMock,
}));

type Respuesta = { data?: unknown; error: unknown };

const EXPEDIENTE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACTOR_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TIPO_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

type MockConfig = {
  user?: { id: string } | null;
  perfil?: Respuesta;
  expediente?: Respuesta;
  actor?: Respuesta;
  tipo?: Respuesta;
  documentos?: Respuesta[];
  auditoria?: Respuesta;
  rpc?: Respuesta;
  uploadError?: unknown;
};

function crearMock(config: MockConfig) {
  const estado = {
    updates: [] as Record<string, unknown>[],
    insertsDocumentos: [] as Record<string, unknown>[],
    auditorias: [] as Record<string, unknown>[],
    pathsSubidos: [] as string[],
    pathsEliminados: [] as string[],
    rpc: [] as Array<{ nombre: string; args: unknown }>,
    buckets: [] as string[],
  };

  const colas: Record<string, Respuesta[]> = {
    profiles: [config.perfil ?? { data: null, error: null }],
    expedientes: [config.expediente ?? { data: null, error: null }],
    actores: [config.actor ?? { data: null, error: null }],
    tipos_documento: [config.tipo ?? { data: null, error: null }],
    documentos: [...(config.documentos ?? [])],
    auditoria: [config.auditoria ?? { data: null, error: null }],
  };

  function crearBuilder(tabla: string) {
    let resultado: Respuesta | null = null;
    const obtener = () => {
      if (!resultado) {
        resultado = colas[tabla]?.shift() ?? { data: null, error: null };
      }
      return resultado;
    };

    const builder: Record<string, unknown> = {};
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn(() => builder);
    builder.update = vi.fn((valores: Record<string, unknown>) => {
      if (tabla === "documentos") {
        estado.updates.push(valores);
      }
      return builder;
    });
    builder.insert = vi.fn((valores: Record<string, unknown>) => {
      if (tabla === "documentos") {
        estado.insertsDocumentos.push(valores);
      }
      if (tabla === "auditoria") {
        estado.auditorias.push(valores);
      }
      return builder;
    });
    builder.maybeSingle = vi.fn(() => Promise.resolve(obtener()));
    builder.single = vi.fn(() => Promise.resolve(obtener()));
    builder.then = (
      onFulfilled: (valor: Respuesta) => unknown,
      onRejected?: (motivo: unknown) => unknown,
    ) => Promise.resolve(obtener()).then(onFulfilled, onRejected);
    return builder;
  }

  const from = vi.fn((tabla: string) => crearBuilder(tabla));
  const upload = vi.fn(async (path: string) => {
    if (config.uploadError) {
      return { error: config.uploadError };
    }
    estado.pathsSubidos.push(path);
    return { error: null };
  });
  const remove = vi.fn(async (paths: string[]) => {
    estado.pathsEliminados.push(...paths);
    return { error: null };
  });

  const storageFrom = vi.fn((bucket: string) => {
    estado.buckets.push(bucket);
    return { upload, remove };
  });

  const rpc = vi.fn(async (nombre: string, args: unknown) => {
    estado.rpc.push({ nombre, args });
    return config.rpc ?? { error: null };
  });

  const authClient = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: {
          user: config.user === undefined ? { id: "user-admin" } : config.user,
        },
      }),
    },
    from,
  };

  const adminClient = {
    from,
    storage: { from: storageFrom },
    rpc,
  };

  return { authClient, adminClient, estado };
}

const PERFIL_ADMIN: Respuesta = {
  data: { rol: "admin", activo: true },
  error: null,
};
const EXPEDIENTE: Respuesta = {
  data: { id: EXPEDIENTE_ID, estatus: "en_revision" },
  error: null,
};
const ACTOR_ARRENDADOR: Respuesta = {
  data: {
    id: ACTOR_ID,
    rol: "arrendador",
    tipo_persona: "fisica",
    extranjero: false,
    datos: {},
    expediente_id: EXPEDIENTE_ID,
  },
  error: null,
};
const TIPO_PREDIAL: Respuesta = {
  data: {
    id: TIPO_ID,
    codigo: "predial",
    nombre: "Predial",
    descripcion: "Comprobante de pago del impuesto predial del inmueble.",
    roles_aplicables: ["arrendador"],
    tipos_persona_aplicables: ["fisica", "moral"],
    obligatorio: true,
    requiere_extranjero: false,
    activo: true,
    orden: 20,
    condicion: null,
    permite_multiples: false,
  },
  error: null,
};

const TIPO_INGRESOS_MULTIPLE: Respuesta = {
  data: {
    ...(TIPO_PREDIAL.data as Record<string, unknown>),
    codigo: "comprobante_ingresos",
    nombre: "Comprobante de ingresos",
    permite_multiples: true,
  },
  error: null,
};

function crearFormData(archivo?: File): FormData {
  const formData = new FormData();
  if (archivo) {
    formData.append("archivo", archivo);
  }
  return formData;
}

function archivoPdf(nombre = "manual.pdf"): File {
  return new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], nombre, {
    type: "application/pdf",
  });
}

function configurar(mock: ReturnType<typeof crearMock>) {
  createClientMock.mockResolvedValue(mock.authClient);
  createAdminClientMock.mockReturnValue(mock.adminClient);
}

describe("subirDocumentoManual", () => {
  beforeEach(() => {
    createClientMock.mockReset();
    createAdminClientMock.mockReset();
  });

  it("rechaza la carga si no hay sesión", async () => {
    const mock = crearMock({ user: null });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf()),
    );

    expect(resultado).toEqual({
      ok: false,
      error: "Tu sesión expiró. Vuelve a iniciar sesión.",
    });
    expect(createAdminClientMock).not.toHaveBeenCalled();
  });

  it("rechaza a usuarios que no son administradores", async () => {
    const mock = crearMock({
      perfil: { data: { rol: "operador", activo: true }, error: null },
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf()),
    );

    expect(resultado).toEqual({
      ok: false,
      error: "Solo un administrador puede cargar documentos manualmente.",
    });
    expect(createAdminClientMock).not.toHaveBeenCalled();
  });

  it("valida formato binario antes de consultar la base", async () => {
    const mock = crearMock({ perfil: PERFIL_ADMIN });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(
        new File(["hola"], "nota.txt", { type: "text/plain" }),
      ),
    );

    expect(resultado).toEqual({
      ok: false,
      error: "Formato no permitido. Usa PDF, JPG, PNG o WEBP.",
    });
    expect(createAdminClientMock).not.toHaveBeenCalled();
  });

  it("rechaza expediente aprobado o actor de otro expediente", async () => {
    const aprobado = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: {
        data: { id: EXPEDIENTE_ID, estatus: "aprobado" },
        error: null,
      },
    });
    configurar(aprobado);

    expect(
      await subirDocumentoManual(
        EXPEDIENTE_ID,
        ACTOR_ID,
        TIPO_ID,
        crearFormData(archivoPdf()),
      ),
    ).toEqual({
      ok: false,
      error:
        "El expediente ya está aprobado; no se pueden reemplazar documentos.",
    });
    expect(aprobado.estado.pathsSubidos).toHaveLength(0);

    const otroExpediente = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: {
        data: {
          ...(ACTOR_ARRENDADOR.data as Record<string, unknown>),
          expediente_id: "otro-expediente",
        },
        error: null,
      },
    });
    configurar(otroExpediente);

    expect(
      await subirDocumentoManual(
        EXPEDIENTE_ID,
        ACTOR_ID,
        TIPO_ID,
        crearFormData(archivoPdf()),
      ),
    ).toEqual({
      ok: false,
      error: "Actor no encontrado en el expediente.",
    });
    expect(otroExpediente.estado.pathsSubidos).toHaveLength(0);
  });

  it("valida que el requisito aplique al actor", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: {
        data: {
          ...(TIPO_PREDIAL.data as Record<string, unknown>),
          roles_aplicables: ["fiador"],
        },
        error: null,
      },
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf()),
    );

    expect(resultado).toEqual({
      ok: false,
      error: "Este documento no aplica al actor.",
    });
    expect(mock.estado.pathsSubidos).toHaveLength(0);
  });

  it("sube un archivo nuevo a Storage, inserta documento, audita y recalcula estatus", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: TIPO_PREDIAL,
      documentos: [
        { data: null, error: null },
        { data: { id: "doc-nuevo" }, error: null },
      ],
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf("predial escaneado.pdf")),
    );

    expect(resultado).toEqual({ ok: true });
    expect(mock.estado.buckets).toEqual(["documentos"]);
    expect(mock.estado.pathsSubidos).toHaveLength(1);
    expect(mock.estado.pathsSubidos[0]).toMatch(
      new RegExp(`^${EXPEDIENTE_ID}/${ACTOR_ID}/predial/[0-9a-f-]+\\.pdf$`),
    );
    expect(mock.estado.insertsDocumentos).toHaveLength(1);
    expect(mock.estado.insertsDocumentos[0]).toMatchObject({
      actor_id: ACTOR_ID,
      tipo_documento_id: TIPO_ID,
      mime: "application/pdf",
      nombre_archivo: "predial escaneado.pdf",
      estado: "recibido",
    });
    expect(
      (mock.estado.insertsDocumentos[0].hash as string).length,
    ).toBe(64);
    expect(mock.estado.auditorias).toHaveLength(1);
    expect(mock.estado.auditorias[0]).toMatchObject({
      accion: "subir_documento_manual",
      entidad: "documentos",
      entidad_id: "doc-nuevo",
      actor_tipo: "personal",
      actor_id: "user-admin",
      metadata: {
        origen: "carga_manual_admin",
        expediente_id: EXPEDIENTE_ID,
        actor_id: ACTOR_ID,
        tipo_documento_id: TIPO_ID,
        codigo: "predial",
        archivo_path_anterior: null,
        estado_anterior: null,
      },
    });
    expect(mock.estado.rpc).toEqual([
      {
        nombre: "recalcular_estatus_expediente",
        args: { p_expediente_id: EXPEDIENTE_ID },
      },
    ]);
  });

  it("reemplaza el documento existente conservando ruta anterior en auditoría", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: TIPO_PREDIAL,
      documentos: [
        {
          data: {
            id: "doc-existente",
            archivo_path: "viejo/predial.pdf",
            estado: "validado",
          },
          error: null,
        },
        { data: null, error: null },
      ],
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf("predial-nuevo.pdf")),
    );

    expect(resultado).toEqual({ ok: true });
    expect(mock.estado.insertsDocumentos).toHaveLength(0);
    expect(mock.estado.updates).toHaveLength(1);
    expect(mock.estado.updates[0]).toMatchObject({
      mime: "application/pdf",
      nombre_archivo: "predial-nuevo.pdf",
      estado: "recibido",
      reviewed_by: null,
      reviewed_at: null,
      nota_revision: null,
    });
    expect(mock.estado.auditorias[0]).toMatchObject({
      accion: "reemplazar_documento_manual",
      entidad_id: "doc-existente",
      metadata: {
        archivo_path_anterior: "viejo/predial.pdf",
        estado_anterior: "validado",
      },
    });
  });

  it("reemplaza un archivo específico cuando recibe documentoObjetivoId", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: TIPO_INGRESOS_MULTIPLE,
      documentos: [
        {
          data: {
            id: "doc-objetivo",
            archivo_path: "viejo/ingresos-1.pdf",
            estado: "validado",
          },
          error: null,
        },
        { data: null, error: null },
      ],
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf("ingresos-reemplazo.pdf")),
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    );

    expect(resultado).toEqual({ ok: true });
    expect(mock.estado.insertsDocumentos).toHaveLength(0);
    expect(mock.estado.updates).toHaveLength(1);
    expect(mock.estado.updates[0]).toMatchObject({
      nombre_archivo: "ingresos-reemplazo.pdf",
      estado: "recibido",
    });
    expect(mock.estado.auditorias[0]).toMatchObject({
      accion: "reemplazar_documento_manual",
      entidad_id: "doc-objetivo",
      metadata: {
        archivo_path_anterior: "viejo/ingresos-1.pdf",
        documento_objetivo_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      },
    });
  });

  it("inserta un archivo nuevo en requisitos que permiten múltiples", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: TIPO_INGRESOS_MULTIPLE,
      documentos: [{ data: { id: "doc-nuevo" }, error: null }],
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf("ingresos-2.pdf")),
    );

    expect(resultado).toEqual({ ok: true });
    expect(mock.estado.updates).toHaveLength(0);
    expect(mock.estado.insertsDocumentos).toHaveLength(1);
    expect(mock.estado.auditorias[0]).toMatchObject({
      accion: "subir_documento_manual",
      entidad_id: "doc-nuevo",
    });
  });

  it("rechaza un documento objetivo que no pertenece al actor", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: TIPO_INGRESOS_MULTIPLE,
      documentos: [{ data: null, error: null }],
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf()),
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    );

    expect(resultado).toEqual({
      ok: false,
      error: "Documento no encontrado.",
    });
    expect(mock.estado.pathsSubidos).toHaveLength(0);
  });

  it("evalúa la condición del catálogo con actor.datos", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: {
        data: {
          ...(ACTOR_ARRENDADOR.data as Record<string, unknown>),
          rol: "fiador",
          datos: { garantia_tipo: "ingresos" },
        },
        error: null,
      },
      tipo: {
        data: {
          ...(TIPO_PREDIAL.data as Record<string, unknown>),
          roles_aplicables: ["arrendador", "fiador"],
          condicion: "fiador_propiedad",
        },
        error: null,
      },
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf()),
    );

    expect(resultado).toEqual({
      ok: false,
      error: "Este documento no aplica al actor.",
    });
  });

  it("limpia el archivo subido si falla el guardado en base", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      expediente: EXPEDIENTE,
      actor: ACTOR_ARRENDADOR,
      tipo: TIPO_PREDIAL,
      documentos: [
        { data: null, error: null },
        {
          data: null,
          error: { code: "23505", message: "duplicado" },
        },
      ],
    });
    configurar(mock);

    const resultado = await subirDocumentoManual(
      EXPEDIENTE_ID,
      ACTOR_ID,
      TIPO_ID,
      crearFormData(archivoPdf()),
    );

    expect(resultado).toEqual({
      ok: false,
      error: "No se pudo guardar el documento.",
    });
    expect(mock.estado.pathsEliminados).toEqual(mock.estado.pathsSubidos);
    expect(mock.estado.auditorias).toHaveLength(0);
  });
});
