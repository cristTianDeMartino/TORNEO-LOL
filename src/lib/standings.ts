import type {
  EngineMatchInput,
  EngineTeamInput,
  StandingRow,
} from "@/types/tournament";

interface MutableTeamStats {
  teamId: string;
  teamName: string;
  teamTag: string | null;
  teamLogoUrl: string | null;
  wins: number;
  losses: number;
  playedMatches: number;
  timedMatches: number;
  totalMinutes: number;
  hadBye: boolean;
}

const FLOAT_EPSILON = 1e-9;

/**
 * Compara dos filas por promedio de minutos (ASC, menor es mejor; null al final)
 * y aplica desempates deterministas finales si persiste igualdad exacta.
 */
function compareByMinutesAndDeterministic(
  a: Omit<StandingRow, "rank" | "qualifiedTop8">,
  b: Omit<StandingRow, "rank" | "qualifiedTop8">
): number {
  // 3. Promedio de minutos de TODAS las partidas reales jugadas (ASC; null al final)
  if (a.avgMinutes === null && b.avgMinutes !== null) return 1;
  if (a.avgMinutes !== null && b.avgMinutes === null) return -1;
  if (a.avgMinutes !== null && b.avgMinutes !== null) {
    const diff = a.avgMinutes - b.avgMinutes;
    if (Math.abs(diff) > FLOAT_EPSILON) {
      return diff;
    }
  }

  // 4. Desempates deterministas finales: losses ASC, teamName alfabético, teamId alfabético
  if (a.losses !== b.losses) {
    return a.losses - b.losses;
  }

  const nameCmp = a.teamName.localeCompare(b.teamName, "es", {
    sensitivity: "base",
  });
  if (nameCmp !== 0) {
    return nameCmp;
  }

  if (a.teamName !== b.teamName) {
    return a.teamName < b.teamName ? -1 : 1;
  }

  if (a.teamId !== b.teamId) {
    return a.teamId < b.teamId ? -1 : 1;
  }

  return 0;
}

/**
 * Calcula la tabla de clasificación de la Fase Suiza según RF-09:
 *  1. Victorias totales DESC (incluye +1 victoria por BYE).
 *  2. Head-to-Head cuando un grupo empatado en victorias tiene exactamente 2 equipos
 *     y se enfrentaron en una partida real completada de Fase Suiza.
 *  3. Promedio de minutos de TODAS las partidas reales jugadas ASC (victorias + derrotas,
 *     excluyendo estrictamente rondas de BYE; equipos con 0 partidas reales quedan al final).
 *  4. Desempate determinista final: losses ASC, teamName alfabético, teamId alfabético.
 */
