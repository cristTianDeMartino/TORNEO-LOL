"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Search,
  Shield,
  Trophy,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { StandingRow, TeamDTO } from "@/types/tournament";
import TeamAvatar from "@/components/TeamAvatar";

interface TeamsRosterViewProps {
  teams: TeamDTO[];
  standings: StandingRow[];
}

function formatRiotId(nickname: string, riotTag: string): string {
  const cleanNick = nickname.trim();
  const cleanTag = riotTag.replace(/^#+/, "").trim();
  return cleanTag ? `${cleanNick}#${cleanTag}` : cleanNick;
}

export default function TeamsRosterView({
  teams,
  standings,
}: TeamsRosterViewProps) {
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const standingsByTeamId = useMemo(() => {
    const map = new Map<string, StandingRow>();
    for (const row of standings) {
      map.set(row.teamId, row);
    }
    return map;
  }, [standings]);

  // Ordenar por posición actual en la tabla (si hay standings), y luego alfabéticamente
  const orderedTeams = useMemo(() => {
    return [...teams].sort((a, b) => {
      const rankA = standingsByTeamId.get(a.id)?.rank ?? Number.MAX_SAFE_INTEGER;
      const rankB = standingsByTeamId.get(b.id)?.rank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return a.name.localeCompare(b.name, "es");
    });
  }, [teams, standingsByTeamId]);

  const filteredTeams = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return orderedTeams;
    }

    return orderedTeams.filter((team) => {
      if (team.name.toLowerCase().includes(q)) {
        return true;
      }
      if (team.tag && team.tag.toLowerCase().includes(q)) {
        return true;
      }
      return (team.players ?? []).some((player) => {
        const fullId = formatRiotId(player.nickname, player.riotTag).toLowerCase();
        return (
          player.nickname.toLowerCase().includes(q) ||
          player.riotTag.toLowerCase().includes(q) ||
          fullId.includes(q)
        );
      });
    });
  }, [orderedTeams, query]);

  const totalPlayers = useMemo(
    () => teams.reduce((sum, team) => sum + (team.players?.length ?? 0), 0),
    [teams]
  );

  async function handleCopyRiotId(playerId: string, riotId: string) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(riotId);
      } else {
        const tempInput = document.createElement("input");
        tempInput.value = riotId;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }
      setCopiedId(playerId);
      window.setTimeout(() => {
        setCopiedId((current) => (current === playerId ? null : current));
      }, 1800);
    } catch {
      // Sin acceso al portapapeles
    }
  }

  if (teams.length === 0) {
    return (
      <section
        aria-label="Equipos participantes"
        className="rounded-2xl border border-slate-800/90 bg-slate-950/85 px-6 py-16 text-center shadow-2xl shadow-black/40"
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Users className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-100">
          Aún no hay equipos registrados
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Cuando la administración registre los equipos y sus alineaciones,
          podrás consultar cada logo y los Riot IDs de todos los jugadores aquí.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Equipos y alineaciones" className="space-y-5">
      {/* Cabecera + buscador */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-950/85 p-4 shadow-xl shadow-black/30 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">
              Equipos y Alineaciones Oficiales
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {teams.length} equipos registrados ·{" "}
              {totalPlayers > 0
                ? `${totalPlayers} jugadores con Riot ID (#)`
                : "Rosters en proceso de carga"}
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar equipo, tag o jugador#..."
              aria-label="Buscar equipo o jugador"
              className="w-full rounded-xl border border-slate-800 bg-slate-900/90 py-2 pl-9 pr-9 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20 sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Resultado vacío de búsqueda */}
      {filteredTeams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/70 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-200">
            No se encontraron equipos ni jugadores para &ldquo;{query}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
          >
            Ver todos los equipos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredTeams.map((team) => {
            const standing = standingsByTeamId.get(team.id);
            const players = team.players ?? [];

            return (
              <article
                key={team.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/90 shadow-xl shadow-black/40 transition hover:border-amber-500/40"
              >
                {/* Cabecera del equipo con logo en grande */}
                <div className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-slate-900/95 via-slate-900/60 to-slate-950 px-5 pb-5 pt-6">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-12 left-1/2 h-32 w-52 -translate-x-1/2 rounded-full bg-amber-500/10 blur-3xl transition group-hover:bg-amber-500/15"
                  />

                  {/* Badges superiores: seed/posición y récord */}
                  <div className="relative z-10 mb-4 flex items-center justify-between gap-2">
                    {standing ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                          standing.qualifiedTop8
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                            : "border-slate-700/80 bg-slate-900/90 text-slate-400"
                        }`}
                      >
                        <Trophy className="h-3 w-3" />
                        <span>#{standing.rank}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        <Shield className="h-3 w-3 text-amber-400/80" />
                        Equipo
                      </span>
                    )}

                    {standing && (
                      <span className="rounded-full border border-slate-800 bg-slate-900/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                        <span className="text-emerald-400">{standing.wins}V</span>
                        {" - "}
                        <span className="text-rose-400">{standing.losses}D</span>
                      </span>
                    )}
                  </div>

                  {/* Logo en grande centrado + nombre del equipo */}
                  <div className="relative z-10 flex flex-col items-center text-center">
                    <div className="rounded-2xl p-1 ring-1 ring-amber-500/25 shadow-xl shadow-black/50 transition group-hover:ring-amber-400/45">
                      <TeamAvatar
                        name={team.name}
                        tag={team.tag}
                        logoUrl={team.logoUrl}
                        size="xl"
                      />
                    </div>

                    <h3 className="mt-3.5 text-lg font-extrabold tracking-tight text-white sm:text-xl">
                      {team.name}
                    </h3>

                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                      {team.tag && (
                        <span className="rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          [{team.tag}]
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-400">
                        {players.length}{" "}
                        {players.length === 1 ? "jugador" : "jugadores"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Roster de jugadores */}
                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Alineación (Riot ID)</span>
                    <span className="font-mono text-[10px] font-normal normal-case text-slate-500">
                      Clic en nick → OP.GG
                    </span>
                  </div>

                  {players.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800/90 bg-slate-900/30 px-4 py-6 text-center">
                      <UserRound className="mb-2 h-6 w-6 text-slate-600" />
                      <p className="text-xs font-medium text-slate-400">
                        Jugadores pendientes por cargar
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Aquí aparecerán los nicknames con su #TAG
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {players.map((player, index) => {
                        const fullRiotId = formatRiotId(
                          player.nickname,
                          player.riotTag
                        );
                        const isCopied = copiedId === player.id;
                        const cleanTag = player.riotTag
                          .replace(/^#+/, "")
                          .trim();
                        const hasVerifiedOpgg = Boolean(player.opggUrl);

                        return (
                          <li
                            key={player.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 transition hover:border-slate-700/90 hover:bg-slate-900"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <span
                                className={`inline-flex h-6 min-w-[2.1rem] shrink-0 items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold uppercase ${
                                  player.role === "CAP"
                                    ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                                    : "border-slate-700/80 bg-slate-950 text-slate-400"
                                }`}
                              >
                                {player.role ?? `P${index + 1}`}
                              </span>

                              {hasVerifiedOpgg && player.opggUrl ? (
                                <a
                                  href={player.opggUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Abrir perfil de ${fullRiotId} en OP.GG`}
                                  className="group/link flex min-w-0 flex-1 items-center gap-1.5 text-sm transition"
                                >
                                  <span className="truncate">
                                    <span className="font-bold text-slate-100 underline-offset-2 group-hover/link:text-sky-300 group-hover/link:underline">
                                      {player.nickname}
                                    </span>
                                    {cleanTag && (
                                      <span className="ml-0.5 font-mono text-xs font-semibold text-amber-300/90 group-hover/link:text-sky-300">
                                        #{cleanTag}
                                      </span>
                                    )}
                                  </span>
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-300 opacity-80 transition group-hover/link:border-sky-400/60 group-hover/link:bg-sky-500/20 group-hover/link:opacity-100">
                                    OP.GG
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </span>
                                </a>
                              ) : (
                                <span
                                  title="Perfil no enlazado en OP.GG"
                                  className="min-w-0 flex-1 truncate text-sm"
                                >
                                  <span className="font-bold text-slate-100">
                                    {player.nickname}
                                  </span>
                                  {cleanTag && (
                                    <span className="ml-0.5 font-mono text-xs font-semibold text-amber-300/90">
                                      #{cleanTag}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyRiotId(player.id, fullRiotId)
                              }
                              title={`Copiar ${fullRiotId}`}
                              aria-label={`Copiar ${fullRiotId}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-transparent px-1.5 py-1 text-[11px] text-slate-500 transition hover:border-slate-700 hover:bg-slate-800 hover:text-slate-200"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span className="font-semibold text-emerald-300">
                                    Copiado
                                  </span>
                                </>
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
