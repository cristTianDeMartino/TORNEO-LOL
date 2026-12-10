"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  Crown,
  Loader2,
  Lock,
  Save,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import type {
  ApiErrorResponse,
  MatchDTO,
  TournamentDTO,
  UpdateMatchResponse,
} from "@/types/tournament";
import {
  formatDurationForInput,
  formatMinutes,
  parseDurationMinutes,
} from "./durationUtils";
import {
  ALLOWED_TIME_SLOTS,
  MAX_MATCHES_PER_SLOT,
  PLAYOFF_STAGE_DAYS,
  TIME_SLOT_LABELS,
  countMatchesInSlot,
  formatMatchTime,
  getMatchDay,
  getSwissRoundDay,
} from "@/lib/schedule";
import TeamAvatar from "@/components/TeamAvatar";

interface MatchesCaptureSectionProps {
  tournament: TournamentDTO;
  swissMatches: MatchDTO[];
  playoffMatches: MatchDTO[];
  seeds?: Record<string, number>;
  onMatchSaved: () => Promise<void>;
  onUnauthorized: () => void;
}

interface MatchDraft {
  winnerId: string;
  durationText: string;
  scoreA: string;
  scoreB: string;
}

function getTeamLabel(
  name: string | undefined,
  tag: string | null | undefined,
  fallback = "Por definir (TBD)"
): string {
  if (!name) return fallback;
  return tag ? `[${tag}] ${name}` : name;
}

function parseOptionalIntInput(raw: string): {
  valid: boolean;
  value: number | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, value: null };
  }
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < 0 || n > 99) {
    return { valid: false, value: null };
  }
  return { valid: true, value: n };
}

interface MatchTimeSlotSelectorProps {
  match: MatchDTO;
  roundMatches: MatchDTO[];
  disabled?: boolean;
  onSaved: () => Promise<void>;
  onUnauthorized: () => void;
}

function MatchTimeSlotSelector({
  match,
  roundMatches,
  disabled = false,
  onSaved,
  onUnauthorized,
}: MatchTimeSlotSelectorProps) {
  const [selectedTime, setSelectedTime] = useState<string>(
    match.scheduledTime ?? ""
  );
  const [isSavingTime, setIsSavingTime] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const [timeError, setTimeError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedTime(match.scheduledTime ?? "");
    setTimeError(null);
  }, [match.id, match.scheduledTime]);

  async function handleChange(nextValue: string) {
    const previousValue = selectedTime;
    setSelectedTime(nextValue);
    setTimeError(null);
    setSavedTick(false);
    setIsSavingTime(true);

    try {
      const response = await fetch(`/api/matches/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledTime: nextValue || null,
        }),
      });

      if (response.status === 401) {
        setSelectedTime(previousValue);
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | UpdateMatchResponse
        | ApiErrorResponse;

      if (!response.ok || !("match" in data)) {
        setSelectedTime(previousValue);
        setTimeError(
          "error" in data && data.error
            ? data.error
            : "No se pudo actualizar el horario."
        );
        return;
      }

      setSavedTick(true);
      await onSaved();
      setTimeout(() => setSavedTick(false), 2000);
    } catch {
      setSelectedTime(previousValue);
      setTimeError("Error de conexión al guardar la hora.");
    } finally {
      setIsSavingTime(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <label
          htmlFor={`match-time-${match.id}`}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400"
        >
          <Clock className="h-3 w-3 text-sky-400" />
          <span>Hora:</span>
        </label>
        <div className="relative flex items-center gap-1">
          <select
            id={`match-time-${match.id}`}
            aria-label="Horario de la partida"
            value={selectedTime}
            disabled={disabled || isSavingTime}
            onChange={(e) => void handleChange(e.target.value)}
            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none transition disabled:cursor-not-allowed disabled:opacity-60 ${
              selectedTime
                ? "border-sky-500/40 bg-sky-500/10 text-sky-200 focus:border-sky-400"
                : "border-slate-700 bg-slate-950 text-slate-300 focus:border-amber-500"
            }`}
          >
            <option value="" className="bg-slate-950 text-slate-300">
              Sin hora
            </option>
            {ALLOWED_TIME_SLOTS.map((slot) => {
              const othersCount = countMatchesInSlot(
                roundMatches,
                slot,
                match.id
              );
              const totalCount = countMatchesInSlot(roundMatches, slot);
              const isFullForOther = othersCount >= MAX_MATCHES_PER_SLOT;

              return (
                <option
                  key={slot}
                  value={slot}
                  disabled={isFullForOther}
                  className="bg-slate-950 text-slate-100 disabled:text-slate-500"
                >
                  {TIME_SLOT_LABELS[slot]} ({totalCount}/{MAX_MATCHES_PER_SLOT}
                  {isFullForOther ? " · Lleno" : ""})
                </option>
              );
            })}
          </select>
          {isSavingTime && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          )}
          {!isSavingTime && savedTick && (
            <CheckCircle2
              className="h-3.5 w-3.5 text-emerald-400"
              aria-label="Horario guardado"
            />
          )}
        </div>
      </div>

      {timeError && (
        <span className="max-w-xs text-right text-[11px] text-red-300">
          {timeError}
        </span>
      )}
    </div>
  );
}

