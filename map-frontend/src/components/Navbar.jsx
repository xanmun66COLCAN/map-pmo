import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, LogOut, Bell, Shield } from 'lucide-react';
import logoMapPmo from '../assets/logo-map-pmo.png';
import { obtenerPermisosPorRol } from '../utils/permissions';

const API_URL = import.meta.env.VITE_API_URL || '';

function formatearTiempoRelativo(fechaIso) {
  if (!fechaIso) return '';
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return '';

  const diffSegundos = Math.max(0, Math.floor((Date.now() - fecha.getTime()) / 1000));
  if (diffSegundos < 60) return 'Hace un momento';

  const minutos = Math.floor(diffSegundos / 60);
  if (minutos < 60) return `Hace ${minutos} min`;

  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `Hace ${horas} h`;

  const dias = Math.floor(horas / 24);
  if (dias < 7) return `Hace ${dias} d`;

  return fecha.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
  });
}

const Navbar = () => {
  const navigate = useNavigate();
  const notifContainerRef = useRef(null);

  const [showNotifications, setShowNotifications] = useState(false);
  const [notificaciones, setNotificaciones] = useState([]);
  const [cargandoNotif, setCargandoNotif] = useState(false);

  let usuarioLogueado = {};
  try {
    usuarioLogueado = JSON.parse(localStorage.getItem('usuario') || '{}') || {};
  } catch {
    usuarioLogueado = {};
  }

  const nombreUsuario = usuarioLogueado.nombre || 'Usuario';
  const rolCrudo =
    usuarioLogueado.rol ??
    usuarioLogueado.tipo_rol ??
    usuarioLogueado.id_rol ??
    usuarioLogueado.rol_id ??
    localStorage.getItem('rol') ??
    localStorage.getItem('user_role');

  const permisos = obtenerPermisosPorRol(rolCrudo);

  const obtenerHeaders = useCallback(() => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, []);

  const cargarNotificaciones = useCallback(async (mostrarCarga = false) => {
    try {
      if (mostrarCarga) setCargandoNotif(true);
      const res = await fetch(`${API_URL}/api/notificaciones`, {
        headers: obtenerHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return;

      const data = await res.json();
      const lista = Array.isArray(data) ? data : data.notificaciones || [];
      setNotificaciones(lista);
    } catch (error) {
      console.error('Error al cargar notificaciones:', error);
    } finally {
      if (mostrarCarga) setCargandoNotif(false);
    }
  }, [obtenerHeaders]);

  useEffect(() => {
    cargarNotificaciones(true);

    const intervalo = window.setInterval(() => {
      cargarNotificaciones(false);
    }, 45000);

    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        cargarNotificaciones(false);
      }
    };

    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [cargarNotificaciones]);

  useEffect(() => {
    if (!showNotifications) return;

    const alHacerClicFuera = (event) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(event.target)
      ) {
        setShowNotifications(false);
      }
    };

    document.addEventListener('mousedown', alHacerClicFuera);
    return () => document.removeEventListener('mousedown', alHacerClicFuera);
  }, [showNotifications]);

  const handleCerrarSesion = () => {
    localStorage.removeItem('usuario');
    localStorage.removeItem('token');
    navigate('/');
  };

  const marcarUnaComoLeida = async (notif) => {
    if (!notif.leida) {
      setNotificaciones((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, leida: true } : n))
      );

      try {
        await fetch(`${API_URL}/api/notificaciones/${notif.id}/leer`, {
          method: 'PATCH',
          headers: obtenerHeaders(),
          credentials: 'include',
        });
      } catch (error) {
        console.error('Error al marcar notificación como leída:', error);
      }
    }
  };

  const marcarComoLeidas = async () => {
    if (!notificaciones.some((n) => !n.leida)) return;

    setNotificaciones((prev) => prev.map((n) => ({ ...n, leida: true })));

    try {
      await fetch(`${API_URL}/api/notificaciones/leer-todas`, {
        method: 'PATCH',
        headers: obtenerHeaders(),
        credentials: 'include',
      });
    } catch (error) {
      console.error('Error al marcar todas como leídas:', error);
    }
  };

  const hayNoLeidas = notificaciones.some((n) => !n.leida);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-r from-[#13111C] via-[#1a1326] to-[#111c16] backdrop-blur-md border-b-2 border-purple-500/40 shadow-[0_4px_25px_rgba(168,85,247,0.18)] px-6 py-3">
      <div className="max-w-7xl mx-auto flex justify-between items-center">

        {/* LOGO, TÍTULO Y ESLOGAN */}
        <div className="flex items-center gap-4 cursor-pointer group" onClick={() => navigate('/dashboard')}>
          <img
            src={logoMapPmo}
            alt="MAP PMO Logo"
            className="w-32 h-16 object-contain drop-shadow-[0_0_12px_rgba(34,197,94,0.4)] group-hover:drop-shadow-[0_0_16px_rgba(168,85,247,0.6)] transition-all duration-300"
          />
          <div>
            <div className="flex items-center gap-2.5">
              {/* Indicador de Estado Activo */}
              <span
                title="Database connected and online"
                className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-medium border cursor-help transition-all bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                Database Live
              </span>
            </div>

            <p className="text-[10px] text-[#22C55E]/90 uppercase tracking-widest font-semibold italic mt-0.5">
              “From Ideas to Impact.”
            </p>
          </div>
        </div>

        {/* ACCIONES DE USUARIO Y UTILIDADES */}
        <div className="flex items-center gap-3">

          {/* BOTÓN DE ADMINISTRACIÓN CONDICIONADO AL ROL */}
          {permisos.puedeVerAdministracion && (
            <button
              onClick={() => navigate('/admin')}
              title="Panel de Administración"
              className="p-2 text-gray-400 hover:text-white bg-[#0B0A0F]/80 border border-[#2D2845] hover:border-purple-500/30 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4 text-purple-400" />
              <span className="hidden lg:inline text-xs font-medium text-purple-300">Admin</span>
            </button>
          )}

          {/* Campana de Notificaciones con Desplegable */}
          <div ref={notifContainerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                const abrir = !showNotifications;
                setShowNotifications(abrir);
                if (abrir) cargarNotificaciones(false);
              }}
              title="Notificaciones"
              className="relative p-2 text-gray-400 hover:text-white bg-[#0B0A0F]/80 border border-[#2D2845] hover:border-purple-500/30 rounded-lg transition-colors"
            >
              <Bell className="w-4 h-4 text-purple-400" />
              {hayNoLeidas && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#22C55E] rounded-full"></span>
              )}
            </button>

            {/* Panel Desplegable */}
            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#13111C] border border-purple-500/40 rounded-xl shadow-2xl py-3 px-4 z-50">
                <div className="flex justify-between items-center mb-3 border-b border-purple-500/20 pb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">Notificaciones</h3>
                  <button
                    type="button"
                    onClick={marcarComoLeidas}
                    disabled={!hayNoLeidas}
                    className="text-[10px] text-purple-400 cursor-pointer hover:underline disabled:opacity-40 disabled:cursor-not-allowed bg-transparent border-none"
                  >
                    Marcar leídas
                  </button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {cargandoNotif && notificaciones.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-4">Cargando notificaciones...</p>
                  ) : notificaciones.length > 0 ? (
                    notificaciones.map((n) => {
                      const sinLeer = !n.leida;
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => marcarUnaComoLeida(n)}
                          className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors ${
                            sinLeer
                              ? 'bg-[#0B0A0F] border-purple-500/30 text-gray-200'
                              : 'bg-[#0B0A0F]/50 border-purple-500/10 text-gray-400'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className={`font-semibold ${sinLeer ? 'text-white' : 'text-gray-300'}`}>
                              {n.titulo}
                            </p>
                            {sinLeer && (
                              <span className="mt-1 w-2 h-2 rounded-full bg-[#22C55E] shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-gray-300/90 leading-snug">{n.mensaje}</p>
                          <div className="mt-1.5 flex items-center justify-between text-[9px] text-purple-400/75">
                            <span className="uppercase tracking-wider">{n.tipo || 'general'}</span>
                            <span>{formatearTiempoRelativo(n.creadoEn)}</span>
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-gray-400 text-center py-4">No hay notificaciones nuevas</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Tarjeta de Usuario */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-gray-300 bg-[#0B0A0F]/80 border border-purple-500/30 px-3.5 py-2 rounded-lg shadow-[inset_0_0_10px_rgba(168,85,247,0.05)]">
            <User className="w-4 h-4 text-[#22C55E]" />
            <span>
              Welcome, <strong className="text-white">{nombreUsuario}</strong>
            </span>
          </div>

          {/* Botón de Cerrar Sesión */}
          <button
            type="button"
            onClick={handleCerrarSesion}
            title="Sign out"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-red-400 bg-[#0B0A0F]/80 border border-[#2D2845] hover:border-red-500/30 px-3 py-2 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>

      </div>
    </header>
  );
};

export default Navbar;