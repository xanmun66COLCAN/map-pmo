import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { crearNotificacion } from '../helpers/notificacion.helper';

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
    const reqExt = req as RequestAutenticada;
    return reqExt.usuario ?? reqExt.user;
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

function validarPermisoEscrituraRecursos(req: Request): { permitido: boolean; motivo: string } {
    const rol = obtenerRolUsuario(req);

    if (rol === ROLES.MIEMBRO_APOYO) {
        return {
            permitido: false,
            motivo: 'Acceso prohibido: el rol Miembro / Apoyo es de solo lectura y no puede asignar ni remover recursos.'
        };
    }

    if (rol === ROLES.SPONSOR) {
        return {
            permitido: false,
            motivo: 'Acceso prohibido: el rol Sponsor es de solo lectura y no puede asignar ni remover recursos.'
        };
    }

    if (rol !== ROLES.ADMIN && rol !== ROLES.LIDER_PROYECTO) {
        return {
            permitido: false,
            motivo: 'Acceso prohibido: tu rol no tiene permisos para gestionar asignaciones de recursos.'
        };
    }

    return { permitido: true, motivo: '' };
}

function resolverUsuarioId(req: Request): number | null {
    const usuario = obtenerUsuarioAutenticado(req);
    const candidato =
        usuario?.id ??
        usuario?.userId ??
        usuario?.sub ??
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
        const rol = obtenerRolUsuario(req);
        const actorId = resolverUsuarioId(req);

        if (rol === ROLES.MIEMBRO_APOYO) {
            if (!actorId) {
                return res.status(403).json({
                    success: false,
                    error: 'Acceso prohibido: no se pudo validar tu identidad.'
                });
            }

            const asignacionPropia = await prisma.asignacionRecurso.findFirst({
                where: {
                    proyecto_id: idProyecto,
                    usuario_id: actorId
                }
            });

            if (!asignacionPropia) {
                return res.status(403).json({
                    success: false,
                    error: 'Acceso prohibido: este proyecto no está asignado a tu perfil.'
                });
            }
        }

        const asignaciones = await prisma.asignacionRecurso.findMany({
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
        });

        const puedeListarUsuariosDisponibles = rol === ROLES.ADMIN || rol === ROLES.LIDER_PROYECTO;
        const usuarios = puedeListarUsuariosDisponibles
            ? await prisma.usuario.findMany({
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
            : [];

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
    const validacion = validarPermisoEscrituraRecursos(req);
    if (!validacion.permitido) {
        return res.status(403).json({
            success: false,
            error: validacion.motivo,
            message: validacion.motivo
        });
    }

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
    const validacion = validarPermisoEscrituraRecursos(req);
    if (!validacion.permitido) {
        return res.status(403).json({
            success: false,
            error: validacion.motivo,
            message: validacion.motivo
        });
    }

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