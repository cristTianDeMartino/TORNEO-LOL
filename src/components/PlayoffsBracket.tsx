"use client";

import {
  CalendarClock,
  CalendarDays,
  Clock,
  Crown,
  GitBranch,
  Sparkles,
  Trophy,
} from "lucide-react";
import type {
  MatchDTO,
  PlayoffStage,
  StandingRow,
  TournamentDTO,
} from "@/types/tournament";
import {
  PLAYOFF_STAGE_DAYS,
  formatMatchSchedule,
  getDefaultPlayoffTime,
} from "@/lib/schedule";
import TeamAvatar from "@/components/TeamAvatar";

interface PlayoffsBracketProps {
  tournament: TournamentDTO;
  playoffMatches: MatchDTO[];
  standings: StandingRow[];
  seeds?: Record<string, number>;
}

const QUARTERFINAL_BLUEPRINT: ReadonlyArray<{
  position: number;
  label: string;
  seedA: number;
  seedB: number;
}> = [
  { position: 1, label: "Llave A", seedA: 1, seedB: 8 },
  { position: 2, label: "Llave B", seedA: 4, seedB: 5 },
  { position: 3, label: "Llave C", seedA: 2, seedB: 7 },
  { position: 4, label: "Llave D", seedA: 3, seedB: 6 },
];

function formatMinutes(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const rounded = Math.round(value * 100) / 100;
  const display = Number.isInteger(rounded)
    ? rounded.toFixed(1)
    : String(rounded);
  return `${display} min`;
}

interface BracketSlotProps {
  teamName: string | null;
  teamTag: string | null;
  teamLogoUrl?: string | null;
  seed: number | null;
  score: number | null;
  isWinner: boolean;
  isLoser: boolean;
}

