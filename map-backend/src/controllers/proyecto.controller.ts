import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

export interface AuthRequest extends Request {
  usuario?: any;
}

const prisma = new PrismaClient();

const ROLES = {
  ADMIN: 1,
  LIDER_PROYECTO: 2,
  ANALISTA_PMO: 3,
  SPONSOR: 4,
  MIEMBRO_APOYO: 5,
} as const;

const MAPA_ROLES: Record<string, number> = {
  '1': ROLES.ADMIN,
  'ADMINISTRADOR': ROLES.ADMIN,
  'ADMIN': ROLES.ADMIN,
  '2': ROLES.LIDER_PROYECTO,
  'LIDER_PROYECTO': ROLES.LIDER_PROYECTO,
  'LÍDER DE PROYECTO': ROLES.LIDER_PROYECTO,
  'LIDER': ROLES.LIDER_PROYECTO,
  'LÍDER PMO': ROLES.LIDER_PROYECTO,
  'LIDER PMO': ROLES.LIDER_PROYECTO,
  '3': ROLES.ANALISTA_PMO,
  'ANALISTA_PMO': ROLES.ANALISTA_PMO,
  'ANALISTA PMO': ROLES.ANALISTA_PMO,
  'ANALISTA': ROLES.ANALISTA_PMO,
  '4': ROLES.SPONSOR,
  'SPONSOR': ROLES.SPONSOR,
  '5': ROLES.MIEMBRO_APOYO,
  'MIEMBRO_APOYO': ROLES.MIEMBRO_APOYO,
  'MIEMBRO': ROLES.MIEMBRO_APOYO,
};

function obtenerRolUsuario(usuario: any): number {
  const raw =
    usuario?.rol ??
    usuario?.tipo_rol ??
    usuario?.id_rol ??
    usuario?.rol_id ??
    usuario?.role ??
    0;

  if (typeof raw === 'number' && [1, 2, 3, 4, 5].includes(raw)) {
    return raw;
  }

  const limpio = String(raw ?? '').trim().toUpperCase();
  return MAPA_ROLES[limpio] ?? 0;
}

