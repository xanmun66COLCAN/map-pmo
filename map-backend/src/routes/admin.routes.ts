import { Router } from 'express';
import {
  obtenerUsuarios,
  crearUsuarioAdmin,
  actualizarRolUsuario,
  reasignarContrasenaUsuario,
  eliminarUsuarioAdmin,
  obtenerAuditoria,
} from '../controllers/admin.controller';
import { verificarToken, verificarRol } from '../middlewares/auth.middleware';

const router = Router();

// Todas las rutas de administración requieren autenticación y rol de Administrador (ID 1)
router.use(verificarToken, verificarRol([1]));

router.get('/usuarios', obtenerUsuarios);
router.post('/usuarios', crearUsuarioAdmin);
router.put('/usuarios/:id/rol', actualizarRolUsuario);
router.patch('/usuarios/:id/password', reasignarContrasenaUsuario);
router.delete('/usuarios/:id', eliminarUsuarioAdmin);
router.get('/auditoria', obtenerAuditoria);

export default router;