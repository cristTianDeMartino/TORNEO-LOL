"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ImageOff,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import TeamAvatar from "@/components/TeamAvatar";
import type {
  ApiErrorResponse,
  PlayerInput,
  TeamDTO,
  TeamPlayersResponse,
  TeamResponse,
} from "@/types/tournament";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_AVATAR_BYTES = 4 * 1024 * 1024;

interface AvatarUploadResponse extends TeamResponse {
  logoUrl: string;
  storage: "supabase-storage" | "supabase-db";
}

interface TeamsManagerProps {
  tournamentId: string;
  teams: TeamDTO[];
  onTeamsChanged: () => Promise<void>;
  onUnauthorized: () => void;
  photoOnlyMode?: boolean;
}

export default function TeamsManager({
  tournamentId,
  teams,
  onTeamsChanged,
  onUnauthorized,
  photoOnlyMode = false,
}: TeamsManagerProps) {
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTag, setEditTag] = useState("");
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [uploadingAvatarId, setUploadingAvatarId] = useState<string | null>(
    null
  );
  const [removingAvatarId, setRemovingAvatarId] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [rosterOpenTeamId, setRosterOpenTeamId] = useState<string | null>(null);
  const [rosterDraft, setRosterDraft] = useState<string>("");
  const [savingRosterId, setSavingRosterId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isOddCount = teams.length > 0 && teams.length % 2 === 1;
  const hasTop8Ready = teams.length >= 8;

  async function handleAddTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (photoOnlyMode) return;

    setError(null);
    setFeedback(null);

    const trimmedName = name.trim();
    const trimmedTag = tag.trim();

    if (!trimmedName) {
      setError("Ingresa el nombre del equipo.");
      return;
    }

    if (trimmedTag.length > 6) {
      setError("El tag no puede superar los 6 caracteres.");
      return;
    }

    setIsAdding(true);
    try {
      const response = await fetch(`/api/tournaments/${tournamentId}/teams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          tag: trimmedTag || null,
        }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as TeamResponse | ApiErrorResponse;
      if (!response.ok || !("team" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo registrar el equipo."
        );
        return;
      }

      setName("");
      setTag("");
      setFeedback(`Equipo "${data.team.name}" agregado.`);
      await onTeamsChanged();
    } catch {
      setError("Error de conexión al agregar el equipo.");
    } finally {
      setIsAdding(false);
    }
  }

  function startEditing(team: TeamDTO) {
    if (photoOnlyMode) return;
    setError(null);
    setFeedback(null);
    setEditingId(team.id);
    setEditName(team.name);
    setEditTag(team.tag ?? "");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditTag("");
  }

  async function handleSaveEdit(teamId: string) {
    if (photoOnlyMode) return;

    setError(null);
    setFeedback(null);

    const trimmedName = editName.trim();
    const trimmedTag = editTag.trim();

    if (!trimmedName) {
      setError("El nombre del equipo no puede estar vacío.");
      return;
    }

    if (trimmedTag.length > 6) {
      setError("El tag no puede superar los 6 caracteres.");
      return;
    }

    setSavingEditId(teamId);
    try {
      const response = await fetch(`/api/tournaments/${tournamentId}/teams`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          name: trimmedName,
          tag: trimmedTag || null,
        }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as TeamResponse | ApiErrorResponse;
      if (!response.ok || !("team" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo actualizar el equipo."
        );
        return;
      }

      setEditingId(null);
      setFeedback(`Equipo "${data.team.name}" actualizado.`);
      await onTeamsChanged();
    } catch {
      setError("Error de conexión al actualizar el equipo.");
    } finally {
      setSavingEditId(null);
    }
  }

  async function handleDeleteTeam(team: TeamDTO) {
    if (photoOnlyMode) return;

    setError(null);
    setFeedback(null);
    setDeletingId(team.id);

    try {
      const response = await fetch(
        `/api/tournaments/${tournamentId}/teams?teamId=${encodeURIComponent(team.id)}`,
        {
          method: "DELETE",
        }
      );

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      if (!response.ok) {
        const data = (await response.json()) as ApiErrorResponse;
        setError(data.error || "No se pudo eliminar el equipo.");
        return;
      }

      if (editingId === team.id) {
        cancelEditing();
      }
      setFeedback(`Equipo "${team.name}" eliminado.`);
      await onTeamsChanged();
    } catch {
      setError("Error de conexión al eliminar el equipo.");
    } finally {
      setDeletingId(null);
    }
  }

  function triggerFilePicker(teamId: string) {
    const input = fileInputRefs.current[teamId];
    if (input) {
      input.click();
    }
  }

  async function handleAvatarFileChange(
    team: TeamDTO,
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    setError(null);
    setFeedback(null);

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
      setError("Formato no soportado. Usa una imagen PNG, JPG, WEBP o GIF.");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setError("La imagen supera el límite máximo de 4 MB.");
      return;
    }

    setUploadingAvatarId(team.id);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`/api/teams/${team.id}/avatar`, {
        method: "POST",
        body: formData,
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | AvatarUploadResponse
        | ApiErrorResponse;

      if (!response.ok || !("team" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo subir la foto del equipo."
        );
        return;
      }

      setFeedback(`Foto de "${data.team.name}" actualizada.`);
      await onTeamsChanged();
    } catch {
      setError("Error de conexión al subir la foto del equipo.");
    } finally {
      setUploadingAvatarId(null);
    }
  }

  async function handleRemoveAvatar(team: TeamDTO) {
    if (!team.logoUrl) return;

    setError(null);
    setFeedback(null);
    setRemovingAvatarId(team.id);

    try {
      const response = await fetch(`/api/teams/${team.id}/avatar`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as TeamResponse | ApiErrorResponse;
      if (!response.ok || !("team" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo quitar la foto del equipo."
        );
        return;
      }

      setFeedback(`Foto de "${data.team.name}" eliminada.`);
      await onTeamsChanged();
    } catch {
      setError("Error de conexión al eliminar la foto del equipo.");
    } finally {
      setRemovingAvatarId(null);
    }
  }

  function toggleRosterEditor(team: TeamDTO) {
    setError(null);
    setFeedback(null);
    if (rosterOpenTeamId === team.id) {
      setRosterOpenTeamId(null);
      setRosterDraft("");
      return;
    }
    const existingLines = (team.players ?? []).map((p) => {
      const riotId = p.riotTag ? `${p.nickname}#${p.riotTag}` : p.nickname;
      return p.role ? `${p.role}: ${riotId}` : riotId;
    });
    setRosterOpenTeamId(team.id);
    setRosterDraft(existingLines.join("\n"));
  }

  async function handleSaveRoster(team: TeamDTO) {
    setError(null);
    setFeedback(null);

    const lines = rosterDraft
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const parsedPlayers: PlayerInput[] = lines.map((line) => {
      let role: string | null = null;
      let rest = line;
      const roleMatch = line.match(
        /^(CAP|TOP|JGL|JUNGLE|MID|ADC|BOT|SUP|SUPPORT|SUB)\s*[:\-]\s*(.+)$/i
      );
      if (roleMatch) {
        role = roleMatch[1].toUpperCase();
        rest = roleMatch[2].trim();
      }
      const hashIdx = rest.lastIndexOf("#");
      if (hashIdx > 0) {
        return {
          nickname: rest.slice(0, hashIdx).trim(),
          riotTag: rest.slice(hashIdx + 1).replace(/^#+/, "").trim(),
          role,
        };
      }
      return {
        nickname: rest,
        riotTag: "",
        role,
      };
    });

    setSavingRosterId(team.id);
    try {
      const response = await fetch(`/api/teams/${team.id}/players`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ players: parsedPlayers }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as
        | TeamPlayersResponse
        | ApiErrorResponse;

      if (!response.ok || !("players" in data)) {
        setError(
          "error" in data && data.error
            ? data.error
            : "No se pudo guardar la alineación."
        );
        return;
      }

      setRosterOpenTeamId(null);
      setRosterDraft("");
      setFeedback(
        `Alineación de "${team.name}" guardada (${data.players.length} jugadores).`
      );
      await onTeamsChanged();
    } catch {
      setError("Error de conexión al guardar la alineación.");
    } finally {
      setSavingRosterId(null);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-950/85 p-5 shadow-xl shadow-black/40">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            {photoOnlyMode ? (
              <Camera className="h-4 w-4" />
            ) : (
              <Users className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-100">
                {photoOnlyMode ? "Equipos, Fotos y Rosters" : "Equipos Inscritos"}
              </h2>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                {teams.length}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {photoOnlyMode
                ? "Actualiza la foto de perfil de los equipos del torneo en curso (PNG, JPG, WEBP o GIF · máx. 4 MB)."
                : "Registra, edita o sube la foto de los equipos antes de iniciar la Ronda 1."}
            </p>
          </div>
        </div>
      </div>

      {/* Indicators: Odd BYE & Top 8 readiness (solo en modo edición completa) */}
      {!photoOnlyMode && (
        <div className="mb-4 space-y-2">
          {isOddCount && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Número impar ({teams.length} equipos):</strong> el motor
                suizo asignará automáticamente <strong>1 BYE</strong> por ronda
                (máximo 1 por equipo, +1 victoria sin afectar promedio de
                minutos).
              </span>
            </div>
          )}

          <div
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
              hasTop8Ready
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
                : "border-slate-700/80 bg-slate-900/70 text-slate-300"
            }`}
          >
            {hasTop8Ready ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            )}
            <span>
              {hasTop8Ready ? (
                <>
                  Listo para <strong>Playoffs Top 8</strong> ({teams.length}{" "}
                  equipos registrados).
                </>
              ) : (
                <>
                  Playoffs Top 8 requiere al menos <strong>8 equipos</strong>{" "}
                  (faltan {8 - teams.length} para habilitar llaves finales).
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Quick add form (oculto en photoOnlyMode) */}
      {!photoOnlyMode && (
        <form
          onSubmit={handleAddTeam}
          className="mb-4 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
        >
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Alta rápida de equipo
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isAdding}
              maxLength={80}
              placeholder="Nombre del equipo (ej. T1 Esports)"
              className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60"
            />
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              disabled={isAdding}
              maxLength={6}
              placeholder="Tag (opc.)"
              className="w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-sm uppercase text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60 sm:w-28"
            />
            <button
              type="submit"
              disabled={isAdding || !name.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-amber-500/15 transition hover:from-amber-400 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {isAdding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Agregar
            </button>
          </div>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Teams list */}
      {teams.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 px-4 py-8 text-center">
          <Users className="mx-auto mb-2 h-7 w-7 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">
            Aún no hay equipos registrados
          </p>
          {!photoOnlyMode && (
            <p className="mt-1 text-xs text-slate-500">
              Agrega al menos 2 equipos para iniciar la Ronda 1 (8+ recomendados
              para Playoffs Top 8).
            </p>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-slate-800/70 rounded-xl border border-slate-800/80 bg-slate-900/40">
          {teams.map((team, idx) => {
            const isEditing = !photoOnlyMode && editingId === team.id;
            const isSavingThis = savingEditId === team.id;
            const isDeletingThis = deletingId === team.id;
            const isUploadingThis = uploadingAvatarId === team.id;
            const isRemovingAvatarThis = removingAvatarId === team.id;
            const isAvatarBusy = isUploadingThis || isRemovingAvatarThis;
            const isSavingRosterThis = savingRosterId === team.id;
            const isRosterOpen = rosterOpenTeamId === team.id;
            const isRowBusy = isDeletingThis || isAvatarBusy || isSavingRosterThis;
            const playersCount = team.players?.length ?? 0;

            return (
              <li
                key={team.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-slate-900/70"
              >
                <input
                  ref={(el) => {
                    fileInputRefs.current[team.id] = el;
                  }}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handleAvatarFileChange(team, e)}
                  className="hidden"
                  aria-label={`Subir foto para ${team.name}`}
                />

                {isEditing ? (
                  <div className="flex w-full flex-wrap items-center gap-2">
                    <TeamAvatar
                      name={editName || team.name}
                      tag={editTag || team.tag}
                      logoUrl={team.logoUrl}
                      size="sm"
                    />
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={80}
                      disabled={isSavingThis}
                      aria-label="Editar nombre del equipo"
                      className="min-w-0 flex-1 rounded-lg border border-amber-500/50 bg-slate-950 px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                    <input
                      type="text"
                      value={editTag}
                      onChange={(e) => setEditTag(e.target.value)}
                      maxLength={6}
                      disabled={isSavingThis}
                      placeholder="Tag"
                      aria-label="Editar tag del equipo"
                      className="w-24 rounded-lg border border-amber-500/50 bg-slate-950 px-2.5 py-1.5 text-sm uppercase text-slate-100 outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(team.id)}
                        disabled={isSavingThis || !editName.trim()}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-50"
                      >
                        {isSavingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={isSavingThis}
                        className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 transition hover:text-slate-200"
                        aria-label="Cancelar edición"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 shrink-0 text-right font-mono text-xs text-slate-500">
                        {idx + 1}.
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerFilePicker(team.id)}
                        disabled={isRowBusy}
                        className="group relative shrink-0 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 disabled:cursor-not-allowed disabled:opacity-60"
                        title={
                          team.logoUrl
                            ? `Cambiar foto de ${team.name}`
                            : `Subir foto de ${team.name}`
                        }
                        aria-label={
                          team.logoUrl
                            ? `Cambiar foto de ${team.name}`
                            : `Subir foto de ${team.name}`
                        }
                      >
                        <TeamAvatar
                          name={team.name}
                          tag={team.tag}
                          logoUrl={team.logoUrl}
                          size="sm"
                        />
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-slate-950/70 opacity-0 transition group-hover:opacity-100">
                          {isUploadingThis ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
                          ) : (
                            <Camera className="h-3.5 w-3.5 text-amber-300" />
                          )}
                        </span>
                      </button>
                      <span className="truncate text-sm font-semibold text-slate-100">
                        {team.name}
                      </span>
                      {team.tag && (
                        <span className="shrink-0 rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase text-amber-300">
                          {team.tag}
                        </span>
                      )}
                      {playersCount > 0 && (
                        <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                          {playersCount} jug.
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleRosterEditor(team)}
                        disabled={isRowBusy}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition disabled:opacity-50 ${
                          isRosterOpen
                            ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
                            : "border-transparent text-slate-400 hover:border-sky-500/35 hover:bg-sky-500/10 hover:text-sky-300"
                        }`}
                        title={`Editar jugadores de ${team.name}`}
                        aria-label={`Editar jugadores de ${team.name}`}
                      >
                        <UserRound className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Roster</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerFilePicker(team.id)}
                        disabled={isRowBusy}
                        className={`inline-flex items-center gap-1 rounded-lg border border-transparent text-slate-400 transition hover:border-amber-500/35 hover:bg-amber-500/10 hover:text-amber-300 disabled:opacity-50 ${
                          photoOnlyMode ? "px-2 py-1 text-xs font-medium" : "p-1.5"
                        }`}
                        title={
                          team.logoUrl
                            ? `Cambiar foto de ${team.name}`
                            : `Subir foto de ${team.name}`
                        }
                        aria-label={
                          team.logoUrl
                            ? `Cambiar foto de ${team.name}`
                            : `Subir foto de ${team.name}`
                        }
                      >
                        {isUploadingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        {photoOnlyMode && (
                          <span>{team.logoUrl ? "Cambiar" : "Subir foto"}</span>
                        )}
                      </button>

                      {team.logoUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveAvatar(team)}
                          disabled={isRowBusy}
                          className="rounded-lg border border-transparent p-1.5 text-slate-400 transition hover:border-rose-500/30 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
                          title={`Quitar foto de ${team.name}`}
                          aria-label={`Quitar foto de ${team.name}`}
                        >
                          {isRemovingAvatarThis ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400" />
                          ) : (
                            <ImageOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      {!photoOnlyMode && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditing(team)}
                            disabled={isRowBusy}
                            className="rounded-lg border border-transparent p-1.5 text-slate-400 transition hover:border-slate-700 hover:bg-slate-800 hover:text-amber-300 disabled:opacity-50"
                            title="Editar equipo"
                            aria-label={`Editar ${team.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTeam(team)}
                            disabled={isRowBusy}
                            className="rounded-lg border border-transparent p-1.5 text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-50"
                            title="Eliminar equipo"
                            aria-label={`Eliminar ${team.name}`}
                          >
                            {isDeletingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-red-400" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </>
                      )}
                    </div>

                    {isRosterOpen && (
                      <div className="mt-2 w-full rounded-xl border border-sky-500/30 bg-slate-950/90 p-3">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                            Jugadores de {team.name} (uno por línea: Nickname#TAG)
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRosterEditor(team)}
                            className="rounded p-0.5 text-slate-400 hover:text-slate-200"
                            aria-label="Cerrar editor de roster"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={5}
                          value={rosterDraft}
                          onChange={(e) => setRosterDraft(e.target.value)}
                          disabled={isSavingRosterThis}
                          placeholder={"TOP: Faker#KR1\nJGL: Oner#KR1\nMID: Chovy#KR1\nADC: Gumayusi#KR1\nSUP: Keria#KR1"}
                          className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500/60 focus:ring-2 focus:ring-sky-500/20"
                        />
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => toggleRosterEditor(team)}
                            disabled={isSavingRosterThis}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveRoster(team)}
                            disabled={isSavingRosterThis}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                          >
                            {isSavingRosterThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            Guardar roster
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