function obtenerIdUsuario(usuario: any): number | null {
  const raw = usuario?.id ?? usuario?.userId ?? usuario?.sub;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function esRolSoloLectura(usuario: any): boolean {
  const rol = obtenerRolUsuario(usuario);
  return rol === ROLES.SPONSOR || rol === ROLES.MIEMBRO_APOYO;
}

function puedeEditarProyectoOcrearKpi(usuario: any): boolean {
  const rol = obtenerRolUsuario(usuario);
  return rol === ROLES.ADMIN || rol === ROLES.LIDER_PROYECTO;
}

const calcularAvanceAutomatico = (
  fechaInicio: Date | null,
  fechaFin: Date | null,
  estadoActual: string
): number => {
  if (estadoActual === 'Completado') return 100;
  if (estadoActual === 'Cancelado') return 0;

  if (!fechaInicio || !fechaFin) return 0;

  const hoy = new Date().getTime();
  const inicio = new Date(fechaInicio).getTime();
  const fin = new Date(fechaFin).getTime();

  if (fin <= inicio) return hoy >= fin ? 100 : 0;
  if (hoy < inicio) return 0;
  if (hoy >= fin) return 100;

  const totalDias = fin - inicio;
  const diasTranscurridos = hoy - inicio;

  const porcentaje = (diasTranscurridos / totalDias) * 100;
  return Math.min(Math.max(Math.round(porcentaje), 0), 100);
};

async function obtenerDestinatariosProyecto(
  proyectoId: string,
  propietarioId?: number | null
): Promise<number[]> {
  const asignaciones = await prisma.asignacionRecurso.findMany({
    where: { proyecto_id: proyectoId },
    select: { usuario_id: true },
  });

  const ids = asignaciones.map((a) => a.usuario_id);
  if (propietarioId && Number(propietarioId) > 0) {
    ids.push(Number(propietarioId));
  }
  return ids;
}

async function obtenerIdsProyectosAsignados(usuario: any): Promise<string[]> {
  const userId = obtenerIdUsuario(usuario);
  if (!userId) return [];

  try {
    const asignaciones = await prisma.asignacionRecurso.findMany({
      where: { usuario_id: userId },
      select: { proyecto_id: true },
    });
    return Array.from(new Set(asignaciones.map((a) => a.proyecto_id).filter(Boolean)));
  } catch (errAsignacion) {
    console.warn('⚠️ Aviso al consultar asignacionRecurso:', errAsignacion);
    return [];
  }
}

// 🔐 Helper 1: Obtener IDs permitidos para listados según rol (null = todos)
async function obtenerIdsProyectosPermitidos(usuario: any): Promise<string[] | null> {
  const rol = obtenerRolUsuario(usuario);

  // Admin (1), Analista PMO (3) y Sponsor (4) tienen visibilidad global del portafolio
  if (rol === ROLES.ADMIN || rol === ROLES.ANALISTA_PMO || rol === ROLES.SPONSOR) {
    return null;
  }

  // Miembro / Apoyo (5): solo proyectos donde está asignado como recurso
  if (rol === ROLES.MIEMBRO_APOYO) {
    return obtenerIdsProyectosAsignados(usuario);
  }

  // Líder de Proyecto (2): proyectos asignados o donde figura como líder
  if (rol === ROLES.LIDER_PROYECTO) {
    const idsAsignados = await obtenerIdsProyectosAsignados(usuario);
    const condiciones: any[] = [];

    if (idsAsignados.length > 0) {
      condiciones.push({ id: { in: idsAsignados } });
    }
    if (usuario?.nombre) {
      condiciones.push({
        lider_proyecto: { contains: String(usuario.nombre), mode: 'insensitive' },
      });
    }
    if (usuario?.correo) {
      condiciones.push({
        lider_proyecto: { contains: String(usuario.correo), mode: 'insensitive' },
      });
    }

    if (condiciones.length === 0) return [];

    const proyectos = await prisma.proyecto.findMany({
      where: { OR: condiciones },
      select: { id: true },
    });

    return proyectos.map((p) => p.id);
  }

  return [];
}

// 🔐 Helper 2: Validar acceso puntual a un proyecto (soloLectura = true permite Sponsor y Miembro asignado)
async function puedeAccederProyecto(
  proyecto: any,
  usuario: any,
  soloLectura = false
): Promise<boolean> {
  const rol = obtenerRolUsuario(usuario);

  if (rol === ROLES.ADMIN || rol === ROLES.ANALISTA_PMO) {
    return true;
  }

  if (rol === ROLES.SPONSOR) {
    return soloLectura;
  }

  if (rol === ROLES.MIEMBRO_APOYO) {
    if (!soloLectura) return false;
    const userId = obtenerIdUsuario(usuario);
    if (!userId) return false;
    const vinculados = await obtenerDestinatariosProyecto(proyecto.id, null);
    return vinculados.includes(userId);
  }

  if (rol === ROLES.LIDER_PROYECTO) {
    const userId = obtenerIdUsuario(usuario);
    if (userId) {
      const vinculados = await obtenerDestinatariosProyecto(proyecto.id, null);
      if (vinculados.includes(userId)) return true;
    }

    const liderTexto = String(proyecto.lider_proyecto || '').trim().toLowerCase();
    const nombreUsuario = String(usuario?.nombre || '').trim().toLowerCase();
    const correoUsuario = String(usuario?.correo || '').trim().toLowerCase();

    if (
      liderTexto &&
      ((nombreUsuario && liderTexto.includes(nombreUsuario)) ||
        (correoUsuario && liderTexto.includes(correoUsuario)))
    ) {
      return true;
    }
  }

  return false;
}

// GET: Dashboard
export const getProyectosDashboard = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const idsPermitidos = await obtenerIdsProyectosPermitidos(req.usuario);
    const whereFiltro = idsPermitidos === null ? {} : { id: { in: idsPermitidos } };

    const [
      totalProyectos,
      proyectosPorEstado,
      agregadoPresupuesto,
      todosLosProyectos,
      ultimosProyectos,
    ] = await Promise.all([
      prisma.proyecto.count({ where: whereFiltro }),
      prisma.proyecto.groupBy({
        by: ['estado'],
        where: whereFiltro,
        _count: { estado: true },
      }),
      prisma.proyecto.aggregate({
        where: whereFiltro,
        _sum: { presupuesto: true, costo_real: true },
      }),
      prisma.proyecto.findMany({
        where: whereFiltro,
        select: {
          fecha_inicio: true,
          fecha_fin: true,
          estado: true,
          presupuesto: true,
          costo_real: true,
        },
      }),
      prisma.proyecto.findMany({
        where: whereFiltro,
        take: 5,
        orderBy: { fecha_inicio: 'desc' },
      }),
    ]);

    const estadoConteo: { [key: string]: number } = {};
    proyectosPorEstado.forEach((curr) => {
      if (curr.estado) {
        estadoConteo[curr.estado] = curr._count.estado;
      }
    });

    const totalPresupuesto = Number(agregadoPresupuesto._sum?.presupuesto || 0);
    const totalCostoReal = Number(agregadoPresupuesto._sum?.costo_real || 0);
    const variacionPresupuestaria = totalPresupuesto - totalCostoReal;
    const tieneDesviacionNegativaGlobal = totalCostoReal > totalPresupuesto;

    let sumaAvances = 0;
    if (todosLosProyectos.length > 0) {
      todosLosProyectos.forEach((p) => {
        sumaAvances += calcularAvanceAutomatico(p.fecha_inicio, p.fecha_fin, p.estado);
      });
    }
    const promedioAvanceGeneral =
      todosLosProyectos.length > 0
        ? Number((sumaAvances / todosLosProyectos.length).toFixed(2))
        : 0;

    res.json({
      success: true,
      data: {
        resumen: {
          totalProyectos,
          promedioAvanceGeneral,
        },
        finanzas: {
          totalPresupuesto,
          totalCostoReal,
          variacionPresupuestaria,
          alertaDesviacionNegativa: tieneDesviacionNegativaGlobal,
          mensajeDesviacion: tieneDesviacionNegativaGlobal
            ? `⚠️ Alerta: Sobrecosto detectado por valor de $${Math.abs(variacionPresupuestaria).toLocaleString()}`
            : 'Presupuesto dentro de los límites esperados',
        },
        distribucionPorEstado: estadoConteo,
        proyectosRecientes: ultimosProyectos.map((p: any) => {
          const pres = Number(p.presupuesto || 0);
          const real = Number(p.costo_real || 0);
          const desviacionProyecto = pres - real;
          return {
            ...p,
            porcentaje_avance: calcularAvanceAutomatico(p.fecha_inicio, p.fecha_fin, p.estado),
            alerta_desviacion: real > pres,
            variacion_presupuesto: desviacionProyecto,
            solicitante: {
              id: p.id_usuario || null,
              nombre: p.lider_proyecto || 'Sin Asignar',
              correo: '',
              departamento: p.departamento || 'General',
            },
          };
        }),
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: 'Error al calcular el dashboard.',
      error: error.message,
    });
  }
};

