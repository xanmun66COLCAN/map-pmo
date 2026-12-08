import React from 'react';
import { Navigate } from 'react-router-dom';

const RutaProtegidaAdmin = ({ children }) => {
  const token = localStorage.getItem('token');
  let usuarioLogueado = {};

  try {
    usuarioLogueado = JSON.parse(localStorage.getItem('usuario') || '{}') || {};
  } catch {
    usuarioLogueado = {};
  }

  const rolTexto = String(usuarioLogueado.rol || '').trim().toUpperCase();
  const rolNumero = Number(usuarioLogueado.rol);
  const esAdmin =
    rolNumero === 1 || rolTexto === 'ADMINISTRADOR' || rolTexto === 'ADMIN';

  if (!token) {
    return <Navigate to="/" replace />;
  }

  if (!esAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export default RutaProtegidaAdmin;