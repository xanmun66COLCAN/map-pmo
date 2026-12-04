import React from 'react';
import logoMapPmo from "../assets/logo-map-pmo.png";

const LogoMarca = ({ className = "", conTexto = true }) => {
  return (
    <div className={`flex items-center gap-3.5 select-none ${className}`}>
      {/* Contenedor sin bordes, solo el logo 50% más grande y su brillo */}
      <div className="relative flex items-center justify-center flex-shrink-0">
        {/* Halo de luz neón de fondo ajustado al nuevo tamaño */}
        <div className="absolute inset-0 bg-[#A855F7]/35 blur-xl rounded-full pointer-events-none -z-10"></div>
        
        {/* Logo ampliado 50% (w-20 h-20) */}
        <img 
          src={logoMapPmo} 
          alt="MAP PMO Logo" 
          className="w-40 h-40 object-contain drop-shadow-[0_0_15px_rgba(168,85,247,0.8)] transition-transform duration-300 hover:scale-105"
        />
      </div>
    </div>
  );
};

export default LogoMarca;