interface SwissMatchCardProps {
  match: MatchDTO;
  roundMatches: MatchDTO[];
  locked: boolean;
  onSaved: () => Promise<void>;
  onUnauthorized: () => void;
}

function SwissMatchCard({
  match,
  roundMatches,
  locked,
  onSaved,
  onUnauthorized,
}: SwissMatchCardProps) {
  const [winnerId, setWinnerId] = useState<string>(match.winnerId ?? "");
  const [durationText, setDurationText] = useState<string>(
    formatDurationForInput(match.durationMinutes)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setWinnerId(match.winnerId ?? "");
    setDurationText(formatDurationForInput(match.durationMinutes));
  }, [match.id, match.winnerId, match.durationMinutes]);

  if (match.isBye) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/20 text-sky-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-100">
                {getTeamLabel(match.teamA?.name, match.teamA?.tag)}
              </span>
              <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
                BYE Automático
              </span>
            </div>
            <p className="mt-0.5 text-xs text-sky-200/80">
              +1 Victoria automática · Excluido del promedio de minutos
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Completada
        </span>
      </div>
    );
  }

  const parsedPreview = durationText.trim()
    ? parseDurationMinutes(durationText)
    : null;

  async function handleSave() {
    setError(null);
    setSavedFlag(false);

    if (!winnerId) {
      setError("Selecciona al equipo ganador.");
      return;
    }

    const parsed = parseDurationMinutes(durationText);
    if (!parsed.valid || parsed.value === null) {
      setError(parsed.error ?? "Duración inválida.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`/api/matches/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          winnerId,
          durationMinutes: parsed.value,
        }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | UpdateMatchResponse
        | ApiErrorResponse;

      if (!response.ok || !("match" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo guardar el resultado."
        );
        return;
      }

      setSavedFlag(true);
      await onSaved();
      setTimeout(() => setSavedFlag(false), 2500);
    } catch {
      setError("Error de conexión al guardar la partida.");
    } finally {
      setIsSaving(false);
    }
  }

  const isCompleted = match.status === "COMPLETED";
  const teamASelected = winnerId === match.teamAId;
  const teamBSelected = winnerId === match.teamBId;
  const roundDay = getSwissRoundDay(match.roundNumber);

  return (
    <div
      className={`rounded-xl border p-4 transition ${
        isCompleted
          ? "border-emerald-500/25 bg-slate-900/65"
          : "border-slate-800 bg-slate-900/45"
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Fase Suiza · Ronda {match.roundNumber}
          </span>
          {roundDay && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
              <CalendarDays className="h-3 w-3 text-sky-300" />
              {roundDay}
            </span>
          )}
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Guardada ({formatMinutes(match.durationMinutes)})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              Pendiente
            </span>
          )}
        </div>

        <MatchTimeSlotSelector
          match={match}
          roundMatches={roundMatches}
          disabled={locked || isSaving}
          onSaved={onSaved}
          onUnauthorized={onUnauthorized}
        />
      </div>

      {/* Team selection buttons */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <button
          type="button"
          disabled={locked || isSaving || !match.teamAId}
          onClick={() => {
            if (match.teamAId) {
              setWinnerId(match.teamAId);
              setError(null);
            }
          }}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed ${
            teamASelected
              ? "border-amber-400 bg-amber-500/20 text-amber-100 shadow-md shadow-amber-500/10"
              : "border-slate-800 bg-slate-950/80 text-slate-200 hover:border-slate-600 hover:bg-slate-900"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {match.teamA && (
              <TeamAvatar
                name={match.teamA.name}
                tag={match.teamA.tag}
                logoUrl={match.teamA.logoUrl}
                size="xs"
              />
            )}
            <span className="truncate">
              {getTeamLabel(match.teamA?.name, match.teamA?.tag)}
            </span>
          </span>
          {teamASelected && (
            <Crown className="h-4 w-4 shrink-0 text-amber-400" />
          )}
        </button>

        <span className="text-center font-mono text-xs font-bold uppercase text-slate-500">
          VS
        </span>

        <button
          type="button"
          disabled={locked || isSaving || !match.teamBId}
          onClick={() => {
            if (match.teamBId) {
              setWinnerId(match.teamBId);
              setError(null);
            }
          }}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed ${
            teamBSelected
              ? "border-amber-400 bg-amber-500/20 text-amber-100 shadow-md shadow-amber-500/10"
              : "border-slate-800 bg-slate-950/80 text-slate-200 hover:border-slate-600 hover:bg-slate-900"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {match.teamB && (
              <TeamAvatar
                name={match.teamB.name}
                tag={match.teamB.tag}
                logoUrl={match.teamB.logoUrl}
                size="xs"
              />
            )}
            <span className="truncate">
              {getTeamLabel(match.teamB?.name, match.teamB?.tag)}
            </span>
          </span>
          {teamBSelected && (
            <Crown className="h-4 w-4 shrink-0 text-amber-400" />
          )}
        </button>
      </div>

      {/* Duration & Save controls */}
      {!locked ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-48 sm:flex-none">
              <Clock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={durationText}
                onChange={(e) => {
                  setDurationText(e.target.value);
                  setError(null);
                }}
                disabled={isSaving}
                placeholder="Minutos (32.5 o 32:30)"
                aria-label="Duración en minutos"
                className="w-full rounded-lg border border-slate-800 bg-slate-950/90 py-2 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 sm:text-sm"
              />
            </div>

            {parsedPreview?.valid && parsedPreview.fromClockFormat && (
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-amber-300">
                = {parsedPreview.value?.toFixed(2)} min
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {savedFlag && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Guardado
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving || !winnerId || !durationText.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-amber-500/15 transition hover:from-amber-400 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isCompleted ? "Actualizar" : "Guardar"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500">
          <Lock className="h-3 w-3" />
          Fase Suiza bloqueada (Playoffs ya generados).
        </div>
      )}

      {error && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

interface PlayoffMatchCardProps {
  match: MatchDTO;
  stageMatches: MatchDTO[];
  seeds?: Record<string, number>;
  onSaved: () => Promise<void>;
  onUnauthorized: () => void;
}

const QUARTERFINAL_MATCHUP_LABELS: Record<number, string> = {
  1: "Cuartos 1 (#1 vs #8)",
  2: "Cuartos 2 (#4 vs #5)",
  3: "Cuartos 3 (#2 vs #7)",
  4: "Cuartos 4 (#3 vs #6)",
};

function PlayoffMatchCard({
  match,
  stageMatches,
  seeds,
  onSaved,
  onUnauthorized,
}: PlayoffMatchCardProps) {
  const [draft, setDraft] = useState<MatchDraft>({
    winnerId: match.winnerId ?? "",
    durationText: formatDurationForInput(match.durationMinutes),
    scoreA: match.scoreA !== null ? String(match.scoreA) : "",
    scoreB: match.scoreB !== null ? String(match.scoreB) : "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setDraft({
      winnerId: match.winnerId ?? "",
      durationText: formatDurationForInput(match.durationMinutes),
      scoreA: match.scoreA !== null ? String(match.scoreA) : "",
      scoreB: match.scoreB !== null ? String(match.scoreB) : "",
    });
  }, [
    match.id,
    match.winnerId,
    match.durationMinutes,
    match.scoreA,
    match.scoreB,
    match.teamAId,
    match.teamBId,
  ]);

  const readyToPlay = Boolean(match.teamAId && match.teamBId);
  const isCompleted = match.status === "COMPLETED";
  const seedA = match.teamAId && seeds ? seeds[match.teamAId] : undefined;
  const seedB = match.teamBId && seeds ? seeds[match.teamBId] : undefined;

  const seriesLabel =
    match.stage === "QUARTERFINAL"
      ? (match.bracketPosition &&
          QUARTERFINAL_MATCHUP_LABELS[match.bracketPosition]) ||
        `Cuartos · Llave ${match.bracketPosition ?? ""}`
      : match.stage === "SEMIFINAL"
        ? match.bracketPosition === 1
          ? "Semifinal 1 · Llave Superior"
          : match.bracketPosition === 2
            ? "Semifinal 2 · Llave Inferior"
            : `Semifinal ${match.bracketPosition ?? ""}`
        : "Gran Final";

  async function handleSave() {
    setError(null);
    setSavedFlag(false);

    if (!readyToPlay) {
      setError("Espera a que ambos equipos estén definidos en esta llave.");
      return;
    }

    if (!draft.winnerId) {
      setError("Selecciona al equipo ganador de la serie.");
      return;
    }

    const parsedScoreA = parseOptionalIntInput(draft.scoreA);
    const parsedScoreB = parseOptionalIntInput(draft.scoreB);
    if (!parsedScoreA.valid || !parsedScoreB.valid) {
      setError("Los marcadores deben ser números enteros >= 0 (ej. 2 y 1).");
      return;
    }

    let durationMinutes: number | null = null;
    if (draft.durationText.trim()) {
      const parsedDuration = parseDurationMinutes(draft.durationText);
      if (!parsedDuration.valid || parsedDuration.value === null) {
        setError(parsedDuration.error ?? "Duración inválida.");
        return;
      }
      durationMinutes = parsedDuration.value;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`/api/matches/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          winnerId: draft.winnerId,
          scoreA: parsedScoreA.value,
          scoreB: parsedScoreB.value,
          durationMinutes,
        }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | UpdateMatchResponse
        | ApiErrorResponse;

      if (!response.ok || !("match" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo guardar el resultado de la serie."
        );
        return;
      }

      setSavedFlag(true);
      await onSaved();
      setTimeout(() => setSavedFlag(false), 2500);
    } catch {
      setError("Error de conexión al guardar la serie.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className={`rounded-xl border p-4 transition ${
        match.stage === "FINAL"
          ? "border-amber-500/50 bg-gradient-to-b from-amber-500/10 to-slate-950/90"
          : isCompleted
            ? "border-emerald-500/25 bg-slate-900/65"
            : "border-slate-800 bg-slate-900/45"
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            {match.stage === "FINAL" ? (
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Award className="h-3.5 w-3.5 text-amber-400/80" />
            )}
            {seriesLabel}
          </span>

          {getMatchDay(match.stage, match.roundNumber) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
              <CalendarDays className="h-3 w-3 text-sky-300" />
              {getMatchDay(match.stage, match.roundNumber)}
            </span>
          )}

          {isCompleted ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Finalizada
            </span>
          ) : readyToPlay ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              Lista para capturar
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-400">
              Esperando rival
            </span>
          )}
        </div>

        <MatchTimeSlotSelector
          match={match}
          roundMatches={stageMatches}
          disabled={isSaving}
          onSaved={onSaved}
          onUnauthorized={onUnauthorized}
        />
      </div>

      {/* Team A / B selection */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <button
          type="button"
          disabled={!readyToPlay || isSaving}
          onClick={() => {
            if (match.teamAId) {
              setDraft((prev) => ({ ...prev, winnerId: match.teamAId! }));
              setError(null);
            }
          }}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
            draft.winnerId === match.teamAId && match.teamAId
              ? "border-amber-400 bg-amber-500/20 text-amber-100"
              : "border-slate-800 bg-slate-950/80 text-slate-200 hover:border-slate-600"
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {seedA !== undefined && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                #{seedA}
              </span>
            )}
            <span className="truncate">
              {getTeamLabel(match.teamA?.name, match.teamA?.tag)}
            </span>
          </span>
          {draft.winnerId === match.teamAId && match.teamAId && (
            <Crown className="h-4 w-4 shrink-0 text-amber-400" />
          )}
        </button>

        <span className="text-center font-mono text-xs font-bold uppercase text-slate-500">
          VS
        </span>

        <button
          type="button"
          disabled={!readyToPlay || isSaving}
          onClick={() => {
            if (match.teamBId) {
              setDraft((prev) => ({ ...prev, winnerId: match.teamBId! }));
              setError(null);
            }
          }}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
            draft.winnerId === match.teamBId && match.teamBId
              ? "border-amber-400 bg-amber-500/20 text-amber-100"
              : "border-slate-800 bg-slate-950/80 text-slate-200 hover:border-slate-600"
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {seedB !== undefined && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                #{seedB}
              </span>
            )}
            <span className="truncate">
              {getTeamLabel(match.teamB?.name, match.teamB?.tag)}
            </span>
          </span>
          {draft.winnerId === match.teamBId && match.teamBId && (
            <Crown className="h-4 w-4 shrink-0 text-amber-400" />
          )}
        </button>
      </div>

      {readyToPlay && (
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5">
              <span className="text-[11px] font-medium text-slate-400">
                Marcador (opc.):
              </span>
              <input
                type="number"
                min={0}
                max={99}
                value={draft.scoreA}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, scoreA: e.target.value }))
                }
                disabled={isSaving}
                placeholder="0"
                aria-label="Marcador Equipo A"
                className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center font-mono text-xs text-slate-100 outline-none focus:border-amber-500"
              />
              <span className="text-slate-500">-</span>
              <input
                type="number"
                min={0}
                max={99}
                value={draft.scoreB}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, scoreB: e.target.value }))
                }
                disabled={isSaving}
                placeholder="0"
                aria-label="Marcador Equipo B"
                className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center font-mono text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>

            <div className="relative w-36">
              <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={draft.durationText}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    durationText: e.target.value,
                  }))
                }
                disabled={isSaving}
                placeholder="Min (opc.)"
                aria-label="Duración opcional en minutos"
                className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {savedFlag && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Guardado
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving || !draft.winnerId}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-amber-500/15 transition hover:from-amber-400 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isCompleted ? "Actualizar" : "Guardar y Avanzar"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export default function MatchesCaptureSection({
  tournament,
  swissMatches,
  playoffMatches,
  seeds,
  onMatchSaved,
  onUnauthorized,
}: MatchesCaptureSectionProps) {
  const hasPlayoffs = playoffMatches.length > 0;
  const [activeView, setActiveView] = useState<"SWISS" | "PLAYOFFS">(
    hasPlayoffs ? "PLAYOFFS" : "SWISS"
  );
  const [selectedRound, setSelectedRound] = useState<number>(
    Math.max(tournament.currentRound, 1)
  );

  // Al cambiar de torneo o avanzar a Playoffs / nueva ronda, sincronizar selector
  useEffect(() => {
    setActiveView(playoffMatches.length > 0 ? "PLAYOFFS" : "SWISS");
  }, [tournament.id, playoffMatches.length]);

  const lastSyncedRoundKeyRef = useRef<string>("");

  useEffect(() => {
    const syncKey = `${tournament.id}:${tournament.currentRound}`;
    if (lastSyncedRoundKeyRef.current === syncKey) {
      return;
    }
    lastSyncedRoundKeyRef.current = syncKey;

    if (tournament.currentRound > 0) {
      // Si se generaron varias rondas de golpe, seleccionar la primera ronda con partidas pendientes
      const roundsWithPending = Array.from(
        new Set(
          swissMatches
            .filter((m) => m.status !== "COMPLETED")
            .map((m) => m.roundNumber)
        )
      ).sort((a, b) => a - b);

      if (roundsWithPending.length > 0) {
        setSelectedRound(roundsWithPending[0]);
      } else {
        setSelectedRound(tournament.currentRound);
      }
    }
  }, [tournament.id, tournament.currentRound, swissMatches]);

  const swissRounds = useMemo(() => {
    const map = new Map<number, MatchDTO[]>();
    for (const m of swissMatches) {
      const list = map.get(m.roundNumber);
      if (list) {
        list.push(m);
      } else {
        map.set(m.roundNumber, [m]);
      }
    }
    return map;
  }, [swissMatches]);

  const availableRounds = useMemo(
    () => Array.from(swissRounds.keys()).sort((a, b) => a - b),
    [swissRounds]
  );

  const selectedRoundMatches = swissRounds.get(selectedRound) ?? [];

  const quarterfinals = useMemo(
    () =>
      playoffMatches
        .filter((m) => m.stage === "QUARTERFINAL")
        .sort(
          (a, b) =>
            (a.bracketPosition ?? Number.MAX_SAFE_INTEGER) -
            (b.bracketPosition ?? Number.MAX_SAFE_INTEGER)
        ),
    [playoffMatches]
  );
  const upperQuarterfinals = useMemo(
    () =>
      quarterfinals.filter(
        (m) => m.bracketPosition === 1 || m.bracketPosition === 2
      ),
    [quarterfinals]
  );
  const lowerQuarterfinals = useMemo(
    () =>
      quarterfinals.filter(
        (m) => m.bracketPosition === 3 || m.bracketPosition === 4
      ),
    [quarterfinals]
  );
  const semifinals = useMemo(
    () =>
      playoffMatches
        .filter((m) => m.stage === "SEMIFINAL")
        .sort(
          (a, b) =>
            (a.bracketPosition ?? Number.MAX_SAFE_INTEGER) -
            (b.bracketPosition ?? Number.MAX_SAFE_INTEGER)
        ),
    [playoffMatches]
  );
  const grandFinal = useMemo(
    () => playoffMatches.filter((m) => m.stage === "FINAL"),
    [playoffMatches]
  );

  const swissLocked =
    tournament.status === "PLAYOFFS" || tournament.status === "FINISHED";

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-950/85 p-5 shadow-xl shadow-black/40">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Swords className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Partidas y Captura de Resultados
            </h2>
            <p className="text-xs text-slate-400">
              {activeView === "PLAYOFFS"
                ? "Registra el ganador y marcador (Bo1/Bo3/Bo5) para avanzar automáticamente en el bracket."
                : "Selecciona al ganador e ingresa la duración en minutos (ej. 32.5 o 32:30)."}
            </p>
          </div>
        </div>

        {hasPlayoffs && (
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/90 p-1">
            <button
              type="button"
              onClick={() => setActiveView("PLAYOFFS")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "PLAYOFFS"
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Playoffs (Top 8)
            </button>
            <button
              type="button"
              onClick={() => setActiveView("SWISS")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "SWISS"
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Fase Suiza
            </button>
          </div>
        )}
      </div>

      {/* DRAFT empty state */}
      {tournament.status === "DRAFT" ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 px-6 py-12 text-center">
          <Swords className="mx-auto mb-3 h-8 w-8 text-slate-600" />
          <p className="text-sm font-semibold text-slate-200">
            El torneo aún está en preparación (DRAFT)
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            Agrega todos los equipos participantes en el panel izquierdo (o usa{" "}
            <strong className="text-sky-300">Cargar 10 equipos demo</strong>) y
            luego presiona{" "}
            <strong className="text-amber-300">
              Generar las {tournament.totalRounds} Rondas de Golpe
            </strong>{" "}
            o <strong className="text-violet-300">Simular Suizo</strong>.
          </p>
        </div>
      ) : activeView === "PLAYOFFS" && hasPlayoffs ? (
        <div className="space-y-6">
          {/* Cuartos de Final Balanceados */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Cuartos de Final (Top 8 · Llaves Balanceadas)
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
                  <CalendarDays className="h-3 w-3 text-sky-300" />
                  {PLAYOFF_STAGE_DAYS.QUARTERFINAL}
                </span>
              </div>
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
                #1 y #2 en llaves opuestas · Solo se cruzan en la Final
              </span>
            </div>

            <div className="space-y-4">
              {/* Llave Superior -> Semifinal 1 */}
              <div className="rounded-xl border border-amber-500/20 bg-slate-900/35 p-3.5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Llave Superior (→ Semifinal 1)
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Cuartos 1 (#1 vs #8) · Cuartos 2 (#4 vs #5)
                  </span>
                </div>
                <div className="space-y-3">
                  {upperQuarterfinals.map((match) => (
                    <PlayoffMatchCard
                      key={match.id}
                      match={match}
                      stageMatches={quarterfinals}
                      seeds={seeds}
                      onSaved={onMatchSaved}
                      onUnauthorized={onUnauthorized}
                    />
                  ))}
                </div>
              </div>

              {/* Llave Inferior -> Semifinal 2 */}
              <div className="rounded-xl border border-sky-500/20 bg-slate-900/35 p-3.5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Llave Inferior (→ Semifinal 2)
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Cuartos 3 (#2 vs #7) · Cuartos 4 (#3 vs #6)
                  </span>
                </div>
                <div className="space-y-3">
                  {lowerQuarterfinals.map((match) => (
                    <PlayoffMatchCard
                      key={match.id}
                      match={match}
                      stageMatches={quarterfinals}
                      seeds={seeds}
                      onSaved={onMatchSaved}
                      onUnauthorized={onUnauthorized}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Semifinales */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Semifinales
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
                <CalendarDays className="h-3 w-3 text-sky-300" />
                {PLAYOFF_STAGE_DAYS.SEMIFINAL}
              </span>
            </div>
            <div className="space-y-3">
              {semifinals.map((match) => (
                <PlayoffMatchCard
                  key={match.id}
                  match={match}
                  stageMatches={semifinals}
                  seeds={seeds}
                  onSaved={onMatchSaved}
                  onUnauthorized={onUnauthorized}
                />
              ))}
            </div>
          </div>

          {/* Gran Final */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Gran Final
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                <CalendarDays className="h-3 w-3 text-amber-300" />
                {PLAYOFF_STAGE_DAYS.FINAL}
              </span>
            </div>
            <div className="space-y-3">
              {grandFinal.map((match) => (
                <PlayoffMatchCard
                  key={match.id}
                  match={match}
                  stageMatches={grandFinal}
                  seeds={seeds}
                  onSaved={onMatchSaved}
                  onUnauthorized={onUnauthorized}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* FASE SUIZA */
        <div>
          {/* Round selector pills */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {availableRounds.map((roundNum) => {
              const roundMatches = swissRounds.get(roundNum) ?? [];
              const allDone =
                roundMatches.length > 0 &&
                roundMatches.every((m) => m.status === "COMPLETED");
              const isSelected = selectedRound === roundNum;
              const roundDay = getSwissRoundDay(roundNum);

              return (
                <button
                  key={roundNum}
                  type="button"
                  onClick={() => setSelectedRound(roundNum)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                      : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <span>Ronda {roundNum}</span>
                  {roundDay && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        isSelected
                          ? "bg-amber-400/20 text-amber-100"
                          : "bg-slate-800 text-sky-300"
                      }`}
                    >
                      {roundDay}
                    </span>
                  )}
                  {allDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedRoundMatches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-400">
              No hay partidas registradas para esta ronda.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Resumen compacto de ocupación de horarios de la ronda */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/80 bg-slate-900/40 px-3 py-2">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Clock className="h-3 w-3 text-sky-400" />
                  Horarios R{selectedRound}
                  {getSwissRoundDay(selectedRound)
                    ? ` · ${getSwissRoundDay(selectedRound)}`
                    : ""}{" "}
                  (máx. {MAX_MATCHES_PER_SLOT}/hora):
                </span>
                {ALLOWED_TIME_SLOTS.map((slot) => {
                  const count = countMatchesInSlot(selectedRoundMatches, slot);
                  const isFull = count >= MAX_MATCHES_PER_SLOT;
                  return (
                    <span
                      key={slot}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        isFull
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                          : count > 0
                            ? "border-sky-500/35 bg-sky-500/10 text-sky-200"
                            : "border-slate-800 bg-slate-950/60 text-slate-500"
                      }`}
                    >
                      {formatMatchTime(slot)} · {count}/{MAX_MATCHES_PER_SLOT}
                    </span>
                  );
                })}
              </div>

              {selectedRoundMatches.map((match) => (
                <SwissMatchCard
                  key={match.id}
                  match={match}
                  roundMatches={selectedRoundMatches}
                  locked={swissLocked}
                  onSaved={onMatchSaved}
                  onUnauthorized={onUnauthorized}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