// GET ALL: Obtener lista completa de proyectos
export const getProyectos = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const idsPermitidos = await obtenerIdsProyectosPermitidos(req.usuario);
    const whereFiltro = idsPermitidos === null ? {} : { id: { in: idsPermitidos } };

    const proyectos = await prisma.proyecto.findMany({
      where: whereFiltro,
      include: {
        comites: {
          orderBy: {
            fechaHora: 'asc',
          },
        },
        bitacoras: true,
      },
      orderBy: {
        creado_en: 'desc',
      },
    });

    const proyectosFormateados = proyectos.map((proyecto: any) => {
      const presupuestoNum = Number(proyecto.presupuesto || 0);
      const costoRealNum = Number(proyecto.costo_real || 0);
      const tieneDesviacion = costoRealNum > presupuestoNum;

      return {
        ...proyecto,
        comites: proyecto.Comite || proyecto.comites || [],
        porcentaje_avance: calcularAvanceAutomatico(
          proyecto.fecha_inicio,
          proyecto.fecha_fin,
          proyecto.estado
        ),
        alerta_desviacion_negativa: tieneDesviacion,
        diferencia_presupuesto: presupuestoNum - costoRealNum,
      };
    });

    res.status(200).json({ success: true, data: proyectosFormateados });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener proyectos.',
      error: error.message,
    });
  }
};

// GET BY ID (lectura permitida para Sponsor = 4 y Miembro asignado = 5)
export const getProyectoById = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  try {
    const proyecto: any = await prisma.proyecto.findUnique({
      where: { id },
      include: {
        comites: {
          orderBy: {
            fechaHora: 'asc',
          },
        },
        bitacoras: true,
      },
    });

    if (!proyecto) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
      return;
    }

    if (!(await puedeAccederProyecto(proyecto, req.usuario, true))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido: este proyecto no está asignado a tu perfil.',
      });
      return;
    }

    const presupuestoNum = Number(proyecto.presupuesto || 0);
    const costoRealNum = Number(proyecto.costo_real || 0);
    const tieneDesviacion = costoRealNum > presupuestoNum;

    const proyectoFormateado = {
      ...proyecto,
      comites: proyecto.Comite || proyecto.comites || [],
      porcentaje_avance: calcularAvanceAutomatico(
        proyecto.fecha_inicio,
        proyecto.fecha_fin,
        proyecto.estado
      ),
      alerta_desviacion_negativa: tieneDesviacion,
      diferencia_presupuesto: presupuestoNum - costoRealNum,
      mensaje_desviacion: tieneDesviacion
        ? `⚠️ Alerta: El costo real ($${costoRealNum.toLocaleString()}) supera el presupuesto planeado ($${presupuestoNum.toLocaleString()}).`
        : 'Presupuesto saludable',
      solicitante: {
        id: proyecto.id_usuario || null,
        nombre: proyecto.lider_proyecto || 'Sin Asignar',
        correo: '',
        departamento: proyecto.departamento || 'General',
      },
    };

    res.status(200).json({ success: true, data: proyectoFormateado });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// CREATE (bloqueado para roles de solo lectura: Sponsor = 4 y Miembro / Apoyo = 5)
