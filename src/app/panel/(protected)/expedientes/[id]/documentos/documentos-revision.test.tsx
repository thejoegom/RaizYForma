import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorRevision } from "@/lib/revision-documentos";
import { DocumentosRevision } from "./documentos-revision";

const { refreshMock, revisarDocumentoMock, subirDocumentoManualMock } =
  vi.hoisted(() => ({
    refreshMock: vi.fn(),
    revisarDocumentoMock: vi.fn(),
    subirDocumentoManualMock: vi.fn(),
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

vi.mock("../../actions", () => ({
  revisarDocumento: revisarDocumentoMock,
}));

vi.mock("./actions", () => ({
  subirDocumentoManual: subirDocumentoManualMock,
}));

const EXPEDIENTE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const ACTORES: ActorRevision[] = [
  {
    id: "actor-arr",
    rol: "arrendador",
    nombre: "Ana Arrendadora",
    tipoPersona: "fisica",
    extranjero: false,
    items: [
      {
        id: "doc-ine-arr",
        grupoId: "actor-arr:t-ine",
        documentoId: "doc-ine-arr",
        tipoDocumentoId: "t-ine",
        codigo: "ine_pasaporte",
        nombre: "INE o pasaporte",
        descripcion: "Identificación oficial vigente.",
        obligatorio: true,
        estado: "recibido",
        nombreArchivo: "ine-muy-largo-nombre-de-archivo-escaneado.pdf",
        mime: "application/pdf",
        tamanoBytes: 120000,
        notaRevision: null,
        subidoAt: "2026-12-15T10:00:00Z",
        urlFirmada: "https://firma/doc-ine-arr",
      },
      {
        id: "doc-esc-arr",
        grupoId: "actor-arr:t-esc",
        documentoId: "doc-esc-arr",
        tipoDocumentoId: "t-esc",
        codigo: "escritura",
        nombre: "Escritura(s) del inmueble",
        descripcion: null,
        obligatorio: true,
        estado: "validado",
        nombreArchivo: "escritura.pdf",
        mime: "application/pdf",
        tamanoBytes: 450000,
        notaRevision: null,
        subidoAt: "2026-12-14T10:00:00Z",
        urlFirmada: "https://firma/doc-esc-arr",
      },
      {
        id: "actor-arr:t-predial",
        grupoId: "actor-arr:t-predial",
        documentoId: null,
        tipoDocumentoId: "t-predial",
        codigo: "predial",
        nombre: "Predial",
        descripcion: "Comprobante de pago del impuesto predial del inmueble.",
        obligatorio: true,
        estado: "pendiente",
        nombreArchivo: null,
        mime: null,
        tamanoBytes: null,
        notaRevision: null,
        subidoAt: null,
        urlFirmada: null,
      },
    ],
  },
  {
    id: "actor-inq",
    rol: "inquilino",
    nombre: "Bruno Inquilino",
    tipoPersona: "fisica",
    extranjero: false,
    items: [
      {
        id: "doc-ine-inq",
        grupoId: "actor-inq:t-ine",
        documentoId: "doc-ine-inq",
        tipoDocumentoId: "t-ine",
        codigo: "ine_pasaporte",
        nombre: "INE o pasaporte",
        descripcion: "Identificación oficial vigente.",
        obligatorio: true,
        estado: "por_corregir",
        nombreArchivo: "ine.jpg",
        mime: "image/jpeg",
        tamanoBytes: 90000,
        notaRevision: "Imagen borrosa",
        subidoAt: "2026-12-15T11:00:00Z",
        urlFirmada: "https://firma/doc-ine-inq",
      },
      {
        id: "actor-inq:t-ingresos",
        grupoId: "actor-inq:t-ingresos",
        documentoId: null,
        tipoDocumentoId: "t-ingresos",
        codigo: "comprobante_ingresos",
        nombre: "Comprobante de ingresos",
        descripcion: "Recibos de nómina y estados de cuenta.",
        obligatorio: true,
        estado: "pendiente",
        nombreArchivo: null,
        mime: null,
        tamanoBytes: null,
        notaRevision: null,
        subidoAt: null,
        urlFirmada: null,
      },
    ],
  },
  {
    id: "actor-fia",
    rol: "fiador",
    nombre: "Carla Fiadora",
    tipoPersona: "fisica",
    extranjero: false,
    items: [
      {
        id: "doc-ine-fia",
        grupoId: "actor-fia:t-ine",
        documentoId: "doc-ine-fia",
        tipoDocumentoId: "t-ine",
        codigo: "ine_pasaporte",
        nombre: "INE o pasaporte",
        descripcion: "Identificación oficial vigente.",
        obligatorio: true,
        estado: "validado",
        nombreArchivo: "ine-fia.png",
        mime: "image/png",
        tamanoBytes: 80000,
        notaRevision: null,
        subidoAt: "2026-12-13T10:00:00Z",
        urlFirmada: "https://firma/doc-ine-fia",
      },
    ],
  },
];

function filaDe(rol: string, codigo: string): HTMLElement {
  const elemento = document.querySelector<HTMLElement>(
    `[data-actor-rol="${rol}"] [data-documento-codigo="${codigo}"]`,
  );

  if (!elemento) {
    throw new Error(`No se encontró la fila ${rol}/${codigo}`);
  }

  return elemento;
}

function renderizar(esAdmin = false) {
  return render(
    <DocumentosRevision
      expedienteId={EXPEDIENTE_ID}
      actores={ACTORES}
      esAdmin={esAdmin}
    />,
  );
}

describe("DocumentosRevision", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    revisarDocumentoMock.mockReset();
    subirDocumentoManualMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("muestra resumen global, filtros con conteo y filas compactas sin archivo", () => {
    renderizar();

    expect(
      screen.getByText("4 de 6 obligatorios cargados · 2 validados"),
    ).toBeInTheDocument();

    const filtros = within(
      screen.getByRole("group", { name: "Filtrar por estatus" }),
    );
    expect(filtros.getByRole("button", { name: /Todos\s*6/ })).toBeInTheDocument();
    expect(
      filtros.getByRole("button", { name: /Por revisar\s*1/ }),
    ).toBeInTheDocument();
    expect(
      filtros.getByRole("button", { name: /Validados\s*2/ }),
    ).toBeInTheDocument();
    expect(
      filtros.getByRole("button", { name: /Por corregir\s*1/ }),
    ).toBeInTheDocument();
    expect(
      filtros.getByRole("button", { name: /Sin archivo\s*2/ }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Arrendador · Ana Arrendadora" }),
    ).toBeInTheDocument();
    expect(
      screen.getByTitle("ine-muy-largo-nombre-de-archivo-escaneado.pdf"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Más acciones/ }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ver archivo" })).toHaveLength(
      4,
    );
    expect(
      within(filaDe("arrendador", "predial")).getByText("Sin archivo"),
    ).toBeInTheDocument();
  });

  it("filtra por estatus y actor, oculta requisitos y ofrece Ver todos", () => {
    renderizar();

    const filtros = within(
      screen.getByRole("group", { name: "Filtrar por estatus" }),
    );
    fireEvent.click(filtros.getByRole("button", { name: /Por revisar/ }));

    expect(
      screen.getByRole("heading", { name: "Arrendador · Ana Arrendadora" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Inquilino · Bruno Inquilino" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Predial")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ver archivo" })).toHaveLength(
      1,
    );

    const filtrosActor = within(
      screen.getByRole("group", { name: "Actor" }),
    );
    fireEvent.click(
      filtrosActor.getByRole("button", { name: "Inquilino" }),
    );

    expect(screen.getByText("Sin requisitos para este filtro")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver todos" }));

    expect(
      screen.getByRole("heading", { name: "Inquilino · Bruno Inquilino" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Fiador · Carla Fiadora" }),
    ).toBeInTheDocument();
  });

  it("marca por corregir inline usando chips de motivos", async () => {
    revisarDocumentoMock.mockResolvedValue({ ok: true });
    renderizar();

    const fila = filaDe("arrendador", "ine_pasaporte");
    fireEvent.click(within(fila).getByRole("button", { name: "Por corregir" }));

    const nota = within(fila).getByLabelText("Nota para el actor");
    fireEvent.click(
      within(fila).getByRole("button", { name: "Documento vencido" }),
    );
    expect(nota).toHaveValue("Documento vencido");

    fireEvent.click(
      within(fila).getByRole("button", { name: "Marcar por corregir" }),
    );

    await waitFor(() => {
      expect(revisarDocumentoMock).toHaveBeenCalledWith(
        "doc-ine-arr",
        "por_corregir",
        "Documento vencido",
      );
    });
    expect(refreshMock).toHaveBeenCalled();
  });

  it("valida inline un documento pendiente de revisión", async () => {
    revisarDocumentoMock.mockResolvedValue({ ok: true });
    renderizar();

    const fila = filaDe("inquilino", "ine_pasaporte");
    fireEvent.click(within(fila).getByRole("button", { name: "Validar" }));

    await waitFor(() => {
      expect(revisarDocumentoMock).toHaveBeenCalledWith(
        "doc-ine-inq",
        "validado",
      );
    });
    expect(refreshMock).toHaveBeenCalled();
  });

  it("abre el visor integrado con vista previa, acciones y navegación secuencial", async () => {
    revisarDocumentoMock.mockResolvedValue({ ok: true });
    renderizar();

    fireEvent.click(
      within(filaDe("arrendador", "ine_pasaporte")).getByRole("button", {
        name: "Ver archivo",
      }),
    );

    const visor = screen.getByRole("dialog");
    expect(
      within(visor).getByRole("heading", { name: "INE o pasaporte" }),
    ).toBeInTheDocument();
    expect(
      within(visor).getByTitle("Vista previa de ine-muy-largo-nombre-de-archivo-escaneado.pdf"),
    ).toBeInTheDocument();
    expect(
      within(visor).getByRole("link", { name: /Abrir en nueva pestaña/ }),
    ).toHaveAttribute("href", "https://firma/doc-ine-arr");
    expect(within(visor).getByText("Documento 1 de 4")).toBeInTheDocument();
    expect(
      within(visor).getByRole("button", { name: /Anterior/ }),
    ).toBeDisabled();

    fireEvent.click(
      within(visor).getByRole("button", { name: "Falta reverso o páginas" }),
    );
    const nota = within(visor).getByLabelText("Nota para el actor");
    expect(nota).toHaveValue("Falta reverso o páginas");

    fireEvent.click(within(visor).getByRole("button", { name: "Por corregir" }));
    await waitFor(() => {
      expect(revisarDocumentoMock).toHaveBeenCalledWith(
        "doc-ine-arr",
        "por_corregir",
        "Falta reverso o páginas",
      );
    });
    expect(refreshMock).toHaveBeenCalled();

    fireEvent.click(
      within(visor).getByRole("button", { name: /Siguiente por revisar/ }),
    );
    expect(
      within(screen.getByRole("dialog")).getByRole("heading", {
        name: "Escritura(s) del inmueble",
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog")).getByText("Documento 2 de 4"),
    ).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /Anterior/,
      }),
    );
    expect(
      within(screen.getByRole("dialog")).getByRole("heading", {
        name: "INE o pasaporte",
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cerrar visor",
      }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("permite zoom básico en vista previa de imagen", () => {
    renderizar();

    fireEvent.click(
      within(filaDe("inquilino", "ine_pasaporte")).getByRole("button", {
        name: "Ver archivo",
      }),
    );

    const visor = screen.getByRole("dialog");
    expect(within(visor).getByAltText("Vista previa de ine.jpg")).toBeInTheDocument();
    expect(within(visor).getByText("100%")).toBeInTheDocument();

    fireEvent.click(within(visor).getByRole("button", { name: "Acercar" }));
    expect(within(visor).getByText("125%")).toBeInTheDocument();

    fireEvent.click(within(visor).getByRole("button", { name: "Restablecer" }));
    expect(within(visor).getByText("100%")).toBeInTheDocument();
  });

  it("muestra el menú de carga manual solo a admin y sube el archivo", async () => {
    subirDocumentoManualMock.mockResolvedValue({ ok: true });
    renderizar(true);

    const fila = filaDe("arrendador", "predial");
    fireEvent.click(
      within(fila).getByRole("button", { name: "Más acciones para Predial" }),
    );
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Carga manual (excepción)" }),
    );

    const modal = screen.getByRole("dialog", {
      name: "Carga manual (excepción)",
    });
    expect(within(modal).getByText(/Uso excepcional/)).toBeInTheDocument();

    const archivo = new File(["%PDF-1.4"], "manual.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(within(modal).getByLabelText("Seleccionar archivo"), {
      target: { files: [archivo] },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Subir archivo" }));

    await waitFor(() => {
      expect(subirDocumentoManualMock).toHaveBeenCalledWith(
        EXPEDIENTE_ID,
        "actor-arr",
        "t-predial",
        expect.any(FormData),
      );
    });
    const formData = subirDocumentoManualMock.mock.calls[0][3] as FormData;
    expect((formData.get("archivo") as File).name).toBe("manual.pdf");
    expect(refreshMock).toHaveBeenCalled();
    expect(
      await screen.findByText("Documento cargado manualmente."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("revisa individualmente varios archivos de un mismo requisito", async () => {
    revisarDocumentoMock.mockResolvedValue({ ok: true });
    const actoresMultiple: ActorRevision[] = [
      {
        id: "actor-inq",
        rol: "inquilino",
        nombre: "Bruno Inquilino",
        tipoPersona: "fisica",
        extranjero: false,
        items: [
          {
            id: "doc-ing-1",
            grupoId: "actor-inq:t-ingresos",
            documentoId: "doc-ing-1",
            tipoDocumentoId: "t-ingresos",
            codigo: "comprobante_ingresos",
            nombre: "Comprobante de ingresos",
            descripcion: null,
            obligatorio: true,
            estado: "recibido",
            nombreArchivo: "ingresos-1.pdf",
            mime: "application/pdf",
            tamanoBytes: 1000,
            notaRevision: null,
            subidoAt: "2026-12-15T10:00:00Z",
            urlFirmada: "https://firma/doc-ing-1",
          },
          {
            id: "doc-ing-2",
            grupoId: "actor-inq:t-ingresos",
            documentoId: "doc-ing-2",
            tipoDocumentoId: "t-ingresos",
            codigo: "comprobante_ingresos",
            nombre: "Comprobante de ingresos",
            descripcion: null,
            obligatorio: true,
            estado: "recibido",
            nombreArchivo: "ingresos-2.pdf",
            mime: "application/pdf",
            tamanoBytes: 2000,
            notaRevision: null,
            subidoAt: "2026-12-15T11:00:00Z",
            urlFirmada: "https://firma/doc-ing-2",
          },
        ],
      },
    ];

    render(
      <DocumentosRevision
        expedienteId={EXPEDIENTE_ID}
        actores={actoresMultiple}
        esAdmin={false}
      />,
    );

    expect(
      screen.getAllByText("1 de 1 obligatorios cargados · 0 validados")
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getByTitle("ingresos-1.pdf")).toBeInTheDocument();
    expect(screen.getByTitle("ingresos-2.pdf")).toBeInTheDocument();
    const botonesValidar = screen.getAllByRole("button", {
      name: "Validar",
    });
    expect(botonesValidar).toHaveLength(2);
    fireEvent.click(botonesValidar[1]);

    await waitFor(() => {
      expect(revisarDocumentoMock).toHaveBeenCalledWith(
        "doc-ing-2",
        "validado",
      );
    });
  });

  it("envía el documento objetivo al reemplazar manualmente un archivo específico", async () => {
    subirDocumentoManualMock.mockResolvedValue({ ok: true });
    renderizar(true);

    const fila = filaDe("arrendador", "ine_pasaporte");
    fireEvent.click(
      within(fila).getByRole("button", {
        name: "Más acciones para INE o pasaporte",
      }),
    );
    fireEvent.click(
      screen.getByRole("menuitem", {
        name: "Reemplazar manualmente (excepción)",
      }),
    );

    const modal = screen.getByRole("dialog", {
      name: "Carga manual (excepción)",
    });
    const archivo = new File(["%PDF-1.4"], "ine-nueva.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(within(modal).getByLabelText("Reemplazar archivo"), {
      target: { files: [archivo] },
    });
    fireEvent.click(
      within(modal).getByRole("button", { name: "Reemplazar archivo" }),
    );

    await waitFor(() => {
      expect(subirDocumentoManualMock).toHaveBeenCalledWith(
        EXPEDIENTE_ID,
        "actor-arr",
        "t-ine",
        expect.any(FormData),
        "doc-ine-arr",
      );
    });
  });

  it("valida formato en cliente antes de subir manualmente", () => {
    renderizar(true);

    const fila = filaDe("arrendador", "ine_pasaporte");
    fireEvent.click(
      within(fila).getByRole("button", {
        name: "Más acciones para INE o pasaporte",
      }),
    );
    fireEvent.click(
      screen.getByRole("menuitem", {
        name: "Reemplazar manualmente (excepción)",
      }),
    );

    const modal = screen.getByRole("dialog", {
      name: "Carga manual (excepción)",
    });
    fireEvent.change(within(modal).getByLabelText("Reemplazar archivo"), {
      target: {
        files: [new File(["hola"], "nota.txt", { type: "text/plain" })],
      },
    });

    expect(within(modal).getByRole("alert")).toHaveTextContent(
      "Formato no permitido. Usa PDF, JPG, PNG o WEBP.",
    );
    expect(
      within(modal).getByRole("button", { name: "Reemplazar archivo" }),
    ).toBeDisabled();
    expect(subirDocumentoManualMock).not.toHaveBeenCalled();
  });
});
