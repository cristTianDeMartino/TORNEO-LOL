"use client";

import { Clock, Trophy } from "lucide-react";
import type { StandingRow } from "@/types/tournament";
import TeamAvatar from "@/components/TeamAvatar";
import { formatMinutes } from "./durationUtils";

interface AdminStandingsSummaryProps {
  standings: StandingRow[];
}

export default function AdminStandingsSummary({
  standings,
}: AdminStandingsSummaryProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/85 shadow-xl shadow-black/40">
      <div className="border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">
                Clasificación en Vivo
              </h2>
              <p className="text-xs text-slate-400">
                Top 8 avanza a Playoffs · Desempate por H2H y Prom. Minutos
              </p>
            </div>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
            {standings.length} equipos
          </span>
        </div>
      </div>

      {standings.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-slate-400">
          Sin equipos registrados.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pl-4 pr-2">#</th>
                <th className="px-2 py-2.5">Equipo</th>
                <th className="px-2 py-2.5 text-center">V-D</th>
                <th
                  className="py-2.5 pl-2 pr-4 text-right"
                  title="Promedio de minutos de TODAS las partidas reales jugadas (victorias + derrotas, excluyendo BYE). Menor es mejor."
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    <Clock className="h-3 w-3 text-amber-400" />
                    Prom. Min
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {standings.map((row) => {
                const isCutoffRow = row.rank === 8 && standings.length > 8;
                return (
                  <tr
                    key={row.teamId}
                    className={`transition hover:bg-slate-900/60 ${
                      isCutoffRow ? "border-b-2 border-b-amber-500/60" : ""
                    }`}
                  >
                    <td className="whitespace-nowrap py-2.5 pl-4 pr-2 font-mono text-xs font-bold">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md ${
                          row.rank <= 8
                            ? "border border-amber-500/30 bg-amber-500/15 text-amber-300"
                            : "bg-slate-900 text-slate-500"
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-2">
                        <TeamAvatar
                          name={row.teamName}
                          tag={row.teamTag}
                          logoUrl={row.teamLogoUrl}
                          size="xs"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-100">
                            {row.teamName}
                          </span>
                          {row.teamTag && (
                            <span className="rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                              {row.teamTag}
                            </span>
                          )}
                          {row.hadBye && (
                            <span
                              title="Este equipo ya recibió su único BYE permitido (+1 victoria, excluido del promedio de minutos)"
                              className="rounded-full border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-300"
                            >
                              BYE
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-center font-mono font-bold">
                      <span className="text-emerald-400">{row.wins}</span>
                      <span className="text-slate-600">-</span>
                      <span className="text-red-400">{row.losses}</span>
                    </td>
                    <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right font-mono text-xs text-slate-300">
                      {formatMinutes(row.avgMinutes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-t border-slate-800/80 bg-slate-900/40 px-4 py-2.5 text-[11px] text-slate-400">
        Desempates RF-09: 1) Victorias DESC · 2) H2H (2 equipos) · 3) Prom.
        minutos de todas las partidas reales ASC (excluye BYE).
      </div>
    </div>
  );
}
