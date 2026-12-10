"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Dices,
  ExternalLink,
  GitBranch,
  Layers,
  Loader2,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  ApiErrorResponse,
  CreateTournamentResponse,
  GeneratePlayoffsResponse,
  GenerateRoundResponse,
  TeamDTO,
  TournamentDTO,
  TournamentListResponse,
  TournamentStandingsResponse,
  TournamentStatus,
} from "@/types/tournament";
import TeamsManager from "./TeamsManager";
import AdminStandingsSummary from "./AdminStandingsSummary";
import MatchesCaptureSection from "./MatchesCaptureSection";

interface AdminDashboardClientProps {
  initialTournaments: TournamentDTO[];
  adminName: string;
}

const STATUS_BADGE: Record<
  TournamentStatus,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "Borrador (DRAFT)",
    className: "border-slate-600/70 bg-slate-800/80 text-slate-200",
  },
  SWISS: {
    label: "Fase Suiza",
    className: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  PLAYOFFS: {
    label: "Playoffs (Top 8)",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  FINISHED: {
    label: "Finalizado",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
};

export default function AdminDashboardClient({
  initialTournaments,
  adminName,
}: AdminDashboardClientProps) {
  const router = useRouter();

  const [tournaments, setTournaments] =
    useState<TournamentDTO[]>(initialTournaments);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    initialTournaments[0]?.id ?? ""
  );

  const [dashboard, setDashboard] =
    useState<TournamentStandingsResponse | null>(null);
  const [teams, setTeams] = useState<TeamDTO[]>([]);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState<boolean>(
    initialTournaments.length > 0
  );
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Create tournament collapsible form
  const [showCreateForm, setShowCreateForm] = useState<boolean>(
    initialTournaments.length === 0
  );
  const [newName, setNewName] = useState("");
  const [newTotalRounds, setNewTotalRounds] = useState("4");
  const [newSlug, setNewSlug] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Flow actions state
  const [isGeneratingRound, setIsGeneratingRound] = useState(false);
  const [isGeneratingPlayoffs, setIsGeneratingPlayoffs] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isDeletingTournament, setIsDeletingTournament] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Top bar utilities
  const [copiedLink, setCopiedLink] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleUnauthorized = useCallback(() => {
    router.push("/admin/login?next=/admin");
  }, [router]);

  const refreshTournamentsList = useCallback(async () => {
    try {
      const response = await fetch("/api/tournaments", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as TournamentListResponse;
      if (Array.isArray(data.tournaments)) {
        setTournaments(data.tournaments);
      }
    } catch {
      // Silencioso en recarga secundaria
    }
  }, []);

  const loadTournamentData = useCallback(
    async (tournamentId: string, silent = false) => {
      if (!tournamentId) {
        setDashboard(null);
        setTeams([]);
        setIsLoadingDashboard(false);
        return;
      }

      if (!silent) {
        setIsLoadingDashboard(true);
      }
      setDashboardError(null);

      try {
        const [standingsRes, teamsRes] = await Promise.all([
          fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/standings`, {
            cache: "no-store",
          }),
          fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/teams`, {
            cache: "no-store",
          }),
        ]);

        if (standingsRes.status === 401 || teamsRes.status === 401) {
          handleUnauthorized();
          return;
        }

        const standingsData = (await standingsRes.json()) as
          | TournamentStandingsResponse
          | ApiErrorResponse;

        if (!standingsRes.ok || !("tournament" in standingsData)) {
          setDashboardError(
            "error" in standingsData && standingsData.error
              ? standingsData.error
              : "No se pudo cargar la información del torneo."
          );
          return;
        }

        setDashboard(standingsData);

        if (teamsRes.ok) {
          const teamsData = (await teamsRes.json()) as { teams?: TeamDTO[] };
          setTeams(teamsData.teams ?? []);
        }

        // Mantener sincronizada la lista del selector con el estado actualizado
        setTournaments((prev) =>
          prev.map((item) =>
            item.id === standingsData.tournament.id
              ? standingsData.tournament
              : item
          )
        );
      } catch {
        setDashboardError(
          "Error de conexión al consultar los datos del torneo."
        );
      } finally {
        setIsLoadingDashboard(false);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    if (selectedTournamentId) {
      setActionError(null);
      setActionSuccess(null);
      void loadTournamentData(selectedTournamentId);
    } else {
      setDashboard(null);
      setTeams([]);
      setIsLoadingDashboard(false);
    }
  }, [selectedTournamentId, loadTournamentData]);

  async function handleCreateTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setActionError(null);
    setActionSuccess(null);

    const trimmedName = newName.trim();
    const parsedRounds = Number(newTotalRounds);

    if (trimmedName.length < 2) {
      setCreateError("El nombre del torneo debe tener al menos 2 caracteres.");
      return;
    }

    if (
      !Number.isInteger(parsedRounds) ||
      parsedRounds < 1 ||
      parsedRounds > 15
    ) {
      setCreateError("El número de rondas suizas debe ser un entero entre 1 y 15.");
      return;
    }

    setIsCreating(true);
    try {
      const response = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          totalRounds: parsedRounds,
          slug: newSlug.trim() || undefined,
        }),
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | CreateTournamentResponse
        | ApiErrorResponse;

      if (!response.ok || !("tournament" in data)) {
        setCreateError(
          "error" in data && data.error
            ? data.error
            : "No se pudo crear el torneo."
        );
        return;
      }

      setTournaments((prev) => [data.tournament, ...prev]);
      setSelectedTournamentId(data.tournament.id);
      setNewName("");
      setNewTotalRounds("4");
      setNewSlug("");
      setShowCreateForm(false);
      setActionSuccess(
        `Torneo "${data.tournament.name}" creado. Agrega los equipos para iniciar.`
      );
    } catch {
      setCreateError("Error de conexión al crear el torneo.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleGenerateRound(mode: "ALL" | "NEXT" = "NEXT") {
    if (!dashboard) return;
    setActionError(null);
    setActionSuccess(null);
    setIsGeneratingRound(true);

    try {
      const response = await fetch(
        `/api/tournaments/${dashboard.tournament.id}/rounds/generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        }
      );

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | GenerateRoundResponse
        | ApiErrorResponse;

      if (!response.ok || !("roundNumber" in data)) {
        setActionError(
          "error" in data && data.error
            ? data.error
            : "No se pudieron generar las rondas."
        );
        return;
      }

      setActionSuccess(
        mode === "ALL"
          ? `¡Se generaron las ${data.tournament.totalRounds} rondas suizas de golpe (${data.matches.length} partidas aleatorias sin rematches)!`
          : `Ronda ${data.roundNumber} de ${data.tournament.totalRounds} generada correctamente (${data.matches.length} emparejamientos).`
      );
      await loadTournamentData(dashboard.tournament.id, true);
      await refreshTournamentsList();
    } catch {
      setActionError("Error de conexión al generar las rondas.");
    } finally {
      setIsGeneratingRound(false);
    }
  }

  async function handleSimulate(
    action: "AUTO" | "DEMO_TEAMS" | "SWISS_ALL" | "PLAYOFFS"
  ) {
    if (!dashboard) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSimulating(true);

    try {
      const response = await fetch(
        `/api/tournaments/${dashboard.tournament.id}/simulate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | { tournament?: TournamentDTO; message?: string }
        | ApiErrorResponse;

      if (!response.ok || !("tournament" in data)) {
        setActionError(
          "error" in data && data.error
            ? data.error
            : "No se pudo ejecutar la simulación."
        );
        return;
      }

      setActionSuccess(data.message ?? "Simulación ejecutada correctamente.");
      await loadTournamentData(dashboard.tournament.id, true);
      await refreshTournamentsList();
    } catch {
      setActionError("Error de conexión al ejecutar la simulación.");
    } finally {
      setIsSimulating(false);
    }
  }

  async function handleResetRounds() {
    if (!dashboard) return;
    const confirmed = window.confirm(
      `¿Borrar todas las partidas y rondas de "${dashboard.tournament.name}"?\n\nLos equipos registrados se conservarán y el torneo volverá a Borrador (DRAFT) para sortear de nuevo.`
    );
    if (!confirmed) return;

    setActionError(null);
    setActionSuccess(null);
    setIsResetting(true);

    try {
      const response = await fetch(
        `/api/tournaments/${dashboard.tournament.id}/reset`,
        { method: "POST" }
      );

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | { tournament?: TournamentDTO; message?: string }
        | ApiErrorResponse;

      if (!response.ok || !("tournament" in data)) {
        setActionError(
          "error" in data && data.error
            ? data.error
            : "No se pudieron borrar las rondas."
        );
        return;
      }

      setActionSuccess(
        data.message ??
          "Partidas borradas. El torneo volvió a Borrador conservando los equipos."
      );
      await loadTournamentData(dashboard.tournament.id, true);
      await refreshTournamentsList();
    } catch {
      setActionError("Error de conexión al reiniciar el torneo.");
    } finally {
      setIsResetting(false);
    }
  }

  async function handleDeleteTournament() {
    if (!dashboard) return;
    const targetName = dashboard.tournament.name;
    const targetId = dashboard.tournament.id;

    const confirmed = window.confirm(
      `¿Eliminar definitivamente el torneo "${targetName}" junto con TODOS sus equipos y partidas?\n\nEsta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    setActionError(null);
    setActionSuccess(null);
    setIsDeletingTournament(true);

    try {
      const response = await fetch(`/api/tournaments/${targetId}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | { deletedId?: string }
        | ApiErrorResponse;

      if (!response.ok) {
        setActionError(
          "error" in data && data.error
            ? data.error
            : "No se pudo eliminar el torneo."
        );
        return;
      }

      const remaining = tournaments.filter((t) => t.id !== targetId);
      setTournaments(remaining);
      setSelectedTournamentId(remaining[0]?.id ?? "");
      if (remaining.length === 0) {
        setDashboard(null);
        setTeams([]);
        setShowCreateForm(true);
      }
      setActionSuccess(`Torneo "${targetName}" eliminado correctamente.`);
    } catch {
      setActionError("Error de conexión al eliminar el torneo.");
    } finally {
      setIsDeletingTournament(false);
    }
  }

  async function handleGeneratePlayoffs() {
    if (!dashboard) return;
    setActionError(null);
    setActionSuccess(null);
    setIsGeneratingPlayoffs(true);

    try {
      const response = await fetch(
        `/api/tournaments/${dashboard.tournament.id}/playoffs/generate`,
        { method: "POST" }
      );

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | GeneratePlayoffsResponse
        | ApiErrorResponse;

      if (!response.ok || !("matches" in data)) {
        setActionError(
          "error" in data && data.error
            ? data.error
            : "No se pudieron generar los Playoffs."
        );
        return;
      }

      setActionSuccess(
        "Llaves de Playoffs (Top 8: Cuartos, Semifinales y Gran Final) generadas con éxito."
      );
      await loadTournamentData(dashboard.tournament.id, true);
      await refreshTournamentsList();
    } catch {
      setActionError("Error de conexión al generar los Playoffs.");
    } finally {
      setIsGeneratingPlayoffs(false);
    }
  }

  async function handleCopyPublicLink() {
    const slug = dashboard?.tournament.slug;
    if (!slug) return;
    const url = `${window.location.origin}/t/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback silencioso si el navegador bloquea el portapapeles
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

  const activeTournament = dashboard?.tournament ?? null;

  const flowMetrics = useMemo(() => {
    if (!dashboard) {
      return {
        teamCount: 0,
        pendingInCurrentRound: 0,
        pendingSwissTotal: 0,
        canGenerateNextRound: false,
        nextRoundDisabledReason: null as string | null,
        canGeneratePlayoffs: false,
        playoffsDisabledReason: null as string | null,
        championName: null as string | null,
      };
    }

    const t = dashboard.tournament;
    const teamCount = Math.max(teams.length, dashboard.standings.length);
    const currentRoundMatches = dashboard.swissMatches.filter(
      (m) => m.roundNumber === t.currentRound
    );
    const pendingInCurrentRound = currentRoundMatches.filter(
      (m) => m.status !== "COMPLETED"
    ).length;
    const pendingSwissTotal = dashboard.swissMatches.filter(
      (m) => m.status !== "COMPLETED"
    ).length;

    let canGenerateNextRound = false;
    let nextRoundDisabledReason: string | null = null;

    if (
      (t.status === "DRAFT" || t.status === "SWISS") &&
      t.currentRound < t.totalRounds
    ) {
      if (teamCount < 2) {
        nextRoundDisabledReason =
          "Agrega al menos 2 equipos para iniciar la Ronda 1.";
      } else if (t.currentRound > 0 && pendingInCurrentRound > 0) {
        nextRoundDisabledReason = `Faltan ${pendingInCurrentRound} partida(s) por capturar en la Ronda ${t.currentRound}.`;
      } else {
        canGenerateNextRound = true;
      }
    }

    let canGeneratePlayoffs = false;
    let playoffsDisabledReason: string | null = null;

    if (t.status === "SWISS" && t.currentRound >= t.totalRounds) {
      if (pendingSwissTotal > 0) {
        playoffsDisabledReason = `Completa las ${pendingSwissTotal} partida(s) pendiente(s) de la Fase Suiza.`;
      } else if (teamCount < 8) {
        playoffsDisabledReason = `Playoffs Top 8 requiere al menos 8 equipos (actuales: ${teamCount}).`;
      } else {
        canGeneratePlayoffs = true;
      }
    }

    const finalMatch = dashboard.playoffMatches.find(
      (m) => m.stage === "FINAL" && m.status === "COMPLETED"
    );
    const championName = finalMatch?.winner
      ? finalMatch.winner.tag
        ? `[${finalMatch.winner.tag}] ${finalMatch.winner.name}`
        : finalMatch.winner.name
      : null;

    return {
      teamCount,
      pendingInCurrentRound,
      pendingSwissTotal,
      canGenerateNextRound,
      nextRoundDisabledReason,
      canGeneratePlayoffs,
      playoffsDisabledReason,
      championName,
    };
  }, [dashboard, teams.length]);

  const showNextRoundButton =
    activeTournament &&
    (activeTournament.status === "DRAFT" ||
      activeTournament.status === "SWISS") &&
    activeTournament.currentRound < activeTournament.totalRounds;

  const showPlayoffsButton =
    activeTournament &&
    activeTournament.status === "SWISS" &&
    activeTournament.currentRound >= activeTournament.totalRounds;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070b14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Torneo LoL · Admin
              </p>
              <h1 className="text-sm font-bold text-slate-100 sm:text-base">
                Panel de Control{" "}
                <span className="hidden font-normal text-slate-400 sm:inline">
                  · {adminName}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTournament && (
              <>
                <a
                  href={`/t/${activeTournament.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:border-amber-400 hover:bg-amber-500/20 sm:text-sm"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Vista Pública
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyPublicLink()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300 sm:text-sm"
                  title="Copiar enlace público del torneo"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Copiar enlace</span>
                    </>
                  )}
                </button>
              </>
            )}

            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300 sm:text-sm"
            >
              <Shield className="h-3.5 w-3.5" />
              Admins
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:border-red-500/50 hover:bg-red-500/20 disabled:opacity-60 sm:text-sm"
            >
              {isLoggingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Tournament selector & New Tournament toggle */}
        <section className="rounded-2xl border border-slate-800/90 bg-slate-950/85 p-4 shadow-xl shadow-black/40 sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <label
                htmlFor="tournament-select"
                className="text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Torneo activo:
              </label>
              <select
                id="tournament-select"
                value={selectedTournamentId}
                onChange={(e) => setSelectedTournamentId(e.target.value)}
                disabled={tournaments.length === 0}
                className="min-w-[220px] flex-1 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 text-sm font-semibold text-slate-100 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-50 sm:max-w-md"
              >
                {tournaments.length === 0 ? (
                  <option value="">No hay torneos creados</option>
                ) : (
                  tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.status} · {t.currentRound}/{t.totalRounds}R)
                    </option>
                  ))
                )}
              </select>

              {selectedTournamentId && (
                <button
                  type="button"
                  onClick={() =>
                    void loadTournamentData(selectedTournamentId, false)
                  }
                  disabled={isLoadingDashboard}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingDashboard ? "animate-spin" : ""}`}
                  />
                  Recargar
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowCreateForm((prev) => !prev);
                setCreateError(null);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-amber-500/15 transition hover:from-amber-400 hover:to-amber-500 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Nuevo Torneo
              {showCreateForm ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Collapsible Create Tournament Form */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateTournament}
              className="mt-4 border-t border-slate-800/80 pt-4"
            >
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-amber-400">
                Crear Nuevo Torneo (Formato Suizo + Playoffs Top 8)
              </p>

              {createError && (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label
                    htmlFor="new-tournament-name"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    Nombre del torneo *
                  </label>
                  <input
                    id="new-tournament-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    disabled={isCreating}
                    placeholder="Ej. Copa Invocadores 2026"
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="new-tournament-rounds"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    Rondas suizas
                  </label>
                  <input
                    id="new-tournament-rounds"
                    type="number"
                    required
                    min={1}
                    max={15}
                    value={newTotalRounds}
                    onChange={(e) => setNewTotalRounds(e.target.value)}
                    disabled={isCreating}
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="new-tournament-slug"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    Slug URL (opcional)
                  </label>
                  <input
                    id="new-tournament-slug"
                    type="text"
                    maxLength={64}
                    value={newSlug}
                    onChange={(e) => setNewSlug(e.target.value)}
                    disabled={isCreating}
                    placeholder="Auto-generado desde el nombre"
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  disabled={isCreating}
                  className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Creando...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Crear Torneo
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Global Action Alerts */}
        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Active Tournament Content */}
        {isLoadingDashboard ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/70 py-20 text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
            <p className="text-sm">Cargando datos del torneo...</p>
          </div>
        ) : dashboardError ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-5 w-5 text-red-400" />
              <span>{dashboardError}</span>
            </div>
          </div>
        ) : !activeTournament || !dashboard ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 px-6 py-16 text-center">
            <Trophy className="mx-auto mb-3 h-10 w-10 text-amber-500/60" />
            <h2 className="text-lg font-bold text-slate-100">
              Crea tu primer torneo para comenzar
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
              Configura el nombre y el número de rondas suizas (por defecto 5),
              registra los equipos y deja que el motor gestione emparejamientos,
              BYE automático y Playoffs Top 8.
            </p>
          </div>
        ) : (
          <>
            {/* Flow & Status Action Banner */}
            <section className="rounded-2xl border border-slate-800/90 bg-gradient-to-r from-slate-950 via-slate-900/90 to-slate-950 p-5 shadow-xl shadow-black/40">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold tracking-tight text-slate-100">
                      {activeTournament.name}
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[activeTournament.status].className}`}
                    >
                      {STATUS_BADGE[activeTournament.status].label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-amber-400" />
                      <strong className="text-slate-200">
                        {flowMetrics.teamCount}
                      </strong>{" "}
                      equipos
                    </span>
                    <span>
                      Ronda Suiza:{" "}
                      <strong className="text-slate-200">
                        {activeTournament.currentRound} /{" "}
                        {activeTournament.totalRounds}
                      </strong>
                    </span>
                    <span className="font-mono text-slate-500">
                      /t/{activeTournament.slug}
                    </span>
                  </div>
                </div>

                {/* Flow action controls */}
                <div className="flex flex-col items-stretch gap-2.5 lg:items-end">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* En DRAFT: Generar TODAS las rondas de golpe + opción clásica Ronda 1 + equipos demo */}
                    {activeTournament.status === "DRAFT" && (
                      <>
                        {flowMetrics.teamCount < 10 && (
                          <button
                            type="button"
                            onClick={() => void handleSimulate("DEMO_TEAMS")}
                            disabled={
                              isSimulating ||
                              isGeneratingRound ||
                              isDeletingTournament
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-sky-400/60 hover:text-sky-200 disabled:cursor-not-allowed disabled:opacity-50"
                            title="Agrega equipos de prueba hasta completar 10"
                          >
                            {isSimulating ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="h-3.5 w-3.5 text-sky-400" />
                            )}
                            Cargar 10 equipos demo
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleGenerateRound("ALL")}
                          disabled={
                            isGeneratingRound ||
                            isSimulating ||
                            !flowMetrics.canGenerateNextRound
                          }
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:from-amber-400 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isGeneratingRound ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Layers className="h-4 w-4" />
                          )}
                          Generar las {activeTournament.totalRounds} Rondas de Golpe
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleGenerateRound("NEXT")}
                          disabled={
                            isGeneratingRound ||
                            isSimulating ||
                            !flowMetrics.canGenerateNextRound
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-200 transition hover:border-amber-400 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                          title="Modo Suizo clásico: genera solo Ronda 1"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Solo Ronda 1
                        </button>
                      </>
                    )}

                    {/* En SWISS con rondas pendientes por generar (modo clásico) */}
                    {activeTournament.status === "SWISS" && showNextRoundButton && (
                      <button
                        type="button"
                        onClick={() => void handleGenerateRound("NEXT")}
                        disabled={
                          isGeneratingRound ||
                          isSimulating ||
                          !flowMetrics.canGenerateNextRound
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:from-amber-400 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isGeneratingRound ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                        Generar Ronda {activeTournament.currentRound + 1} de{" "}
                        {activeTournament.totalRounds}
                      </button>
                    )}

                    {/* Generar Playoffs Top 8 */}
                    {showPlayoffsButton && (
                      <button
                        type="button"
                        onClick={() => void handleGeneratePlayoffs()}
                        disabled={
                          isGeneratingPlayoffs ||
                          isSimulating ||
                          !flowMetrics.canGeneratePlayoffs
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:from-amber-300 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isGeneratingPlayoffs ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <GitBranch className="h-4 w-4" />
                        )}
                        Generar Playoffs (Top 8)
                      </button>
                    )}

                    {/* Botón de Simulación rápida */}
                    {activeTournament.status !== "FINISHED" && (
                      <button
                        type="button"
                        onClick={() => void handleSimulate("AUTO")}
                        disabled={
                          isSimulating ||
                          isGeneratingRound ||
                          isGeneratingPlayoffs ||
                          isResetting ||
                          flowMetrics.teamCount < 2 ||
                          Boolean(
                            showPlayoffsButton &&
                              flowMetrics.pendingSwissTotal === 0 &&
                              flowMetrics.teamCount < 8
                          )
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-500/45 bg-violet-500/15 px-3.5 py-2.5 text-xs font-bold text-violet-200 transition hover:border-violet-400 hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
                        title="Simula automáticamente los resultados aleatorios de la etapa actual"
                      >
                        {isSimulating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Dices className="h-4 w-4 text-violet-300" />
                        )}
                        {activeTournament.status === "PLAYOFFS" ||
                        (showPlayoffsButton && flowMetrics.pendingSwissTotal === 0)
                          ? "Simular Playoffs"
                          : "Simular Suizo"}
                      </button>
                    )}

                    {/* Botón Reiniciar / Borrar Rondas (vuelve a DRAFT conservando equipos) */}
                    {activeTournament.status !== "DRAFT" && (
                      <button
                        type="button"
                        onClick={() => void handleResetRounds()}
                        disabled={isResetting || isSimulating || isDeletingTournament}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-slate-900/90 px-3 py-2.5 text-xs font-semibold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Borra todas las rondas/partidas y vuelve a Borrador conservando los equipos"
                      >
                        {isResetting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        Borrar Rondas
                      </button>
                    )}

                    {/* Botón Eliminar Torneo completo */}
                    <button
                      type="button"
                      onClick={() => void handleDeleteTournament()}
                      disabled={isDeletingTournament || isResetting || isSimulating}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-200 transition hover:border-red-400/60 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                      title="Elimina el torneo completo junto con sus equipos y partidas"
                    >
                      {isDeletingTournament ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Eliminar Torneo
                    </button>
                  </div>

                  {/* Mensajes de estado / motivos de deshabilitación */}
                  {flowMetrics.nextRoundDisabledReason && showNextRoundButton && (
                    <p className="text-xs text-amber-300/90">
                      {flowMetrics.nextRoundDisabledReason}
                    </p>
                  )}

                  {flowMetrics.playoffsDisabledReason && showPlayoffsButton && (
                    <p className="text-xs text-amber-300/90">
                      {flowMetrics.playoffsDisabledReason}
                    </p>
                  )}

                  {activeTournament.status === "PLAYOFFS" && (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-1.5 text-xs font-semibold text-amber-200">
                      <GitBranch className="h-3.5 w-3.5 text-amber-400" />
                      Playoffs Top 8 en curso · Captura cada serie o usa Simular Playoffs
                    </div>
                  )}

                  {activeTournament.status === "FINISHED" && (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-1.5 text-sm font-bold text-emerald-200">
                      <Crown className="h-4 w-4 text-amber-400" />
                      <span>
                        Campeón:{" "}
                        <strong className="text-amber-300">
                          {flowMetrics.championName ?? "Definido"}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Main 2-column Management Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                {activeTournament.status === "DRAFT" ? (
                  <TeamsManager
                    tournamentId={activeTournament.id}
                    teams={teams}
                    onTeamsChanged={async () => {
                      await loadTournamentData(activeTournament.id, true);
                      await refreshTournamentsList();
                    }}
                    onUnauthorized={handleUnauthorized}
                  />
                ) : (
                  <div className="space-y-4">
                    <AdminStandingsSummary standings={dashboard.standings} />
                    <TeamsManager
                      tournamentId={activeTournament.id}
                      teams={teams}
                      photoOnlyMode
                      onTeamsChanged={async () => {
                        await loadTournamentData(activeTournament.id, true);
                      }}
                      onUnauthorized={handleUnauthorized}
                    />
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <MatchesCaptureSection
                  tournament={activeTournament}
                  swissMatches={dashboard.swissMatches}
                  playoffMatches={dashboard.playoffMatches}
                  seeds={dashboard.seeds}
                  onMatchSaved={async () => {
                    await loadTournamentData(activeTournament.id, true);
                  }}
                  onUnauthorized={handleUnauthorized}
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