export const crearProyecto = async (req: AuthRequest, res: Response): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  const idUsuarioAccion = obtenerIdUsuario(req.usuario);

  try {
    const {
      codigo,
      nombre,
      descripcion,
      fecha_inicio,
      fecha_fin,
      presupuesto,
      departamento,
      lider_proyecto,
      estado,
    } = req.body;

    if (!nombre || !codigo) {
      res.status(400).json({ success: false, message: 'Código y nombre son obligatorios.' });
      return;
    }

    const estadoInicial = estado || 'Caso_de_Negocio';
    const fechaInicioParsed = fecha_inicio ? new Date(fecha_inicio) : new Date();
    const fechaFinParsed = fecha_fin ? new Date(fecha_fin) : null;

    const avanceInicial = calcularAvanceAutomatico(
      fechaInicioParsed,
      fechaFinParsed,
      estadoInicial
    );

    const dataProyecto: any = {
      codigo,
      nombre,
      descripcion: descripcion || '',
      fecha_inicio: fechaInicioParsed,
      presupuesto: presupuesto !== undefined ? Number(presupuesto) : 0,
      departamento: departamento || '',
      lider_proyecto:
        lider_proyecto ||
        (obtenerRolUsuario(req.usuario) === ROLES.LIDER_PROYECTO
          ? req.usuario?.nombre || ''
          : ''),
      estado: estadoInicial,
      porcentaje_avance: avanceInicial,
      ...(idUsuarioAccion ? { id_usuario: idUsuarioAccion } : {}),
    };

    if (fechaFinParsed) {
      dataProyecto.fecha_fin = fechaFinParsed;
    }

    const nuevoProyecto = await prisma.$transaction(async (tx) => {
      const proyecto = await tx.proyecto.create({
        data: dataProyecto,
      });

      await tx.kpi.createMany({
        data: [
          {
            proyecto_id: proyecto.id,
            nombre_kpi: 'Ejecución de Presupuesto',
            frecuencia: 'Mensual',
            descripcion: 'Control del presupuesto asignado frente al ejecutado en la iniciativa.',
            meta_valor: 100,
            valor_actual: 0,
          },
          {
            proyecto_id: proyecto.id,
            nombre_kpi: 'Cumplimiento de Entregables',
            frecuencia: 'Mensual',
            descripcion: 'Porcentaje de productos o fases completadas según el cronograma.',
            meta_valor: 100,
            valor_actual: 0,
          },
        ],
      });

      await tx.logs_auditoria.create({
        data: {
          id_usuario_accion: idUsuarioAccion,
          id_proyecto: proyecto.id,
          campo_modificado: 'creacion_proyecto',
          valor_anterior: 'Nueva iniciativa',
          valor_nuevo: `Creación de iniciativa: ${nombre} (${codigo})`,
          fecha_transaccion: new Date(),
        },
      });

      return proyecto;
    });

    res.status(201).json({
      success: true,
      message: '¡Iniciativa creada exitosamente!',
      data: {
        ...nuevoProyecto,
        porcentaje_avance: avanceInicial,
      },
      usuarioRegistrador: req.usuario?.correo || 'Usuario del Sistema',
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// UPDATE (bloqueado para solo lectura y para Analista PMO = 3 en información general)
export const updateProyecto = async (req: AuthRequest, res: Response): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  if (!puedeEditarProyectoOcrearKpi(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: el perfil Analista PMO no puede actualizar información general del proyecto.',
    });
    return;
  }

  const id = String(req.params.id);
  const idUsuarioAccion = obtenerIdUsuario(req.usuario);

  try {
    const proyectoExistente = await prisma.proyecto.findUnique({ where: { id } });
    if (!proyectoExistente) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado.' });
      return;
    }

    if (!(await puedeAccederProyecto(proyectoExistente, req.usuario, false))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido: solo puedes editar proyectos asignados a tu perfil.',
      });
      return;
    }

    const {
      id: _id,
      codigo: _codigo,
      creado_en: _creado_en,
      actualizado_en: _actualizado_en,
      porcentaje_avance: _porcentaje_avance,
      solicitante,
      fecha_inicio,
      fecha_fin,
      presupuesto,
      costo_real,
      puntaje_global,
      alerta_desviacion_negativa,
      diferencia_presupuesto,
      mensaje_desviacion,
      id_usuario,
      usuario,
      Comite,
      comites,
      bitacoras,
      solicitudes_cambio,
      metricas,
      puntos_salud,
      kpis,
      entregables,
      logs_auditoria,
      ...rest
    } = req.body;

    const dataToUpdate: any = { ...rest };

    delete dataToUpdate.id_usuario;
    delete dataToUpdate.usuario;
    delete dataToUpdate.Comite;
    delete dataToUpdate.comites;
    delete dataToUpdate.bitacoras;
    delete dataToUpdate.solicitudes_cambio;
    delete dataToUpdate.metricas;
    delete dataToUpdate.puntos_salud;
    delete dataToUpdate.kpis;
    delete dataToUpdate.entregables;
    delete dataToUpdate.logs_auditoria;

    if (puntaje_global !== undefined && puntaje_global !== null && puntaje_global !== '') {
      dataToUpdate.puntaje_global = Number(puntaje_global);
    }

    if (fecha_inicio && String(fecha_inicio).trim() !== '') {
      dataToUpdate.fecha_inicio = new Date(fecha_inicio);
    }
    if (fecha_fin && String(fecha_fin).trim() !== '') {
      dataToUpdate.fecha_fin = new Date(fecha_fin);
    }

    if (presupuesto !== undefined && presupuesto !== null && presupuesto !== '') {
      dataToUpdate.presupuesto = Number(presupuesto);
    }
    if (costo_real !== undefined && costo_real !== null && costo_real !== '') {
      dataToUpdate.costo_real = Number(costo_real);
    }

    const proyectoActualizado = await prisma.$transaction(async (tx) => {
      const proyectoAnterior = proyectoExistente;

      const estadoActualProyecto =
        dataToUpdate.estado || proyectoAnterior?.estado || 'En_Proceso';
      const fInicio = dataToUpdate.fecha_inicio || proyectoAnterior?.fecha_inicio;
      const fFin = dataToUpdate.fecha_fin || proyectoAnterior?.fecha_fin;

      const nuevoPorcentajeCalculado = calcularAvanceAutomatico(
        fInicio,
        fFin,
        estadoActualProyecto
      );

      dataToUpdate.estado = estadoActualProyecto;
      dataToUpdate.porcentaje_avance = nuevoPorcentajeCalculado;

      const proyecto = await tx.proyecto.update({
        where: { id },
        data: dataToUpdate,
      });

      const camposAulitar = [
        { key: 'project_manager', label: 'Project Manager' },
        { key: 'lider_proyecto', label: 'Líder del Proyecto' },
        { key: 'departamento', label: 'Departamento' },
        { key: 'presupuesto', label: 'Presupuesto' },
        { key: 'costo_real', label: 'Costo Real' },
        { key: 'estado', label: 'Estado' },
        { key: 'porcentaje_avance', label: 'Porcentaje de Avance' },
        { key: 'fecha_inicio', label: 'Fecha de Inicio' },
        { key: 'fecha_fin', label: 'Fecha de Fin' },
      ];

      for (const campo of camposAulitar) {
        let valorAnterior = (proyectoAnterior as any)?.[campo.key];
        let valorNuevo = dataToUpdate[campo.key];

        if (campo.key === 'fecha_inicio' || campo.key === 'fecha_fin') {
          valorAnterior = valorAnterior ? new Date(valorAnterior).toISOString().split('T')[0] : null;
          valorNuevo = valorNuevo ? new Date(valorNuevo).toISOString().split('T')[0] : null;
        }

        if (valorNuevo !== undefined && String(valorNuevo) !== String(valorAnterior)) {
          await tx.logs_auditoria.create({
            data: {
              id_usuario_accion: idUsuarioAccion,
              id_proyecto: id,
              campo_modificado: campo.key,
              valor_anterior:
                valorAnterior !== null && valorAnterior !== undefined
                  ? String(valorAnterior)
                  : 'Sin Asignar',
              valor_nuevo:
                valorNuevo !== null && valorNuevo !== undefined
                  ? String(valorNuevo)
                  : 'Sin Asignar',
              fecha_transaccion: new Date(),
            },
          });
        }
      }

      return proyecto;
    });

    const presActual = Number(proyectoActualizado.presupuesto || 0);
    const costoActual = Number(proyectoActualizado.costo_real || 0);

    res.status(200).json({
      success: true,
      data: {
        ...proyectoActualizado,
        porcentaje_avance: calcularAvanceAutomatico(
          proyectoActualizado.fecha_inicio,
          proyectoActualizado.fecha_fin,
          proyectoActualizado.estado
        ),
        alerta_desviacion_negativa: costoActual > presActual,
        diferencia_presupuesto: presActual - costoActual,
      },
    });
  } catch (error: any) {
    console.error('❌ Error detallado al actualizar proyecto en Prisma:', error);
    res.status(500).json({
      success: false,
      message: 'Error al actualizar el proyecto.',
      error: error.message,
    });
  }
};

