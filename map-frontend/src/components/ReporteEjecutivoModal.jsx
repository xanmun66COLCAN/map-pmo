import React from 'react';
import {
  FileDown,
  X,
  AlertTriangle,
  CheckCircle2,
  Users,
  ClipboardList,
  Target,
  BarChart3,
  CalendarClock,
} from 'lucide-react';

function parsearFecha(valor) {
  if (!valor) return null;
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? null : valor;
  }
  const texto = String(valor).trim();
  if (!texto) return null;

  const soloFechaMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (soloFechaMatch) {
    const [, y, m, d] = soloFechaMatch;
    const fechaLocal = new Date(Number(y), Number(m) - 1, Number(d));
    return Number.isNaN(fechaLocal.getTime()) ? null : fechaLocal;
  }

  const fecha = new Date(texto);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function calcularAvancePorTiempo(fechaInicioRaw, fechaFinRaw) {
  const inicio = parsearFecha(fechaInicioRaw);
  const fin = parsearFecha(fechaFinRaw);
  if (!inicio || !fin) return 0;

  const inicioMs = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
  const finMs = Date.UTC(fin.getFullYear(), fin.getMonth(), fin.getDate());
  if (finMs <= inicioMs) return 0;

  const ahora = new Date();
  const hoyMs = Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

  const porcentaje = ((hoyMs - inicioMs) / (finMs - inicioMs)) * 100;
  return Math.round(Math.min(Math.max(porcentaje, 0), 100));
}

function formatearFecha(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return 'N/A';
  const fecha = parsearFecha(valor);
  if (!fecha) return String(valor);
  return fecha.toLocaleDateString('es-CO');
}

