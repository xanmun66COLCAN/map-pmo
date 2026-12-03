import React, { useEffect, useMemo, useRef, useState } from 'react';
import { UserPlus, Users, Trash2, CheckCircle2, Search, X } from 'lucide-react';
import api from '../api/axiosInstance';

const ROLES_BASE_PREDETERMINADOS = [
    { id: 1, nombre_rol: 'Administrador' },
    { id: 2, nombre_rol: 'Analista PMO' },
    { id: 3, nombre_rol: 'Líder de Proyecto' },
    { id: 4, nombre_rol: 'Sponsor' },
    { id: 5, nombre_rol: 'Miembro / Apoyo' }
];

const esUsuarioAdmin = () => {
        try {
            const raw = localStorage.getItem('usuario') || localStorage.getItem('user');
            if (!raw) return false;
            const user = JSON.parse(raw);
            const rolTexto = String(
                user?.rol || user?.nombre_rol || user?.roles?.nombre_rol || ''
            ).toUpperCase();
            const rolId = Number(user?.id_rol ?? user?.rol_id ?? 0);
            return rolTexto.includes('ADMIN') || rolId === 1;
        } catch {
            return false;
        }
    };

export const GestionRecursos = ({ idProyecto, tienePrivilegios = true }) => {
    const [asignaciones, setAsignaciones] = useState([]);
    const [usuariosDisponibles, setUsuariosDisponibles] = useState([]);
    const [rolesDisponibles, setRolesDisponibles] = useState(ROLES_BASE_PREDETERMINADOS);

    const [usuarioSeleccionadoId, setUsuarioSeleccionadoId] = useState('');
    const [rolProyecto, setRolProyecto] = useState('');
    const [dedicacion, setDedicacion] = useState(100);
    const [busquedaMiembro, setBusquedaMiembro] = useState('');

    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState(null);

    // Estado del modal de alta rápida de usuario
    const [modalAbierto, setModalAbierto] = useState(false);
    const [nuevoNombre, setNuevoNombre] = useState('');
    const [nuevoCorreo, setNuevoCorreo] = useState('');
    const [nuevoRolId, setNuevoRolId] = useState('');
    const [creandoUsuario, setCreandoUsuario] = useState(false);
    const [errorModal, setErrorModal] = useState('');

    const rolInputRef = useRef(null);

    const obtenerNombreRolBase = (u) => {
        if (u?.roles?.nombre_rol) return u.roles.nombre_rol;
        if (u?.rol?.nombre_rol) return u.rol.nombre_rol;
        if (u?.nombre_rol) return u.nombre_rol;
        const match = rolesDisponibles.find((r) => Number(r.id) === Number(u?.id_rol));
        return match?.nombre_rol || 'Miembro / Apoyo';
    };

    const esAdmin = (() => {
        try {
            const raw = localStorage.getItem('usuario') || localStorage.getItem('user');
            if (!raw) return false;
            const user = JSON.parse(raw);
            const rolTexto = String(
                user?.rol || user?.nombre_rol || user?.roles?.nombre_rol || ''
            ).toUpperCase();
            const rolId = Number(user?.id_rol ?? user?.rol_id ?? 0);
            return rolTexto.includes('ADMIN') || rolId === 1;
        } catch {
            return false;
        }
    })();

    const cargarDatosRecursos = async () => {
        if (!idProyecto) return;
        setCargando(true);
        setMensaje(null);

        try {
            let dataProyectoRecursos = null;

            try {
                const resAsig = await api.get(`/recursos/proyecto/${idProyecto}`);
                dataProyectoRecursos = resAsig.data;
                const listaAsig =
                    dataProyectoRecursos?.asignaciones ||
                    dataProyectoRecursos?.data?.asignaciones ||
                    [];
                setAsignaciones(Array.isArray(listaAsig) ? listaAsig : []);
            } catch {
                setAsignaciones([]);
            }

            let listaUsuarios = [];
            let obtenidoDesdeAdmin = false;

            if (esUsuarioAdmin()) {
                try {
                    const resAdmin = await api.get('/admin/usuarios');
                    listaUsuarios =
                        resAdmin.data?.usuarios ||
                        resAdmin.data?.data?.usuarios ||
                        (Array.isArray(resAdmin.data) ? resAdmin.data : []);
                    if (Array.isArray(resAdmin.data?.roles) && resAdmin.data.roles.length > 0) {
                        setRolesDisponibles(resAdmin.data.roles);
                    }
                    obtenidoDesdeAdmin = true;
                } catch {
                    obtenidoDesdeAdmin = false;
                }
            }

            if (!obtenidoDesdeAdmin) {
                try {
                    if (!dataProyectoRecursos) {
                        const resRec = await api.get(`/recursos/proyecto/${idProyecto}`);
                        dataProyectoRecursos = resRec.data;
                    }
                    listaUsuarios =
                        dataProyectoRecursos?.usuarios ||
                        dataProyectoRecursos?.data?.usuarios ||
                        [];
                } catch (err) {
                    console.error('Error al cargar usuarios disponibles:', err);
                    setMensaje({
                        tipo: 'error',
                        texto: 'No se pudieron cargar los usuarios disponibles.'
                    });
                }
            }

            const usuariosNormalizados = Array.isArray(listaUsuarios) ? listaUsuarios : [];
            setUsuariosDisponibles(usuariosNormalizados);

            // Extraer roles únicos si vienen embebidos en los usuarios
            const extraidos = new Map();
            ROLES_BASE_PREDETERMINADOS.forEach((r) => extraidos.set(Number(r.id), r));
            usuariosNormalizados.forEach((u) => {
                const nombreRol = u?.roles?.nombre_rol || u?.rol?.nombre_rol;
                if (u?.id_rol && nombreRol) {
                    extraidos.set(Number(u.id_rol), {
                        id: Number(u.id_rol),
                        nombre_rol: nombreRol
                    });
                }
            });
            setRolesDisponibles(Array.from(extraidos.values()));
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargarDatosRecursos();
    }, [idProyecto]);

    useEffect(() => {
        if (!nuevoRolId && rolesDisponibles.length > 0) {
            const porDefecto =
                rolesDisponibles.find((r) =>
                    (r.nombre_rol || '').toLowerCase().includes('apoyo') ||
                    (r.nombre_rol || '').toLowerCase().includes('analista')
                ) || rolesDisponibles[0];
            setNuevoRolId(String(porDefecto.id));
        }
    }, [rolesDisponibles, nuevoRolId]);

    const miembrosFiltrados = useMemo(() => {
        const q = busquedaMiembro.trim().toLowerCase();
        if (!q) return usuariosDisponibles;
        return usuariosDisponibles.filter((u) => {
            const rolBase = obtenerNombreRolBase(u).toLowerCase();
            return (
                (u.nombre || '').toLowerCase().includes(q) ||
                (u.correo || '').toLowerCase().includes(q) ||
                rolBase.includes(q)
            );
        });
    }, [usuariosDisponibles, busquedaMiembro, rolesDisponibles]);

    const totalIntegrantes = asignaciones.length;
    const cargaTotalPorcentaje = asignaciones.reduce(
        (acc, item) => acc + Number(item.porcentaje_asignacion ?? 100),
        0
    );
    const cargaTotalFte = (cargaTotalPorcentaje / 100).toFixed(2);
    const capacidadPromedio =
        totalIntegrantes > 0 ? Math.round(cargaTotalPorcentaje / totalIntegrantes) : 0;

    const enfocarRolProyecto = () => {
        setTimeout(() => {
            rolInputRef.current?.focus();
            rolInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
    };

    const handleSeleccionarDesdeTabla = (usuarioId) => {
        setUsuarioSeleccionadoId(String(usuarioId));
        setMensaje(null);
        enfocarRolProyecto();
    };

    const abrirModalNuevoUsuario = () => {
        setErrorModal('');
        setNuevoNombre('');
        setNuevoCorreo('');
        setModalAbierto(true);
    };

    const cerrarModalNuevoUsuario = () => {
        if (creandoUsuario) return;
        setModalAbierto(false);
        setErrorModal('');
    };

    const handleCrearUsuarioRapido = async (e) => {
        e.preventDefault();
        setErrorModal('');

        const nombreLimpio = nuevoNombre.trim();
        const correoLimpio = nuevoCorreo.trim().toLowerCase();
        const rolNumerico = Number(nuevoRolId) || undefined;

        if (!nombreLimpio) {
            setErrorModal('Ingresa el nombre completo del integrante.');
            return;
        }
        if (!correoLimpio || !correoLimpio.includes('@')) {
            setErrorModal('Ingresa un correo electrónico válido.');
            return;
        }

        setCreandoUsuario(true);
        try {
            const res = await api.post('/admin/usuarios', {
                nombre: nombreLimpio,
                correo: correoLimpio,
                id_rol: rolNumerico,
                rol_id: rolNumerico
            });

            const creado =
                res.data?.usuario ||
                res.data?.data?.usuario ||
                res.data?.data ||
                res.data;

            if (!creado?.id) {
                throw new Error('La respuesta no incluyó el usuario creado.');
            }

            const rolSeleccionadoObj = rolesDisponibles.find(
                (r) => Number(r.id) === Number(creado.id_rol ?? rolNumerico)
            );

            const usuarioListo = {
                ...creado,
                roles: creado.roles || (rolSeleccionadoObj ? { nombre_rol: rolSeleccionadoObj.nombre_rol } : null)
            };

            setUsuariosDisponibles((prev) => {
                const sinDuplicado = prev.filter((u) => Number(u.id) !== Number(usuarioListo.id));
                return [usuarioListo, ...sinDuplicado];
            });

            setUsuarioSeleccionadoId(String(usuarioListo.id));
            setModalAbierto(false);
            setMensaje({
                tipo: 'ok',
                texto: `Usuario "${usuarioListo.nombre}" creado y seleccionado. Completa su rol en el proyecto para asignarlo.`
            });
            enfocarRolProyecto();
        } catch (err) {
            console.error('Error al crear usuario rápido:', err);
            setErrorModal(
                err?.response?.data?.error ||
                    err?.response?.data?.message ||
                    'No se pudo crear el usuario en /admin/usuarios.'
            );
        } finally {
            setCreandoUsuario(false);
        }
    };

    const handleAsignarRecurso = async (e) => {
        e.preventDefault();
        setMensaje(null);

        if (!usuarioSeleccionadoId) {
            setMensaje({ tipo: 'error', texto: 'Selecciona un miembro del equipo.' });
            return;
        }
        if (!rolProyecto.trim()) {
            setMensaje({ tipo: 'error', texto: 'Indica el rol en el proyecto.' });
            return;
        }

        setGuardando(true);
        try {
            const res = await api.post(`/recursos/proyecto/${idProyecto}`, {
                usuario_id: Number(usuarioSeleccionadoId),
                rol: rolProyecto.trim(),
                porcentaje_asignacion: Number(dedicacion) || 100
            });

            if (res.data?.success && res.data?.data) {
                setAsignaciones((prev) => [res.data.data, ...prev]);
                setUsuarioSeleccionadoId('');
                setRolProyecto('');
                setDedicacion(100);
                setMensaje({ tipo: 'ok', texto: 'Integrante asignado al proyecto correctamente.' });
            }
        } catch (err) {
            console.error('Error al asignar recurso:', err);
            setMensaje({
                tipo: 'error',
                texto: err?.response?.data?.error || 'No se pudo asignar el recurso.'
            });
        } finally {
            setGuardando(false);
        }
    };

    const handleEliminarAsignacion = async (asignacionId) => {
        try {
            await api.delete(`/recursos/${asignacionId}`);
            setAsignaciones((prev) => prev.filter((item) => item.id !== asignacionId));
        } catch (err) {
            console.error('Error al quitar asignación:', err);
            setMensaje({ tipo: 'error', texto: 'No se pudo quitar el integrante del proyecto.' });
        }
    };

    return (
        <div className="space-y-6">
            {/* Métricas de Equipo y Recursos */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#13111C] border border-[#2D2845] rounded-xl p-4">
                    <p className="text-xs text-slate-400">Total Integrantes</p>
                    <p className="text-2xl font-black text-white mt-1">{totalIntegrantes}</p>
                </div>
                <div className="bg-[#13111C] border border-[#2D2845] rounded-xl p-4">
                    <p className="text-xs text-slate-400">Carga Total de Tiempo (FTE Sum)</p>
                    <p className="text-2xl font-black text-emerald-400 mt-1">{cargaTotalFte} FTE</p>
                </div>
                <div className="bg-[#13111C] border border-[#2D2845] rounded-xl p-4">
                    <p className="text-xs text-slate-400">Capacidad Promedio / Integrante</p>
                    <p className="text-2xl font-black text-purple-400 mt-1">{capacidadPromedio}%</p>
                </div>
            </div>

            {mensaje && (
                <div
                    className={`p-3 rounded-lg text-xs font-medium border ${
                        mensaje.tipo === 'ok'
                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                            : 'bg-red-950/40 border-red-500/40 text-red-300'
                    }`}
                >
                    {mensaje.texto}
                </div>
            )}

            {/* Formulario Asignar Nuevo Integrante */}
            {tienePrivilegios && (
                <form
                    onSubmit={handleAsignarRecurso}
                    className="bg-[#13111C] border border-[#2D2845] rounded-xl p-5 shadow-xl space-y-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <UserPlus size={16} className="text-[#A855F7]" />
                            Asignar Nuevo Integrante
                        </h3>
                        {esAdmin && (
                            <button
                                type="button"
                                onClick={abrirModalNuevoUsuario}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0B0A0F] hover:bg-purple-950/40 text-purple-300 border border-[#2D2845] hover:border-[#A855F7]/50 transition-colors cursor-pointer"
                            >
                                <UserPlus size={13} />
                                Nuevo usuario
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs text-slate-400 mb-1">Miembro del Equipo</label>
                            <select
                                value={usuarioSeleccionadoId}
                                onChange={(e) => setUsuarioSeleccionadoId(e.target.value)}
                                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#A855F7]"
                            >
                                <option value="">Seleccionar Usuario...</option>
                                {usuariosDisponibles.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.nombre} ({u.correo}) — {obtenerNombreRolBase(u)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">Rol en el Proyecto</label>
                            <input
                                ref={rolInputRef}
                                type="text"
                                value={rolProyecto}
                                onChange={(e) => setRolProyecto(e.target.value)}
                                placeholder="Ej. Lead Developer, QA, Scrum Master"
                                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#A855F7]"
                            />
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">Dedicación (%)</label>
                            <input
                                type="number"
                                min={1}
                                max={100}
                                value={dedicacion}
                                onChange={(e) => setDedicacion(Number(e.target.value))}
                                className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#A855F7]"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={guardando}
                            className="bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-lg transition-all cursor-pointer"
                        >
                            {guardando ? 'Asignando...' : 'Asignar Recurso'}
                        </button>
                    </div>
                </form>
            )}

            {/* Tabla Equipo Asignado al Proyecto */}
            <div className="bg-[#13111C] border border-[#2D2845] rounded-xl p-5 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Users size={16} className="text-emerald-400" />
                        Equipo Asignado al Proyecto
                    </h3>
                    <span className="text-xs text-slate-400">{totalIntegrantes}</span>
                </div>

                {cargando ? (
                    <p className="text-xs text-slate-400 py-4">Cargando equipo...</p>
                ) : asignaciones.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">
                        Aún no hay recursos o integrantes asignados a este proyecto.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-[#2D2845] text-slate-400 uppercase">
                                    <th className="py-2.5 px-3">Nombre / Usuario</th>
                                    <th className="py-2.5 px-3">Rol en Proyecto</th>
                                    <th className="py-2.5 px-3">Dedicación</th>
                                    <th className="py-2.5 px-3">Fecha Asignación</th>
                                    {tienePrivilegios && <th className="py-2.5 px-3 text-right">Acciones</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#2D2845]/60">
                                {asignaciones.map((asig) => (
                                    <tr key={asig.id} className="hover:bg-white/[0.02]">
                                        <td className="py-2.5 px-3">
                                            <div className="font-semibold text-white">{asig.usuario?.nombre}</div>
                                            <div className="text-[11px] text-slate-400">{asig.usuario?.correo}</div>
                                        </td>
                                        <td className="py-2.5 px-3 text-purple-300 font-medium">
                                            {asig.rol || 'Apoyo'}
                                        </td>
                                        <td className="py-2.5 px-3 text-emerald-400 font-bold">
                                            {asig.porcentaje_asignacion ?? 100}%
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-400">
                                            {asig.fecha_desde
                                                ? new Date(asig.fecha_desde).toLocaleDateString('es-ES')
                                                : asig.created_at
                                                ? new Date(asig.created_at).toLocaleDateString('es-ES')
                                                : '—'}
                                        </td>
                                        {tienePrivilegios && (
                                            <td className="py-2.5 px-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => handleEliminarAsignacion(asig.id)}
                                                    className="text-red-400 hover:text-red-300 p-1.5 rounded-lg hover:bg-red-950/30 transition-colors cursor-pointer"
                                                    title="Quitar integrante"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Tabla Miembros del Equipo Disponibles */}
            <div className="bg-[#13111C] border border-[#2D2845] rounded-xl p-5 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <CheckCircle2 size={16} className="text-[#A855F7]" />
                            Miembros del Equipo Disponibles
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Todos los usuarios registrados disponibles para apoyar la ejecución del proyecto.
                        </p>
                    </div>

                    <div className="relative w-full sm:w-64">
                        <Search
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            type="text"
                            value={busquedaMiembro}
                            onChange={(e) => setBusquedaMiembro(e.target.value)}
                            placeholder="Buscar miembro o rol..."
                            className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#A855F7]"
                        />
                    </div>
                </div>

                {cargando ? (
                    <p className="text-xs text-slate-400 py-4">Cargando miembros disponibles...</p>
                ) : miembrosFiltrados.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">No hay miembros que coincidan con la búsqueda.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-[#2D2845] text-slate-400 uppercase">
                                    <th className="py-2.5 px-3">Miembro</th>
                                    <th className="py-2.5 px-3">Correo</th>
                                    <th className="py-2.5 px-3">Rol / Área</th>
                                    <th className="py-2.5 px-3">Estado en Proyecto</th>
                                    {tienePrivilegios && <th className="py-2.5 px-3 text-right">Acción</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#2D2845]/60">
                                {miembrosFiltrados.map((miembro) => {
                                    const yaAsignado = asignaciones.some(
                                        (a) => a.usuario_id === miembro.id
                                    );
                                    return (
                                        <tr key={miembro.id} className="hover:bg-white/[0.02]">
                                            <td className="py-2.5 px-3 font-semibold text-white">
                                                {miembro.nombre}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-300">{miembro.correo}</td>
                                            <td className="py-2.5 px-3 text-purple-300">
                                                {obtenerNombreRolBase(miembro)}
                                            </td>
                                            <td className="py-2.5 px-3">
                                                {yaAsignado ? (
                                                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                                        Asignado
                                                    </span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-800 text-slate-300 border border-slate-700">
                                                        Disponible
                                                    </span>
                                                )}
                                            </td>
                                            {tienePrivilegios && (
                                                <td className="py-2.5 px-3 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSeleccionarDesdeTabla(miembro.id)}
                                                        className="px-3 py-1 rounded-lg text-xs font-semibold bg-[#A855F7]/20 hover:bg-[#A855F7]/35 text-[#A855F7] border border-[#A855F7]/40 transition-colors cursor-pointer"
                                                    >
                                                        Seleccionar
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Modal Alta Rápida de Usuario */}
            {modalAbierto && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
                    <div className="w-full max-w-md bg-[#13111C] border border-[#2D2845] rounded-xl p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-[#2D2845] pb-3">
                            <h4 className="text-sm font-bold text-white flex items-center gap-2">
                                <UserPlus size={16} className="text-[#A855F7]" />
                                Crear Nuevo Usuario en el Sistema
                            </h4>
                            <button
                                type="button"
                                onClick={cerrarModalNuevoUsuario}
                                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {errorModal && (
                            <div className="p-2.5 rounded-lg text-xs bg-red-950/40 border border-red-500/40 text-red-300">
                                {errorModal}
                            </div>
                        )}

                        <form onSubmit={handleCrearUsuarioRapido} className="space-y-3.5">
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Nombre completo</label>
                                <input
                                    type="text"
                                    value={nuevoNombre}
                                    onChange={(e) => setNuevoNombre(e.target.value)}
                                    placeholder="Ej. Laura Restrepo"
                                    className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#A855F7]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Correo electrónico</label>
                                <input
                                    type="email"
                                    value={nuevoCorreo}
                                    onChange={(e) => setNuevoCorreo(e.target.value)}
                                    placeholder="laura.restrepo@map-pmo.com"
                                    className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#A855F7]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Rol / Área base</label>
                                <select
                                    value={nuevoRolId}
                                    onChange={(e) => setNuevoRolId(e.target.value)}
                                    className="w-full bg-[#0B0A0F] border border-[#2D2845] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#A855F7]"
                                >
                                    {rolesDisponibles.map((rol) => (
                                        <option key={rol.id} value={rol.id}>
                                            {rol.nombre_rol}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={cerrarModalNuevoUsuario}
                                    disabled={creandoUsuario}
                                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B0A0F] text-slate-300 border border-[#2D2845] hover:text-white cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={creandoUsuario}
                                    className="px-4 py-2 rounded-lg text-xs font-bold bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-50 text-white transition-colors cursor-pointer"
                                >
                                    {creandoUsuario ? 'Creando...' : 'Crear y seleccionar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GestionRecursos;