// DELETE (solo Administrador = 1)
export const deleteProyecto = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  if (obtenerRolUsuario(req.usuario) !== ROLES.ADMIN) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: solo el Administrador puede eliminar proyectos.',
    });
    return;
  }

  try {
    await prisma.proyecto.delete({ where: { id } });
    res.status(200).json({ success: true, message: 'Proyecto eliminado.' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ACTUALIZAR ESTADO DE INICIATIVA / PROYECTO
export const actualizarEstadoIniciativa = async (req: AuthRequest, res: Response): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  if (!puedeEditarProyectoOcrearKpi(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: el perfil Analista PMO no puede modificar el estado de la iniciativa.',
    });
    return;
  }

  const id = String(req.params.id);
  const nuevoEstado = req.body.nuevoEstado || req.body.estado;
  const idUsuarioAccion = obtenerIdUsuario(req.usuario);

  try {
    if (!nuevoEstado) {
      res.status(400).json({ success: false, message: 'El nuevo estado es obligatorio.' });
      return;
    }

    const proyectoExistente = await prisma.proyecto.findUnique({ where: { id } });
    if (!proyectoExistente) {
      res.status(404).json({
        success: false,
        message: 'El proyecto no existe en la base de datos.',
      });
      return;
    }

    if (!(await puedeAccederProyecto(proyectoExistente, req.usuario, false))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido: este proyecto no está asignado a tu perfil.',
      });
      return;
    }

    const estadoAnterior = proyectoExistente.estado;
    const nuevoAvance = calcularAvanceAutomatico(
      proyectoExistente.fecha_inicio,
      proyectoExistente.fecha_fin,
      nuevoEstado
    );

    const proyectoActualizado = await prisma.proyecto.update({
      where: { id },
      data: {
        estado: nuevoEstado,
        porcentaje_avance: nuevoAvance,
      },
    });

    try {
      await prisma.logs_auditoria.create({
        data: {
          id_usuario_accion: idUsuarioAccion,
          id_proyecto: id,
          campo_modificado: 'estado',
          valor_anterior: estadoAnterior,
          valor_nuevo: nuevoEstado,
          fecha_transaccion: new Date(),
        },
      });
    } catch (auditError) {
      console.error('❌ ERROR AL GUARDAR AUDITORÍA:', auditError);
    }

    const presActual = Number(proyectoActualizado.presupuesto || 0);
    const costoActual = Number(proyectoActualizado.costo_real || 0);

    res.status(200).json({
      success: true,
      message: 'Estado actualizado exitosamente',
      data: {
        ...proyectoActualizado,
        porcentaje_avance: nuevoAvance,
        alerta_desviacion_negativa: costoActual > presActual,
      },
    });
  } catch (error: any) {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: 'Error interno al actualizar estado',
        error: error.message || error,
      });
    }
  }
};

