import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// 1. Extendemos la interfaz de Express para que acepte la propiedad 'usuario'
export interface CustomRequest extends Request {
  usuario?: any; // Aquí se guardará el contenido del token (id, rol, etc.)
}

const MAPA_ROLES: Record<string, number> = {
  '1': 1,
  'ADMINISTRADOR': 1,
  'ADMIN': 1,
  '2': 2,
  'LIDER_PROYECTO': 2,
  'LÍDER DE PROYECTO': 2,
  'LIDER': 2,
  'LÍDER PMO': 2,
  'LIDER PMO': 2,
  '3': 3,
  'ANALISTA_PMO': 3,
  'ANALISTA PMO': 3,
  'ANALISTA': 3,
  '4': 4,
  'SPONSOR': 4,
  '5': 5,
  'MIEMBRO_APOYO': 5,
  'MIEMBRO': 5,
};

export function normalizarRolBackend(rolRaw: unknown): number | null {
  if (typeof rolRaw === 'number' && [1, 2, 3, 4, 5].includes(rolRaw)) {
    return rolRaw;
  }

  const limpio = String(rolRaw ?? '').trim().toUpperCase();
  return MAPA_ROLES[limpio] ?? null;
}

// 2. Middleware de autenticación JWT
const verificarToken = (req: CustomRequest, res: Response, next: NextFunction): void => {
  const tokenHeader = req.header('Authorization');

  if (!tokenHeader) {
    res.status(403).json({ error: "Acceso denegado. No se proporcionó un token." });
    return;
  }

  try {
    const token = tokenHeader.split(" ")[1];
    if (!token) {
      res.status(403).json({ error: "Formato de token inválido. Debe ser 'Bearer [token]'" });
      return;
    }

    const verificado = jwt.verify(
      token,
      process.env.JWT_SECRET || 'C1av3S3cr3t4YSuP3rS3gur4D3MAP_PMO'
    );

    req.usuario = verificado;
    next();
  } catch (error) {
    res.status(401).json({ error: "Token inválido o expirado." });
    return;
  }
};

// 3. Middleware de autorización por roles (acepta números o cadenas)
export const verificarRol = (rolesPermitidos: Array<number | string> = []) => {
  const permitidosNormalizados = rolesPermitidos
    .map((rol) => normalizarRolBackend(rol))
    .filter((rol): rol is number => rol !== null);

  return (req: CustomRequest, res: Response, next: NextFunction): void => {
    if (!req.usuario) {
      res.status(401).json({ success: false, message: 'Usuario no autenticado.' });
      return;
    }

    const rolCrudo =
      req.usuario?.rol ??
      req.usuario?.tipo_rol ??
      req.usuario?.id_rol ??
      req.usuario?.rol_id ??
      req.usuario?.role;

    const rolUsuario = normalizarRolBackend(rolCrudo);

    if (!rolUsuario || !permitidosNormalizados.includes(rolUsuario)) {
      res.status(403).json({
        success: false,
        message: 'Acceso prohibido: tu rol no tiene permisos para esta operación.',
      });
      return;
    }

    next();
  };
};

// Exportación moderna
export default verificarToken;