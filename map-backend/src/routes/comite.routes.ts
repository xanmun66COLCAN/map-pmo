import { Router } from 'express';
import { 
    agendarComite, 
    obtenerComitesPorProyecto, 
    actualizarComite
} from '../controllers/comites.controller';
import verificarToken from '../middlewares/auth.middleware';

const router = Router();

// Redirige GET /api/comites al controlador de comités
router.get('/', obtenerComitesPorProyecto);

// Ruta para crear/agendar un comité (POST)
router.post('/', verificarToken, agendarComite);

// Ruta para obtener el histórico de comités de un proyecto específico (GET)
router.get('/proyecto/:idProyecto', obtenerComitesPorProyecto);

// Ruta para permitir la reprogramación por ID
router.put('/:id', verificarToken, actualizarComite);

router.post('/proyecto/:idProyecto', verificarToken, agendarComite);

export default router;