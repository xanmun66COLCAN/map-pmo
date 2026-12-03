import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middlewares/auth.middleware.js';

const router = Router();

function obtenerIdUsuario(req: AuthRequest): number | null {
  const id = Number(req.usuario?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/notificaciones -> Últimas 20 notificaciones + total de no leídas
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const idUsuario = obtenerIdUsuario(req);
    if (!idUsuario) {
      res.status(401).json({
        success: false,
        message: 'Usuario no identificado en el token.',
      });
      return;
    }

    const [notificaciones, noLeidas] = await Promise.all([
      prisma.notificacion.findMany({
        where: { idUsuario },
        orderBy: { creadoEn: 'desc' },
        take: 20,
      }),
      prisma.notificacion.count({
        where: { idUsuario, leida: false },
      }),
    ]);

    res.json({ notificaciones, noLeidas });
  } catch (error) {
    console.error('GET /api/notificaciones:', error);
    res.status(500).json({
      success: false,
      message: 'Error al consultar notificaciones.',
    });
  }
});

// PATCH /api/notificaciones/leer-todas -> Marcar todas como leídas
router.patch('/leer-todas', async (req: AuthRequest, res: Response) => {
  try {
    const idUsuario = obtenerIdUsuario(req);
    if (!idUsuario) {
      res.status(401).json({
        success: false,
        message: 'Usuario no identificado en el token.',
      });
      return;
    }

    await prisma.notificacion.updateMany({
      where: { idUsuario, leida: false },
      data: { leida: true },
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('PATCH /api/notificaciones/leer-todas:', error);
    res.status(500).json({
      success: false,
      message: 'Error al marcar todas como leídas.',
    });
  }
});

// PATCH /api/notificaciones/:id/leer -> Marcar una notificación como leída
router.patch('/:id/leer', async (req: AuthRequest, res: Response) => {
  try {
    const idUsuario = obtenerIdUsuario(req);
    if (!idUsuario) {
      res.status(401).json({
        success: false,
        message: 'Usuario no identificado en el token.',
      });
      return;
    }

    const idNotificacion = Number(req.params.id);
    if (!Number.isInteger(idNotificacion) || idNotificacion <= 0) {
      res.status(400).json({
        success: false,
        message: 'ID de notificación inválido.',
      });
      return;
    }

    const resultado = await prisma.notificacion.updateMany({
      where: { id: idNotificacion, idUsuario },
      data: { leida: true },
    });

    if (resultado.count === 0) {
      res.status(404).json({
        success: false,
        message: 'Notificación no encontrada.',
      });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('PATCH /api/notificaciones/:id/leer:', error);
    res.status(500).json({
      success: false,
      message: 'Error al marcar notificación como leída.',
    });
  }
});

export default router;