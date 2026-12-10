import type {
  EngineMatchInput,
  EngineTeamInput,
  StandingRow,
  SwissPairing,
} from "@/types/tournament";
import { calculateStandings } from "@/lib/standings";

/**
 * Genera una clave canónica independiente del orden para un par de equipos.
 */
export function createPairKey(teamAId: string, teamBId: string): string {
  return teamAId < teamBId ? `${teamAId}::${teamBId}` : `${teamBId}::${teamAId}`;
}

/**
 * Construye el conjunto de enfrentamientos previos reales de Fase Suiza.
 */
export function buildPlayedPairsSet(
  previousMatches: EngineMatchInput[]
): Set<string> {
  const played = new Set<string>();
  for (const match of previousMatches) {
    if (
      match.stage === "SWISS" &&
      !match.isBye &&
      match.teamAId &&
      match.teamBId
    ) {
      played.add(createPairKey(match.teamAId, match.teamBId));
    }
  }
  return played;
}

/**
 * Indica si dos equipos ya se enfrentaron previamente en Fase Suiza.
 */
export function hasPlayedBefore(
  teamAId: string,
  teamBId: string,
  playedPairs: ReadonlySet<string>
): boolean {
  return playedPairs.has(createPairKey(teamAId, teamBId));
}

/**
 * Barajado Fisher-Yates determinista según el generador `rng` provisto.
 */
function fisherYatesShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const raw = rng();
    const clamped = Number.isFinite(raw)
      ? Math.min(Math.max(raw, 0), 0.999999999999)
      : 0;
    const j = Math.floor(clamped * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

/**
 * Verifica mediante poda (forward-checking) si el subgrafo de equipos
 * aún sin emparejar todavía puede admitir un emparejamiento perfecto sin rematches.
 */
function canStillMatchRemaining(
  orderedTeamIds: readonly string[],
  used: readonly boolean[],
  playedPairs: ReadonlySet<string>
): boolean {
  const forcedTargets = new Set<number>();

  for (let i = 0; i < orderedTeamIds.length; i++) {
    if (used[i]) continue;

    let validCount = 0;
    let onlyPartner = -1;

    for (let j = 0; j < orderedTeamIds.length; j++) {
      if (i === j || used[j]) continue;
      if (!playedPairs.has(createPairKey(orderedTeamIds[i], orderedTeamIds[j]))) {
        validCount++;
        onlyPartner = j;
        if (validCount >= 2) break;
      }
    }

    // Equipo aislado sin oponentes válidos disponibles
    if (validCount === 0) {
      return false;
    }

    // Si dos equipos forzados (grado 1) requieren exactamente al mismo único rival, es imposible
    if (validCount === 1) {
      if (forcedTargets.has(onlyPartner)) {
        return false;
      }
      forcedTargets.add(onlyPartner);
    }
  }

  return true;
}

/**
 * Empareja equipos ordenados por tabla actual (bloques de récord, bajando sobrantes
 * al mejor disponible del siguiente bloque) usando backtracking para garantizar
 * CERO rematches en Fase Suiza.
 */
function findSwissPairingsByBacktracking(
  orderedStandings: readonly StandingRow[],
  playedPairs: ReadonlySet<string>,
  roundNumber: number
): SwissPairing[] | null {
  const n = orderedStandings.length;
  if (n % 2 !== 0) {
    return null;
  }

  const orderedIds = orderedStandings.map((row) => row.teamId);
  const used = new Array<boolean>(n).fill(false);
  const chosenPairs: Array<[string, string]> = [];

  if (!canStillMatchRemaining(orderedIds, used, playedPairs)) {
    return null;
  }

  const backtrack = (): boolean => {
    // Buscar el equipo mejor posicionado aún sin emparejar
    let firstUnpaired = -1;
    for (let i = 0; i < n; i++) {
      if (!used[i]) {
        firstUnpaired = i;
        break;
      }
    }

    // Todos emparejados con éxito
    if (firstUnpaired === -1) {
      return true;
    }

    const teamAId = orderedIds[firstUnpaired];
    used[firstUnpaired] = true;

    // Al estar ordenados por tabla (wins DESC, desempates ASC), recorrer j > firstUnpaired
    // prioriza rivales del mismo bloque de récord y, si sobra un equipo impar,
    // baja automáticamente al mejor disponible del siguiente bloque.
    for (let j = firstUnpaired + 1; j < n; j++) {
      if (used[j]) continue;

      const teamBId = orderedIds[j];
      if (playedPairs.has(createPairKey(teamAId, teamBId))) {
        continue;
      }

      used[j] = true;
      chosenPairs.push([teamAId, teamBId]);

      if (
        canStillMatchRemaining(orderedIds, used, playedPairs) &&
        backtrack()
      ) {
        return true;
      }

      chosenPairs.pop();
      used[j] = false;
    }

    used[firstUnpaired] = false;
    return false;
  };

  if (!backtrack()) {
    return null;
  }

  return chosenPairs.map(([teamAId, teamBId]) => ({
    roundNumber,
    teamAId,
    teamBId,
    isBye: false,
    winnerId: null,
    status: "PENDING",
  }));
}

/**
 * Genera los emparejamientos de una ronda del Sistema Suizo (RF-06 y RF-07).
 *
 * - Ronda 1: sorteo aleatorio (Fisher-Yates). Si la cantidad de equipos es impar,
 *   asigna BYE al azar (`isBye: true`, `teamBId: null`, `winnerId: teamAId`, `status: "COMPLETED"`).
 * - Rondas 2..N:
 *   - Calcula tabla actual con `calculateStandings`.
 *   - Si es impar, selecciona el BYE desde el último lugar hacia arriba tomando el primer
 *     equipo sin BYE previo que permita un emparejamiento válido sin rematches.
 *   - Empareja el resto por bloques de récord usando backtracking garantizando CERO rematches.
 */
export function generateSwissRound(
  teams: EngineTeamInput[],
  previousMatches: EngineMatchInput[],
  roundNumber: number,
  rng: () => number = Math.random
): SwissPairing[] {
  if (!Number.isInteger(roundNumber) || roundNumber < 1) {
    throw new Error(
      `Número de ronda inválido (${roundNumber}): debe ser un entero mayor o igual a 1.`
    );
  }

  if (teams.length < 2) {
    throw new Error(
      "Se requieren al menos 2 equipos para generar una ronda de Fase Suiza."
    );
  }

  const seenIds = new Set<string>();
  for (const team of teams) {
    if (seenIds.has(team.id)) {
      throw new Error(`Equipo duplicado detectado en el torneo: ${team.id}.`);
    }
    seenIds.add(team.id);
  }

  // RONDA 1: Sorteo aleatorio + BYE aleatorio si es impar
  if (roundNumber === 1) {
    const shuffled = fisherYatesShuffle(teams, rng);
    const pairings: SwissPairing[] = [];

    let byeTeam: EngineTeamInput | null = null;
    if (shuffled.length % 2 === 1) {
      byeTeam = shuffled.pop()!;
    }

    for (let i = 0; i < shuffled.length; i += 2) {
      pairings.push({
        roundNumber: 1,
        teamAId: shuffled[i].id,
        teamBId: shuffled[i + 1].id,
        isBye: false,
        winnerId: null,
        status: "PENDING",
      });
    }

    if (byeTeam) {
      pairings.push({
        roundNumber: 1,
        teamAId: byeTeam.id,
        teamBId: null,
        isBye: true,
        winnerId: byeTeam.id,
        status: "COMPLETED",
      });
    }

    return pairings;
  }

  // RONDAS 2..N: Tabla actual + BYE al último elegible + Backtracking sin rematches
  const standings = calculateStandings(teams, previousMatches);
  const playedPairs = buildPlayedPairsSet(previousMatches);

  // Consolidar equipos que ya recibieron BYE (tanto desde flag de Team como desde historial de partidas)
  const hadByeSet = new Set<string>();
  for (const row of standings) {
    if (row.hadBye) {
      hadByeSet.add(row.teamId);
    }
  }
  for (const match of previousMatches) {
    if (match.stage === "SWISS" && match.isBye) {
      const byeId = match.winnerId ?? match.teamAId ?? match.teamBId;
      if (byeId) hadByeSet.add(byeId);
    }
  }

  // Caso impar: asignar BYE al último equipo elegible (sin BYE previo) que permita emparejar sin rematches
  if (standings.length % 2 === 1) {
    const byeCandidates: StandingRow[] = [];
    for (let i = standings.length - 1; i >= 0; i--) {
      if (!hadByeSet.has(standings[i].teamId)) {
        byeCandidates.push(standings[i]);
      }
    }

    if (byeCandidates.length === 0) {
      throw new Error(
        `No es posible asignar BYE en la ronda ${roundNumber}: todos los equipos ya recibieron su único BYE permitido.`
      );
    }

    for (const candidate of byeCandidates) {
      const remaining = standings.filter(
        (row) => row.teamId !== candidate.teamId
      );
      const pairings = findSwissPairingsByBacktracking(
        remaining,
        playedPairs,
        roundNumber
      );

      if (pairings !== null) {
        pairings.push({
          roundNumber,
          teamAId: candidate.teamId,
          teamBId: null,
          isBye: true,
          winnerId: candidate.teamId,
          status: "COMPLETED",
        });
        return pairings;
      }
    }

    throw new Error(
      `No existe un emparejamiento válido sin rematches para la ronda ${roundNumber} con ${teams.length} equipos.`
    );
  }

  // Caso par: emparejar todos los equipos sin rematches
  const pairings = findSwissPairingsByBacktracking(
    standings,
    playedPairs,
    roundNumber
  );

  if (pairings === null) {
    throw new Error(
      `No existe un emparejamiento válido sin rematches para la ronda ${roundNumber} con ${teams.length} equipos.`
    );
  }

  return pairings;
}

/**
 * Genera TODAS las rondas suizas (1..totalRounds) de golpe de forma aleatoria
 * mediante 1-factorización (método del círculo / Berger) con permutación aleatoria
 * de equipos, orden de rondas y lados A/B.
 *
 * Garantías matemáticas:
 * - CERO rematches entre dos equipos a lo largo de todas las rondas generadas.
 * - Si el número de equipos es impar, cada ronda tiene exactamente 1 BYE y ningún
 *   equipo recibe más de 1 BYE en todo el torneo.
 * - Funciona para cualquier `totalRounds <= maxRounds` (N-1 si N es par, N si N es impar).
 */
export function generateAllSwissRoundsRandomly(
  teams: EngineTeamInput[],
  totalRounds: number,
  rng: () => number = Math.random
): SwissPairing[] {
  if (!Number.isInteger(totalRounds) || totalRounds < 1) {
    throw new Error(
      `Número total de rondas inválido (${totalRounds}): debe ser un entero mayor o igual a 1.`
    );
  }

  if (teams.length < 2) {
    throw new Error(
      "Se requieren al menos 2 equipos para generar las rondas de Fase Suiza."
    );
  }

  const seenIds = new Set<string>();
  for (const team of teams) {
    if (seenIds.has(team.id)) {
      throw new Error(`Equipo duplicado detectado en el torneo: ${team.id}.`);
    }
    seenIds.add(team.id);
  }

  const maxRounds = teams.length % 2 === 0 ? teams.length - 1 : teams.length;
  if (totalRounds > maxRounds) {
    throw new Error(
      `Con ${teams.length} equipos el máximo de rondas aleatorias sin repetir enfrentamientos es ${maxRounds}.`
    );
  }

  // Barajar equipos aleatoriamente y añadir sentinela null (BYE) si es impar
  const shuffledIds = fisherYatesShuffle(
    teams.map((t) => t.id),
    rng
  );
  const slots: Array<string | null> = [...shuffledIds];
  if (slots.length % 2 === 1) {
    slots.push(null);
  }

  const m = slots.length; // Siempre par >= 2
  const allPossibleRounds: Array<Array<[string | null, string | null]>> = [];

  // Construcción de las (m - 1) rondas disjuntas por método del círculo
  const fixed = slots[0];
  const rotating = slots.slice(1); // longitud m - 1

  for (let r = 0; r < m - 1; r++) {
    const currentOrder: Array<string | null> = [fixed, ...rotating];
    const roundPairs: Array<[string | null, string | null]> = [];

    for (let i = 0; i < m / 2; i++) {
      roundPairs.push([currentOrder[i], currentOrder[m - 1 - i]]);
    }

    allPossibleRounds.push(roundPairs);

    // Rotación circular hacia la derecha
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  // Barajar el orden de rondas y tomar exactamente `totalRounds`
  const chosenRounds = fisherYatesShuffle(allPossibleRounds, rng).slice(
    0,
    totalRounds
  );

  const result: SwissPairing[] = [];

  chosenRounds.forEach((pairs, idx) => {
    const roundNumber = idx + 1;
    const shuffledPairs = fisherYatesShuffle(pairs, rng);

    for (const [rawA, rawB] of shuffledPairs) {
      if (rawA === null && rawB === null) continue;

      if (rawA === null || rawB === null) {
        const byeTeamId = (rawA ?? rawB)!;
        result.push({
          roundNumber,
          teamAId: byeTeamId,
          teamBId: null,
          isBye: true,
          winnerId: byeTeamId,
          status: "COMPLETED",
        });
      } else {
        const flipSides = rng() < 0.5;
        result.push({
          roundNumber,
          teamAId: flipSides ? rawB : rawA,
          teamBId: flipSides ? rawA : rawB,
          isBye: false,
          winnerId: null,
          status: "PENDING",
        });
      }
    }
  });

  return result;
}
