import type { Match, Player, Team, Tournament } from "@prisma/client";
import prisma from "@/lib/prisma";
import { calculateStandings } from "@/lib/standings";
import type {
  EngineMatchInput,
  EngineTeamInput,
  MatchDTO,
  MatchStage,
  MatchStatus,
  PlayerDTO,
  TeamDTO,
  TournamentDTO,
  TournamentStandingsResponse,
  TournamentStatus,
} from "@/types/tournament";

const VALID_TOURNAMENT_STATUSES: ReadonlySet<string> = new Set([
  "DRAFT",
  "SWISS",
  "PLAYOFFS",
  "FINISHED",
]);

const VALID_MATCH_STAGES: ReadonlySet<string> = new Set([
  "SWISS",
  "QUARTERFINAL",
  "SEMIFINAL",
  "FINAL",
]);

const VALID_MATCH_STATUSES: ReadonlySet<string> = new Set([
  "PENDING",
  "COMPLETED",
]);

export function toTournamentStatus(value: string): TournamentStatus {
  if (VALID_TOURNAMENT_STATUSES.has(value)) {
    return value as TournamentStatus;
  }
  return "DRAFT";
}

export function toMatchStage(value: string): MatchStage {
  if (VALID_MATCH_STAGES.has(value)) {
    return value as MatchStage;
  }
  return "SWISS";
}

export function toMatchStatus(value: string): MatchStatus {
  if (VALID_MATCH_STATUSES.has(value)) {
    return value as MatchStatus;
  }
  return "PENDING";
}

export function slugifyTournamentName(value: string): string {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return normalized || "torneo";
}

export function serializePlayer(player: Player): PlayerDTO {
  return {
    id: player.id,
    teamId: player.teamId,
    nickname: player.nickname,
    riotTag: player.riotTag,
    role: player.role ?? null,
    opggUrl: player.opggUrl ?? null,
    sortOrder: player.sortOrder,
  };
}

export type TeamWithPlayers = Team & {
  players?: Player[];
};

export function serializeTeam(team: TeamWithPlayers): TeamDTO {
  const dto: TeamDTO = {
    id: team.id,
    tournamentId: team.tournamentId,
    name: team.name,
    tag: team.tag,
    logoUrl: team.logoUrl ?? null,
    hadBye: team.hadBye,
  };

  if ("players" in team && Array.isArray(team.players)) {
    dto.players = team.players.map(serializePlayer);
  }

  return dto;
}

export type MatchWithRelations = Match & {
  teamA?: Team | null;
  teamB?: Team | null;
  winner?: Team | null;
};

export function serializeMatch(match: MatchWithRelations): MatchDTO {
  const dto: MatchDTO = {
    id: match.id,
    tournamentId: match.tournamentId,
    stage: toMatchStage(match.stage),
    roundNumber: match.roundNumber,
    bracketPosition: match.bracketPosition,
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    isBye: match.isBye,
    winnerId: match.winnerId,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    durationMinutes: match.durationMinutes,
    scheduledTime: match.scheduledTime ?? null,
    status: toMatchStatus(match.status),
  };

  if ("teamA" in match && match.teamA !== undefined) {
    dto.teamA = match.teamA ? serializeTeam(match.teamA) : null;
  }
  if ("teamB" in match && match.teamB !== undefined) {
    dto.teamB = match.teamB ? serializeTeam(match.teamB) : null;
  }
  if ("winner" in match && match.winner !== undefined) {
    dto.winner = match.winner ? serializeTeam(match.winner) : null;
  }

  return dto;
}

export type TournamentWithCount = Tournament & {
  _count?: {
    teams: number;
    matches: number;
  };
};

export function serializeTournament(
  tournament: TournamentWithCount
): TournamentDTO {
  const dto: TournamentDTO = {
    id: tournament.id,
    name: tournament.name,
    slug: tournament.slug,
    totalRounds: tournament.totalRounds,
    currentRound: tournament.currentRound,
    status: toTournamentStatus(tournament.status),
    createdAt: tournament.createdAt.toISOString(),
  };

  if (tournament._count) {
    dto._count = {
      teams: tournament._count.teams,
      matches: tournament._count.matches,
    };
  }

  return dto;
}

export async function getPublicTournaments(): Promise<TournamentDTO[]> {
  const tournaments = await prisma.tournament.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          teams: true,
          matches: true,
        },
      },
    },
  });

  return tournaments.map(serializeTournament);
}

export async function getTournamentDashboardBySlug(
  slugOrId: string
): Promise<TournamentStandingsResponse | null> {
  const key = slugOrId.trim();
  if (!key) {
    return null;
  }

  const tournament = await prisma.tournament.findFirst({
    where: {
      OR: [{ slug: key }, { id: key }],
    },
    include: {
      teams: {
        orderBy: { name: "asc" },
        include: {
          players: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
      },
      matches: {
        include: {
          teamA: true,
          teamB: true,
          winner: true,
        },
      },
      _count: {
        select: {
          teams: true,
          matches: true,
        },
      },
    },
  });

  if (!tournament) {
    return null;
  }

  const engineTeams: EngineTeamInput[] = tournament.teams.map((team) => ({
    id: team.id,
    name: team.name,
    tag: team.tag,
    logoUrl: team.logoUrl,
    hadBye: team.hadBye,
  }));

  const engineMatches: EngineMatchInput[] = tournament.matches.map((match) => ({
    id: match.id,
    stage: toMatchStage(match.stage),
    roundNumber: match.roundNumber,
    bracketPosition: match.bracketPosition,
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    isBye: match.isBye,
    winnerId: match.winnerId,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    durationMinutes: match.durationMinutes,
    scheduledTime: match.scheduledTime ?? null,
    status: toMatchStatus(match.status),
  }));

  const standings = calculateStandings(engineTeams, engineMatches);

  const swissMatches = tournament.matches
    .filter((match) => match.stage === "SWISS")
    .sort((a, b) => {
      if (a.roundNumber !== b.roundNumber) {
        return a.roundNumber - b.roundNumber;
      }
      if (a.isBye !== b.isBye) {
        return Number(a.isBye) - Number(b.isBye);
      }
      const timeA = a.scheduledTime ?? "99:99";
      const timeB = b.scheduledTime ?? "99:99";
      if (timeA !== timeB) {
        return timeA.localeCompare(timeB);
      }
      return a.id.localeCompare(b.id);
    })
    .map(serializeMatch);

  const playoffMatches = tournament.matches
    .filter((match) => match.stage !== "SWISS")
    .sort((a, b) => {
      if (a.roundNumber !== b.roundNumber) {
        return a.roundNumber - b.roundNumber;
      }
      const posA = a.bracketPosition ?? Number.MAX_SAFE_INTEGER;
      const posB = b.bracketPosition ?? Number.MAX_SAFE_INTEGER;
      if (posA !== posB) {
        return posA - posB;
      }
      return a.id.localeCompare(b.id);
    })
    .map(serializeMatch);

  const seeds: Record<string, number> = {};
  for (const row of standings) {
    if (row.rank <= 8) {
      seeds[row.teamId] = row.rank;
    }
  }

  return {
    tournament: serializeTournament(tournament),
    teams: tournament.teams.map(serializeTeam),
    standings,
    swissMatches,
    playoffMatches,
    seeds,
  };
}
