import { Router } from 'express';
import {
    obtenerRecursosProyecto,
    asignarRecursoProyecto,
    eliminarAsignacionRecurso
} from '../controllers/recursos.controller';
import verificarToken from '../middlewares/auth.middleware';

const router = Router();

router.get('/proyecto/:idProyecto', verificarToken, obtenerRecursosProyecto);
router.post('/proyecto/:idProyecto', verificarToken, asignarRecursoProyecto);
router.delete('/:id', verificarToken, eliminarAsignacionRecurso);

export default router;