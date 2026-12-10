import React from 'react';
import { Navigate } from 'react-router-dom';
import { normalizarRol, ROLES } from '../utils/permissions';

export default function RutaProtegidaRol({ rolesPermitidos = [], children }) {
  const token = localStorage.getItem('token');

  let usuarioGuardado = null;
  try {
    usuarioGuardado = JSON.parse(localStorage.getItem('usuario') || 'null');
  } catch {
    usuarioGuardado = null;
  }

  const rawRol =
    usuarioGuardado?.rol ??
    usuarioGuardado?.tipo_rol ??
    usuarioGuardado?.id_rol ??
    usuarioGuardado?.rol_id ??
    localStorage.getItem('rol') ??
    localStorage.getItem('user_role');

  const rolActual = normalizarRol(rawRol);

  if (!token || !rolActual) {
    return <Navigate to="/" replace />;
  }

  const permitidosNormalizados = rolesPermitidos
    .map((r) => normalizarRol(r))
    .filter((r) => r !== null);

  if (!permitidosNormalizados.includes(rolActual)) {
    return rolActual === ROLES.MIEMBRO_APOYO
      ? <Navigate to="/iniciativas" replace />
      : <Navigate to="/dashboard" replace />;
  }

  return children;
}