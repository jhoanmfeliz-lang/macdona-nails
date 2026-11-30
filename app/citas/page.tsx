"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase"; // Ajusta esta ruta si tu firebase está en otra carpeta

export type CitaFirestore = {
  id: string;
  nombre: string;
  telefono: string;
  servicio: string;
  fecha: string;
  hora: string;
  estado: string;
};

function normalizarTelefonoRD(tel: string): string {
  const soloDigitos = (tel || "").replace(/\D/g, "");
  if (soloDigitos.length === 10) return `1${soloDigitos}`;
  return soloDigitos;
}

function construirMensajeWhatsApp(cita: CitaFirestore): string {
  const estadoLower = (cita.estado || "").toLowerCase();

  if (estadoLower.includes("confirm") || estadoLower.includes("aprob")) {
    return `¡Hola ${cita.nombre}! Te saludamos de *Macdona Nails*. Tu cita de *${cita.servicio}* para el *${cita.fecha}* a las *${cita.hora}* ha sido *CONFIRMADA*. ¡Te esperamos!`;
  }

  if (estadoLower.includes("cancel")) {
    return `Hola ${cita.nombre}, te escribimos de *Macdona Nails*. Lamentamos informarte que tu cita de *${cita.servicio}* para el *${cita.fecha}* a las *${cita.hora}* fue *CANCELADA*. Si deseas reprogramar, escríbenos por aquí.`;
  }

  return `Hola ${cita.nombre}, te escribimos de *Macdona Nails* respecto a tu solicitud de *${cita.servicio}* para el *${cita.fecha}* a las *${cita.hora}*.`;
}

