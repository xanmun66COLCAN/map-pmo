import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { crearNotificacionesMasivas } from '../helpers/notificacion.helper';

interface AgendarComiteBody {
    titulo: string;
    tipo?: string;
    fechaHora: string;
    idProyecto?: string;
    descripcion?: string;
    idUsuario?: number;
}

interface ActualizarComiteBody {
    fechaHora: string;
    motivo?: string;
    idUsuario?: number;
}

interface UsuarioToken {
    id?: number | string;
    userId?: number | string;
    sub?: number | string;
    rol?: number | string;
    tipo_rol?: number | string;
    id_rol?: number | string;
    rol_id?: number | string;
    role?: number | string;
}

type RequestAutenticada = Request & {
    user?: UsuarioToken;
    usuario?: UsuarioToken;
};

const ROLES = {
    ADMIN: 1,
    LIDER_PROYECTO: 2,
    ANALISTA_PMO: 3,
    SPONSOR: 4,
    MIEMBRO_APOYO: 5,
} as const;

function obtenerUsuarioAutenticado(req: Request): UsuarioToken | undefined {
    const reqAuth = req as RequestAutenticada;
    return reqAuth.usuario ?? reqAuth.user;
}

function obtenerRolUsuario(req: Request): number {
    const usuario = obtenerUsuarioAutenticado(req);
    const raw =
        usuario?.rol ??
        usuario?.tipo_rol ??
        usuario?.id_rol ??
        usuario?.rol_id ??
        usuario?.role ??
        0;

    const num = Number(raw);
    if ([1, 2, 3, 4, 5].includes(num)) {
        return num;
    }

    const limpio = String(raw ?? '').trim().toUpperCase();
    if (limpio === 'ADMIN' || limpio === 'ADMINISTRADOR') return ROLES.ADMIN;
    if (limpio.includes('LIDER') || limpio.includes('LÍDER')) return ROLES.LIDER_PROYECTO;
    if (limpio.includes('ANALISTA')) return ROLES.ANALISTA_PMO;
    if (limpio === 'SPONSOR') return ROLES.SPONSOR;
    if (limpio.includes('MIEMBRO') || limpio.includes('APOYO')) return ROLES.MIEMBRO_APOYO;

    return 0;
}

function puedeGestionarComites(req: Request): { permitido: boolean; motivo: string } {
    const rol = obtenerRolUsuario(req);

    if (rol === ROLES.MIEMBRO_APOYO) {
        return {
            permitido: false,
            motivo: 'Acceso prohibido: el rol Miembro / Apoyo es de solo lectura y no puede gestionar comités.'
        };
    }

    if (rol === ROLES.SPONSOR) {
        return {
            permitido: false,
            motivo: 'Acceso prohibido: el rol Sponsor es de solo lectura y no puede gestionar comités.'
        };
    }

    if (rol !== ROLES.ADMIN && rol !== ROLES.LIDER_PROYECTO) {
        return {
            permitido: false,
            motivo: 'Acceso prohibido: tu rol no tiene permisos para crear o reprogramar comités.'
        };
    }

    return { permitido: true, motivo: '' };
}

function resolverUsuarioId(req: Request, bodyUsuarioId?: number): number | null {
    const usuario = obtenerUsuarioAutenticado(req);

    const candidato =
        usuario?.id ??
        usuario?.userId ??
        usuario?.sub ??
        bodyUsuarioId ??
        null;

    if (candidato === null || candidato === undefined || candidato === '') {
        return null;
    }

    const parsedId = Number(candidato);
    return Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
}

export const agendarComite = async (
    req: Request<{}, {}, AgendarComiteBody>,
    res: Response
): Promise<Response> => {
    const validacionRol = puedeGestionarComites(req);
    if (!validacionRol.permitido) {
        return res.status(403).json({
            success: false,
            error: validacionRol.motivo,
            message: validacionRol.motivo
        });
    }

    try {
        const { titulo, tipo, fechaHora, idProyecto, descripcion, idUsuario } = req.body;

        if (!titulo || !fechaHora || !idProyecto) {
            return res.status(400).json({
                success: false,
                error: 'Faltan campos obligatorios (titulo, fechaHora, idProyecto).'
            });
        }

        const fechaNueva = new Date(fechaHora);
        if (Number.isNaN(fechaNueva.getTime())) {
            return res.status(400).json({
                success: false,
                error: 'La fecha y hora del comité no son válidas.'
            });
        }

        const usuarioAccionId = resolverUsuarioId(req, idUsuario);
        const tipoComite = tipo || 'Seguimiento';

        const { nuevoComite, idsDestinatarios } = await prisma.$transaction(async (tx) => {
            const creada = await tx.comite.create({
                data: {
                    titulo,
                    tipo: tipoComite,
                    fechaHora: fechaNueva,
                    idProyecto,
                    descripcion
                }
            });

            const asignaciones = await tx.asignacionRecurso.findMany({
                where: { proyecto_id: idProyecto },
                select: { usuario_id: true }
            });

            const idsUsuarios: number[] = asignaciones.map((a) => a.usuario_id);
            if (usuarioAccionId) {
                idsUsuarios.push(usuarioAccionId);
            }

            await tx.logs_auditoria.create({
                data: {
                    id_proyecto: idProyecto,
                    id_usuario_accion: usuarioAccionId,
                    campo_modificado: 'comite_creado',
                    valor_anterior: null,
                    valor_nuevo: `Comité: ${titulo} (${tipoComite})`,
                    fecha_transaccion: new Date()
                }
            });

            return { nuevoComite: creada, idsDestinatarios: idsUsuarios };
        });

        await crearNotificacionesMasivas({
            idsUsuarios: idsDestinatarios,
            titulo: `📅 Nuevo Comité: ${titulo}`,
            mensaje: `Se ha agendado un comité de tipo "${tipoComite}" para la fecha ${fechaNueva.toLocaleString()}.`,
            tipo: 'comite'
        });

        return res.status(201).json({
            success: true,
            message: 'Comité agendado, notificado y auditado exitosamente.',
            data: nuevoComite
        });
    } catch (error) {
        console.error('Error al agendar comité:', error);
        return res.status(500).json({
            success: false,
            error: 'Ocurrió un error al procesar la solicitud.'
        });
    }
};

