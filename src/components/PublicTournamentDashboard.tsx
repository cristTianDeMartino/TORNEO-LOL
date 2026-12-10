"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Crown,
  GitBranch,
  Layers,
  Link2,
  RefreshCw,
  Shield,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import type {
  TournamentStandingsResponse,
  TournamentStatus,
} from "@/types/tournament";
import StandingsTable from "./StandingsTable";
import SwissRoundsView from "./SwissRoundsView";
import PlayoffsBracket from "./PlayoffsBracket";
import TeamsRosterView from "./TeamsRosterView";

type DashboardTab = "standings" | "swiss" | "playoffs" | "teams";

interface PublicTournamentDashboardProps {
  initialData: TournamentStandingsResponse;
}

const STATUS_META: Record<
  TournamentStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "En Preparación",
    badgeClass: "border-slate-700 bg-slate-800/80 text-slate-300",
    dotClass: "bg-slate-400",
  },
  SWISS: {
    label: "Fase Suiza en Vivo",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    dotClass: "bg-emerald-400 animate-pulse",
  },
  PLAYOFFS: {
    label: "Playoffs Top 8",
    badgeClass: "border-amber-500/45 bg-amber-500/15 text-amber-300",
    dotClass: "bg-amber-400 animate-pulse",
  },
  FINISHED: {
    label: "Finalizado",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
    dotClass: "bg-sky-400",
  },
};