// OBTENER LOGS DE AUDITORÍA UNIFICADOS CON DATOS DEL PROYECTO (solo Administrador = 1)
export const getLogsAuditoria = async (req: AuthRequest, res: Response): Promise<void> => {
  if (obtenerRolUsuario(req.usuario) !== ROLES.ADMIN) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido a los registros de auditoría.',
    });
    return;
  }

  try {
    const logs = await prisma.logs_auditoria.findMany({
      include: {
        usuarios: { select: { correo: true } },
      },
      orderBy: { fecha_transaccion: 'desc' },
    });

    const proyectos = await prisma.proyecto.findMany({
      select: { id: true, codigo: true, nombre: true },
    });

    const logsConProyecto = logs.map((log) => {
      const proyectoEncontrado = proyectos.find((p) => p.id === log.id_proyecto);
      return {
        ...log,
        proyecto: proyectoEncontrado
          ? { codigo: proyectoEncontrado.codigo, nombre: proyectoEncontrado.nombre }
          : null,
        proyecto_info: proyectoEncontrado
          ? `${proyectoEncontrado.codigo} - ${proyectoEncontrado.nombre}`
          : 'GLOBAL',
      };
    });

    res.json({
      success: true,
      data: logsConProyecto,
    });
  } catch (error) {
    console.error('Error al obtener auditoría:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener los registros de auditoría.',
    });
  }
};

// AGREGAR REGISTRO DE BITÁCORA Y AUDITORÍA
export const agregarSeguimiento = async (req: AuthRequest, res: Response): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  const idProyecto = String(req.params.id);
  const idUsuarioAccion = obtenerIdUsuario(req.usuario);

  try {
    const proyecto = await prisma.proyecto.findUnique({ where: { id: idProyecto } });
    if (!proyecto) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado.' });
      return;
    }

    if (!(await puedeAccederProyecto(proyecto, req.usuario, false))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido: no puedes registrar bitácora en este proyecto.',
      });
      return;
    }

    const {
      fecha_seguimiento,
      detalle_seguimiento,
      proximo_seguimiento,
      temas_pendientes,
      responsable_pendientes,
    } = req.body;

    const resultado = await prisma.$transaction(async (tx) => {
      const nuevoSeguimiento = await (tx as any).bitacora_seguimiento.create({
        data: {
          proyecto_id: idProyecto,
          fecha_seguimiento: fecha_seguimiento ? new Date(fecha_seguimiento) : new Date(),
          detalle_seguimiento,
          proximo_seguimiento,
          temas_pendientes,
          responsable_pendientes,
          creado_por: idUsuarioAccion,
        },
      });

      await tx.logs_auditoria.create({
        data: {
          id_usuario_accion: idUsuarioAccion,
          id_proyecto: idProyecto,
          campo_modificado: 'nuevo_seguimiento_bitacora',
          valor_anterior: 'Sin registro previo',
          valor_nuevo: `Seguimiento añadido: ${(detalle_seguimiento || '').substring(0, 100)}`,
          fecha_transaccion: new Date(),
        },
      });

      return nuevoSeguimiento;
    });

    res.status(201).json({ success: true, data: resultado });
  } catch (error: any) {
    console.error('❌ Error al agregar seguimiento:', error);
    res.status(500).json({
      success: false,
      message: 'Error al agregar seguimiento',
      error: error.message,
    });
  }
};