export const actualizarComite = async (
    req: Request<{ id: string }, {}, ActualizarComiteBody>,
    res: Response
): Promise<Response> => {
    const validacionRol = puedeGestionarComites(req);
    if (!validacionRol.permitido) {
        return res.status(403).json({
            success: false,
            error: validacionRol.motivo,
            message: validacionRol.motivo
        });
    }

    try {
        const comiteId = Number(req.params.id);
        const { fechaHora, motivo, idUsuario } = req.body;

        if (!Number.isInteger(comiteId) || comiteId <= 0) {
            return res.status(400).json({
                success: false,
                error: 'ID de comité inválido.'
            });
        }

        const fechaNueva = new Date(fechaHora);
        if (!fechaHora || Number.isNaN(fechaNueva.getTime())) {
            return res.status(400).json({
                success: false,
                error: 'Debes indicar una fechaHora válida.'
            });
        }

        const usuarioAccionId = resolverUsuarioId(req, idUsuario);

        const transaccion = await prisma.$transaction(async (tx) => {
            const comiteAnterior = await tx.comite.findUnique({
                where: { id: comiteId }
            });

            if (!comiteAnterior) {
                return null;
            }

            const comiteActualizado = await tx.comite.update({
                where: { id: comiteId },
                data: {
                    fechaHora: fechaNueva
                }
            });

            const proyectoId = comiteActualizado.idProyecto;

            const asignaciones = proyectoId
                ? await tx.asignacionRecurso.findMany({
                      where: { proyecto_id: proyectoId },
                      select: { usuario_id: true }
                  })
                : [];

            if (proyectoId) {
                await tx.logs_auditoria.create({
                    data: {
                        id_proyecto: proyectoId,
                        id_usuario_accion: usuarioAccionId,
                        campo_modificado: 'fecha_hora_comite',
                        valor_anterior: comiteAnterior.fechaHora
                            ? new Date(comiteAnterior.fechaHora).toISOString()
                            : null,
                        valor_nuevo: fechaNueva.toISOString(),
                        fecha_transaccion: new Date()
                    }
                });
            }

            return {
                comiteActualizado,
                idsDestinatarios: asignaciones.map((a) => a.usuario_id)
            };
        });

        if (!transaccion) {
            return res.status(404).json({
                success: false,
                error: 'Comité no encontrado.'
            });
        }

        const detalleMotivo = motivo?.trim() ? ` Motivo: ${motivo.trim()}.` : '';

        await crearNotificacionesMasivas({
            idsUsuarios: transaccion.idsDestinatarios,
            excluirIdUsuario: usuarioAccionId ?? undefined,
            titulo: `🔄 Comité reprogramado: ${transaccion.comiteActualizado.titulo}`,
            mensaje: `Nueva fecha: ${fechaNueva.toLocaleString()}.${detalleMotivo}`,
            tipo: 'comite'
        });

        return res.status(200).json({
            success: true,
            message: 'Comité reprogramado y auditado con éxito',
            data: transaccion.comiteActualizado
        });
    } catch (error) {
        console.error('Error al actualizar comité:', error);
        return res.status(500).json({
            success: false,
            error: 'Error al actualizar el comité'
        });
    }
};

export const obtenerComitesPorProyecto = async (
    req: Request<{ idProyecto: string }>,
    res: Response
): Promise<Response> => {
    try {
        const { idProyecto } = req.params;
        const comites = await prisma.comite.findMany({
            where: { idProyecto },
            orderBy: { fechaHora: 'desc' }
        });

        return res.status(200).json({
            success: true,
            data: comites
        });
    } catch (error) {
        console.error('Error al obtener comités:', error);
        return res.status(500).json({
            success: false,
            error: 'Error al listar los comités.'
        });
    }
};