"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  Trophy,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  AdminDTO,
  AdminListResponse,
  ApiErrorResponse,
  CreateAdminResponse,
} from "@/types/tournament";

function formatDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export default function AdminUsersPage() {
  const router = useRouter();

  const [admins, setAdmins] = useState<AdminDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const fetchAdmins = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/admin/users", {
        cache: "no-store",
      });

      if (response.status === 401) {
        router.push("/admin/login?next=/admin/users");
        return;
      }

      const data = (await response.json()) as
        | AdminListResponse
        | ApiErrorResponse;

      if (!response.ok || !("admins" in data)) {
        const message =
          "error" in data && data.error
            ? data.error
            : "No se pudo cargar la lista de administradores.";
        setLoadError(message);
        return;
      }

      setAdmins(data.admins);
    } catch {
      setLoadError("Error de conexión al consultar los administradores.");
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchAdmins();
  }, [fetchAdmins]);

  async function handleCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setFormError("El nombre debe tener al menos 2 caracteres.");
      return;
    }

    if (!trimmedEmail) {
      setFormError("Ingresa un correo electrónico válido.");
      return;
    }

    if (password.length < 8) {
      setFormError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
        }),
      });

      if (response.status === 401) {
        router.push("/admin/login?next=/admin/users");
        return;
      }

      const data = (await response.json()) as
        | CreateAdminResponse
        | ApiErrorResponse;

      if (!response.ok || !("admin" in data)) {
        const message =
          "error" in data && data.error
            ? data.error
            : "No se pudo crear la cuenta administrativa.";
        setFormError(message);
        return;
      }

      setAdmins((prev) => [data.admin, ...prev]);
      setName("");
      setEmail("");
      setPassword("");
      setShowPassword(false);
      setFormSuccess(
        `Cuenta creada correctamente para ${data.admin.name} (${data.admin.email}).`
      );
    } catch {
      setFormError("Error de conexión al crear el administrador.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#070b14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400 transition hover:bg-amber-500/25"
            >
              <Trophy className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Torneo LoL · Admin
              </p>
              <h1 className="text-sm font-bold text-slate-100 sm:text-base">
                Gestión de Administradores
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Panel del Torneo
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:border-red-500/50 hover:bg-red-500/20 disabled:opacity-60 sm:text-sm"
            >
              {isLoggingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Form to create a new Admin */}
          <section className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800/90 bg-slate-950/80 p-6 shadow-xl shadow-black/40">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-100">
                    Nuevo Administrador
                  </h2>
                  <p className="text-xs text-slate-400">
                    Otorga acceso completo para gestionar el torneo.
                  </p>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 sm:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 sm:text-sm"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <form onSubmit={handleCreateAdmin} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-name"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Nombre
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="admin-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="Ej. Árbitro Principal"
                      className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-email"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="staff@torneolol.local"
                      className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="admin-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-11 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      tabIndex={-1}
                      aria-label={
                        showPassword
                          ? "Ocultar contraseña"
                          : "Mostrar contraseña"
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:text-slate-300"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Mínimo 8 caracteres. Se almacena cifrada con bcrypt.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:from-amber-400 hover:to-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creando cuenta...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      Registrar Administrador
                    </>
                  )}
                </button>
              </form>
            </div>
          </section>

          {/* Right: Table of existing Admins */}
          <section className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/80 shadow-xl shadow-black/40">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900 text-amber-400">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-100">
                        Cuentas Activas
                      </h2>
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-300">
                        {admins.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Usuarios con permiso de escritura y control del torneo.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void fetchAdmins()}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                  />
                  Actualizar
                </button>
              </div>

              {loadError ? (
                <div className="p-6">
                  <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{loadError}</span>
                  </div>
                </div>
              ) : isLoading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-14 text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                  <p className="text-sm">Cargando administradores...</p>
                </div>
              ) : admins.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-slate-400">
                  <Shield className="h-8 w-8 text-slate-600" />
                  <p className="text-sm font-medium text-slate-300">
                    No hay administradores registrados.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="px-6 py-3">Administrador</th>
                        <th className="px-6 py-3">Correo</th>
                        <th className="px-6 py-3 text-right">Alta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {admins.map((admin) => (
                        <tr
                          key={admin.id}
                          className="transition hover:bg-slate-900/50"
                        >
                          <td className="whitespace-nowrap px-6 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-xs font-bold uppercase text-amber-300">
                                {admin.name.slice(0, 2)}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-100">
                                  {admin.name}
                                </p>
                                <span className="inline-flex items-center gap-1 text-[11px] text-amber-400/90">
                                  <Shield className="h-3 w-3" />
                                  ADMIN
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-6 py-3.5 text-slate-300">
                            {admin.email}
                          </td>
                          <td className="whitespace-nowrap px-6 py-3.5 text-right text-xs text-slate-400">
                            <span className="inline-flex items-center justify-end gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-slate-500" />
                              {formatDate(admin.createdAt)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
