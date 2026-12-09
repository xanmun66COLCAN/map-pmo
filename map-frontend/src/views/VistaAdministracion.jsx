import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  ShieldCheck,
  FileText,
  Users,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';
import api from '../api/axiosInstance';

const VistaAdministracion = () => {
  const [tabActiva, setTabActiva] = useState('auditoria');

  // Obtener ID del administrador autenticado para evitar auto-eliminación accidental
  const usuarioSesion = (() => {
    try {
      return JSON.parse(localStorage.getItem('usuario') || 'null');
    } catch {
      return null;
    }
  })();
  const idAdminActual = Number(usuarioSesion?.id ?? 0);

  // Estados del formulario de creación de usuario
  const [formData, setFormData] = useState({
    nombre: '',
    correo: '',
    contrasena: '',
    id_rol: '2', // Por defecto Rol 2 (Líder de Proyecto)
  });
  const [mensajeUsuario, setMensajeUsuario] = useState(null);
  const [errorUsuario, setErrorUsuario] = useState(null);
  const [loadingUser, setLoadingUser] = useState(false);

  // Estados para la lista de usuarios activos (gestión de roles, clave y eliminación)
  const [listaUsuarios, setListaUsuarios] = useState([]);
  const [loadingLista, setLoadingLista] = useState(false);
  const [errorLista, setErrorLista] = useState(null);
  const [mensajeRol, setMensajeRol] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);

  // Estados del modal para reasignar contraseña
  const [usuarioClaveModal, setUsuarioClaveModal] = useState(null);
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [guardandoClave, setGuardandoClave] = useState(false);
  const [errorClave, setErrorClave] = useState(null);

  // Estados para la auditoría
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [errorLogs, setErrorLogs] = useState(null);

  // Cargar datos al cambiar de pestaña
  useEffect(() => {
    if (tabActiva === 'gestion') {
      obtenerUsuariosActivos();
    } else if (tabActiva === 'auditoria') {
      obtenerLogsAuditoria();
    }
  }, [tabActiva]);

  // 📋 Obtener lista de usuarios activos
  const obtenerUsuariosActivos = async () => {
    setLoadingLista(true);
    setErrorLista(null);
    try {
      const response = await api.get('/admin/usuarios');
      setListaUsuarios(response.data.usuarios || response.data || []);
    } catch (err) {
      setErrorLista(err.response?.data?.message || 'Error al obtener los usuarios activos.');
    } finally {
      setLoadingLista(false);
    }
  };

  // 🔄 Actualizar el rol de un usuario en tiempo real
  const handleCambiarRol = async (idUsuario, nuevoIdRol) => {
    setMensajeRol(null);
    setErrorLista(null);
    try {
      await api.put(`/admin/usuarios/${idUsuario}/rol`, { id_rol: Number(nuevoIdRol) });
      setMensajeRol('¡Rol actualizado exitosamente!');
      obtenerUsuariosActivos();
    } catch (err) {
      setErrorLista(err.response?.data?.message || 'Error al actualizar el rol.');
    }
  };

  // 🔑 Abrir modal de reasignación de contraseña
  const abrirModalPassword = (usuario) => {
    setUsuarioClaveModal(usuario);
    setNuevaContrasena('');
    setErrorClave(null);
  };

  // 🎲 Generar contraseña temporal segura
  const generarClaveAleatoria = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let pass = '';
    for (let i = 0; i < 12; i += 1) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNuevaContrasena(pass);
    setErrorClave(null);
  };

  // 💾 Enviar nueva contraseña al backend
  const handleReasignarPassword = async (e) => {
    e.preventDefault();
    if (!usuarioClaveModal) return;

    if (nuevaContrasena.trim().length < 8) {
      setErrorClave('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setGuardandoClave(true);
    setErrorClave(null);
    setMensajeRol(null);

    try {
      const res = await api.patch(`/admin/usuarios/${usuarioClaveModal.id}/password`, {
        nuevaContrasena: nuevaContrasena.trim(),
      });
      setMensajeRol(
        res.data?.message || `Contraseña reasignada para ${usuarioClaveModal.correo}.`
      );
      setUsuarioClaveModal(null);
      setNuevaContrasena('');
    } catch (err) {
      setErrorClave(err.response?.data?.message || 'No se pudo reasignar la contraseña.');
    } finally {
      setGuardandoClave(false);
    }
  };

  // 🗑️ Eliminar usuario con confirmación
  const handleEliminarUsuario = async (usuario) => {
    setMensajeRol(null);
    setErrorLista(null);

    if (Number(usuario.id) === idAdminActual) {
      setErrorLista('No puedes eliminar tu propia cuenta mientras tienes sesión iniciada.');
      return;
    }

    const confirmado = window.confirm(
      `¿Seguro que deseas eliminar al usuario "${usuario.nombre}" (${usuario.correo})? Esta acción no se puede deshacer.`
    );
    if (!confirmado) return;

    setEliminandoId(usuario.id);
    try {
      const res = await api.delete(`/admin/usuarios/${usuario.id}`);
      setListaUsuarios((prev) => prev.filter((item) => item.id !== usuario.id));
      setMensajeRol(res.data?.message || `Usuario ${usuario.correo} eliminado exitosamente.`);
    } catch (err) {
      setErrorLista(err.response?.data?.message || 'Error al eliminar el usuario.');
    } finally {
      setEliminandoId(null);
    }
  };

  // 📊 Obtener logs de auditoría
  const obtenerLogsAuditoria = async () => {
    setLoadingLogs(true);
    setErrorLogs(null);
    try {
      const response = await api.get(`/proyectos/auditoria/logs?_t=${new Date().getTime()}`);
      const datosLogs = response.data.data || response.data.logs || response.data;
      setLogs(Array.isArray(datosLogs) ? datosLogs : []);
    } catch (err) {
      setErrorLogs(err.response?.data?.message || 'Error al obtener los registros de auditoría.');
    } finally {
      setLoadingLogs(false);
    }
  };

  // ➕ Crear nuevo usuario
  const handleCrearUsuario = async (e) => {
    e.preventDefault();
    setLoadingUser(true);
    setMensajeUsuario(null);
    setErrorUsuario(null);

    try {
      await api.post('/admin/usuarios', formData);
      setMensajeUsuario('¡Usuario creado exitosamente con contraseña cifrada!');
      setFormData({ nombre: '', correo: '', contrasena: '', id_rol: '2' });
      obtenerUsuariosActivos();
    } catch (err) {
      setErrorUsuario(err.response?.data?.message || 'Error al registrar el usuario.');
    } finally {
      setLoadingUser(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8 pb-4 border-b border-[#2D2845]">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-[#22C55E]" />
            Panel de Administración & Auditoría
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            Gestión de credenciales, privilegios de acceso y control de trazabilidad del sistema PMO.
          </p>
        </div>

        {/* Pestañas de Navegación Interna */}
        <div className="flex bg-[#13111C] p-1 rounded-xl border border-[#2D2845] gap-1">
          <button
            onClick={() => setTabActiva('auditoria')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              tabActiva === 'auditoria'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Auditoría</span>
          </button>

          <button
            onClick={() => setTabActiva('usuarios')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              tabActiva === 'usuarios'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Crear Usuario</span>
          </button>

          <button
            onClick={() => setTabActiva('gestion')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              tabActiva === 'gestion'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Gestión de Roles</span>
          </button>
        </div>
      </div>

      {/* Contenido Pestaña 1: Crear Usuarios */}
      {tabActiva === 'usuarios' && (
        <div className="max-w-xl mx-auto bg-[#13111C] border border-[#2D2845] rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl text-purple-400">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                Registro de Nuevo Usuario
              </h2>
              <p className="text-xs text-gray-400">
                Asigne perfiles de acceso con encriptación segura.
              </p>
            </div>
          </div>

          {mensajeUsuario && (
            <div className="mb-6 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{mensajeUsuario}</span>
            </div>
          )}

          {errorUsuario && (
            <div className="mb-6 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorUsuario}</span>
            </div>
          )}

          <form onSubmit={handleCrearUsuario} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                Nombre Completo
              </label>
              <input
                type="text"
                required
                value={formData.nombre}
                onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                placeholder="Ej. Ana Gómez"
                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                Correo Electrónico
              </label>
              <input
                type="email"
                required
                value={formData.correo}
                onChange={(e) => setFormData({ ...formData, correo: e.target.value })}
                placeholder="ejemplo@pmo.com"
                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                Contraseña Temporal
              </label>
              <input
                type="password"
                required
                value={formData.contrasena}
                onChange={(e) => setFormData({ ...formData, contrasena: e.target.value })}
                placeholder="••••••••"
                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">
                Rol en el Sistema
              </label>
              <select
                value={formData.id_rol}
                onChange={(e) => setFormData({ ...formData, id_rol: e.target.value })}
                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors"
              >
                <option value="1">1 - Administrador</option>
                <option value="2">2 - Líder de Proyecto</option>
                <option value="3">3 - Analista PMO</option>
                <option value="4">4 - Sponsor</option>
                <option value="5">5 - Miembro / Apoyo</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loadingUser}
              className="w-full mt-2 bg-gradient-to-r from-purple-600 to-emerald-600 hover:from-purple-500 hover:to-emerald-500 text-white font-medium py-2.5 px-4 rounded-xl text-xs shadow-lg shadow-purple-500/20 transition-all disabled:opacity-50"
            >
              {loadingUser ? 'Registrando usuario...' : 'Crear Usuario'}
            </button>
          </form>
        </div>
      )}

      {/* Contenido Pestaña 2: Gestión de Usuarios, Roles, Contraseñas y Eliminación */}
      {tabActiva === 'gestion' && (
        <div className="bg-[#13111C] border border-[#2D2845] rounded-2xl p-6 shadow-xl">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                Gestión de Usuarios y Privilegios
              </h2>
              <p className="text-xs text-gray-400">
                Modifique roles, reasigne contraseñas o elimine cuentas de usuario.
              </p>
            </div>
            <button
              onClick={obtenerUsuariosActivos}
              className="px-3 py-1.5 bg-[#0B0A0F] border border-[#2D2845] hover:border-purple-500/40 text-purple-400 text-xs rounded-lg transition-colors"
            >
              Actualizar Lista
            </button>
          </div>

          {mensajeRol && (
            <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{mensajeRol}</span>
            </div>
          )}

          {loadingLista && (
            <p className="text-xs text-gray-400 text-center py-8">Cargando usuarios activos...</p>
          )}

          {errorLista && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs mb-4 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorLista}</span>
            </div>
          )}

          {!loadingLista && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0B0A0F] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#2D2845]">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Nombre</th>
                    <th className="py-3 px-4">Correo</th>
                    <th className="py-3 px-4">Rol Actual</th>
                    <th className="py-3 px-4 text-center">Modificar Privilegio</th>
                    <th className="py-3 px-4 text-center">Acciones Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2D2845]/50 text-gray-300">
                  {listaUsuarios.length > 0 ? (
                    listaUsuarios.map((u) => {
                      const esCuentaPropia = Number(u.id) === idAdminActual;
                      return (
                        <tr key={u.id} className="hover:bg-[#0B0A0F]/40 transition-colors">
                          <td className="py-3 px-4 font-mono text-purple-400">#{u.id}</td>
                          <td className="py-3 px-4 font-medium text-white">{u.nombre}</td>
                          <td className="py-3 px-4 text-gray-300">{u.correo}</td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/25">
                              {u.rol?.nombre_rol || u.rol?.nombre || `Rol ID: ${u.id_rol}`}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <select
                              value={u.id_rol}
                              onChange={(e) => handleCambiarRol(u.id, e.target.value)}
                              className="bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-purple-500"
                            >
                              <option value="1">1 - Administrador</option>
                              <option value="2">2 - Líder de Proyecto</option>
                              <option value="3">3 - Analista PMO</option>
                              <option value="4">4 - Sponsor</option>
                              <option value="5">5 - Miembro / Apoyo</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => abrirModalPassword(u)}
                                title="Reasignar contraseña"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[11px] font-medium transition-colors"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Clave</span>
                              </button>

                              <button
                                type="button"
                                disabled={esCuentaPropia || eliminandoId === u.id}
                                onClick={() => handleEliminarUsuario(u)}
                                title={
                                  esCuentaPropia
                                    ? 'No puedes eliminar tu propia cuenta activa'
                                    : 'Eliminar usuario'
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{eliminandoId === u.id ? 'Eliminando...' : 'Eliminar'}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="6" className="text-center py-8 text-gray-400">
                        No hay usuarios registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Contenido Pestaña 3: Auditoría */}
      {tabActiva === 'auditoria' && (
        <div className="bg-[#13111C] border border-[#2D2845] rounded-2xl p-6 shadow-xl">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                Registros de Auditoría
              </h2>
              <p className="text-xs text-gray-400">
                Historial reciente de transacciones, inicios de sesión y cambios de estado.
              </p>
            </div>
            <button
              onClick={obtenerLogsAuditoria}
              className="px-3 py-1.5 bg-[#0B0A0F] border border-[#2D2845] hover:border-purple-500/40 text-purple-400 text-xs rounded-lg transition-colors"
            >
              Actualizar Registros
            </button>
          </div>

          {loadingLogs && (
            <p className="text-xs text-gray-400 text-center py-8">
              Cargando registros de auditoría...
            </p>
          )}

          {errorLogs && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs mb-4">
              {errorLogs}
            </div>
          )}

          {!loadingLogs && !errorLogs && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0B0A0F] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#2D2845]">
                  <tr>
                    <th className="py-3 px-4">ID Log</th>
                    <th className="py-3 px-4">Proyecto / Iniciativa</th>
                    <th className="py-3 px-4">Acción / Tipo</th>
                    <th className="py-3 px-4">Detalle del Cambio</th>
                    <th className="py-3 px-4">Responsable</th>
                    <th className="py-3 px-4">Fecha y Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2D2845]/50 text-gray-300">
                  {logs.length > 0 ? (
                    logs.map((log) => {
                      const esLogin =
                        log.campo_modificado === 'LOGIN_EXITOSO' ||
                        log.campo_modificado === 'LOGIN_FALLIDO';
                      const esRol = log.campo_modificado === 'CAMBIO_ROL';
                      const esProyecto = Boolean(log.id_proyecto);

                      return (
                        <tr key={log.id} className="hover:bg-[#0B0A0F]/40 transition-colors">
                          <td className="py-3 px-4 font-mono text-purple-400">#{log.id}</td>

                          <td className="py-3 px-4 font-mono">
                            {esProyecto && log.proyecto?.codigo ? (
                              <span
                                className="px-2.5 py-1 bg-purple-500/15 text-purple-300 border border-purple-500/30 rounded text-[10px] font-bold"
                                title={log.proyecto_info}
                              >
                                {log.proyecto.codigo}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-gray-800/60 text-gray-400 border border-gray-700/50 rounded text-[10px] font-semibold">
                                GLOBAL
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                                esLogin
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                                  : esRol
                                  ? 'bg-purple-500/10 text-purple-400 border border-purple-500/25'
                                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/25'
                              }`}
                            >
                              {log.campo_modificado}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-gray-300">
                            {esProyecto ? (
                              <>
                                <span className="text-rose-400 font-mono">
                                  {log.valor_anterior || 'N/A'}
                                </span>
                                <span className="text-gray-500 mx-2">➔</span>
                                <span className="text-emerald-400 font-mono">
                                  {log.valor_nuevo || 'N/A'}
                                </span>
                              </>
                            ) : (
                              <span className="text-gray-200">
                                {log.valor_nuevo || 'Sin detalles'}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-purple-300 font-medium">
                            {log.usuarios?.correo ||
                              `Usuario ID: ${log.id_usuario_accion || 'Sistema'}`}
                          </td>

                          <td className="py-3 px-4 font-mono text-gray-400">
                            {log.fecha_transaccion
                              ? new Date(log.fecha_transaccion).toLocaleString()
                              : 'N/A'}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="6" className="text-center py-8 text-gray-400">
                        No hay registros de auditoría almacenados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Reasignar Contraseña */}
      {usuarioClaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[#13111C] border border-[#2D2845] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-purple-500/10 border border-purple-500/25 rounded-xl text-purple-400">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Reasignar Contraseña</h3>
                  <p className="text-[11px] text-gray-400">
                    {usuarioClaveModal.nombre} ({usuarioClaveModal.correo})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUsuarioClaveModal(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorClave && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorClave}</span>
              </div>
            )}

            <form onSubmit={handleReasignarPassword} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-gray-300">
                    Nueva Contraseña (mín. 8 caracteres)
                  </label>
                  <button
                    type="button"
                    onClick={generarClaveAleatoria}
                    className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generar segura</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={8}
                  value={nuevaContrasena}
                  onChange={(e) => setNuevaContrasena(e.target.value)}
                  placeholder="Escribe o genera una contraseña"
                  className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-xl px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-purple-500 transition-colors"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUsuarioClaveModal(null)}
                  className="px-4 py-2 rounded-xl bg-[#0B0A0F] border border-[#2D2845] text-xs text-gray-300 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoClave}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-emerald-600 hover:from-purple-500 hover:to-emerald-500 text-xs font-medium text-white shadow-lg shadow-purple-500/20 disabled:opacity-50"
                >
                  {guardandoClave ? 'Guardando...' : 'Guardar Contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default VistaAdministracion;