function formatearFechaHora(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return 'N/A';
  const fecha = parsearFecha(valor);
  if (!fecha) return String(valor);
  const texto = String(valor);
  const tieneHora = texto.includes('T') || texto.includes(':') || texto.includes(' ');
  return tieneHora
    ? fecha.toLocaleString('es-CO', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : fecha.toLocaleDateString('es-CO');
}

function formatearMoneda(valor) {
  const num = Number(valor || 0);
  return `$${num.toLocaleString('es-CO')}`;
}

function resolverArreglo(candidatos = []) {
  for (const item of candidatos) {
    if (Array.isArray(item) && item.length > 0) {
      return item;
    }
  }
  for (const item of candidatos) {
    if (Array.isArray(item)) {
      return item;
    }
  }
  return [];
}

function obtenerFechaComite(comite) {
  if (!comite || typeof comite !== 'object') return null;

  const candidatos = [
    comite.fechaHora,
    comite.fecha_hora,
    comite.fechaComite,
    comite.fecha_comite,
    comite.fechaProgramada,
    comite.fecha_programada,
    comite.fechaReunion,
    comite.fecha_reunion,
    comite.fecha,
    comite.creadoEn,
    comite.creado_en,
    comite.createdAt,
    comite.created_at,
  ];

  for (const valor of candidatos) {
    if (valor !== undefined && valor !== null && String(valor).trim() !== '') {
      return valor;
    }
  }

  return null;
}

function obtenerTituloComite(comite) {
  if (!comite || typeof comite !== 'object') return 'Comité de Seguimiento';
  return (
    comite.titulo ||
    comite.nombreComite ||
    comite.nombre_comite ||
    comite.nombre ||
    comite.asunto ||
    comite.tipo ||
    'Comité de Seguimiento'
  );
}

function resolverUltimoYSiguienteComite(comites = []) {
  if (!Array.isArray(comites) || comites.length === 0) {
    return { ultimoComite: null, siguienteComite: null };
  }

  const ahora = Date.now();

  const conFecha = comites
    .map((c, idx) => ({
      raw: c,
      idx,
      ts: parsearFecha(obtenerFechaComite(c))?.getTime() ?? null,
    }))
    .sort((a, b) => {
      if (a.ts === null && b.ts === null) return a.idx - b.idx;
      if (a.ts === null) return 1;
      if (b.ts === null) return -1;
      return a.ts - b.ts;
    });

  const validos = conFecha.filter((item) => item.ts !== null);

  if (validos.length === 0) {
    return {
      ultimoComite: conFecha[0]?.raw ?? null,
      siguienteComite: conFecha[1]?.raw ?? null,
    };
  }

  const pasados = validos.filter((item) => item.ts <= ahora);
  const futuros = validos.filter((item) => item.ts > ahora);

  const ultimoComite =
    pasados.length > 0
      ? pasados[pasados.length - 1].raw
      : validos[0].raw;

  const siguienteComite =
    futuros.length > 0
      ? futuros[0].raw
      : pasados.length > 1
        ? null
        : validos[validos.length - 1].raw;

  return { ultimoComite, siguienteComite };
}

function TarjetaComite({ tituloEtiqueta, comite, acento = 'purple' }) {
  const esSiguiente = acento === 'green';

  if (!comite) {
    return (
      <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 print:bg-white print:border-slate-300">
        <span
          className={`block text-[10px] font-bold uppercase tracking-wider ${
            esSiguiente
              ? 'text-[#22C55E] print:text-emerald-800'
              : 'text-[#C084FC] print:text-purple-900'
          }`}
        >
          {tituloEtiqueta}
        </span>
        <p className="text-xs text-slate-400 italic mt-2 print:text-slate-600">
          No hay comité registrado en esta categoría.
        </p>
      </div>
    );
  }

  const fechaRaw = obtenerFechaComite(comite);
  const titulo = obtenerTituloComite(comite);
  const etiquetaTipo = comite.estado || comite.tipo || 'Programado';
  const descripcion = comite.descripcion || comite.acuerdos || comite.notas || null;

  return (
    <div
      className={`rounded-xl border p-4 print:bg-white print:border-slate-300 ${
        esSiguiente
          ? 'border-[#22C55E]/35 bg-[#1A1726]'
          : 'border-[#A855F7]/35 bg-[#1A1726]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className={`text-[10px] font-bold uppercase tracking-wider ${
            esSiguiente
              ? 'text-[#22C55E] print:text-emerald-800'
              : 'text-[#C084FC] print:text-purple-900'
          }`}
        >
          {tituloEtiqueta}
        </span>
        <span className="rounded-md bg-[#0B0A0F] border border-[#2D2845] px-2 py-0.5 text-[10px] font-semibold text-slate-300 print:bg-slate-100 print:text-slate-800 print:border-slate-300">
          {etiquetaTipo}
        </span>
      </div>

      <h4 className="text-xs font-bold text-white print:text-slate-900">{titulo}</h4>

      <p className="text-[11px] font-mono text-slate-300 mt-1 print:text-slate-700">
        Fecha: {formatearFechaHora(fechaRaw)}
      </p>

      {comite.responsable && (
        <p className="text-[11px] text-slate-400 mt-1 print:text-slate-600">
          <strong className="text-slate-200 print:text-slate-800">Responsable:</strong>{' '}
          {comite.responsable}
        </p>
      )}

      {descripcion && (
        <p className="text-[11px] text-slate-300 mt-2 pt-2 border-t border-[#2D2845]/70 whitespace-pre-line print:border-slate-200 print:text-slate-700">
          <strong className="text-slate-200 print:text-slate-800">Descripción:</strong>{' '}
          {descripcion}
        </p>
      )}
    </div>
  );
}

export default function ReporteEjecutivoModal({
  proyecto,
  bitacora = [],
  kpis = [],
  indicadores = [],
  recursos = [],
  asignaciones = [],
  equipo = [],
  comites = [],
  reuniones = [],
  onClose,
}) {
  if (!proyecto) return null;

  const presupuesto = Number(proyecto.presupuesto ?? proyecto.presupuesto_estimado ?? 0);
  const costoReal = Number(proyecto.costo_real ?? 0);
  const variacion = presupuesto - costoReal;
  const sobrePresupuesto = costoReal > presupuesto;
  const avance = calcularAvancePorTiempo(proyecto.fecha_inicio, proyecto.fecha_fin);

  const listaKpis = resolverArreglo([
    kpis,
    indicadores,
    proyecto.kpis,
    proyecto.indicadores,
    proyecto.metricas,
  ]);

  const listaRecursos = resolverArreglo([
    recursos,
    asignaciones,
    equipo,
    proyecto.asignaciones,
    proyecto.recursos,
    proyecto.equipo,
    proyecto.miembros,
  ]);

  const listaBitacora = resolverArreglo([
    bitacora,
    proyecto.bitacoras,
    proyecto.bitacora,
    proyecto.seguimientos,
  ]);

  const listaComites = resolverArreglo([
    comites,
    reuniones,
    proyecto.comites,
    proyecto.reuniones,
  ]);

  const { ultimoComite, siguienteComite } = resolverUltimoYSiguienteComite(listaComites);

  const handleGenerarPdf = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="w-full max-w-5xl rounded-2xl border border-[#2D2845] bg-[#13111C] text-slate-100 shadow-2xl overflow-hidden print:max-w-none print:border-none print:bg-white print:text-slate-900 print:shadow-none">

        {/* Barra superior: Generar Reporte PDF y Cerrar Pestaña */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#0B0A0F] border-b border-[#2D2845] print:hidden">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#22C55E]">
              MAP PMO · Auditoría y Seguimiento
            </p>
            <h2 className="text-base font-bold text-white">Reporte Ejecutivo de Iniciativa</h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleGenerarPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-[#22C55E] hover:bg-[#1eb355] px-4 py-2 text-xs font-bold text-[#0B0A0F] transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Generar Reporte PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2D2845] bg-[#13111C] hover:bg-[#1A1726] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Cerrar Pestaña</span>
            </button>
          </div>
        </div>

        {/* Cuerpo del reporte */}
        <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-5 print:space-y-5">

          {/* Encabezado del proyecto */}
          <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-5 print:bg-white print:border-slate-300">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-md bg-[#A855F7]/15 border border-[#A855F7]/40 px-2.5 py-0.5 font-mono text-xs font-bold text-[#C084FC] print:text-purple-900 print:bg-purple-50 print:border-purple-300">
                    {proyecto.codigo || `INIC-${proyecto.id}`}
                  </span>
                  <span className="rounded-md bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-xs font-semibold text-slate-200 print:text-slate-800 print:bg-slate-100 print:border-slate-300">
                    {proyecto.estado || 'En_Proceso'}
                  </span>
                </div>
                <h1 className="text-xl font-bold text-white print:text-slate-900">
                  {proyecto.nombre || proyecto.titulo}
                </h1>
                <p className="text-xs text-slate-300 leading-relaxed print:text-slate-700">
                  {proyecto.descripcion || 'Sin descripción registrada.'}
                </p>
              </div>

              <div className="text-right text-xs text-slate-400 print:text-slate-600 print:text-left">
                <div>Fecha de emisión</div>
                <div className="font-semibold text-slate-200 print:text-slate-900">
                  {new Date().toLocaleDateString('es-CO')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5 pt-4 border-t border-[#2D2845] print:border-slate-200">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 print:text-slate-500">
                  Project Manager
                </span>
                <span className="text-xs font-semibold text-white print:text-slate-900">
                  {proyecto.project_manager || 'Sin asignar'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 print:text-slate-500">
                  Líder / Solicitante
                </span>
                <span className="text-xs font-semibold text-white print:text-slate-900">
                  {proyecto.lider_proyecto || proyecto.solicitante?.nombre || 'N/A'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 print:text-slate-500">
                  Departamento
                </span>
                <span className="text-xs font-semibold text-white print:text-slate-900">
                  {proyecto.departamento || proyecto.area || 'General'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 print:text-slate-500">
                  Puntaje Multicriterio
                </span>
                <span className="text-xs font-bold text-[#A855F7] print:text-purple-900">
                  {proyecto.puntaje_global !== undefined && proyecto.puntaje_global !== null
                    ? `${proyecto.puntaje_global} / 10`
                    : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          {/* 1. Estado de avance y presupuesto */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 print:text-slate-800">
              <BarChart3 className="w-4 h-4 text-[#22C55E]" />
              <span>Estado de Avance y Ejecución Presupuestal</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 print:bg-white print:border-slate-300">
                <span className="text-[11px] text-slate-400 print:text-slate-600">Presupuesto Planificado</span>
                <p className="text-lg font-mono font-bold text-white mt-1 print:text-slate-900">
                  {formatearMoneda(presupuesto)}
                </p>
                <span className="block text-[11px] text-slate-400 mt-1 print:text-slate-600">
                  Variación disponible: {formatearMoneda(variacion)}
                </span>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  sobrePresupuesto
                    ? 'border-rose-500/40 bg-rose-950/20 print:bg-rose-50 print:border-rose-300'
                    : 'border-[#2D2845] bg-[#1A1726] print:bg-white print:border-slate-300'
                }`}
              >
                <span className="text-[11px] text-slate-400 print:text-slate-600">Costo Real Ejecutado</span>
                <p
                  className={`text-lg font-mono font-bold mt-1 ${
                    sobrePresupuesto
                      ? 'text-rose-400 print:text-rose-700'
                      : 'text-[#22C55E] print:text-emerald-800'
                  }`}
                >
                  {formatearMoneda(costoReal)}
                </p>
                {sobrePresupuesto ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 mt-1 print:text-rose-700">
                    <AlertTriangle className="w-3.5 h-3.5" /> Excede el presupuesto planificado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 mt-1 print:text-slate-600">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" /> Dentro del presupuesto
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 print:bg-white print:border-slate-300">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 print:text-slate-600">Estado de Avance</span>
                  <span className="text-sm font-mono font-bold text-[#22C55E] print:text-slate-900">
                    {avance}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#0B0A0F] overflow-hidden mt-2 border border-[#2D2845] print:bg-slate-200 print:border-slate-300">
                  <div className="h-full bg-[#22C55E]" style={{ width: `${avance}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 mt-2 print:text-slate-600">
                  <span>Inicio: {formatearFecha(proyecto.fecha_inicio)}</span>
                  <span>Fin: {formatearFecha(proyecto.fecha_fin)}</span>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Último y Siguiente Comité */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 print:text-slate-800">
              <CalendarClock className="w-4 h-4 text-[#A855F7]" />
              <span>Gobernanza · Último y Siguiente Comité ({listaComites.length})</span>
            </div>

            {listaComites.length === 0 ? (
              <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 text-xs text-slate-400 print:bg-white print:border-slate-300 print:text-slate-600">
                No hay comités registrados para este proyecto.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <TarjetaComite
                  tituloEtiqueta="Último Comité"
                  comite={ultimoComite}
                  acento="purple"
                />
                <TarjetaComite
                  tituloEtiqueta="Siguiente Comité"
                  comite={siguienteComite}
                  acento="green"
                />
              </div>
            )}
          </section>

          {/* 3. Indicadores Clave (KPIs) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 print:text-slate-800">
              <Target className="w-4 h-4 text-[#A855F7]" />
              <span>Indicadores Clave (KPIs) ({listaKpis.length})</span>
            </div>

            {listaKpis.length === 0 ? (
              <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 text-xs text-slate-400 print:bg-white print:border-slate-300 print:text-slate-600">
                No hay indicadores clave (KPIs) registrados para este proyecto.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#2D2845] bg-[#1A1726] print:bg-white print:border-slate-300">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0B0A0F] text-[10px] uppercase text-slate-400 border-b border-[#2D2845] print:bg-slate-100 print:text-slate-700 print:border-slate-300">
                    <tr>
                      <th className="px-4 py-3">Indicador Clave</th>
                      <th className="px-4 py-3">Frecuencia</th>
                      <th className="px-4 py-3">Valor Actual</th>
                      <th className="px-4 py-3">Meta</th>
                      <th className="px-4 py-3">Cumplimiento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2D2845] print:divide-slate-200">
                    {listaKpis.map((kpi, i) => {
                      const actual = Number(kpi.valor_actual ?? kpi.actual ?? 0);
                      const meta = Number(kpi.meta_valor ?? kpi.meta ?? 0);
                      const unidad = kpi.unidad_medida || kpi.unidad || '%';
                      const cumplimiento = meta > 0 ? `${Math.round((actual / meta) * 100)}%` : 'N/A';

                      return (
                        <tr key={kpi.id ?? i}>
                          <td className="px-4 py-3 font-semibold text-white print:text-slate-900">
                            {kpi.nombre_kpi || kpi.nombre || kpi.titulo || 'Indicador'}
                          </td>
                          <td className="px-4 py-3 text-slate-300 print:text-slate-700">
                            {kpi.frecuencia || 'Mensual'}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#22C55E] print:text-slate-900">
                            {actual} {unidad}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300 print:text-slate-700">
                            {meta} {unidad}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#C084FC] print:text-slate-900">
                            {cumplimiento}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 4. Recursos Asignados */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 print:text-slate-800">
              <Users className="w-4 h-4 text-[#22C55E]" />
              <span>Recursos Asignados ({listaRecursos.length})</span>
            </div>

            {listaRecursos.length === 0 ? (
              <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 text-xs text-slate-400 print:bg-white print:border-slate-300 print:text-slate-600">
                No hay recursos asignados registrados para este proyecto.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#2D2845] bg-[#1A1726] print:bg-white print:border-slate-300">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0B0A0F] text-[10px] uppercase text-slate-400 border-b border-[#2D2845] print:bg-slate-100 print:text-slate-700 print:border-slate-300">
                    <tr>
                      <th className="px-4 py-3">Integrante / Recurso</th>
                      <th className="px-4 py-3">Rol en Proyecto</th>
                      <th className="px-4 py-3">Dedicación</th>
                      <th className="px-4 py-3">Fecha Asignación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2D2845] print:divide-slate-200">
                    {listaRecursos.map((rec, i) => {
                      const dedicacion = rec.porcentaje_asignacion ?? rec.dedicacion;
                      return (
                        <tr key={rec.id ?? i}>
                          <td className="px-4 py-3 font-semibold text-white print:text-slate-900">
                            {rec.usuario?.nombre || rec.nombre || `Usuario #${rec.usuario_id || 'N/A'}`}
                          </td>
                          <td className="px-4 py-3 text-slate-300 print:text-slate-700">
                            {rec.rol || rec.rol_proyecto || 'Integrante'}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#22C55E] print:text-slate-900">
                            {dedicacion !== undefined && dedicacion !== null ? `${dedicacion}%` : 'N/A'}
                          </td>
                          <td className="px-4 py-3 text-slate-300 print:text-slate-700">
                            {formatearFecha(rec.fecha_desde || rec.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 5. Notas de bitácora */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 print:text-slate-800">
              <ClipboardList className="w-4 h-4 text-[#A855F7]" />
              <span>Notas de Bitácora ({listaBitacora.length})</span>
            </div>

            {listaBitacora.length === 0 ? (
              <div className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 text-xs text-slate-400 print:bg-white print:border-slate-300 print:text-slate-600">
                No hay notas de bitácora registradas para este proyecto.
              </div>
            ) : (
              <div className="space-y-3">
                {listaBitacora.map((nota, i) => (
                  <div
                    key={nota.id ?? i}
                    className="rounded-xl border border-[#2D2845] bg-[#1A1726] p-4 text-xs print:bg-white print:border-slate-300"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#2D2845] text-[11px] text-slate-400 print:border-slate-200 print:text-slate-600">
                      <span className="font-semibold text-white print:text-slate-900">
                        Fecha: {formatearFecha(nota.fecha_seguimiento || nota.created_at)}
                      </span>
                      <span>
                        Próximo seguimiento: {formatearFecha(nota.proximo_seguimiento)}
                      </span>
                    </div>

                    <p className="text-slate-200 whitespace-pre-line leading-relaxed print:text-slate-800">
                      {nota.detalle_seguimiento || nota.detalle || 'Sin detalle registrado.'}
                    </p>

                    {(nota.temas_pendientes || nota.responsable_pendientes) && (
                      <div className="mt-3 pt-2.5 border-t border-[#2D2845]/70 flex flex-wrap gap-5 text-[11px] text-slate-300 print:border-slate-200 print:text-slate-700">
                        {nota.temas_pendientes && (
                          <span>
                            <strong className="text-[#C084FC] print:text-slate-900">Pendientes:</strong>{' '}
                            {nota.temas_pendientes}
                          </span>
                        )}
                        {nota.responsable_pendientes && (
                          <span>
                            <strong className="text-[#C084FC] print:text-slate-900">Responsable:</strong>{' '}
                            {nota.responsable_pendientes}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}