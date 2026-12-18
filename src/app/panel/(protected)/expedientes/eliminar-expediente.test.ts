import { beforeEach, describe, expect, it, vi } from "vitest";
import { eliminarExpediente } from "./actions";

const {
  createClientMock,
  createAdminClientMock,
  revalidatePathMock,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: createAdminClientMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

type Respuesta = { data?: unknown; error: unknown };

const EXPEDIENTE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACTOR_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOCUMENTO_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FOLIO = "RF-2026-0042";

type MockConfig = {
  user?: { id: string } | null;
  perfil?: Respuesta;
  expediente?: Respuesta;
  actores?: Respuesta;
  documentos?: Respuesta;
  notificaciones?: Respuesta;
  storageList?: (prefijo: string) => Respuesta;
  removeError?: unknown;
  eliminar?: Respuesta;
  auditoria?: Respuesta;
};

function crearMock(config: MockConfig) {
  const estado = {
    storageListados: [] as string[],
    storageEliminados: [] as string[],
    notificacionesEliminadas: false,
    expedientesEliminados: false,
    auditorias: [] as Record<string, unknown>[],
    operaciones: [] as string[],
  };

  const colas: Record<string, Respuesta[]> = {
    profiles: [config.perfil ?? { data: null, error: null }],
    expedientes: [
      config.expediente ?? {
        data: { id: EXPEDIENTE_ID, folio: FOLIO, estatus: "en_revision" },
        error: null,
      },
    ],
    actores: [
      config.actores ?? {
        data: [{ id: ACTOR_ID }],
        error: null,
      },
    ],
    documentos: [
      config.documentos ?? {
        data: [{ id: DOCUMENTO_ID, archivo_path: `${EXPEDIENTE_ID}/${ACTOR_ID}/doc.pdf` }],
        error: null,
      },
    ],
    notificaciones: [config.notificaciones ?? { data: null, error: null }],
    auditoria: [config.auditoria ?? { data: null, error: null }],
  };

  function crearBuilder(tabla: string) {
    let resultado: Respuesta | null = null;
    let operacion = "select";

    const obtener = () => {
      if (tabla === "expedientes" && operacion === "delete") {
        estado.expedientesEliminados = true;
        estado.operaciones.push("eliminar_expediente");
        return config.eliminar ?? { data: { id: EXPEDIENTE_ID }, error: null };
      }
      if (tabla === "notificaciones" && operacion === "delete") {
        estado.notificacionesEliminadas = true;
        estado.operaciones.push("eliminar_notificaciones");
        return config.notificaciones ?? { data: null, error: null };
      }
      if (!resultado) {
        resultado = colas[tabla]?.shift() ?? { data: null, error: null };
      }
      return resultado;
    };

    const builder: Record<string, unknown> = {};
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn(() => builder);
    builder.in = vi.fn(() => builder);
    builder.delete = vi.fn(() => {
      operacion = "delete";
      if (tabla === "notificaciones") {
        estado.operaciones.push("delete_notificaciones");
      }
      if (tabla === "expedientes") {
        estado.operaciones.push("delete_expediente");
      }
      return builder;
    });
    builder.insert = vi.fn((valores: Record<string, unknown>) => {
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
  const list = vi.fn(async (prefijo: string) => {
    estado.storageListados.push(prefijo);
    return (
      config.storageList?.(prefijo) ?? { data: [], error: null }
    );
  });
  const remove = vi.fn(async (paths: string[]) => {
    estado.storageEliminados.push(...paths);
    if (config.removeError) {
      return { error: config.removeError };
    }
    return { error: null };
  });
  const storageFrom = vi.fn(() => ({ list, remove }));

  const authClient = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: {
          user:
            config.user === undefined ? { id: "user-admin" } : config.user,
        },
      }),
    },
    from,
  };

  const adminClient = {
    from,
    storage: { from: storageFrom },
  };

  return { authClient, adminClient, estado };
}

const PERFIL_ADMIN: Respuesta = {
  data: { rol: "admin", activo: true },
  error: null,
};

function configurar(mock: ReturnType<typeof crearMock>) {
  createClientMock.mockResolvedValue(mock.authClient);
  createAdminClientMock.mockReturnValue(mock.adminClient);
}

const CONFIRMACION = {
  folio: FOLIO,
  frase: `ELIMINAR ${FOLIO}`,
  aceptoConsecuencias: true,
};

