import { Response } from 'express';
import bcrypt from 'bcrypt';
import { AuthRequest } from '../middlewares/auth.middleware';
import pool from '../db';
import { registrarAuditoria } from '../helpers/auditoria.helper'; // 👈 Importamos el helper de auditoría

// 📋 1. Listar todos los usuarios con su rol
export const obtenerUsuarios = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const query = `
      SELECT u.id, u.nombre, u.correo, u.id_rol, r.nombre_rol 
      FROM usuarios u
      JOIN roles r ON u.id_rol = r.id
      ORDER BY u.id ASC;
    `;
    const result = await pool.query(query);

    // Mapeamos para mantener la estructura exacta que espera tu frontend
    const usuarios = result.rows.map(row => ({
      id: row.id,
      nombre: row.nombre,
      correo: row.correo,
      id_rol: row.id_rol,
      rol: {
        nombre_rol: row.nombre_rol
      }
    }));

    res.status(200).json({ success: true, usuarios });
  } catch (error: any) {
    console.error('❌ Error al obtener usuarios:', error);
    res.status(500).json({ success: false, message: 'Error interno del servidor', error: error.message });
  }
};

// ➕ 2. Crear un nuevo usuario
export const crearUsuarioAdmin = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const nombre = (req.body?.nombre ?? '').toString().trim();
    const correo = (req.body?.correo ?? req.body?.email ?? '').toString().trim().toLowerCase();
    const idRol = Number(req.body?.id_rol ?? req.body?.rol_id ?? req.body?.rolId);
    const contrasenaPlano = (
      req.body?.contrasena ??
      req.body?.password ??
      'MapPmo2026!'
    ).toString();

    if (!nombre || !correo || !contrasenaPlano || !idRol || Number.isNaN(idRol)) {
      res.status(400).json({ success: false, message: 'Todos los campos son obligatorios.' });
      return;
    }

    // Verificar si el correo ya existe
    const usuarioExistente = await pool.query(
      'SELECT id FROM usuarios WHERE LOWER(correo) = LOWER($1)',
      [correo]
    );
    if (usuarioExistente.rows.length > 0) {
      res.status(400).json({ success: false, message: 'El correo electrónico ya está registrado.' });
      return;
    }

    const saltRounds = 10;
    const contrasenaHash = await bcrypt.hash(contrasenaPlano, saltRounds);

    const query = `
      INSERT INTO usuarios (nombre, correo, contrasena, id_rol) 
      VALUES ($1, $2, $3, $4) 
      RETURNING id, nombre, correo, id_rol;
    `;
    const result = await pool.query(query, [nombre, correo, contrasenaHash, idRol]);
    const nuevoUsuario = result.rows[0];

    const rolQuery = await pool.query('SELECT nombre_rol FROM roles WHERE id = $1', [idRol]);
    const nombreRol = rolQuery.rows[0]?.nombre_rol || 'Miembro / Apoyo';

    // 📝 Registrar la creación en la auditoría
    await registrarAuditoria(
      Number(req.usuario?.id),
      'CREAR_USUARIO',
      `Se creó el usuario ${correo} con rol ID ${idRol}.`
    );

    res.status(201).json({
      success: true,
      message: '¡Usuario creado exitosamente!',
      usuario: {
        ...nuevoUsuario,
        rol: { nombre_rol: nombreRol },
        roles: { nombre_rol: nombreRol }
      },
    });
  } catch (error: any) {
    console.error('❌ Error al crear usuario:', error);
    res.status(500).json({
      success: false,
      message: 'Error interno al registrar el usuario',
      error: error.message
    });
  }
};

// ✏️ 3. Actualizar el rol de un usuario
export const actualizarRolUsuario = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { id_rol } = req.body;

    const query = `
      UPDATE usuarios 
      SET id_rol = $1 
      WHERE id = $2 
      RETURNING id, nombre, correo, id_rol;
    `;
    const result = await pool.query(query, [Number(id_rol), Number(id)]);

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Usuario no encontrado.' });
      return;
    }

    const usuarioModificado = result.rows[0];

    // Obtener nombre del rol actualizado para la respuesta
    const rolQuery = await pool.query('SELECT nombre_rol FROM roles WHERE id = $1', [Number(id_rol)]);
    const nombre_rol = rolQuery.rows[0]?.nombre_rol || 'SIN_ROL';

    // 📝 Registrar el cambio de rol en la auditoría
    await registrarAuditoria(
      Number(req.usuario?.id), 
      'CAMBIO_ROL', 
      `Se modificó el rol del usuario ${usuarioModificado.correo} al rol ID ${id_rol} (${nombre_rol}).`
    );

    res.status(200).json({
      success: true,
      message: 'Rol actualizado exitosamente',
      usuario: {
        ...usuarioModificado,
        rol: { nombre_rol }
      },
    });
  } catch (error: any) {
    console.error('❌ Error al actualizar rol:', error);
    res.status(500).json({ success: false, message: 'Error al actualizar el rol del usuario', error: error.message });
  }
};

