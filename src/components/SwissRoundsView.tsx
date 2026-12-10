"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import type { MatchDTO, TournamentDTO } from "@/types/tournament";
import {
  formatMatchSchedule,
  getSwissRoundDay,
} from "@/lib/schedule";
import TeamAvatar from "@/components/TeamAvatar";

interface SwissRoundsViewProps {
  tournament: TournamentDTO;
  swissMatches: MatchDTO[];
}

function formatMatchMinutes(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 100) / 100;
  const display = Number.isInteger(rounded)
    ? rounded.toFixed(1)
    : String(rounded);
  return `${display} min`;
}

function formatClockMinutes(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) {
    return null;
  }
  const totalSeconds = Math.round(value * 60);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function SwissRoundsView({
  tournament,
  swissMatches,
}: SwissRoundsViewProps) {
  const generatedRounds = useMemo(() => {
    const roundSet = new Set<number>();
    for (const match of swissMatches) {
      if (match.roundNumber >= 1) {
        roundSet.add(match.roundNumber);
      }
    }
    return Array.from(roundSet).sort((a, b) => a - b);
  }, [swissMatches]);

  const latestGeneratedRound =
    generatedRounds.length > 0
      ? generatedRounds[generatedRounds.length - 1]
      : 1;

  const firstPendingRound = useMemo(() => {
    const pendingRounds = Array.from(
      new Set(
        swissMatches
          .filter((m) => m.status !== "COMPLETED")
          .map((m) => m.roundNumber)
      )
    ).sort((a, b) => a - b);
    return pendingRounds.length > 0 ? pendingRounds[0] : latestGeneratedRound;
  }, [swissMatches, latestGeneratedRound]);

  const totalRoundTabs = Math.max(
    tournament.totalRounds,
    latestGeneratedRound
  );

  const [selectedRound, setSelectedRound] = useState<number>(firstPendingRound);

  // Si aparece una nueva ronda tras actualizar en vivo y la seleccionada no existía, ajustar
  useEffect(() => {
    if (
      generatedRounds.length > 0 &&
      !generatedRounds.includes(selectedRound)
    ) {
      setSelectedRound(generatedRounds[generatedRounds.length - 1]);
    }
  }, [generatedRounds, selectedRound]);

  const roundMatches = useMemo(() => {
    return swissMatches.filter((m) => m.roundNumber === selectedRound);
  }, [swissMatches, selectedRound]);

  const regularMatches = useMemo(
    () =>
      roundMatches
        .filter((m) => !m.isBye)
        .sort((a, b) => {
          if (!a.scheduledTime && !b.scheduledTime) return 0;
          if (!a.scheduledTime) return 1;
          if (!b.scheduledTime) return -1;
          return a.scheduledTime.localeCompare(b.scheduledTime);
        }),
    [roundMatches]
  );

  const selectedRoundDay = getSwissRoundDay(selectedRound);

  const byeMatches = useMemo(
    () => roundMatches.filter((m) => m.isBye),
    [roundMatches]
  );

  const completedCount = roundMatches.filter(
    (m) => m.status === "COMPLETED"
  ).length;

  // Estado vacío si aún no comienza la fase suiza
  if (generatedRounds.length === 0) {
    return (
      <section
        aria-label="Rondas de Fase Suiza"
        className="rounded-2xl border border-slate-800/90 bg-slate-950/85 px-6 py-16 text-center shadow-2xl shadow-black/40"
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Swords className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-100">
          La Fase Suiza aún no ha comenzado
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          {tournament.status === "DRAFT"
            ? `El torneo está en etapa de preparación. Una vez que la administración genere la Ronda 1 de ${tournament.totalRounds}, los enfrentamientos aparecerán aquí en tiempo real.`
            : "Aún no se han generado enfrentamientos de Fase Suiza."}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Rondas de Fase Suiza"
      className="space-y-5"
    >
      {/* Barra de tabs por ronda */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-950/85 p-4 shadow-xl shadow-black/30">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">
              Enfrentamientos — Fase Suiza
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>
                Ronda {selectedRound} de {tournament.totalRounds}
              </span>
              {selectedRoundDay && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
                  <CalendarDays className="h-3 w-3 text-sky-300" />
                  {selectedRoundDay}
                </span>
              )}
              <span>
                · {completedCount}/{roundMatches.length} partidas completadas
              </span>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Selector de ronda suiza"
            className="flex flex-wrap gap-2"
          >
            {Array.from({ length: totalRoundTabs }, (_, index) => {
              const round = index + 1;
              const isGenerated = generatedRounds.includes(round);
              const isActive = selectedRound === round;
              const matchesInRound = swissMatches.filter(
                (m) => m.roundNumber === round
              );
              const isRoundDone =
                isGenerated &&
                matchesInRound.length > 0 &&
                matchesInRound.every((m) => m.status === "COMPLETED");
              const roundDay = getSwissRoundDay(round);

              return (
                <button
                  key={round}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  disabled={!isGenerated}
                  onClick={() => setSelectedRound(round)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    isActive
                      ? "border-amber-400/60 bg-amber-500/15 text-amber-300 shadow-sm shadow-amber-500/15"
                      : isGenerated
                        ? "border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-slate-100"
                        : "cursor-not-allowed border-slate-800/50 bg-slate-950/60 text-slate-600"
                  }`}
                >
                  <span>Ronda {round}</span>
                  {roundDay && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        isActive
                          ? "bg-amber-400/20 text-amber-200"
                          : isGenerated
                            ? "bg-slate-800/90 text-sky-300"
                            : "bg-slate-900/80 text-slate-600"
                      }`}
                    >
                      {roundDay}
                    </span>
                  )}
                  {isRoundDone && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tarjeta dedicada de BYE si existe en la ronda */}
      {byeMatches.map((byeMatch) => {
        const byeTeam = byeMatch.teamA ?? byeMatch.winner;
        return (
          <div
            key={byeMatch.id}
            className="relative overflow-hidden rounded-2xl border border-sky-500/40 bg-gradient-to-r from-sky-950/50 via-slate-950/90 to-sky-950/40 p-5 shadow-lg shadow-sky-950/30"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                      BYE — Ronda {selectedRound}
                      {selectedRoundDay ? ` · ${selectedRoundDay}` : ""}
                    </span>
                    <span className="text-xs font-semibold text-emerald-400">
                      +1 Victoria automática
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <TeamAvatar
                      name={byeTeam?.name ?? "Equipo"}
                      tag={byeTeam?.tag}
                      logoUrl={byeTeam?.logoUrl}
                      size="sm"
                    />
                    <span className="text-base font-bold text-slate-100">
                      {byeTeam?.name ?? "Equipo asignado"}
                    </span>
                    {byeTeam?.tag && (
                      <span className="rounded border border-sky-500/30 bg-slate-900/90 px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase text-sky-300">
                        {byeTeam.tag}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-sky-500/25 bg-slate-950/70 px-3.5 py-2 text-xs text-sky-200/90">
                +1 Victoria automática • Excluido del promedio de minutos
              </div>
            </div>
          </div>
        );
      })}

      {/* Lista de enfrentamientos regulares */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {regularMatches.map((match, idx) => {
          const isCompleted = match.status === "COMPLETED";
          const isTeamAWinner =
            isCompleted &&
            Boolean(match.winnerId) &&
            match.winnerId === match.teamAId;
          const isTeamBWinner =
            isCompleted &&
            Boolean(match.winnerId) &&
            match.winnerId === match.teamBId;
          const clock = formatClockMinutes(match.durationMinutes);
          const scheduledLabel = formatMatchSchedule(
            "SWISS",
            match.roundNumber,
            match.scheduledTime
          );

          return (
            <article
              key={match.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-950/85 p-4 shadow-lg shadow-black/30 transition hover:border-slate-700/90"
            >
              {/* Meta superior */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold uppercase tracking-wider text-slate-500">
                    Partida #{idx + 1} · R{match.roundNumber}
                  </span>
                  {scheduledLabel && (
                    <span
                      title="Horario programado del enfrentamiento"
                      className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-200"
                    >
                      <CalendarClock className="h-3 w-3 text-sky-300" />
                      {scheduledLabel}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isCompleted && match.durationMinutes !== null && (
                    <span
                      title="Duración oficial registrada"
                      className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-300"
                    >
                      <Clock className="h-3 w-3" />
                      <span>{formatMatchMinutes(match.durationMinutes)}</span>
                      {clock && (
                        <span className="text-slate-400">({clock})</span>
                      )}
                    </span>
                  )}

                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Completada
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                      <Hourglass className="h-3 w-3" />
                      Pendiente
                    </span>
                  )}
                </div>
              </div>

              {/* Equipo A vs Equipo B */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                {/* Team A */}
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 transition ${
                    isTeamAWinner
                      ? "border-emerald-500/50 bg-emerald-500/10 shadow-sm shadow-emerald-500/10"
                      : isCompleted
                        ? "border-slate-800/70 bg-slate-900/40 opacity-65"
                        : "border-slate-800 bg-slate-900/70"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <TeamAvatar
                      name={match.teamA?.name ?? "Por definir"}
                      tag={match.teamA?.tag}
                      logoUrl={match.teamA?.logoUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-sm font-bold ${
                            isTeamAWinner ? "text-emerald-200" : "text-slate-100"
                          }`}
                        >
                          {match.teamA?.name ?? "Por definir"}
                        </span>
                        {match.teamA?.tag && (
                          <span className="rounded border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                            {match.teamA.tag}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {isTeamAWinner && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-300">
                      <Trophy className="h-3 w-3" />
                      Ganador
                    </span>
                  )}
                </div>

                {/* Separador VS */}
                <div className="flex items-center justify-center py-0.5">
                  <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-500">
                    VS
                  </span>
                </div>

                {/* Team B */}
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 transition ${
                    isTeamBWinner
                      ? "border-emerald-500/50 bg-emerald-500/10 shadow-sm shadow-emerald-500/10"
                      : isCompleted
                        ? "border-slate-800/70 bg-slate-900/40 opacity-65"
                        : "border-slate-800 bg-slate-900/70"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <TeamAvatar
                      name={match.teamB?.name ?? "Por definir"}
                      tag={match.teamB?.tag}
                      logoUrl={match.teamB?.logoUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-sm font-bold ${
                            isTeamBWinner ? "text-emerald-200" : "text-slate-100"
                          }`}
                        >
                          {match.teamB?.name ?? "Por definir"}
                        </span>
                        {match.teamB?.tag && (
                          <span className="rounded border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                            {match.teamB.tag}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {isTeamBWinner && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-300">
                      <Trophy className="h-3 w-3" />
                      Ganador
                    </span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
