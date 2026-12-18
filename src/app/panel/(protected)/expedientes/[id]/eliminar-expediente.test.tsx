import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EliminarExpediente } from "./eliminar-expediente";

const { pushMock, refreshMock, eliminarExpedienteMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  eliminarExpedienteMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

vi.mock("../actions", () => ({
  eliminarExpediente: eliminarExpedienteMock,
}));

const EXPEDIENTE = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  folio: "RF-2026-0042",
  estatus: "en_revision",
  tipoInmueble: "habitacional",
  tipoPoliza: "basica",
  createdAt: "2026-12-14T17:00:00.000Z",
  actores: [
    { rol: "arrendador", nombre: "Ana Arrendadora", tipoPersona: "fisica" },
    { rol: "inquilino", nombre: "Bruno Inquilino", tipoPersona: "fisica" },
    { rol: "fiador", nombre: "Carla Fiadora", tipoPersona: "moral" },
  ],
};

const RESUMEN = {
  documentos: 5,
  enlaces: 3,
  notificaciones: 4,
  historial: 2,
};

function renderizar() {
  return render(
    <EliminarExpediente expediente={EXPEDIENTE} resumen={RESUMEN} />,
  );
}

describe("EliminarExpediente", () => {
  beforeEach(() => {
    pushMock.mockReset();
    refreshMock.mockReset();
    eliminarExpedienteMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("exige pasar por los tres pasos de verificación antes de eliminar", async () => {
    eliminarExpedienteMock.mockResolvedValue({ ok: true });
    renderizar();

    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar expediente" }),
    );

    const dialogo = screen.getByRole("dialog");
    expect(within(dialogo).getByText(/permanente e irreversible/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/versiones anteriores reemplazadas/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/historial de auditoría interno/)).toBeInTheDocument();

    const continuar = within(dialogo).getByRole("button", {
      name: "Continuar a verificación",
    });
    expect(continuar).toBeDisabled();

    const checks = within(dialogo).getAllByRole("checkbox");
    expect(checks).toHaveLength(2);
    fireEvent.click(checks[0]);
    expect(continuar).toBeDisabled();
    fireEvent.click(checks[1]);
    expect(continuar).toBeEnabled();
    fireEvent.click(continuar);

    expect(
      within(dialogo).getByRole("heading", {
        name: "Verifica el expediente correcto",
      }),
    ).toBeInTheDocument();
    expect(within(dialogo).getByText("Ana Arrendadora")).toBeInTheDocument();
    expect(within(dialogo).getByText("Bruno Inquilino")).toBeInTheDocument();
    expect(within(dialogo).getByText("Carla Fiadora")).toBeInTheDocument();

    const inputFolio = within(dialogo).getByLabelText(
      "Escribe el folio del expediente para confirmar",
    );
    const continuarFinal = within(dialogo).getByRole("button", {
      name: "Continuar a confirmación final",
    });
    expect(continuarFinal).toBeDisabled();

    fireEvent.change(inputFolio, { target: { value: "RF-2026-9999" } });
    expect(continuarFinal).toBeDisabled();
    fireEvent.change(inputFolio, { target: { value: "rf-2026-0042" } });
    expect(continuarFinal).toBeEnabled();
    fireEvent.click(continuarFinal);

    expect(
      within(dialogo).getByRole("heading", { name: "Confirmación final" }),
    ).toBeInTheDocument();

    const inputFrase = within(dialogo).getByLabelText(/Escribe exactamente/);
    const eliminar = within(dialogo).getByRole("button", {
      name: "Eliminar definitivamente",
    });
    expect(eliminar).toBeDisabled();

    fireEvent.change(inputFrase, { target: { value: "ELIMINAR" } });
    expect(eliminar).toBeDisabled();
    fireEvent.change(inputFrase, {
      target: { value: "eliminar rf-2026-0042" },
    });
    expect(eliminar).toBeEnabled();
    fireEvent.click(eliminar);

    await waitFor(() => {
      expect(eliminarExpedienteMock).toHaveBeenCalledWith(EXPEDIENTE.id, {
        folio: "rf-2026-0042",
        frase: "eliminar rf-2026-0042",
        aceptoConsecuencias: true,
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/panel/expedientes");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("muestra el error del servidor y permite reintentar", async () => {
    eliminarExpedienteMock.mockResolvedValue({
      ok: false,
      error: "No se pudo eliminar el expediente.",
    });
    renderizar();

    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar expediente" }),
    );
    const dialogo = screen.getByRole("dialog");
    const checks = within(dialogo).getAllByRole("checkbox");
    fireEvent.click(checks[0]);
    fireEvent.click(checks[1]);
    fireEvent.click(
      within(dialogo).getByRole("button", { name: "Continuar a verificación" }),
    );
    fireEvent.change(
      within(dialogo).getByLabelText(
        "Escribe el folio del expediente para confirmar",
      ),
      { target: { value: EXPEDIENTE.folio } },
    );
    fireEvent.click(
      within(dialogo).getByRole("button", {
        name: "Continuar a confirmación final",
      }),
    );
    fireEvent.change(within(dialogo).getByLabelText(/Escribe exactamente/), {
      target: { value: `ELIMINAR ${EXPEDIENTE.folio}` },
    });
    fireEvent.click(
      within(dialogo).getByRole("button", {
        name: "Eliminar definitivamente",
      }),
    );

    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(
      "No se pudo eliminar el expediente.",
    );
    expect(pushMock).not.toHaveBeenCalled();
  });
});