describe("eliminarExpediente", () => {
  beforeEach(() => {
    createClientMock.mockReset();
    createAdminClientMock.mockReset();
    revalidatePathMock.mockReset();
  });

  it("rechaza la eliminación sin sesión", async () => {
    const mock = crearMock({ user: null });
    configurar(mock);

    const resultado = await eliminarExpediente(EXPEDIENTE_ID, CONFIRMACION);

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

    const resultado = await eliminarExpediente(EXPEDIENTE_ID, CONFIRMACION);

    expect(resultado).toEqual({
      ok: false,
      error: "Solo un administrador puede eliminar expedientes.",
    });
    expect(createAdminClientMock).not.toHaveBeenCalled();
  });

  it("valida ID, aceptación, folio y frase antes de borrar", async () => {
    const sinAceptar = crearMock({ perfil: PERFIL_ADMIN });
    configurar(sinAceptar);

    expect(
      await eliminarExpediente(EXPEDIENTE_ID, {
        ...CONFIRMACION,
        aceptoConsecuencias: false,
      }),
    ).toEqual({
      ok: false,
      error:
        "Debes aceptar las implicaciones antes de eliminar el expediente.",
    });

    const idInvalido = crearMock({ perfil: PERFIL_ADMIN });
    configurar(idInvalido);

    expect(
      await eliminarExpediente("no-es-uuid", CONFIRMACION),
    ).toEqual({ ok: false, error: "Datos inválidos." });

    const folioIncorrecto = crearMock({ perfil: PERFIL_ADMIN });
    configurar(folioIncorrecto);

    expect(
      await eliminarExpediente(EXPEDIENTE_ID, {
        ...CONFIRMACION,
        folio: "RF-2026-9999",
      }),
    ).toEqual({
      ok: false,
      error: "El folio no coincide con el expediente.",
    });
    expect(folioIncorrecto.estado.expedientesEliminados).toBe(false);

    const fraseIncorrecta = crearMock({ perfil: PERFIL_ADMIN });
    configurar(fraseIncorrecta);

    expect(
      await eliminarExpediente(EXPEDIENTE_ID, {
        ...CONFIRMACION,
        frase: "ELIMINAR",
      }),
    ).toEqual({
      ok: false,
      error: `La frase de confirmación debe ser exactamente "ELIMINAR ${FOLIO}".`,
    });
    expect(fraseIncorrecta.estado.expedientesEliminados).toBe(false);
  });

  it("elimina archivos, notificaciones, expediente y registra auditoría", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      storageList: (prefijo) =>
        prefijo === EXPEDIENTE_ID
          ? {
              data: [
                { name: "archivo-viejo.pdf", id: "archivo-1" },
                { name: "carpeta", id: null },
              ],
              error: null,
            }
          : prefijo === `${EXPEDIENTE_ID}/carpeta`
            ? { data: [{ name: "otro.pdf", id: "archivo-2" }], error: null }
            : { data: [], error: null },
    });
    configurar(mock);

    const resultado = await eliminarExpediente(EXPEDIENTE_ID, {
      ...CONFIRMACION,
      folio: FOLIO.toLowerCase(),
      frase: `eliminar ${FOLIO.toLowerCase()}`,
    });

    expect(resultado).toEqual({ ok: true });
    expect(mock.estado.storageEliminados.sort()).toEqual(
      [
        `${EXPEDIENTE_ID}/${ACTOR_ID}/doc.pdf`,
        `${EXPEDIENTE_ID}/archivo-viejo.pdf`,
        `${EXPEDIENTE_ID}/carpeta/otro.pdf`,
      ].sort(),
    );
    expect(mock.estado.notificacionesEliminadas).toBe(true);
    expect(mock.estado.expedientesEliminados).toBe(true);
    expect(mock.estado.auditorias).toHaveLength(1);
    expect(mock.estado.auditorias[0]).toMatchObject({
      accion: "eliminar_expediente",
      entidad: "expedientes",
      entidad_id: EXPEDIENTE_ID,
      actor_tipo: "personal",
      actor_id: "user-admin",
      metadata: {
        folio: FOLIO,
        estatus: "en_revision",
        actores_eliminados: 1,
        documentos_eliminados: 1,
        archivos_eliminados: 3,
      },
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/panel/expedientes");
    expect(revalidatePathMock).toHaveBeenCalledWith(
      `/panel/expedientes/${EXPEDIENTE_ID}`,
    );
  });

  it("aborta sin borrar el expediente si falla la eliminación de archivos", async () => {
    const mock = crearMock({
      perfil: PERFIL_ADMIN,
      removeError: { message: "storage caído" },
    });
    configurar(mock);

    const resultado = await eliminarExpediente(EXPEDIENTE_ID, CONFIRMACION);

    expect(resultado).toEqual({
      ok: false,
      error:
        "No se pudieron eliminar los archivos del expediente. No se borró el expediente.",
    });
    expect(mock.estado.notificacionesEliminadas).toBe(false);
    expect(mock.estado.expedientesEliminados).toBe(false);
    expect(mock.estado.auditorias).toHaveLength(0);
  });
});