export function calculateStandings(
  teams: EngineTeamInput[],
  matches: EngineMatchInput[]
): StandingRow[] {
  const statsMap = new Map<string, MutableTeamStats>();

  for (const team of teams) {
    statsMap.set(team.id, {
      teamId: team.id,
      teamName: team.name,
      teamTag: team.tag ?? null,
      teamLogoUrl: team.logoUrl ?? null,
      wins: 0,
      losses: 0,
      playedMatches: 0,
      timedMatches: 0,
      totalMinutes: 0,
      hadBye: Boolean(team.hadBye),
    });
  }

  // Mapa de victorias directas en partidas reales de Fase Suiza: winnerId -> (loserId -> count)
  const headToHeadWins = new Map<string, Map<string, number>>();

  const recordHeadToHeadWin = (winnerId: string, loserId: string) => {
    let opponentMap = headToHeadWins.get(winnerId);
    if (!opponentMap) {
      opponentMap = new Map<string, number>();
      headToHeadWins.set(winnerId, opponentMap);
    }
    opponentMap.set(loserId, (opponentMap.get(loserId) ?? 0) + 1);
  };

  for (const match of matches) {
    if (match.stage !== "SWISS" || match.status !== "COMPLETED") {
      continue;
    }

    if (match.isBye) {
      const byeTeamId = match.winnerId ?? match.teamAId ?? match.teamBId;
      if (!byeTeamId) continue;

      const byeStats = statsMap.get(byeTeamId);
      if (byeStats) {
        byeStats.wins += 1;
        byeStats.hadBye = true;
        // BYE se excluye estrictamente de playedMatches y totalMinutes
      }
      continue;
    }

    // Partida real completada de Fase Suiza
    const { teamAId, teamBId, winnerId, durationMinutes } = match;
    if (!teamAId || !teamBId) {
      continue;
    }

    const statsA = statsMap.get(teamAId);
    const statsB = statsMap.get(teamBId);

    const hasValidDuration =
      typeof durationMinutes === "number" &&
      Number.isFinite(durationMinutes) &&
      durationMinutes >= 0;

    if (statsA) {
      statsA.playedMatches += 1;
      if (hasValidDuration) {
        statsA.totalMinutes += durationMinutes;
        statsA.timedMatches += 1;
      }
    }

    if (statsB) {
      statsB.playedMatches += 1;
      if (hasValidDuration) {
        statsB.totalMinutes += durationMinutes;
        statsB.timedMatches += 1;
      }
    }

    if (winnerId === teamAId) {
      if (statsA) statsA.wins += 1;
      if (statsB) statsB.losses += 1;
      recordHeadToHeadWin(teamAId, teamBId);
    } else if (winnerId === teamBId) {
      if (statsB) statsB.wins += 1;
      if (statsA) statsA.losses += 1;
      recordHeadToHeadWin(teamBId, teamAId);
    }
  }

  // Agrupar por victorias para garantizar orden total y transitividad estricta al aplicar Head-to-Head
  const groupsByWins = new Map<
    number,
    Array<Omit<StandingRow, "rank" | "qualifiedTop8">>
  >();

  for (const stat of statsMap.values()) {
    const avgMinutes =
      stat.playedMatches > 0 && stat.timedMatches > 0
        ? stat.totalMinutes / stat.timedMatches
        : null;

    const row: Omit<StandingRow, "rank" | "qualifiedTop8"> = {
      teamId: stat.teamId,
      teamName: stat.teamName,
      teamTag: stat.teamTag,
      teamLogoUrl: stat.teamLogoUrl,
      wins: stat.wins,
      losses: stat.losses,
      playedMatches: stat.playedMatches,
      totalMinutes: stat.totalMinutes,
      avgMinutes,
      hadBye: stat.hadBye,
    };

    const group = groupsByWins.get(stat.wins);
    if (group) {
      group.push(row);
    } else {
      groupsByWins.set(stat.wins, [row]);
    }
  }

  // 1. Ordenar grupos por wins DESC
  const sortedWinKeys = Array.from(groupsByWins.keys()).sort((a, b) => b - a);
  const orderedRows: Array<Omit<StandingRow, "rank" | "qualifiedTop8">> = [];

  for (const winCount of sortedWinKeys) {
    const group = groupsByWins.get(winCount)!;

    if (group.length === 2) {
      // 2. Head-to-Head estrictamente cuando el grupo empatado tiene exactamente 2 equipos
      const [first, second] = group;
      const firstOverSecond =
        headToHeadWins.get(first.teamId)?.get(second.teamId) ?? 0;
      const secondOverFirst =
        headToHeadWins.get(second.teamId)?.get(first.teamId) ?? 0;

      if (firstOverSecond > secondOverFirst) {
        orderedRows.push(first, second);
      } else if (secondOverFirst > firstOverSecond) {
        orderedRows.push(second, first);
      } else {
        // No jugaron entre sí (o empate en H2H): desempata criterio 3 y 4
        group.sort(compareByMinutesAndDeterministic);
        orderedRows.push(...group);
      }
    } else {
      group.sort(compareByMinutesAndDeterministic);
      orderedRows.push(...group);
    }
  }

  return orderedRows.map((row, index) => {
    const rank = index + 1;
    return {
      ...row,
      rank,
      qualifiedTop8: rank <= 8,
    };
  });
}
