export type RolActor = "arrendador" | "inquilino" | "fiador";

export type EnlaceCreado = {
  id: string;
  rol: RolActor;
  nombre: string;
  correo: string;
  url: string;
  expiraAt: string;
  emailEnviado: boolean;
  emailError: string | null;
};

export type CrearExpedienteState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | {
      status: "success";
      expedienteId: string;
      folio: string;
      enlaces: EnlaceCreado[];
    };

export const CREAR_EXPEDIENTE_INICIAL: CrearExpedienteState = {
  status: "idle",
};

export type EnlaceGenerado = {
  id: string;
  url: string;
  expiraAt: string;
};

export type GenerarEnlaceResult =
  | { ok: true; enlace: EnlaceGenerado }
  | { ok: false; error: string };

export type EnviarEnlaceResult =
  | {
      ok: true;
      enlace: EnlaceGenerado;
      email: { enviado: boolean; error: string | null };
    }
  | { ok: false; error: string };

export type RevocarEnlaceResult = { ok: true } | { ok: false; error: string };

export type MarcarEnvioResult = { ok: true } | { ok: false; error: string };

export type EstadoEnlace = "ninguno" | "activo" | "revocado" | "expirado";

export type EnlaceActivo = {
  id: string;
  expiraAt: string;
  lastUsedAt: string | null;
};

export type RevisarDocumentoResult =
  | { ok: true }
  | { ok: false; error: string };

export type CambiarEstatusResult =
  | { ok: true; estatus: string }
  | { ok: false; error: string };

export type ActualizarNotasResult =
  | { ok: true }
  | { ok: false; error: string };

export type EliminarExpedienteConfirmacion = {
  folio: string;
  frase: string;
  aceptoConsecuencias: boolean;
};

export type EliminarExpedienteResult =
  | { ok: true }
  | { ok: false; error: string };
