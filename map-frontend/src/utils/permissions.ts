export const ROLES = {
  ADMIN: 1,
  LIDER_PROYECTO: 2,
  ANALISTA_PMO: 3,
  SPONSOR: 4,
  MIEMBRO_APOYO: 5,
} as const;

export type RolId = (typeof ROLES)[keyof typeof ROLES];

export function normalizarRol(rolRaw: unknown): RolId | null {
  if (typeof rolRaw === 'number' && [1, 2, 3, 4, 5].includes(rolRaw)) {
    return rolRaw as RolId;
  }

  const limpio = String(rolRaw ?? '').trim().toUpperCase();
  const mapa: Record<string, RolId> = {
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

  return mapa[limpio] ?? null;
}

export function obtenerPermisosPorRol(rolRaw: unknown) {
  const rol = normalizarRol(rolRaw);
  const esAdmin = rol === ROLES.ADMIN;
  const esLider = rol === ROLES.LIDER_PROYECTO;
  const esAnalista = rol === ROLES.ANALISTA_PMO;
  const esSponsor = rol === ROLES.SPONSOR;

  return {
    rol,
    esAdmin,
    esLider,
    esAnalista,
    esSponsor,
    // Vistas ejecutivas y de consulta
    puedeVerDashboard: esAdmin || esLider || esAnalista || esSponsor,
    puedeVerIniciativas: esAdmin || esLider || esAnalista || esSponsor,
    puedeVerReporteEjecutivo: esAdmin || esLider || esAnalista || esSponsor,
    // Acciones operativas y de edición
    puedeCrearIniciativa: esAdmin || esLider,
    puedeEditarProyecto: esAdmin || esLider || esAnalista,
    puedeGestionarBitacoraYKpis: esAdmin || esLider || esAnalista,
    // Exclusivos de Administrador (Rol 1)
    puedeEliminarProyecto: esAdmin,
    puedeVerAuditoria: esAdmin,
    puedeVerAdministracion: esAdmin,
  };
}