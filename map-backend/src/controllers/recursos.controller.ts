import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { crearNotificacion } from '../helpers/notificacion.helper';

function resolverUsuarioId(req: Request): number | null {
    const reqExt = req as Request & {
        user?: { id?: number | string; userId?: number | string };
        usuario?: { id?: number | string; userId?: number | string };
    };
    const candidato =
        reqExt.user?.id ??
        reqExt.user?.userId ??
        reqExt.usuario?.id ??
        reqExt.usuario?.userId ??
        req.body?.idUsuario ??
        req.body?.id_usuario ??
        null;

    const parsed = Number(candidato);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export const obtenerRecursosProyecto = async (
    req: Request<{ idProyecto: string }>,
    res: Response
): Promise<Response> => {
    try {
        const { idProyecto } = req.params;

        const [asignaciones, usuarios] = await Promise.all([
            prisma.asignacionRecurso.findMany({
                where: { proyecto_id: idProyecto },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            nombre: true,
                            correo: true,
                            id_rol: true,
                            roles: {
                                select: { nombre_rol: true }
                            }
                        }
                    }
                },
                orderBy: { created_at: 'desc' }
            }),
            prisma.usuario.findMany({
                select: {
                    id: true,
                    nombre: true,
                    correo: true,
                    id_rol: true,
                    roles: {
                        select: { nombre_rol: true }
                    }
                },
                orderBy: { nombre: 'asc' }
            })
        ]);

        return res.status(200).json({
            success: true,
            asignaciones,
            usuarios
        });
    } catch (error) {
        console.error('Error al obtener recursos del proyecto:', error);
        return res.status(500).json({
            success: false,
            error: 'Error al cargar los recursos y miembros disponibles.'
        });
    }
};

export const asignarRecursoProyecto = async (
    req: Request<{ idProyecto: string }>,
    res: Response
): Promise<Response> => {
    try {
        const { idProyecto } = req.params;
        const usuarioIdRaw = req.body.usuario_id ?? req.body.idUsuario ?? req.body.usuarioId;
        const rol = (req.body.rol ?? req.body.rol_proyecto ?? '').toString().trim();
        const dedicacionRaw = req.body.porcentaje_asignacion ?? req.body.dedicacion ?? 100;

        const usuarioId = Number(usuarioIdRaw);
        const dedicacion = Number(dedicacionRaw);

        if (!usuarioId || Number.isNaN(usuarioId)) {
            return res.status(400).json({
                success: false,
                error: 'Debes seleccionar un miembro del equipo válido.'
            });
        }

        if (!rol) {
            return res.status(400).json({
                success: false,
                error: 'El rol en el proyecto es obligatorio.'
            });
        }

        const actorId = resolverUsuarioId(req);
        const porcentajeFinal = Number.isNaN(dedicacion) ? 100 : dedicacion;

        const nuevaAsignacion = await prisma.$transaction(async (tx) => {
            const creada = await tx.asignacionRecurso.create({
                data: {
                    proyecto_id: idProyecto,
                    usuario_id: usuarioId,
                    rol,
                    porcentaje_asignacion: porcentajeFinal,
                    fecha_desde: new Date()
                },
                include: {
                    usuario: {
                        select: {
                            id: true,
                            nombre: true,
                            correo: true,
                            id_rol: true,
                            roles: {
                                select: { nombre_rol: true }
                            }
                        }
                    }
                }
            });

            await tx.logs_auditoria.create({
                data: {
                    id_proyecto: idProyecto,
                    id_usuario_accion: actorId,
                    campo_modificado: 'recurso_asignado',
                    valor_anterior: null,
                    valor_nuevo: `${creada.usuario.nombre} (${rol} - ${creada.porcentaje_asignacion ?? 100}%)`,
                    fecha_transaccion: new Date()
                }
            });

            return creada;
        });

        // Notificar al integrante asignado (si quien asignó es distinto)
        if (actorId !== usuarioId) {
            await crearNotificacion({
                idUsuario: usuarioId,
                titulo: `👥 Asignado al proyecto ${idProyecto}`,
                mensaje: `Te asignaron el rol "${rol}" con ${porcentajeFinal}% de dedicación.`,
                tipo: 'recurso'
            });
        }

        return res.status(201).json({
            success: true,
            message: 'Recurso asignado exitosamente.',
            data: nuevaAsignacion
        });
    } catch (error) {
        console.error('Error al asignar recurso:', error);
        return res.status(500).json({
            success: false,
            error: 'Error al asignar el recurso al proyecto.'
        });
    }
};

export const eliminarAsignacionRecurso = async (
    req: Request<{ id: string }>,
    res: Response
): Promise<Response> => {
    try {
        const id = Number(req.params.id);
        const actorId = resolverUsuarioId(req);

        const eliminada = await prisma.$transaction(async (tx) => {
            const actual = await tx.asignacionRecurso.findUnique({
                where: { id },
                include: { usuario: { select: { nombre: true, correo: true } } }
            });

            if (!actual) return null;

            await tx.asignacionRecurso.delete({ where: { id } });

            await tx.logs_auditoria.create({
                data: {
                    id_proyecto: actual.proyecto_id,
                    id_usuario_accion: actorId,
                    campo_modificado: 'recurso_removido',
                    valor_anterior: `${actual.usuario.nombre} (${actual.rol || 'Sin rol'})`,
                    valor_nuevo: 'Removido del proyecto',
                    fecha_transaccion: new Date()
                }
            });

            return actual;
        });

        if (!eliminada) {
            return res.status(404).json({ success: false, error: 'Asignación no encontrada.' });
        }

        // Notificar al integrante removido (si quien removió es distinto)
        if (actorId !== eliminada.usuario_id) {
            await crearNotificacion({
                idUsuario: eliminada.usuario_id,
                titulo: `👥 Removido del proyecto ${eliminada.proyecto_id}`,
                mensaje: `Se retiró tu asignación (${eliminada.rol || 'Sin rol'}) en el proyecto.`,
                tipo: 'recurso'
            });
        }

        return res.status(200).json({ success: true, message: 'Integrante removido del proyecto.' });
    } catch (error) {
        console.error('Error al eliminar asignación:', error);
        return res.status(500).json({ success: false, error: 'Error al remover el integrante.' });
    }
};