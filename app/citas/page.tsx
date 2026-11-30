"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getDocs,
  updateDoc,
} from "firebase/firestore";
import { db } from "../../lib/firebase";

export type CitaFirestore = {
  id: string;
  nombre: string;
  telefono: string;
  servicio: string;
  fecha: string;
  hora: string;
  estado: string;
};

const STORAGE_AUTH_KEY = "macdona_citas_sesion_activa";
const USUARIO_PERMITIDO =
  process.env.NEXT_PUBLIC_CITAS_USER || "admin@macdonanails.com";
const CLAVE_PERMITIDA =
  process.env.NEXT_PUBLIC_CITAS_PASS || "Macdona2026!";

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

function LogoNegocio() {
  const [logoError, setLogoError] = useState(false);

  if (logoError) {
    return (
      <div
        aria-label="Logo Macdona Nails"
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-neutral-300 bg-neutral-900 font-serif text-base font-bold tracking-wider text-white shadow-sm"
      >
        MN
      </div>
    );
  }

  return (
    <img
      src="/logo.png"
      alt="Logo Macdona Nails"
      onError={() => setLogoError(true)}
      className="mx-auto h-16 w-16 rounded-full border border-neutral-200 bg-white object-cover shadow-sm"
    />
  );
}

export default function CitaPage() {
  const [autenticado, setAutenticado] = useState<boolean>(false);
  const [verificandoSesion, setVerificandoSesion] = useState<boolean>(true);
  const [usuarioInput, setUsuarioInput] = useState<string>("");
  const [claveInput, setClaveInput] = useState<string>("");
  const [errorLogin, setErrorLogin] = useState<string | null>(null);

  const [citas, setCitas] = useState<CitaFirestore[]>([]);
  const [cargando, setCargando] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [vista, setVista] = useState<"pendientes" | "historial">("pendientes");
  const [busqueda, setBusqueda] = useState<string>("");
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const sesionGuardada = window.sessionStorage.getItem(STORAGE_AUTH_KEY);
      setAutenticado(sesionGuardada === "true");
    } catch {
      setAutenticado(false);
    } finally {
      setVerificandoSesion(false);
    }
  }, []);

  const cargarCitas = useCallback(async () => {
    if (!autenticado) return;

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
  }, [autenticado]);

  useEffect(() => {
    if (autenticado) {
      cargarCitas();
    } else {
      setCitas([]);
    }
  }, [autenticado, cargarCitas]);

  const manejarInicioSesion = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorLogin(null);

    const usuarioValido = usuarioInput.trim() === USUARIO_PERMITIDO;
    const claveValida = claveInput.trim() === CLAVE_PERMITIDA;

    if (usuarioValido && claveValida) {
      setAutenticado(true);
      setClaveInput("");
      try {
        window.sessionStorage.setItem(STORAGE_AUTH_KEY, "true");
      } catch {
        // Ignorar errores de sessionStorage
      }
    } else {
      setAutenticado(false);
      setErrorLogin("Credenciales inválidas. No puedes acceder a citas.");
    }
  };

  const manejarCerrarSesion = () => {
    setAutenticado(false);
    setCitas([]);
    setClaveInput("");
    setErrorLogin(null);
    try {
      window.sessionStorage.removeItem(STORAGE_AUTH_KEY);
    } catch {
      // Ignorar errores de sessionStorage
    }
  };

  const esGestionada = (estado: string) => {
    const s = (estado || "").toLowerCase();
    return s.includes("confirm") || s.includes("aprob") || s.includes("cancel");
  };

  const totalPendientes = useMemo(
    () => citas.filter((c) => !esGestionada(c.estado)).length,
    [citas]
  );

  const totalHistorial = useMemo(
    () => citas.filter((c) => esGestionada(c.estado)).length,
    [citas]
  );

  const citasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    return citas.filter((cita) => {
      const coincideVista =
        vista === "historial" ? esGestionada(cita.estado) : !esGestionada(cita.estado);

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
    if (!autenticado) return;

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

  if (verificandoSesion) {
    return (
      <main className="min-h-screen bg-neutral-50 px-4 py-12 text-neutral-800">
        <div className="mx-auto max-w-md text-center">
          <LogoNegocio />
          <p className="mt-4 text-sm text-neutral-400">Verificando acceso...</p>
        </div>
      </main>
    );
  }

  if (!autenticado) {
    return (
      <main className="min-h-screen bg-neutral-50 px-4 py-12 text-neutral-800">
        <div className="mx-auto max-w-md">
          <div className="text-center">
            <LogoNegocio />
            <p className="mt-3 text-xs uppercase tracking-widest text-neutral-400">
              BELLEZA · CUIDADO · ESTILO
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold text-neutral-900">
              Macdona Nails
            </h1>
            <p className="mt-2 text-sm italic text-neutral-500">
              Tus uñas, nuestra pasión · Acceso restringido a citas
            </p>
          </div>

          <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
              <div>
                <h2 className="font-serif text-xl text-neutral-900">
                  Credenciales de acceso
                </h2>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Debes iniciar sesión para entrar a citas.
                </p>
              </div>
              <Link
                href="/"
                className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100"
              >
                Inicio
              </Link>
            </div>

            <form onSubmit={manejarInicioSesion} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="usuario-citas"
                  className="block text-xs font-medium text-neutral-700"
                >
                  Usuario o correo
                </label>
                <input
                  id="usuario-citas"
                  type="text"
                  required
                  value={usuarioInput}
                  onChange={(e) => setUsuarioInput(e.target.value)}
                  placeholder="Ingresa tu usuario"
                  className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-sm text-neutral-800 placeholder:text-neutral-400 outline-none transition focus:border-neutral-400 focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="clave-citas"
                  className="block text-xs font-medium text-neutral-700"
                >
                  Contraseña
                </label>
                <input
                  id="clave-citas"
                  type="password"
                  required
                  value={claveInput}
                  onChange={(e) => setClaveInput(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-sm text-neutral-800 placeholder:text-neutral-400 outline-none transition focus:border-neutral-400 focus:bg-white"
                />
              </div>

              {errorLogin && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {errorLogin}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-neutral-700"
              >
                Iniciar sesión
              </button>
            </form>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-12 text-neutral-800">
      <div className="mx-auto max-w-5xl">
        {/* Encabezado con logo y estilo del catálogo */}
        <div className="text-center">
          <LogoNegocio />
          <p className="mt-3 text-xs uppercase tracking-widest text-neutral-400">
            BELLEZA · CUIDADO · ESTILO
          </p>
          <h1 className="mt-2 font-serif text-4xl font-bold text-neutral-900 sm:text-5xl">
            Macdona Nails
          </h1>
          <p className="mt-2 text-sm italic text-neutral-500">
            Tus uñas, nuestra pasión · Panel de Citas
          </p>
        </div>

        {/* Barra de navegación y acciones */}
        <section className="mt-10 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="text-left">
              <h2 className="font-serif text-2xl text-neutral-800">
                {vista === "pendientes" ? "Citas Pendientes" : "Historial de Citas"}
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                {totalPendientes} pendientes · {totalHistorial} en historial
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100"
              >
                Inicio
              </Link>

              <button
                type="button"
                onClick={() => setVista("pendientes")}
                className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
                  vista === "pendientes"
                    ? "bg-neutral-900 text-white"
                    : "border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                Pendientes ({totalPendientes})
              </button>

              <button
                type="button"
                onClick={() => setVista("historial")}
                className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
                  vista === "historial"
                    ? "bg-neutral-900 text-white"
                    : "border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                Historial ({totalHistorial})
              </button>

              <button
                type="button"
                onClick={cargarCitas}
                disabled={cargando}
                className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-50"
              >
                {cargando ? "Actualizando..." : "Actualizar"}
              </button>

              <button
                type="button"
                onClick={manejarCerrarSesion}
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
              >
                Cerrar sesión
              </button>
            </div>
          </div>

          {/* Buscador */}
          <div className="mt-4 flex flex-col gap-2 border-t border-neutral-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por clienta, servicio, fecha o teléfono..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs text-neutral-800 placeholder:text-neutral-400 outline-none transition focus:border-neutral-400 focus:bg-white sm:max-w-sm"
            />
            <span className="text-xs text-neutral-400">
              {citasFiltradas.length}{" "}
              {citasFiltradas.length === 1 ? "resultado" : "resultados"}
            </span>
          </div>
        </section>

        {errorMsg && (
          <p className="mt-6 text-center text-sm font-medium text-red-500">
            {errorMsg}
          </p>
        )}

        {/* Listado de citas */}
        <section className="mt-8">
          {cargando ? (
            <p className="mt-6 text-center text-sm text-neutral-400">
              Cargando citas...
            </p>
          ) : citasFiltradas.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center shadow-sm">
              <p className="text-sm font-medium text-neutral-700">
                {vista === "pendientes"
                  ? "No hay citas pendientes por ahora."
                  : "Aún no hay citas en el historial."}
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                {vista === "pendientes"
                  ? "Las citas que confirmes o canceles pasarán automáticamente al Historial."
                  : "Aquí aparecerán las citas aprobadas o canceladas."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {citasFiltradas.map((cita) => {
                const estaOcupada = procesandoId === cita.id;

                return (
                  <article
                    key={cita.id}
                    className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-6 text-left shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-lg font-semibold text-neutral-900">
                          {cita.nombre}
                        </h3>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badgeEstado(
                            cita.estado
                          )}`}
                        >
                          {cita.estado || "Pendiente"}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
                        {cita.servicio}
                      </p>

                      <div className="mt-4 space-y-1 rounded-lg border border-neutral-100 bg-neutral-50 p-3 text-xs text-neutral-600">
                        <p>
                          <span className="font-medium text-neutral-800">
                            Fecha:
                          </span>{" "}
                          {cita.fecha || "—"}
                        </p>
                        <p>
                          <span className="font-medium text-neutral-800">
                            Hora:
                          </span>{" "}
                          {cita.hora || "—"}
                        </p>
                        {cita.telefono && (
                          <p>
                            <span className="font-medium text-neutral-800">
                              Teléfono:
                            </span>{" "}
                            {cita.telefono}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={estaOcupada}
                          onClick={() => cambiarEstadoCita(cita, "Confirmada")}
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {estaOcupada ? "..." : "Confirmar"}
                        </button>

                        <button
                          type="button"
                          disabled={estaOcupada}
                          onClick={() => cambiarEstadoCita(cita, "Cancelada")}
                          className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => abrirWhatsApp(cita)}
                        className="rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-neutral-700"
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
      </div>
    </main>
  );
}