function BracketTeamSlot({
  teamName,
  teamTag,
  teamLogoUrl,
  seed,
  score,
  isWinner,
  isLoser,
}: BracketSlotProps) {
  const isTbd = !teamName;

  return (
    <div
      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
        isWinner
          ? "bg-emerald-500/15 text-emerald-100"
          : isLoser
            ? "bg-slate-950/60 text-slate-500"
            : "bg-slate-900/50 text-slate-200"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`inline-flex h-5 w-6 shrink-0 items-center justify-center rounded border font-mono text-[10px] font-bold ${
            seed !== null
              ? isWinner
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
              : "border-slate-800 bg-slate-900 text-slate-600"
          }`}
        >
          {seed !== null ? `#${seed}` : "—"}
        </span>

        <div className="flex min-w-0 items-center gap-1.5">
          {!isTbd && (
            <TeamAvatar
              name={teamName}
              tag={teamTag}
              logoUrl={teamLogoUrl}
              size="xs"
            />
          )}
          <span
            className={`truncate text-xs font-bold sm:text-sm ${
              isTbd
                ? "italic font-normal text-slate-500"
                : isWinner
                  ? "text-emerald-200"
                  : isLoser
                    ? "text-slate-500 line-through decoration-slate-600/70"
                    : "text-slate-100"
            }`}
          >
            {teamName ?? "Por definir (TBD)"}
          </span>
          {teamTag && (
            <span
              className={`shrink-0 rounded border px-1 py-0.5 font-mono text-[10px] font-bold uppercase ${
                isLoser
                  ? "border-slate-800 bg-slate-900 text-slate-500"
                  : "border-slate-700 bg-slate-800/90 text-amber-300"
              }`}
            >
              {teamTag}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {isWinner && <Trophy className="h-3.5 w-3.5 text-emerald-400" />}
        <span
          className={`inline-flex min-w-[1.6rem] items-center justify-center rounded-md border px-1.5 py-0.5 font-mono text-xs font-bold ${
            isWinner
              ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
              : score !== null
                ? "border-slate-700/80 bg-slate-900 text-slate-300"
                : "border-slate-800/80 bg-slate-950/60 text-slate-600"
          }`}
        >
          {score !== null ? score : isWinner ? "W" : "–"}
        </span>
      </div>
    </div>
  );
}

interface BracketMatchCardProps {
  title: string;
  stage: PlayoffStage;
  match?: MatchDTO;
  seeds: Record<string, number>;
  fallbackSeedA?: number;
  fallbackSeedB?: number;
  isGrandFinal?: boolean;
}

function BracketMatchCard({
  title,
  stage,
  match,
  seeds,
  fallbackSeedA,
  fallbackSeedB,
  isGrandFinal = false,
}: BracketMatchCardProps) {
  const isCompleted = match?.status === "COMPLETED";
  const winnerId = match?.winnerId ?? null;

  const teamAId = match?.teamAId ?? null;
  const teamBId = match?.teamBId ?? null;

  const isTeamAWinner = Boolean(isCompleted && winnerId && winnerId === teamAId);
  const isTeamBWinner = Boolean(isCompleted && winnerId && winnerId === teamBId);

  const seedA =
    teamAId && seeds[teamAId] !== undefined
      ? seeds[teamAId]
      : (fallbackSeedA ?? null);
  const seedB =
    teamBId && seeds[teamBId] !== undefined
      ? seeds[teamBId]
      : (fallbackSeedB ?? null);

  const durationText = formatMinutes(match?.durationMinutes ?? null);
  const scheduledLabel = formatMatchSchedule(
    stage,
    match?.roundNumber ?? 1,
    match?.scheduledTime
  );

  return (
    <div
      className={`overflow-hidden rounded-xl border shadow-lg shadow-black/40 transition ${
        isGrandFinal
          ? "border-amber-500/50 bg-slate-950/95 ring-1 ring-amber-500/20"
          : isCompleted
            ? "border-slate-700/90 bg-slate-950/90"
            : "border-slate-800/90 bg-slate-950/85"
      }`}
    >
      {/* Header compacto de serie */}
      <div
        className={`flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
          isGrandFinal
            ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
            : "border-slate-800/80 bg-slate-900/70 text-slate-400"
        }`}
      >
        <span className="truncate">{title}</span>
        <div className="flex shrink-0 items-center gap-2">
          {scheduledLabel && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold normal-case text-sky-300">
              <CalendarClock className="h-2.5 w-2.5" />
              {scheduledLabel}
            </span>
          )}
          {durationText && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold normal-case text-amber-300/90">
              <Clock className="h-2.5 w-2.5" />
              {durationText}
            </span>
          )}
          <span
            className={
              isCompleted ? "text-emerald-400" : "text-slate-500"
            }
          >
            {isCompleted ? "Finalizada" : "Pendiente"}
          </span>
        </div>
      </div>

      {/* Equipos */}
      <div className="divide-y divide-slate-800/80">
        <BracketTeamSlot
          teamName={match?.teamA?.name ?? null}
          teamTag={match?.teamA?.tag ?? null}
          teamLogoUrl={match?.teamA?.logoUrl ?? null}
          seed={seedA}
          score={match?.scoreA ?? null}
          isWinner={isTeamAWinner}
          isLoser={isTeamBWinner}
        />
        <BracketTeamSlot
          teamName={match?.teamB?.name ?? null}
          teamTag={match?.teamB?.tag ?? null}
          teamLogoUrl={match?.teamB?.logoUrl ?? null}
          seed={seedB}
          score={match?.scoreB ?? null}
          isWinner={isTeamBWinner}
          isLoser={isTeamAWinner}
        />
      </div>
    </div>
  );
}