// OBTENER LA BITÁCORA DE UN PROYECTO
export const getBitacoraProyecto = async (req: AuthRequest, res: Response): Promise<void> => {
  const idProyecto = String(req.params.id);
  try {
    const proyecto = await prisma.proyecto.findUnique({ where: { id: idProyecto } });
    if (!proyecto) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado.' });
      return;
    }

    if (!(await puedeAccederProyecto(proyecto, req.usuario, true))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido a la bitácora de este proyecto.',
      });
      return;
    }

    const bitacora = await (prisma as any).bitacora_seguimiento.findMany({
      where: { proyecto_id: idProyecto },
      orderBy: { fecha_seguimiento: 'desc' },
    });
    res.status(200).json({ success: true, data: bitacora });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener bitácora',
      error: error.message,
    });
  }
};

// ACTUALIZAR CALIFICACIÓN MULTICRITERIO
export const actualizarEvaluacionMulticriterio = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  const id = String(req.params.id);
  const idUsuarioAccion = obtenerIdUsuario(req.usuario);

  try {
    const proyectoExistente = await prisma.proyecto.findUnique({ where: { id } });
    if (!proyectoExistente) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado.' });
      return;
    }

    if (!(await puedeAccederProyecto(proyectoExistente, req.usuario, false))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido: no puedes evaluar este proyecto.',
      });
      return;
    }

    const { beneficio, costo, riesgo, alineacion } = req.body;

    if (
      beneficio === undefined ||
      costo === undefined ||
      riesgo === undefined ||
      alineacion === undefined
    ) {
      res.status(400).json({
        success: false,
        message: 'Todos los criterios son obligatorios.',
      });
      return;
    }

    const scoreCalculado =
      Number(beneficio) * 0.3 +
      Number(costo) * 0.25 +
      Number(riesgo) * 0.2 +
      Number(alineacion) * 0.25;

    const puntaje_global = Number(scoreCalculado.toFixed(2));

    const proyectoActualizado = await prisma.$transaction(async (tx) => {
      const proyecto = await tx.proyecto.update({
        where: { id },
        data: {
          beneficio: Number(beneficio),
          costo: Number(costo),
          riesgo: Number(riesgo),
          alineacion: Number(alineacion),
          puntaje_global,
        },
      });

      await tx.logs_auditoria.create({
        data: {
          id_usuario_accion: idUsuarioAccion,
          id_proyecto: id,
          campo_modificado: 'calificacion_multicriterio',
          valor_anterior: `Evaluación previa: ${proyectoExistente?.puntaje_global ?? 'Ninguna'}`,
          valor_nuevo: `Puntaje: ${puntaje_global}/10 (B:${beneficio}, C:${costo}, R:${riesgo}, A:${alineacion})`,
          fecha_transaccion: new Date(),
        },
      });

      return proyecto;
    });

    res.status(200).json({
      success: true,
      message: 'Calificación multicriterio actualizada exitosamente',
      data: {
        ...proyectoActualizado,
        porcentaje_avance: calcularAvanceAutomatico(
          proyectoActualizado.fecha_inicio,
          proyectoActualizado.fecha_fin,
          proyectoActualizado.estado
        ),
      },
    });
  } catch (error: any) {
    console.error('❌ Error al actualizar calificación multicriterio:', error);
    res.status(500).json({
      success: false,
      message: 'Error al actualizar la evaluación.',
      error: error.message,
    });
  }
};

// ==========================================
// 📊 GESTIÓN DE KPIS Y AUDITORÍA INTEGRADA
// ==========================================

