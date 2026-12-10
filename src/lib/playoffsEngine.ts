import type {
  PlayoffAdvancementTarget,
  PlayoffMatch,
  PlayoffStage,
  StandingRow,
} from "@/types/tournament";

/**
 * Definición oficial de llaves de Cuartos de Final Top 8 (RF-10):
 *  - Pos 1 (Llave A): Seed #1 vs Seed #8
 *  - Pos 2 (Llave B): Seed #4 vs Seed #5
 *  - Pos 3 (Llave C): Seed #2 vs Seed #7
 *  - Pos 4 (Llave D): Seed #3 vs Seed #6
 */
const QUARTERFINAL_SEEDS: ReadonlyArray<{
  bracketPosition: number;
  seedA: number;
  seedB: number;
}> = [
  { bracketPosition: 1, seedA: 1, seedB: 8 },
  { bracketPosition: 2, seedA: 4, seedB: 5 },
  { bracketPosition: 3, seedA: 2, seedB: 7 },
  { bracketPosition: 4, seedA: 3, seedB: 6 },
];

/**
 * Genera el árbol completo de Playoffs Top 8 (7 partidas: 4 Cuartos, 2 Semifinales, 1 Gran Final).
 * Toma los 8 mejores equipos de `standings` ordenados por `rank` (Seeds 1..8).
 */
export function generatePlayoffsBracket(
  standings: StandingRow[]
): PlayoffMatch[] {
  if (standings.length < 8) {
    throw new Error(
      `Se requieren al menos 8 equipos clasificados para generar Playoffs Top 8 (recibidos: ${standings.length}).`
    );
  }

  const ordered = [...standings].sort((a, b) => a.rank - b.rank);
  const top8 = ordered.slice(0, 8);

  const uniqueIds = new Set(top8.map((row) => row.teamId));
  if (uniqueIds.size < 8) {
    throw new Error(
      "Los 8 clasificados a Playoffs deben ser equipos distintos."
    );
  }

  const quarterfinals: PlayoffMatch[] = QUARTERFINAL_SEEDS.map(
    ({ bracketPosition, seedA, seedB }) => ({
      stage: "QUARTERFINAL",
      roundNumber: 1,
      bracketPosition,
      teamAId: top8[seedA - 1].teamId,
      teamBId: top8[seedB - 1].teamId,
      seedA,
      seedB,
      winnerId: null,
      scoreA: null,
      scoreB: null,
      status: "PENDING",
    })
  );

  const semifinals: PlayoffMatch[] = [1, 2].map((bracketPosition) => ({
    stage: "SEMIFINAL",
    roundNumber: 2,
    bracketPosition,
    teamAId: null,
    teamBId: null,
    seedA: null,
    seedB: null,
    winnerId: null,
    scoreA: null,
    scoreB: null,
    status: "PENDING",
  }));

  const grandFinal: PlayoffMatch = {
    stage: "FINAL",
    roundNumber: 3,
    bracketPosition: 1,
    teamAId: null,
    teamBId: null,
    seedA: null,
    seedB: null,
    winnerId: null,
    scoreA: null,
    scoreB: null,
    status: "PENDING",
  };

  return [...quarterfinals, ...semifinals, grandFinal];
}

/**
 * Determina el destino del ganador en la siguiente ronda de Playoffs (RF-11):
 *  - Cuartos pos 1 → Semifinal pos 1 (teamAId)
 *  - Cuartos pos 2 → Semifinal pos 1 (teamBId)
 *  - Cuartos pos 3 → Semifinal pos 2 (teamAId)
 *  - Cuartos pos 4 → Semifinal pos 2 (teamBId)
 *  - Semifinal pos 1 → Final pos 1 (teamAId)
 *  - Semifinal pos 2 → Final pos 1 (teamBId)
 *  - Final pos 1 → null (campeón del torneo)
 */
