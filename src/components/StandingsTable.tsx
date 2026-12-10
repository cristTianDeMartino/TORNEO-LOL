"use client";

import { Fragment } from "react";
import { Clock, Info, Shield, Sparkles, Trophy } from "lucide-react";
import type { StandingRow } from "@/types/tournament";
import TeamAvatar from "@/components/TeamAvatar";

interface StandingsTableProps {
  standings: StandingRow[];
}

function formatDecimalMinutes(value: number | null): string {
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

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return "border-amber-400/60 bg-amber-500/20 text-amber-300 shadow-sm shadow-amber-500/20";
  }
  if (rank === 2) {
    return "border-slate-300/40 bg-slate-300/15 text-slate-200";
  }
  if (rank === 3) {
    return "border-orange-400/40 bg-orange-500/15 text-orange-300";
  }
  if (rank <= 8) {
    return "border-emerald-500/35 bg-emerald-500/10 text-emerald-300";
  }
  return "border-slate-800 bg-slate-900/90 text-slate-500";
}

export default function StandingsTable({ standings }: StandingsTableProps) {
  const hasTop8Cutoff = standings.length > 8;
  const top8Count = Math.min(standings.length, 8);

  return (
    <section
      aria-label="Tabla de Clasificación Fase Suiza"
      className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/85 shadow-2xl shadow-black/40 backdrop-blur-sm"
    >
      {/* Cabecera */}
      <div className="flex flex-col gap-3 border-b border-slate-800/80 bg-slate-900/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-100 sm:text-lg">
              Tabla de Clasificación
            </h2>
            <p className="text-xs text-slate-400">
              Fase Suiza · Los mejores {top8Count} clasifican a Playoffs Top 8
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Top 8 Playoffs
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-medium text-sky-300">
            <Sparkles className="h-3 w-3" />
            BYE (+1V · sin min)
          </span>
        </div>
      </div>

      {/* Cuerpo de tabla */}
      {standings.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-slate-500">
            <Shield className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-200">
            Aún no hay equipos inscritos en este torneo
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            La tabla de clasificación aparecerá automáticamente en cuanto la
            organización registre a los equipos participantes.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="w-16 py-3.5 pl-5 pr-2">#</th>
                <th className="px-3 py-3.5">Equipo</th>
                <th className="px-3 py-3.5 text-center">V-D</th>
                <th className="px-3 py-3.5 text-center">Partidas</th>
                <th
                  className="px-3 py-3.5 text-right"
                  title="Promedio de minutos de TODAS las partidas reales jugadas (victorias y derrotas), excluyendo rondas de BYE. Menor promedio = mejor posición."
                >
                  <span className="inline-flex items-center justify-end gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-amber-400" />
                    <span>Prom. Minutos (Todas las partidas)</span>
                  </span>
                </th>
                <th className="w-24 py-3.5 pl-2 pr-5 text-right">BYE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {standings.map((row) => {
                const clockStr = formatClockMinutes(row.avgMinutes);
                const isQualified = row.rank <= 8;
                const showCutoffAfter = hasTop8Cutoff && row.rank === 8;

                return (
                  <Fragment key={row.teamId}>
                    <tr
                      className={`group transition-colors ${
                        isQualified
                          ? "bg-slate-950/30 hover:bg-slate-900/70"
                          : "bg-slate-950/70 text-slate-400 hover:bg-slate-900/50"
                      }`}
                    >
                      {/* Posición */}
                      <td className="whitespace-nowrap py-3.5 pl-5 pr-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-xs font-bold ${getRankBadgeClass(
                              row.rank
                            )}`}
                          >
                            {row.rank}
                          </span>
                        </div>
                      </td>

                      {/* Equipo */}
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <TeamAvatar
                            name={row.teamName}
                            tag={row.teamTag}
                            logoUrl={row.teamLogoUrl}
                            size="sm"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold tracking-tight ${
                                isQualified ? "text-slate-100" : "text-slate-300"
                              }`}
                            >
                              {row.teamName}
                            </span>
                            {row.teamTag && (
                              <span className="rounded-md border border-slate-700/80 bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                {row.teamTag}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* V-D */}
                      <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-sm font-bold">
                        <span className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1">
                          <span className="text-emerald-400">{row.wins}</span>
                          <span className="mx-1 text-slate-600">-</span>
                          <span className="text-rose-400">{row.losses}</span>
                        </span>
                      </td>

                      {/* Partidas reales jugadas */}
                      <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-xs text-slate-300">
                        <span
                          title={`${row.playedMatches} ${
                            row.playedMatches === 1
                              ? "partida real completada"
                              : "partidas reales completadas"
                          } (sin contar BYE)`}
                        >
                          {row.playedMatches}
                        </span>
                      </td>

                      {/* Promedio de minutos */}
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono">
                        {row.avgMinutes === null ? (
                          <span className="text-slate-500">—</span>
                        ) : (
                          <div className="inline-flex flex-col items-end">
                            <span className="text-sm font-semibold text-slate-100">
                              {formatDecimalMinutes(row.avgMinutes)}
                            </span>
                            {clockStr && (
                              <span className="text-[11px] text-slate-400">
                                {clockStr}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Badge BYE */}
                      <td className="whitespace-nowrap py-3.5 pl-2 pr-5 text-right">
                        {row.hadBye ? (
                          <span
                            title="Este equipo ya recibió su único BYE permitido en el torneo (+1 Victoria automática, excluido del promedio de minutos)."
                            className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-sky-300"
                          >
                            BYE
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                    </tr>

                    {/* Línea divisoria visual del Top 8 */}
                    {showCutoffAfter && (
                      <tr aria-label="Corte de clasificación Top 8">
                        <td colSpan={6} className="p-0">
                          <div className="relative flex items-center justify-center border-y border-amber-500/40 bg-gradient-to-r from-amber-500/5 via-amber-500/15 to-amber-500/5 px-5 py-2">
                            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300">
                              <span className="hidden h-px w-10 bg-amber-400/50 sm:inline-block" />
                              <span>
                                Corte Top 8 · Clasificados a Playoffs ↑ / Zona de
                                Eliminación ↓
                              </span>
                              <span className="hidden h-px w-10 bg-amber-400/50 sm:inline-block" />
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pie de tabla: Criterios de desempate RF-09 */}
      <div className="flex items-start gap-2.5 border-t border-slate-800/80 bg-slate-900/45 px-5 py-3.5 text-xs text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p className="leading-relaxed">
          <span className="font-semibold text-slate-200">
            Criterios de desempate (RF-09):
          </span>{" "}
          <span className="text-slate-300">1) Victorias</span> →{" "}
          <span className="text-slate-300">2) Head-to-Head (empate de 2)</span>{" "}
          →{" "}
          <span className="text-slate-300">
            3) Menor promedio de minutos en TODAS las partidas reales jugadas
            (victorias y derrotas, excluyendo BYE)
          </span>
          . Equipos sin partidas reales jugadas se ubican al final del
          desempate.
        </p>
      </div>
    </section>
  );
}