export default function CitaPage() {
  const [citas, setCitas] = useState<CitaFirestore[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [vista, setVista] = useState<"pendientes" | "gestionadas">("pendientes");
  const [busqueda, setBusqueda] = useState<string>("");
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const cargarCitas = useCallback(async () => {
    try {
      setCargando(true);
      setErrorMsg(null);
      const snapshot = await getDocs(collection(db, "appointments"));

      const lista: CitaFirestore[] = snapshot.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          nombre: data.nombre || data.cliente || "Sin nombre",
          telefono: data.telefono || data.phone || "",
          servicio: data.servicio || data.service || "Servicio de uñas",
          fecha: data.fecha || data.date || "",
          hora: data.hora || data.time || "",
          estado: data.estado || data.status || "Pendiente",
        };
      });

      lista.sort((a, b) => {
        const keyA = `${a.fecha || ""} ${a.hora || ""}`;
        const keyB = `${b.fecha || ""} ${b.hora || ""}`;
        return keyA.localeCompare(keyB);
      });

      setCitas(lista);
    } catch (err) {
      console.error("Error cargando citas:", err);
      setErrorMsg("No se pudieron cargar las citas desde Firestore.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarCitas();
  }, [cargarCitas]);

  const esGestionada = (estado: string) => {
    const s = (estado || "").toLowerCase();
    return s.includes("confirm") || s.includes("aprob") || s.includes("cancel");
  };

  const totalPendientes = useMemo(
    () => citas.filter((c) => !esGestionada(c.estado)).length,
    [citas]
  );

  const totalGestionadas = useMemo(
    () => citas.filter((c) => esGestionada(c.estado)).length,
    [citas]
  );

  const citasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    return citas.filter((cita) => {
      const coincideVista =
        vista === "gestionadas" ? esGestionada(cita.estado) : !esGestionada(cita.estado);

      if (!coincideVista) return false;
      if (!q) return true;

      return (
        (cita.nombre || "").toLowerCase().includes(q) ||
        (cita.telefono || "").toLowerCase().includes(q) ||
        (cita.servicio || "").toLowerCase().includes(q) ||
        (cita.fecha || "").toLowerCase().includes(q)
      );
    });
  }, [citas, vista, busqueda]);

  const cambiarEstadoCita = async (
    cita: CitaFirestore,
    nuevoEstado: "Confirmada" | "Cancelada"
  ) => {
    try {
      setProcesandoId(cita.id);
      setErrorMsg(null);
      const refDoc = doc(db, "appointments", cita.id);
      await updateDoc(refDoc, { estado: nuevoEstado });

      setCitas((prev) =>
        prev.map((item) =>
          item.id === cita.id ? { ...item, estado: nuevoEstado } : item
        )
      );
    } catch (err) {
      console.error("Error actualizando estado:", err);
      setErrorMsg("No se pudo actualizar el estado de la cita.");
    } finally {
      setProcesandoId(null);
    }
  };

  const abrirWhatsApp = (cita: CitaFirestore) => {
    const numero = normalizarTelefonoRD(cita.telefono);
    const texto = encodeURIComponent(construirMensajeWhatsApp(cita));
    const url = numero
      ? `https://wa.me/${numero}?text=${texto}`
      : `https://wa.me/?text=${texto}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const badgeEstado = (estado: string) => {
    const s = (estado || "").toLowerCase();
    if (s.includes("confirm") || s.includes("aprob")) {
      return "bg-emerald-50 text-emerald-700 border border-emerald-200";
    }
    if (s.includes("cancel")) {
      return "bg-rose-50 text-rose-700 border border-rose-200";
    }
    return "bg-amber-50 text-amber-700 border border-amber-200";
  };

  return (
    <main className="min-h-screen bg-slate-50/70">
      <section className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
        {/* Cabecera principal */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Panel de Citas - Macdona Nails
              </h1>
              <span className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-700">
                {vista === "pendientes" ? "Pendientes" : "Aprobadas / Canceladas"}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Gestión de agenda ·{" "}
              <span className="font-semibold text-slate-800">{totalPendientes}</span>{" "}
              pendientes ·{" "}
              <span className="font-semibold text-slate-800">{totalGestionadas}</span>{" "}
              aprobadas o canceladas
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                setVista((prev) =>
                  prev === "pendientes" ? "gestionadas" : "pendientes"
                )
              }
              className="inline-flex items-center justify-center rounded-xl border border-pink-200 bg-pink-50 px-4 py-2 text-sm font-semibold text-pink-700 transition hover:bg-pink-100"
            >
              {vista === "pendientes"
                ? `Aprobadas / Canceladas (${totalGestionadas})`
                : `Ver Pendientes (${totalPendientes})`}
            </button>

            <button
              type="button"
              onClick={cargarCitas}
              disabled={cargando}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {cargando ? "Actualizando..." : "Actualizar"}
            </button>
          </div>
        </div>

        {/* Buscador y contador */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, teléfono, servicio o fecha..."
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800 shadow-2xs outline-none transition focus:border-pink-400 focus:ring-2 focus:ring-pink-100 sm:max-w-sm"
          />
          <p className="text-xs font-medium text-slate-500">
            Mostrando {citasFiltradas.length}{" "}
            {citasFiltradas.length === 1 ? "cita" : "citas"}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Listado de citas */}
        {cargando ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Cargando citas...
          </div>
        ) : citasFiltradas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-base font-semibold text-slate-700">
              {vista === "pendientes"
                ? "No hay citas pendientes por ahora"
                : "No hay citas aprobadas o canceladas en este filtro"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {vista === "pendientes"
                ? "Cuando confirmes o canceles una cita, se moverá automáticamente a Aprobadas / Canceladas."
                : "Aquí verás todas las citas que ya fueron confirmadas o canceladas."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {citasFiltradas.map((cita) => {
              const estaOcupada = procesandoId === cita.id;

              return (
                <article
                  key={cita.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          {cita.nombre}
                        </h2>
                        <p className="mt-0.5 text-sm font-medium text-pink-700">
                          {cita.servicio}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${badgeEstado(
                          cita.estado
                        )}`}
                      >
                        {cita.estado || "Pendiente"}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                      <span>
                        <strong className="font-semibold text-slate-800">
                          Fecha:
                        </strong>{" "}
                        {cita.fecha}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span>
                        <strong className="font-semibold text-slate-800">
                          Hora:
                        </strong>{" "}
                        {cita.hora}
                      </span>
                      {cita.telefono && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span>
                            <strong className="font-semibold text-slate-800">
                              Tel:
                            </strong>{" "}
                            {cita.telefono}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={estaOcupada}
                      onClick={() => cambiarEstadoCita(cita, "Confirmada")}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {estaOcupada ? "Guardando..." : "Confirmar"}
                    </button>

                    <button
                      type="button"
                      disabled={estaOcupada}
                      onClick={() => cambiarEstadoCita(cita, "Cancelada")}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      Cancelar
                    </button>

                    <button
                      type="button"
                      onClick={() => abrirWhatsApp(cita)}
                      className="ml-auto rounded-xl bg-pink-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-pink-700"
                    >
                      WhatsApp
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}