export function getPlayoffAdvancementTarget(
  stage: PlayoffStage,
  bracketPosition: number
): PlayoffAdvancementTarget | null {
  if (stage === "QUARTERFINAL") {
    switch (bracketPosition) {
      case 1:
        return {
          nextStage: "SEMIFINAL",
          nextRoundNumber: 2,
          nextBracketPosition: 1,
          slot: "teamAId",
        };
      case 2:
        return {
          nextStage: "SEMIFINAL",
          nextRoundNumber: 2,
          nextBracketPosition: 1,
          slot: "teamBId",
        };
      case 3:
        return {
          nextStage: "SEMIFINAL",
          nextRoundNumber: 2,
          nextBracketPosition: 2,
          slot: "teamAId",
        };
      case 4:
        return {
          nextStage: "SEMIFINAL",
          nextRoundNumber: 2,
          nextBracketPosition: 2,
          slot: "teamBId",
        };
      default:
        throw new Error(
          `Posición de llave inválida para QUARTERFINAL: ${bracketPosition} (esperado 1..4).`
        );
    }
  }

  if (stage === "SEMIFINAL") {
    switch (bracketPosition) {
      case 1:
        return {
          nextStage: "FINAL",
          nextRoundNumber: 3,
          nextBracketPosition: 1,
          slot: "teamAId",
        };
      case 2:
        return {
          nextStage: "FINAL",
          nextRoundNumber: 3,
          nextBracketPosition: 1,
          slot: "teamBId",
        };
      default:
        throw new Error(
          `Posición de llave inválida para SEMIFINAL: ${bracketPosition} (esperado 1..2).`
        );
    }
  }

  if (stage === "FINAL") {
    if (bracketPosition !== 1) {
      throw new Error(
        `Posición de llave inválida para FINAL: ${bracketPosition} (esperado 1).`
      );
    }
    return null;
  }

  throw new Error(`Etapa de Playoffs no soportada: ${String(stage)}.`);
}

/**
 * Función pura que registra el ganador (y marcador opcional Bo1/Bo3/Bo5) de una serie
 * de Playoffs y propaga automáticamente al ganador a la siguiente ronda del árbol.
 */
export function propagatePlayoffWinner(
  matches: PlayoffMatch[],
  stage: PlayoffStage,
  bracketPosition: number,
  winnerId: string,
  scoreA?: number | null,
  scoreB?: number | null
): PlayoffMatch[] {
  const currentIndex = matches.findIndex(
    (m) => m.stage === stage && m.bracketPosition === bracketPosition
  );

  if (currentIndex === -1) {
    throw new Error(
      `No se encontró la partida de Playoffs (${stage}, posición ${bracketPosition}).`
    );
  }

  const currentMatch = matches[currentIndex];

  if (!currentMatch.teamAId || !currentMatch.teamBId) {
    throw new Error(
      `La serie (${stage}, posición ${bracketPosition}) aún no tiene ambos equipos definidos.`
    );
  }

  if (winnerId !== currentMatch.teamAId && winnerId !== currentMatch.teamBId) {
    throw new Error(
      `El ganador '${winnerId}' no participa en la serie (${stage}, posición ${bracketPosition}).`
    );
  }

  const winnerSeed =
    winnerId === currentMatch.teamAId
      ? (currentMatch.seedA ?? null)
      : (currentMatch.seedB ?? null);

  // Clonar inmutablemente todas las partidas
  const updatedMatches = matches.map((m) => ({ ...m }));

  updatedMatches[currentIndex] = {
    ...currentMatch,
    winnerId,
    scoreA: scoreA !== undefined ? scoreA : (currentMatch.scoreA ?? null),
    scoreB: scoreB !== undefined ? scoreB : (currentMatch.scoreB ?? null),
    status: "COMPLETED",
  };

  const target = getPlayoffAdvancementTarget(stage, bracketPosition);
  if (target) {
    const nextIndex = updatedMatches.findIndex(
      (m) =>
        m.stage === target.nextStage &&
        m.bracketPosition === target.nextBracketPosition
    );

    if (nextIndex === -1) {
      throw new Error(
        `No se encontró la partida destino (${target.nextStage}, posición ${target.nextBracketPosition}) para avanzar al ganador.`
      );
    }

    const nextMatch = { ...updatedMatches[nextIndex] };
    const previousSlotTeamId = nextMatch[target.slot];

    if (target.slot === "teamAId") {
      nextMatch.teamAId = winnerId;
      nextMatch.seedA = winnerSeed;
    } else {
      nextMatch.teamBId = winnerId;
      nextMatch.seedB = winnerSeed;
    }

    // Si se corrigió el ganador de una ronda previa y cambió el equipo del slot,
    // limpiamos cualquier resultado previo inválido en la ronda siguiente.
    if (previousSlotTeamId && previousSlotTeamId !== winnerId) {
      nextMatch.winnerId = null;
      nextMatch.scoreA = null;
      nextMatch.scoreB = null;
      nextMatch.status = "PENDING";
    }

    updatedMatches[nextIndex] = nextMatch;
  }

  return updatedMatches;
}
