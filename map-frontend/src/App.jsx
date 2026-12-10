// src/App.jsx
import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Login from './views/Login';
import Dashboard from './views/Dashboard';
import DetalleProyecto from './views/DetalleProyecto';
import ListaIniciativas from './views/ListaIniciativas';
import VistaAdministracion from './views/VistaAdministracion';
import RutaProtegidaAdmin from './components/RutaProtegidaAdmin';
import RutaProtegidaRol from './components/RutaProtegidaRol';

const LayoutPrincipal = ({ children }) => {
  const location = useLocation();
  const esLogin = location.pathname === '/' || location.pathname === '/login';

  return (
    <div className="min-h-screen bg-[#0B0A0F] text-white flex flex-col">
      {!esLogin && <Navbar />}
      <main className={`flex-1 ${!esLogin ? 'pt-20' : ''}`}>
        {children}
      </main>
    </div>
  );
};

function App() {
  return (
    <LayoutPrincipal>
      <Routes>
        <Route path="/" element={<Login />} />

        {/* Dashboard: Admin (1), Líder de Proyecto (2), Analista PMO (3), Sponsor (4) y Miembro de Apoyo (5 - solo lectura) */}
        <Route
          path="/dashboard"
          element={
            <RutaProtegidaRol rolesPermitidos={[1, 2, 3, 4, 5]}>
              <Dashboard />
            </RutaProtegidaRol>
          }
        />

        {/* Portafolio de Iniciativas: Admin (1), Líder de Proyecto (2), Analista PMO (3), Sponsor (4) y Miembro de Apoyo (5 - solo lectura) */}
        <Route
          path="/iniciativas"
          element={
            <RutaProtegidaRol rolesPermitidos={[1, 2, 3, 4, 5]}>
              <ListaIniciativas />
            </RutaProtegidaRol>
          }
        />

        {/* Detalle de proyecto: Admin (1), Líder de Proyecto (2), Analista PMO (3), Sponsor (4) y Miembro de Apoyo (5 - solo lectura) */}
        <Route
          path="/proyectos/:id"
          element={
            <RutaProtegidaRol rolesPermitidos={[1, 2, 3, 4, 5]}>
              <DetalleProyecto />
            </RutaProtegidaRol>
          }
        />

        {/* Panel de Administración: SOLO Admin (1) */}
        <Route
          path="/admin"
          element={
            <RutaProtegidaAdmin>
              <VistaAdministracion />
            </RutaProtegidaAdmin>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </LayoutPrincipal>
  );
}

export default App;