export default function PublicTournamentDashboard({
  initialData,
}: PublicTournamentDashboardProps) {
  const [data, setData] = useState<TournamentStandingsResponse>(initialData);
  const [activeTab, setActiveTab] = useState<DashboardTab>("standings");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [lastRefreshedTime, setLastRefreshedTime] = useState<string | null>(
    null
  );
  const [copiedLink, setCopiedLink] = useState(false);

  const { tournament, teams, standings, swissMatches, playoffMatches, seeds } =
    data;
  const statusInfo = STATUS_META[tournament.status];

  // Determinar campeón cuando el torneo ha finalizado
  const grandFinalMatch = playoffMatches.find(
    (m) => m.stage === "FINAL" && m.bracketPosition === 1
  );
  const champion =
    tournament.status === "FINISHED" && grandFinalMatch?.winner
      ? grandFinalMatch.winner
      : null;
  const championSeed =
    champion && seeds && seeds[champion.id] !== undefined
      ? seeds[champion.id]
      : null;

  async function handleRefresh() {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch(
        `/api/tournaments/${encodeURIComponent(tournament.slug)}/standings`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        throw new Error("No se pudo actualizar la información del torneo.");
      }

      const freshData = (await response.json()) as TournamentStandingsResponse;
      setData(freshData);
      setLastRefreshedTime(
        new Date().toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch (error) {
      setRefreshError(
        error instanceof Error
          ? error.message
          : "Error al conectar con el servidor."
      );
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleCopyLink() {
    const shareUrl =
      typeof window !== "undefined"
        ? window.location.href
        : `/t/${tournament.slug}`;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const tempInput = document.createElement("input");
        tempInput.value = shareUrl;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Si el navegador bloquea portapapeles, no romper la vista
    }
  }

  const teamCount = tournament._count?.teams ?? standings.length;
  const completedSwissCount = swissMatches.filter(
    (m) => m.status === "COMPLETED"
  ).length;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#070b14] text-slate-100">
      {/* Resplandores ambientales esports */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[120px]" />
        <div className="absolute top-1/3 -right-32 h-80 w-80 rounded-full bg-emerald-500/5 blur-[110px]" />
      </div>

      {/* Header superior */}
      <header className="relative z-10 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          {/* Fila superior: navegación y acciones */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-amber-500/40 hover:text-amber-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Todos los torneos</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Enlace copiado</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5 text-amber-400" />
                    <span>Copiar enlace</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
                <span>{isRefreshing ? "Actualizando..." : "Actualizar"}</span>
              </button>
            </div>
          </div>

          {/* Título del torneo y métricas rápidas */}
          <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${statusInfo.badgeClass}`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`}
                  />
                  {statusInfo.label}
                </span>
                <span className="rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-1 font-mono text-[11px] text-slate-400">
                  5v5 League of Legends
                </span>
                {lastRefreshedTime && (
                  <span className="text-[11px] text-slate-500">
                    Actualizado a las {lastRefreshedTime}
                  </span>
                )}
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
                {tournament.name}
              </h1>
            </div>

            {/* Métricas rápidas */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:min-w-[380px]">
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Users className="h-3.5 w-3.5 text-amber-400" />
                  <span>Equipos</span>
                </div>
                <p className="mt-1 font-mono text-lg font-extrabold text-slate-100">
                  {teamCount}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Layers className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Ronda Suiza</span>
                </div>
                <p className="mt-1 font-mono text-lg font-extrabold text-slate-100">
                  {tournament.currentRound}
                  <span className="text-sm font-semibold text-slate-500">
                    /{tournament.totalRounds}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <GitBranch className="h-3.5 w-3.5 text-amber-400" />
                  <span>Playoffs</span>
                </div>
                <p className="mt-1 text-sm font-extrabold leading-7 text-amber-300">
                  Top 8
                </p>
              </div>
            </div>
          </div>

          {/* Aviso de error de recarga si ocurre */}
          {refreshError && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200">
              {refreshError}
            </div>
          )}
        </div>
      </header>

      {/* Contenido principal */}
      <main className="relative z-10 mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Banner de Campeón del Torneo cuando status === FINISHED */}
        {tournament.status === "FINISHED" && (
          <div className="relative overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-amber-900/25 to-slate-950 p-5 shadow-2xl shadow-amber-500/10 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/60 bg-amber-500/20 text-amber-300 shadow-lg shadow-amber-500/20">
                  <Crown className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                    Campeón del Torneo
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                      {champion ? champion.name : "Torneo Concluido"}
                    </h2>
                    {champion?.tag && (
                      <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-bold uppercase text-amber-200">
                        {champion.tag}
                      </span>
                    )}
                    {championSeed !== null && (
                      <span className="rounded-md border border-slate-700 bg-slate-900/90 px-2 py-0.5 font-mono text-xs font-bold text-slate-300">
                        Seed #{championSeed}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {grandFinalMatch &&
                grandFinalMatch.scoreA !== null &&
                grandFinalMatch.scoreB !== null && (
                  <div className="rounded-xl border border-amber-500/30 bg-slate-950/70 px-4 py-2.5 text-center sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      Marcador Gran Final
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-extrabold text-amber-300">
                      {grandFinalMatch.scoreA} - {grandFinalMatch.scoreB}
                    </p>
                  </div>
                )}
            </div>
          </div>
        )}

        {/* Navegación por pestañas */}
        <nav
          aria-label="Secciones del torneo"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800/90 bg-slate-950/85 p-2 shadow-lg shadow-black/30"
        >
          <button
            type="button"
            onClick={() => setActiveTab("standings")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:flex-none sm:text-sm ${
              activeTab === "standings"
                ? "border border-amber-500/45 bg-amber-500/15 text-amber-200 shadow-sm shadow-amber-500/15"
                : "border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200"
            }`}
          >
            <Trophy className="h-4 w-4" />
            <span>Tabla de Clasificación</span>
            <span className="rounded-full bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {standings.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("swiss")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:flex-none sm:text-sm ${
              activeTab === "swiss"
                ? "border border-amber-500/45 bg-amber-500/15 text-amber-200 shadow-sm shadow-amber-500/15"
                : "border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200"
            }`}
          >
            <Swords className="h-4 w-4" />
            <span>Rondas Suizas</span>
            {swissMatches.length > 0 && (
              <span className="rounded-full bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                {completedSwissCount}/{swissMatches.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("playoffs")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:flex-none sm:text-sm ${
              activeTab === "playoffs"
                ? "border border-amber-500/45 bg-amber-500/15 text-amber-200 shadow-sm shadow-amber-500/15"
                : "border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200"
            }`}
          >
            <GitBranch className="h-4 w-4" />
            <span>Llaves (Playoffs)</span>
            {playoffMatches.length > 0 && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                Activo
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("teams")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:flex-none sm:text-sm ${
              activeTab === "teams"
                ? "border border-amber-500/45 bg-amber-500/15 text-amber-200 shadow-sm shadow-amber-500/15"
                : "border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Equipos</span>
            <span className="rounded-full bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {teams.length}
            </span>
          </button>
        </nav>

        {/* Panel activo */}
        <div>
          {activeTab === "standings" && (
            <StandingsTable standings={standings} />
          )}

          {activeTab === "swiss" && (
            <SwissRoundsView
              tournament={tournament}
              swissMatches={swissMatches}
            />
          )}

          {activeTab === "playoffs" && (
            <PlayoffsBracket
              tournament={tournament}
              playoffMatches={playoffMatches}
              standings={standings}
              seeds={seeds}
            />
          )}

          {activeTab === "teams" && (
            <TeamsRosterView teams={teams} standings={standings} />
          )}
        </div>
      </main>

      {/* Footer discreto */}
      <footer className="relative z-10 mt-10 border-t border-slate-800/70 bg-slate-950/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-amber-400/80" />
            <span>
              Vista pública de solo lectura · Formato Suizo + Playoffs Top 8
            </span>
          </div>
          <Link
            href="/admin"
            className="text-slate-500 transition hover:text-amber-300"
          >
            Acceso administradores
          </Link>
        </div>
      </footer>
    </div>
  );
}