// 📊 4. Obtener registros de auditoría reales
export const obtenerAuditoria = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const query = `
      SELECT a.id, a.accion, a.detalles, a.fecha_transaccion, u.correo as usuario_correo
      FROM auditoria a
      LEFT JOIN usuarios u ON a.id_usuario = u.id
      ORDER BY a.fecha_transaccion DESC
      LIMIT 100;
    `;
    const result = await pool.query(query);
    res.status(200).json(result.rows);
  } catch (error: any) {
    console.error('❌ Error al obtener auditoría:', error);
    res.status(500).json({ success: false, message: 'Error interno al obtener auditoría', error: error.message });
  }
};

// 🔑 5. Reasignar contraseña de un usuario (solo Admin)
export const reasignarContrasenaUsuario = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const idUsuarioObjetivo = Number(req.params.id);
    const nuevaContrasena = (
      req.body?.nuevaContrasena ??
      req.body?.contrasena ??
      req.body?.password ??
      ''
    ).toString();

    if (!Number.isInteger(idUsuarioObjetivo) || idUsuarioObjetivo <= 0) {
      res.status(400).json({ success: false, message: 'ID de usuario no válido.' });
      return;
    }

    if (nuevaContrasena.trim().length < 8) {
      res.status(400).json({
        success: false,
        message: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }

    const existeQuery = await pool.query(
      'SELECT id, nombre, correo FROM usuarios WHERE id = $1',
      [idUsuarioObjetivo]
    );

    if (existeQuery.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Usuario no encontrado.' });
      return;
    }

    const usuarioObjetivo = existeQuery.rows[0];
    const saltRounds = 10;
    const contrasenaHash = await bcrypt.hash(nuevaContrasena, saltRounds);

    await pool.query('UPDATE usuarios SET contrasena = $1 WHERE id = $2', [
      contrasenaHash,
      idUsuarioObjetivo,
    ]);

    await registrarAuditoria(
      Number(req.usuario?.id),
      'REASIGNAR_CONTRASENA',
      `Se reasignó la contraseña del usuario ${usuarioObjetivo.correo} (ID ${idUsuarioObjetivo}).`
    );

    res.status(200).json({
      success: true,
      message: `Contraseña reasignada exitosamente para ${usuarioObjetivo.correo}.`,
    });
  } catch (error: any) {
    console.error('❌ Error al reasignar contraseña:', error);
    res.status(500).json({
      success: false,
      message: 'Error interno al reasignar la contraseña.',
      error: error.message,
    });
  }
};

// 🗑️ 6. Eliminar un usuario (solo Admin)
export const eliminarUsuarioAdmin = async (req: AuthRequest, res: Response): Promise<void> => {
  const client = await pool.connect();
  try {
    const idUsuarioObjetivo = Number(req.params.id);
    const idAdminActual = Number(req.usuario?.id);

    if (!Number.isInteger(idUsuarioObjetivo) || idUsuarioObjetivo <= 0) {
      res.status(400).json({ success: false, message: 'ID de usuario no válido.' });
      return;
    }

    if (idAdminActual && idUsuarioObjetivo === idAdminActual) {
      res.status(400).json({
        success: false,
        message: 'No puedes eliminar tu propia cuenta de administrador mientras tienes sesión activa.',
      });
      return;
    }

    const existeQuery = await client.query(
      'SELECT id, nombre, correo, id_rol FROM usuarios WHERE id = $1',
      [idUsuarioObjetivo]
    );

    if (existeQuery.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Usuario no encontrado.' });
      return;
    }

    const usuarioEliminado = existeQuery.rows[0];

    await client.query('BEGIN');
    try {
      // Conservar el historial de auditoría sin romper la clave foránea hacia usuarios
      await client.query(
        'UPDATE logs_auditoria SET id_usuario_accion = NULL WHERE id_usuario_accion = $1',
        [idUsuarioObjetivo]
      );

      await client.query('DELETE FROM usuarios WHERE id = $1', [idUsuarioObjetivo]);

      await client.query('COMMIT');
    } catch (txError) {
      await client.query('ROLLBACK');
      throw txError;
    }

    await registrarAuditoria(
      idAdminActual || null,
      'ELIMINAR_USUARIO',
      `Se eliminó al usuario ${usuarioEliminado.correo} (ID ${idUsuarioObjetivo}, rol ${usuarioEliminado.id_rol}).`
    );

    res.status(200).json({
      success: true,
      message: `Usuario ${usuarioEliminado.correo} eliminado exitosamente.`,
      idEliminado: idUsuarioObjetivo,
    });
  } catch (error: any) {
    if (error?.code === '23503') {
      res.status(409).json({
        success: false,
        message:
          'No se puede eliminar el usuario porque tiene registros o asignaciones vinculadas en el sistema.',
      });
      return;
    }

    console.error('❌ Error al eliminar usuario:', error);
    res.status(500).json({
      success: false,
      message: 'Error interno al eliminar el usuario.',
      error: error.message,
    });
  } finally {
    client.release();
  }
};