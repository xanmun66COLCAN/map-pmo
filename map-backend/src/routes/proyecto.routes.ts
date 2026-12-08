import { Router } from 'express';
import { 
  getProyectosDashboard, 
  getProyectos, 
  crearProyecto, 
  getProyectoById,
  updateProyecto,
  deleteProyecto,
  actualizarEstadoIniciativa,
  getLogsAuditoria,
  actualizarEvaluacionMulticriterio,
  agregarSeguimiento,     
  getBitacoraProyecto,
  getKpisByProyecto,
  crearKpi,
  actualizarValorKpi
} from '../controllers/proyecto.controller'; 
import verificarToken, { verificarRol } from '../middlewares/auth.middleware';

const router = Router();

// 🔒 Todas las rutas de proyectos requieren token JWT
router.use(verificarToken);

// 1. Dashboard (Admin 1, Líder 2, Analista PMO 3 y Sponsor 4)
router.get('/dashboard', verificarRol([1, 2, 3, 4]), getProyectosDashboard);

// 2. Ruta para la auditoría (solo Admin 1)
router.get('/auditoria/logs', verificarRol([1]), getLogsAuditoria);

// 3. Listar proyectos (Admin 1, Líder 2, Analista PMO 3 y Sponsor 4)
router.get('/', verificarRol([1, 2, 3, 4]), getProyectos);

// 4. Crear proyecto (Admin 1, Líder 2 y Analista PMO 3)
router.post('/', verificarRol([1, 2, 3]), crearProyecto);

// 5. Rutas específicas con subniveles (van ANTES de /:id)
// Estado y edición general: solo Admin (1) y Líder (2)
router.patch('/:id/estado', verificarRol([1, 2]), actualizarEstadoIniciativa);
router.put('/:id/evaluacion', verificarRol([1, 2, 3]), actualizarEvaluacionMulticriterio);

// 📌 Rutas de Bitácora de Seguimiento Ejecutivo
router.get('/:id/bitacora', verificarRol([1, 2, 3, 4]), getBitacoraProyecto);     
router.post('/:id/bitacora', verificarRol([1, 2, 3]), agregarSeguimiento);    

// 📌 Rutas de KPIs
router.get('/:id/kpis', verificarRol([1, 2, 3, 4]), getKpisByProyecto);
router.post('/:id/kpis', verificarRol([1, 2]), crearKpi);
router.put('/kpis/:id', verificarRol([1, 2, 3]), actualizarValorKpi);

// 6. Obtener proyecto específico por ID (Admin 1, Líder 2, Analista PMO 3 y Sponsor 4)
router.get('/:id', verificarRol([1, 2, 3, 4]), getProyectoById);

// 7. Actualizar proyecto completo por ID (solo Admin 1 y Líder 2)
router.put('/:id', verificarRol([1, 2]), updateProyecto);

// 8. Eliminar proyecto por ID (solo Admin 1)
router.delete('/:id', verificarRol([1]), deleteProyecto);

export default router;