// 🟢 GET: Obtener todos los KPIs de un proyecto específico
export const getKpisByProyecto = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const proyectoId = String(req.params.id);
    const proyecto = await prisma.proyecto.findUnique({ where: { id: proyectoId } });

    if (!proyecto) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado.' });
      return;
    }

    if (!(await puedeAccederProyecto(proyecto, req.usuario, true))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido a los KPIs de este proyecto.',
      });
      return;
    }

    const kpis = await prisma.kpi.findMany({
      where: { proyecto_id: proyectoId },
      include: { historial: true },
      orderBy: { created_at: 'desc' },
    });

    res.json({ success: true, data: kpis });
  } catch (error: any) {
    console.error('❌ Error al obtener KPIs:', error);
    res.status(500).json({
      success: false,
      message: 'Error interno al obtener los KPIs.',
      error: error.message,
    });
  }
};

// 🟢 POST: Crear un nuevo KPI para una iniciativa con auditoría
export const crearKpi = async (req: AuthRequest, res: Response): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  if (!puedeEditarProyectoOcrearKpi(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: el perfil Analista PMO no puede crear KPIs.',
    });
    return;
  }

  try {
    const proyectoId = String(req.params.id);
    const proyecto = await prisma.proyecto.findUnique({ where: { id: proyectoId } });

    if (!proyecto) {
      res.status(404).json({ success: false, message: 'Proyecto no encontrado.' });
      return;
    }

    if (!(await puedeAccederProyecto(proyecto, req.usuario, false))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido para crear KPIs en este proyecto.',
      });
      return;
    }

    const { nombre_kpi, descripcion, meta_valor, valor_actual, unidad_medida, frecuencia } =
      req.body;

    const idUsuarioAccion = obtenerIdUsuario(req.usuario);

    if (!proyectoId || !nombre_kpi || meta_valor === undefined) {
      res.status(400).json({
        success: false,
        message: 'El proyecto, el nombre del KPI y la meta son obligatorios.',
      });
      return;
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const nuevoKpi = await (tx as any).kpi.create({
        data: {
          proyecto_id: proyectoId,
          nombre_kpi,
          descripcion: descripcion || '',
          meta_valor: Number(meta_valor),
          valor_actual: valor_actual !== undefined ? Number(valor_actual) : 0,
          unidad_medida: unidad_medida || '%',
          frecuencia: frecuencia || 'Mensual',
        },
      });

      await (tx as any).logs_auditoria.create({
        data: {
          id_usuario_accion: idUsuarioAccion,
          id_proyecto: proyectoId,
          campo_modificado: 'crear_kpi',
          valor_anterior: 'No existía',
          valor_nuevo: `KPI creado: ${nombre_kpi} (Meta: ${meta_valor} ${unidad_medida || '%'})`,
          fecha_transaccion: new Date(),
        },
      });

      return nuevoKpi;
    });

    res.status(201).json({
      success: true,
      message: 'KPI creado exitosamente',
      data: resultado,
    });
  } catch (error: any) {
    console.error('❌ Error al crear KPI:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar el KPI.',
      error: error.message,
    });
  }
};

// 🟢 PUT: Actualizar el valor actual de un KPI y registrar su historial
export const actualizarValorKpi = async (req: AuthRequest, res: Response): Promise<void> => {
  if (esRolSoloLectura(req.usuario)) {
    res.status(403).json({
      success: false,
      message: 'Acceso prohibido: tu perfil es de solo lectura.',
    });
    return;
  }

  try {
    const { id } = req.params;
    const { valor_nuevo, usuario_id } = req.body;

    if (valor_nuevo === undefined) {
      res.status(400).json({ success: false, message: 'El nuevo valor es obligatorio.' });
      return;
    }

    const kpiIdNum = Number(id);
    const kpiExistente = await prisma.kpi.findUnique({ where: { id: kpiIdNum } });
    if (!kpiExistente) {
      res.status(404).json({ success: false, message: 'KPI no encontrado.' });
      return;
    }

    const proyecto = await prisma.proyecto.findUnique({
      where: { id: kpiExistente.proyecto_id },
    });
    if (!proyecto || !(await puedeAccederProyecto(proyecto, req.usuario, false))) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido para actualizar KPIs de este proyecto.',
      });
      return;
    }

    const kpiActualizado = await prisma.kpi.update({
      where: { id: kpiIdNum },
      data: { valor_actual: Number(valor_nuevo) },
    });

    const idUsuarioRegistro = obtenerIdUsuario(req.usuario) ?? (usuario_id ? Number(usuario_id) : null);

    await prisma.historialKpi.create({
      data: {
        kpi_id: kpiIdNum,
        valor_registrado: Number(valor_nuevo),
        usuario_id: idUsuarioRegistro,
      },
    });

    res.json({
      success: true,
      message: 'Medición de KPI actualizada con éxito',
      data: kpiActualizado,
    });
  } catch (error: any) {
    console.error('❌ Error al actualizar KPI:', error);
    res.status(500).json({
      success: false,
      message: 'Error al actualizar el KPI.',
      error: error.message,
    });
  }
};