export default function PlayoffsBracket({
  tournament,
  playoffMatches,
  standings,
  seeds = {},
}: PlayoffsBracketProps) {
  // Si aún no se han generado los Playoffs, mostrar estado informativo + proyección Top 8 si hay >= 8 equipos
  if (playoffMatches.length === 0) {
    const orderedStandings = [...standings].sort((a, b) => a.rank - b.rank);
    const canProjectTop8 = orderedStandings.length >= 8;

    return (
      <section aria-label="Llaves de Playoffs" className="space-y-6">
        <div className="rounded-2xl border border-slate-800/90 bg-slate-950/85 px-6 py-12 text-center shadow-2xl shadow-black/40">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <GitBranch className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-100">
            Playoffs Top 8 aún no generados
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
            Las llaves eliminatorias (Cuartos de Final, Semifinales y Gran
            Final) se generarán oficialmente al concluir la Ronda{" "}
            {tournament.totalRounds} de la Fase Suiza tomando al Top 8 de la
            tabla.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-1 font-semibold text-sky-200">
              <CalendarDays className="h-3.5 w-3.5 text-sky-300" />
              Cuartos: {PLAYOFF_STAGE_DAYS.QUARTERFINAL}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-1 font-semibold text-sky-200">
              <CalendarDays className="h-3.5 w-3.5 text-sky-300" />
              Semifinales: {PLAYOFF_STAGE_DAYS.SEMIFINAL}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 font-semibold text-amber-200">
              <CalendarDays className="h-3.5 w-3.5 text-amber-300" />
              Gran Final: {PLAYOFF_STAGE_DAYS.FINAL}
            </span>
          </div>
          <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
            <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 font-mono">
              #1 vs #8
            </span>
            <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 font-mono">
              #4 vs #5
            </span>
            <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 font-mono">
              #2 vs #7
            </span>
            <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 font-mono">
              #3 vs #6
            </span>
          </div>
        </div>

        {/* Proyección provisional del Top 8 actual */}
        {canProjectTop8 && (
          <div className="rounded-2xl border border-amber-500/25 bg-slate-950/80 p-5 shadow-xl shadow-black/30">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Proyección actual Top 8 (Cuartos de Final)
                </h3>
              </div>
              <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                Provisional · Sujeto a cambios en Fase Suiza
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {QUARTERFINAL_BLUEPRINT.map(({ position, label, seedA, seedB }) => {
                const rowA = orderedStandings[seedA - 1];
                const rowB = orderedStandings[seedB - 1];
                const projectedSchedule = formatMatchSchedule(
                  "QUARTERFINAL",
                  1,
                  getDefaultPlayoffTime("QUARTERFINAL", position)
                );
                return (
                  <div
                    key={position}
                    className="overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/50"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span>
                        Cuartos {position} · {label}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono normal-case text-sky-300">
                        <CalendarClock className="h-2.5 w-2.5" />
                        {projectedSchedule}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-800/70">
                      <div className="flex items-center gap-2 px-3 py-2 text-xs">
                        <span className="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded border border-amber-500/30 bg-amber-500/10 font-mono text-[10px] font-bold text-amber-300">
                          #{seedA}
                        </span>
                        <TeamAvatar
                          name={rowA.teamName}
                          tag={rowA.teamTag}
                          logoUrl={rowA.teamLogoUrl}
                          size="xs"
                        />
                        <span className="truncate font-semibold text-slate-200">
                          {rowA.teamName}
                        </span>
                        {rowA.teamTag && (
                          <span className="ml-auto rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                            {rowA.teamTag}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 px-3 py-2 text-xs">
                        <span className="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded border border-amber-500/30 bg-amber-500/10 font-mono text-[10px] font-bold text-amber-300">
                          #{seedB}
                        </span>
                        <TeamAvatar
                          name={rowB.teamName}
                          tag={rowB.teamTag}
                          logoUrl={rowB.teamLogoUrl}
                          size="xs"
                        />
                        <span className="truncate font-semibold text-slate-200">
                          {rowB.teamName}
                        </span>
                        {rowB.teamTag && (
                          <span className="ml-auto rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                            {rowB.teamTag}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    );
  }

  // Mapa rápido por etapa y posición
  const findMatch = (
    stage: "QUARTERFINAL" | "SEMIFINAL" | "FINAL",
    position: number
  ) =>
    playoffMatches.find(
      (m) => m.stage === stage && m.bracketPosition === position
    );

  const qf1 = findMatch("QUARTERFINAL", 1);
  const qf2 = findMatch("QUARTERFINAL", 2);
  const qf3 = findMatch("QUARTERFINAL", 3);
  const qf4 = findMatch("QUARTERFINAL", 4);

  const sf1 = findMatch("SEMIFINAL", 1);
  const sf2 = findMatch("SEMIFINAL", 2);
  const grandFinal = findMatch("FINAL", 1);

  const champion =
    grandFinal?.status === "COMPLETED" && grandFinal.winner
      ? grandFinal.winner
      : null;
  const championSeed =
    champion && seeds[champion.id] !== undefined ? seeds[champion.id] : null;

  return (
    <section
      aria-label="Árbol de Playoffs Top 8"
      className="space-y-6"
    >
      {/* Encabezado */}
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-800/90 bg-slate-950/85 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <GitBranch className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">
              Llaves de Playoffs — Top 8
            </h2>
            <p className="text-xs text-slate-400">
              Eliminación directa balanceada · Cuartos ({PLAYOFF_STAGE_DAYS.QUARTERFINAL}) · Semifinales ({PLAYOFF_STAGE_DAYS.SEMIFINAL}) · Gran Final ({PLAYOFF_STAGE_DAYS.FINAL})
            </p>
          </div>
        </div>
        {champion && (
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-200">
            <Crown className="h-4 w-4 text-amber-400" />
            <span>Campeón: {champion.name}</span>
          </div>
        )}
      </div>

      {/* VISTA DESKTOP: Árbol visual con conectores alineados */}
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-800/90 bg-slate-950/85 p-6 shadow-2xl shadow-black/40 lg:block">
        <div className="min-w-[980px]">
          {/* Títulos de columnas */}
          <div className="mb-5 grid grid-cols-[1fr_40px_1fr_40px_1fr_32px_230px] items-center text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 py-1.5">
              <div>Cuartos de Final</div>
              <div className="mt-0.5 text-[10px] font-semibold tracking-wider text-sky-300">
                {PLAYOFF_STAGE_DAYS.QUARTERFINAL}
              </div>
            </div>
            <div />
            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 py-1.5">
              <div>Semifinales</div>
              <div className="mt-0.5 text-[10px] font-semibold tracking-wider text-sky-300">
                {PLAYOFF_STAGE_DAYS.SEMIFINAL}
              </div>
            </div>
            <div />
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 py-1.5 text-amber-300">
              <div>Gran Final</div>
              <div className="mt-0.5 text-[10px] font-semibold tracking-wider text-amber-200/90">
                {PLAYOFF_STAGE_DAYS.FINAL}
              </div>
            </div>
            <div />
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/15 py-2.5 text-amber-200">
              Campeón
            </div>
          </div>

          {/* Cuerpo del árbol (altura uniforme para conectores exactos) */}
          <div className="grid h-[560px] grid-cols-[1fr_40px_1fr_40px_1fr_32px_230px]">
            {/* Columna 1: Cuartos (4 llaves en 2 mitades exactas) */}
            <div className="grid grid-rows-2 gap-6">
              <div className="grid grid-rows-2 items-center gap-4">
                <BracketMatchCard
                  title="Cuartos 1 · #1 vs #8"
                  stage="QUARTERFINAL"
                  match={qf1}
                  seeds={seeds}
                  fallbackSeedA={1}
                  fallbackSeedB={8}
                />
                <BracketMatchCard
                  title="Cuartos 2 · #4 vs #5"
                  stage="QUARTERFINAL"
                  match={qf2}
                  seeds={seeds}
                  fallbackSeedA={4}
                  fallbackSeedB={5}
                />
              </div>
              <div className="grid grid-rows-2 items-center gap-4">
                <BracketMatchCard
                  title="Cuartos 3 · #2 vs #7"
                  stage="QUARTERFINAL"
                  match={qf3}
                  seeds={seeds}
                  fallbackSeedA={2}
                  fallbackSeedB={7}
                />
                <BracketMatchCard
                  title="Cuartos 4 · #3 vs #6"
                  stage="QUARTERFINAL"
                  match={qf4}
                  seeds={seeds}
                  fallbackSeedA={3}
                  fallbackSeedB={6}
                />
              </div>
            </div>

            {/* Conectores Cuartos -> Semifinales */}
            <div className="grid grid-rows-2 gap-6">
              {[0, 1].map((half) => (
                <div key={half} className="relative h-full">
                  <div className="absolute left-0 right-1/2 top-[25%] bottom-[25%] rounded-r-lg border-y-2 border-r-2 border-slate-700/80" />
                  <div className="absolute left-1/2 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-slate-700/80" />
                </div>
              ))}
            </div>

            {/* Columna 2: Semifinales */}
            <div className="grid grid-rows-2 gap-6">
              <div className="flex items-center">
                <div className="w-full">
                  <BracketMatchCard
                    title="Semifinal 1"
                    stage="SEMIFINAL"
                    match={sf1}
                    seeds={seeds}
                  />
                </div>
              </div>
              <div className="flex items-center">
                <div className="w-full">
                  <BracketMatchCard
                    title="Semifinal 2"
                    stage="SEMIFINAL"
                    match={sf2}
                    seeds={seeds}
                  />
                </div>
              </div>
            </div>

            {/* Conector Semifinales -> Gran Final */}
            <div className="relative h-full">
              <div className="absolute left-0 right-1/2 top-[25%] bottom-[25%] rounded-r-lg border-y-2 border-r-2 border-amber-500/45" />
              <div className="absolute left-1/2 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-amber-500/45" />
            </div>

            {/* Columna 3: Gran Final */}
            <div className="flex items-center">
              <div className="w-full">
                <BracketMatchCard
                  title="Gran Final"
                  stage="FINAL"
                  match={grandFinal}
                  seeds={seeds}
                  isGrandFinal
                />
              </div>
            </div>

            {/* Conector Gran Final -> Campeón */}
            <div className="relative h-full">
              <div
                className={`absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 ${
                  champion ? "bg-amber-400/70" : "bg-slate-800"
                }`}
              />
            </div>

            {/* Columna 4: Tarjeta de Campeón */}
            <div className="flex items-center">
              <div
                className={`w-full rounded-2xl border p-5 text-center transition ${
                  champion
                    ? "border-amber-400/60 bg-gradient-to-b from-amber-500/20 via-amber-950/30 to-slate-950 shadow-xl shadow-amber-500/15"
                    : "border-dashed border-slate-800 bg-slate-900/40"
                }`}
              >
                <div
                  className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border ${
                    champion
                      ? "border-amber-400/60 bg-amber-500/20 text-amber-300"
                      : "border-slate-800 bg-slate-900 text-slate-600"
                  }`}
                >
                  <Crown className="h-6 w-6" />
                </div>

                <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400/90">
                  {champion ? "Campeón del Torneo" : "Trono Vacante"}
                </p>

                {champion ? (
                  <div className="mt-2 space-y-2">
                    <div className="flex justify-center">
                      <TeamAvatar
                        name={champion.name}
                        tag={champion.tag}
                        logoUrl={champion.logoUrl}
                        size="lg"
                      />
                    </div>
                    <p className="text-base font-extrabold text-slate-50">
                      {champion.name}
                    </p>
                    <div className="flex items-center justify-center gap-1.5">
                      {champion.tag && (
                        <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold uppercase text-amber-200">
                          {champion.tag}
                        </span>
                      )}
                      {championSeed !== null && (
                        <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-300">
                          Seed #{championSeed}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Por definir en la Gran Final
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* VISTA MÓVIL / TABLET: Apilado limpio por etapa */}
      <div className="space-y-6 lg:hidden">
        {/* Campeón arriba si ya concluyó */}
        {champion && (
          <div className="rounded-2xl border border-amber-400/60 bg-gradient-to-r from-amber-500/20 via-amber-950/30 to-slate-950 p-5 text-center shadow-lg shadow-amber-500/10">
            <Crown className="mx-auto mb-2 h-8 w-8 text-amber-400" />
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
              Campeón del Torneo
            </p>
            <p className="mt-1 text-xl font-extrabold text-white">
              {champion.name}
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              {champion.tag && (
                <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold uppercase text-amber-200">
                  {champion.tag}
                </span>
              )}
              {championSeed !== null && (
                <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-slate-300">
                  Seed #{championSeed}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Cuartos de Final */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
              Cuartos de Final
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
              <CalendarDays className="h-3 w-3 text-sky-300" />
              {PLAYOFF_STAGE_DAYS.QUARTERFINAL}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <BracketMatchCard
              title="Cuartos 1 · #1 vs #8"
              stage="QUARTERFINAL"
              match={qf1}
              seeds={seeds}
              fallbackSeedA={1}
              fallbackSeedB={8}
            />
            <BracketMatchCard
              title="Cuartos 2 · #4 vs #5"
              stage="QUARTERFINAL"
              match={qf2}
              seeds={seeds}
              fallbackSeedA={4}
              fallbackSeedB={5}
            />
            <BracketMatchCard
              title="Cuartos 3 · #2 vs #7"
              stage="QUARTERFINAL"
              match={qf3}
              seeds={seeds}
              fallbackSeedA={2}
              fallbackSeedB={7}
            />
            <BracketMatchCard
              title="Cuartos 4 · #3 vs #6"
              stage="QUARTERFINAL"
              match={qf4}
              seeds={seeds}
              fallbackSeedA={3}
              fallbackSeedB={6}
            />
          </div>
        </div>

        {/* Semifinales */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
              Semifinales
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
              <CalendarDays className="h-3 w-3 text-sky-300" />
              {PLAYOFF_STAGE_DAYS.SEMIFINAL}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <BracketMatchCard
              title="Semifinal 1 (Ganador C1 vs C2)"
              stage="SEMIFINAL"
              match={sf1}
              seeds={seeds}
            />
            <BracketMatchCard
              title="Semifinal 2 (Ganador C3 vs C4)"
              stage="SEMIFINAL"
              match={sf2}
              seeds={seeds}
            />
          </div>
        </div>

        {/* Gran Final */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Gran Final
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
              <CalendarDays className="h-3 w-3 text-amber-300" />
              {PLAYOFF_STAGE_DAYS.FINAL}
            </span>
          </div>
          <BracketMatchCard
            title="Gran Final"
            stage="FINAL"
            match={grandFinal}
            seeds={seeds}
            isGrandFinal
          />
        </div>
      </div>
    </section>
  );
}
