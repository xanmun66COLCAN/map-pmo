import prisma from '../lib/prisma';

export type TipoNotificacion = 'comite' | 'proyecto' | 'recurso' | 'sistema';

export interface CrearNotificacionInput {
  idUsuario: number;
  titulo: string;
  mensaje: string;
  tipo?: TipoNotificacion;
}

export interface CrearNotificacionesMasivasInput {
  idsUsuarios: number[];
  titulo: string;
  mensaje: string;
  tipo?: TipoNotificacion;
  excluirIdUsuario?: number;
}

function normalizarId(id: unknown): number | null {
  const parsed = Number(id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Crea una notificación para un único usuario.
 * No bloquea el flujo principal si falla la inserción.
 */
export async function crearNotificacion({
  idUsuario,
  titulo,
  mensaje,
  tipo = 'sistema',
}: CrearNotificacionInput): Promise<void> {
  const usuarioValido = normalizarId(idUsuario);
  if (!usuarioValido) return;

  try {
    await prisma.notificacion.create({
      data: {
        idUsuario: usuarioValido,
        titulo,
        mensaje,
        tipo,
        leida: false,
      },
    });
  } catch (error) {
    console.error('[notificacion.helper] Error al crear notificación:', error);
  }
}

/**
 * Crea notificaciones para múltiples usuarios sin duplicados
 * y opcionalmente excluye al usuario que disparó la acción.
 */
export async function crearNotificacionesMasivas({
  idsUsuarios,
  titulo,
  mensaje,
  tipo = 'sistema',
  excluirIdUsuario,
}: CrearNotificacionesMasivasInput): Promise<void> {
  const excluido = normalizarId(excluirIdUsuario);

  const destinos = Array.from(
    new Set(
      idsUsuarios
        .map(normalizarId)
        .filter((id): id is number => id !== null && id !== excluido)
    )
  );

  if (destinos.length === 0) return;

  try {
    await prisma.notificacion.createMany({
      data: destinos.map((idUsuario) => ({
        idUsuario,
        titulo,
        mensaje,
        tipo,
        leida: false,
      })),
    });
  } catch (error) {
    console.error('[notificacion.helper] Error al crear notificaciones masivas:', error);
  }
}