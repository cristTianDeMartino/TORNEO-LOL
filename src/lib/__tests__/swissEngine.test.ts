import { describe, expect, it } from "vitest";
import { calculateStandings } from "@/lib/standings";
import {
  createPairKey,
  generateAllSwissRoundsRandomly,
  generateSwissRound,
} from "@/lib/swissEngine";
import {
  generatePlayoffsBracket,
  getPlayoffAdvancementTarget,
  propagatePlayoffWinner,
} from "@/lib/playoffsEngine";
import type {
  EngineMatchInput,
  EngineTeamInput,
  PlayoffMatch,
  StandingRow,
} from "@/types/tournament";

/**
 * PRNG determinista (Mulberry32) para pruebas reproducibles con múltiples semillas.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createTeams(count: number): EngineTeamInput[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      id: `team-${num}`,
      name: `Equipo ${num}`,
      tag: `EQ${num}`,
      hadBye: false,
    };
  });
}

function verifyAndSimulatePlayoffs(
  finalStandings: StandingRow[],
  rng: () => number
): { bracket: PlayoffMatch[]; championId: string } {
  let bracket = generatePlayoffsBracket(finalStandings);
  expect(bracket).toHaveLength(7);

  const qf1 = bracket.find(
    (m) => m.stage === "QUARTERFINAL" && m.bracketPosition === 1
  )!;
  const qf2 = bracket.find(
    (m) => m.stage === "QUARTERFINAL" && m.bracketPosition === 2
  )!;
  const qf3 = bracket.find(
    (m) => m.stage === "QUARTERFINAL" && m.bracketPosition === 3
  )!;
  const qf4 = bracket.find(
    (m) => m.stage === "QUARTERFINAL" && m.bracketPosition === 4
  )!;

  // Verificar seeds oficiales Top 8: 1v8, 4v5, 2v7, 3v6
  expect(qf1.teamAId).toBe(finalStandings[0].teamId);
  expect(qf1.teamBId).toBe(finalStandings[7].teamId);
  expect(qf1.seedA).toBe(1);
  expect(qf1.seedB).toBe(8);

  expect(qf2.teamAId).toBe(finalStandings[3].teamId);
  expect(qf2.teamBId).toBe(finalStandings[4].teamId);
  expect(qf2.seedA).toBe(4);
  expect(qf2.seedB).toBe(5);

  expect(qf3.teamAId).toBe(finalStandings[1].teamId);
  expect(qf3.teamBId).toBe(finalStandings[6].teamId);
  expect(qf3.seedA).toBe(2);
  expect(qf3.seedB).toBe(7);

  expect(qf4.teamAId).toBe(finalStandings[2].teamId);
  expect(qf4.teamBId).toBe(finalStandings[5].teamId);
  expect(qf4.seedA).toBe(3);
  expect(qf4.seedB).toBe(6);

  // Semis y Final inician PENDING con slots vacíos
  const initialSfAndFinal = bracket.filter((m) => m.stage !== "QUARTERFINAL");
  expect(initialSfAndFinal).toHaveLength(3);
  for (const m of initialSfAndFinal) {
    expect(m.teamAId).toBeNull();
    expect(m.teamBId).toBeNull();
    expect(m.status).toBe("PENDING");
  }

  // Simular Cuartos (Bo3)
  const qfWinners: string[] = [];
  for (const pos of [1, 2, 3, 4]) {
    const match = bracket.find(
      (m) => m.stage === "QUARTERFINAL" && m.bracketPosition === pos
    )!;
    const aWins = rng() < 0.5;
    const winnerId = aWins ? match.teamAId! : match.teamBId!;
    qfWinners.push(winnerId);
    bracket = propagatePlayoffWinner(
      bracket,
      "QUARTERFINAL",
      pos,
      winnerId,
      aWins ? 2 : 1,
      aWins ? 1 : 2
    );
  }

  // Verificar avance exacto a Semifinales: QF1 vs QF2 en SF1; QF3 vs QF4 en SF2
  const sf1 = bracket.find(
    (m) => m.stage === "SEMIFINAL" && m.bracketPosition === 1
  )!;
  const sf2 = bracket.find(
    (m) => m.stage === "SEMIFINAL" && m.bracketPosition === 2
  )!;
  expect(sf1.teamAId).toBe(qfWinners[0]);
  expect(sf1.teamBId).toBe(qfWinners[1]);
  expect(sf2.teamAId).toBe(qfWinners[2]);
  expect(sf2.teamBId).toBe(qfWinners[3]);

  // Simular Semifinales (Bo3)
  const sf1AWins = rng() < 0.5;
  const sf1Winner = sf1AWins ? sf1.teamAId! : sf1.teamBId!;
  bracket = propagatePlayoffWinner(
    bracket,
    "SEMIFINAL",
    1,
    sf1Winner,
    sf1AWins ? 2 : 0,
    sf1AWins ? 0 : 2
  );

  const sf2AWins = rng() < 0.5;
  const sf2Winner = sf2AWins ? sf2.teamAId! : sf2.teamBId!;
  bracket = propagatePlayoffWinner(
    bracket,
    "SEMIFINAL",
    2,
    sf2Winner,
    sf2AWins ? 2 : 1,
    sf2AWins ? 1 : 2
  );

  // Verificar avance a la Gran Final
  const grandFinalBefore = bracket.find(
    (m) => m.stage === "FINAL" && m.bracketPosition === 1
  )!;
  expect(grandFinalBefore.teamAId).toBe(sf1Winner);
  expect(grandFinalBefore.teamBId).toBe(sf2Winner);
  expect(grandFinalBefore.status).toBe("PENDING");

  // Simular Gran Final (Bo5)
  const finalAWins = rng() < 0.5;
  const championId = finalAWins
    ? grandFinalBefore.teamAId!
    : grandFinalBefore.teamBId!;
  bracket = propagatePlayoffWinner(
    bracket,
    "FINAL",
    1,
    championId,
    finalAWins ? 3 : 2,
    finalAWins ? 2 : 3
  );

  const grandFinalAfter = bracket.find(
    (m) => m.stage === "FINAL" && m.bracketPosition === 1
  )!;
  expect(grandFinalAfter.status).toBe("COMPLETED");
  expect(grandFinalAfter.winnerId).toBe(championId);

  return { bracket, championId };
}

describe("calculateStandings (RF-09)", () => {
  it("calcula avgMinutes promediando TODAS las partidas reales (victorias + derrotas) excluyendo BYE, donde las derrotas cambian el orden frente a promediar solo victorias", () => {
    const teams: EngineTeamInput[] = [
      { id: "A", name: "Alpha", tag: "ALP", hadBye: false },
      { id: "B", name: "Bravo", tag: "BRV", hadBye: false },
      { id: "C", name: "Charlie", tag: "CHL", hadBye: false },
      { id: "D", name: "Delta", tag: "DLT", hadBye: false },
      { id: "E", name: "Echo", tag: "ECH", hadBye: false },
      { id: "F", name: "Foxtrot", tag: "FOX", hadBye: false },
    ];

    // Escenario crítico RF-09 (solo A, B y C terminan con 2 victorias; D, E y F terminan con 1):
    // - Equipo A: 2 victorias muy rápidas (20 min, 20 min) + 1 derrota larga (50 min)
    //     -> Si se promediaran SOLO victorias: (20 + 20) / 2 = 20.0 min (A quedaría 1ro).
    //     -> Regla RF-09 (TODAS las partidas reales): (20 + 20 + 50) / 3 = 30.0 min.
    // - Equipo B: 2 victorias (28 min, 28 min) + 1 derrota rápida (25 min)
    //     -> Si se promediaran SOLO victorias: (28 + 28) / 2 = 28.0 min (B quedaría 3ro).
    //     -> Regla RF-09 (TODAS las partidas reales): (28 + 28 + 25) / 3 = 27.0 min.
    // - Equipo C: 1 victoria real (26 min) + 1 BYE (+1 victoria, excluido de promedio) + 1 derrota (32 min)
    //     -> Si se promediaran SOLO victorias: 26 / 1 = 26.0 min.
    //     -> Regla RF-09 (TODAS las partidas reales, sin BYE): (26 + 32) / 2 = 29.0 min.
    // Resultado esperado en empate triple de 2 victorias:
    //   1) B (27.0 min) < 2) C (29.0 min) < 3) A (30.0 min) — exactamente inverso a promediar solo victorias.
    const matches: EngineMatchInput[] = [
      // R1
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "A",
        teamBId: "D",
        isBye: false,
        winnerId: "A",
        durationMinutes: 20,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "B",
        teamBId: "E",
        isBye: false,
        winnerId: "B",
        durationMinutes: 28,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "C",
        teamBId: null,
        isBye: true,
        winnerId: "C",
        durationMinutes: null,
        status: "COMPLETED",
      },
      // R2
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "A",
        teamBId: "E",
        isBye: false,
        winnerId: "A",
        durationMinutes: 20,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "B",
        teamBId: "F",
        isBye: false,
        winnerId: "B",
        durationMinutes: 28,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "C",
        teamBId: "D",
        isBye: false,
        winnerId: "C",
        durationMinutes: 26,
        status: "COMPLETED",
      },
      // R3 (derrotas que definen el promedio real; D, E y F ganan 1 sola vez cada uno)
      {
        stage: "SWISS",
        roundNumber: 3,
        teamAId: "A",
        teamBId: "F",
        isBye: false,
        winnerId: "F",
        durationMinutes: 50,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 3,
        teamAId: "B",
        teamBId: "D",
        isBye: false,
        winnerId: "D",
        durationMinutes: 25,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 3,
        teamAId: "C",
        teamBId: "E",
        isBye: false,
        winnerId: "E",
        durationMinutes: 32,
        status: "COMPLETED",
      },
    ];

    const standings = calculateStandings(teams, matches);

    expect(standings.slice(0, 3).map((r) => r.teamId)).toEqual(["B", "C", "A"]);

    const rowB = standings.find((r) => r.teamId === "B")!;
    const rowC = standings.find((r) => r.teamId === "C")!;
    const rowA = standings.find((r) => r.teamId === "A")!;

    expect(rowB).toMatchObject({
      rank: 1,
      wins: 2,
      losses: 1,
      playedMatches: 3,
      totalMinutes: 81,
      avgMinutes: 27,
      hadBye: false,
    });

    expect(rowC).toMatchObject({
      rank: 2,
      wins: 2,
      losses: 1,
      playedMatches: 2, // BYE excluido
      totalMinutes: 58,
      avgMinutes: 29,
      hadBye: true,
    });

    expect(rowA).toMatchObject({
      rank: 3,
      wins: 2,
      losses: 1,
      playedMatches: 3,
      totalMinutes: 90,
      avgMinutes: 30,
      hadBye: false,
    });
  });

  it("aplica Head-to-Head cuando empatan exactamente 2 equipos en victorias, incluso si el ganador tiene peor avgMinutes", () => {
    const teams: EngineTeamInput[] = [
      { id: "T1", name: "Team 1", tag: "T1", hadBye: false },
      { id: "T2", name: "Team 2", tag: "T2", hadBye: false },
      { id: "T3", name: "Team 3", tag: "T3", hadBye: false },
      { id: "T4", name: "Team 4", tag: "T4", hadBye: false },
    ];

    // T1 y T2 terminan con 1 victoria cada uno:
    // - R1: T1 vence a T2 en 45 min
    // - R2: T1 pierde vs T3 en 45 min (avg T1 = 45 min)
    // - R2: T2 vence a T4 en 20 min (avg T2 = 32.5 min, mucho mejor que T1)
    // Por Head-to-Head en empate exacto de 2 equipos, T1 queda arriba de T2.
    const matches: EngineMatchInput[] = [
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "T1",
        teamBId: "T2",
        isBye: false,
        winnerId: "T1",
        durationMinutes: 45,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "T3",
        teamBId: "T4",
        isBye: false,
        winnerId: "T3",
        durationMinutes: 30,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "T1",
        teamBId: "T3",
        isBye: false,
        winnerId: "T3",
        durationMinutes: 45,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "T2",
        teamBId: "T4",
        isBye: false,
        winnerId: "T2",
        durationMinutes: 20,
        status: "COMPLETED",
      },
    ];

    const standings = calculateStandings(teams, matches);

    // Orden esperado: T3 (2W), T1 (1W, ganó H2H vs T2), T2 (1W, avg 32.5), T4 (0W)
    expect(standings.map((r) => r.teamId)).toEqual(["T3", "T1", "T2", "T4"]);
    expect(standings[1].avgMinutes).toBeCloseTo(45, 5);
    expect(standings[2].avgMinutes).toBeCloseTo(32.5, 5);
  });

  it("en empate múltiple de 3 equipos omite Head-to-Head y ordena estrictamente por avgMinutes ASC", () => {
    const teams: EngineTeamInput[] = [
      { id: "A", name: "A", tag: null, hadBye: false },
      { id: "B", name: "B", tag: null, hadBye: false },
      { id: "C", name: "C", tag: null, hadBye: false },
    ];

    // Ciclo A > B > C > A (todos 1W-1L):
    // A: 40 + 30 = 70 / 2 = 35.0
    // B: 40 + 20 = 60 / 2 = 30.0
    // C: 20 + 30 = 50 / 2 = 25.0
    const matches: EngineMatchInput[] = [
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "A",
        teamBId: "B",
        isBye: false,
        winnerId: "A",
        durationMinutes: 40,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "B",
        teamBId: "C",
        isBye: false,
        winnerId: "B",
        durationMinutes: 20,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 3,
        teamAId: "C",
        teamBId: "A",
        isBye: false,
        winnerId: "C",
        durationMinutes: 30,
        status: "COMPLETED",
      },
    ];

    const standings = calculateStandings(teams, matches);
    expect(standings.map((r) => r.teamId)).toEqual(["C", "B", "A"]);
    expect(standings.map((r) => r.avgMinutes)).toEqual([25, 30, 35]);
  });

  it("coloca equipos con 0 partidas reales (avgMinutes === null, ej. solo BYE) al final del grupo empatado y omite partidas PENDING o de Playoffs", () => {
    const teams: EngineTeamInput[] = [
      { id: "BYE_ONLY", name: "Aaa ByeOnly", tag: "BYE", hadBye: false },
      { id: "REAL_WIN", name: "Zzz RealWin", tag: "WIN", hadBye: false },
      { id: "LOSER", name: "Loser", tag: "LOS", hadBye: false },
    ];

    const matches: EngineMatchInput[] = [
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "BYE_ONLY",
        teamBId: null,
        isBye: true,
        winnerId: "BYE_ONLY",
        durationMinutes: null,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "REAL_WIN",
        teamBId: "LOSER",
        isBye: false,
        winnerId: "REAL_WIN",
        durationMinutes: 48.5,
        status: "COMPLETED",
      },
      // Partida PENDING y partida de PLAYOFFS que deben ser ignoradas
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: "BYE_ONLY",
        teamBId: "LOSER",
        isBye: false,
        winnerId: "BYE_ONLY",
        durationMinutes: 15,
        status: "PENDING",
      },
      {
        stage: "QUARTERFINAL",
        roundNumber: 1,
        teamAId: "LOSER",
        teamBId: "REAL_WIN",
        isBye: false,
        winnerId: "LOSER",
        durationMinutes: 18,
        status: "COMPLETED",
      },
    ];

    const standings = calculateStandings(teams, matches);
    // Ambos tienen 1 victoria, pero REAL_WIN tiene avgMinutes = 48.5 y BYE_ONLY tiene null -> REAL_WIN va arriba
    expect(standings.map((r) => r.teamId)).toEqual([
      "REAL_WIN",
      "BYE_ONLY",
      "LOSER",
    ]);
    expect(standings[0].avgMinutes).toBe(48.5);
    expect(standings[1].playedMatches).toBe(0);
    expect(standings[1].avgMinutes).toBeNull();
    expect(standings[1].hadBye).toBe(true);
    expect(standings[2].wins).toBe(0);
    expect(standings[2].losses).toBe(1);
  });
});

describe("swissEngine - validaciones y casos límite", () => {
  it("valida número mínimo de equipos y número de ronda", () => {
    expect(() => generateSwissRound(createTeams(1), [], 1)).toThrow();
    expect(() => generateSwissRound(createTeams(4), [], 0)).toThrow();
    expect(() => generateSwissRound(createTeams(4), [], -2)).toThrow();
  });

  it("asigna BYE en rondas 2+ al último equipo elegible sin BYE previo y falla si todos ya tuvieron BYE", () => {
    const teams = createTeams(3);
    const matches: EngineMatchInput[] = [];

    // R1: 3 equipos -> 1 partida + 1 BYE
    const r1 = generateSwissRound(teams, matches, 1, createSeededRng(42));
    expect(r1).toHaveLength(2);
    const byeR1 = r1.find((p) => p.isBye)!;
    expect(byeR1.teamBId).toBeNull();
    expect(byeR1.winnerId).toBe(byeR1.teamAId);
    expect(byeR1.status).toBe("COMPLETED");

    const realR1 = r1.find((p) => !p.isBye)!;
    matches.push(
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: realR1.teamAId,
        teamBId: realR1.teamBId,
        isBye: false,
        winnerId: realR1.teamAId,
        durationMinutes: 30,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: byeR1.teamAId,
        teamBId: null,
        isBye: true,
        winnerId: byeR1.teamAId,
        durationMinutes: null,
        status: "COMPLETED",
      }
    );

    // R2: el perdedor de R1 (0W) está último y no tuvo BYE -> debe recibir BYE
    const r2 = generateSwissRound(teams, matches, 2);
    const byeR2 = r2.find((p) => p.isBye)!;
    expect(byeR2.teamAId).toBe(realR1.teamBId);

    const realR2 = r2.find((p) => !p.isBye)!;
    matches.push(
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: realR2.teamAId,
        teamBId: realR2.teamBId,
        isBye: false,
        winnerId: realR2.teamAId,
        durationMinutes: 28,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 2,
        teamAId: byeR2.teamAId,
        teamBId: null,
        isBye: true,
        winnerId: byeR2.teamAId,
        durationMinutes: null,
        status: "COMPLETED",
      }
    );

    // R3: el único equipo que aún no tuvo BYE debe recibir BYE
    const r3 = generateSwissRound(teams, matches, 3);
    const byeR3 = r3.find((p) => p.isBye)!;
    expect(byeR3.teamAId).toBe(realR1.teamAId);

    const realR3 = r3.find((p) => !p.isBye)!;
    matches.push(
      {
        stage: "SWISS",
        roundNumber: 3,
        teamAId: realR3.teamAId,
        teamBId: realR3.teamBId,
        isBye: false,
        winnerId: realR3.teamAId,
        durationMinutes: 35,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 3,
        teamAId: byeR3.teamAId,
        teamBId: null,
        isBye: true,
        winnerId: byeR3.teamAId,
        durationMinutes: null,
        status: "COMPLETED",
      }
    );

    // R4: los 3 equipos ya recibieron BYE -> debe lanzar error descriptivo
    expect(() => generateSwissRound(teams, matches, 4)).toThrow(/BYE/i);
  });

  it("usa backtracking para evitar bloqueos cuando el emparejamiento greedy produce un rematch inevitable al final", () => {
    // 4 equipos: A(1W), B(1W), C(0W), D(0W)
    // Supongamos que en R1 jugaron C vs D y A vs B NO jugaron; pero en R2 ya jugaron C vs D.
    // Escenario exacto de trampa greedy:
    // Orden de tabla: T1, T2, T3, T4.
    // Ya jugaron: (T3, T4) únicamente -> si greedy empareja (T1, T2), entonces quedan (T3, T4) que YA jugaron!
    // Backtracking debe retroceder y emparejar (T1, T3) y (T2, T4).
    const teams: EngineTeamInput[] = [
      { id: "T1", name: "T1", hadBye: false },
      { id: "T2", name: "T2", hadBye: false },
      { id: "T3", name: "T3", hadBye: false },
      { id: "T4", name: "T4", hadBye: false },
    ];

    const previousMatches: EngineMatchInput[] = [
      // T3 y T4 ya jugaron entre sí (T3 ganó en 45m -> T3 1W, T4 0W)
      // Para hacer que T1 y T2 estén arriba (2W cada uno) simulamos 2 BYEs o historial donde T3 vs T4 ya ocurrió
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "T3",
        teamBId: "T4",
        isBye: false,
        winnerId: "T3",
        durationMinutes: 45,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "T1",
        teamBId: null,
        isBye: true,
        winnerId: "T1",
        durationMinutes: null,
        status: "COMPLETED",
      },
      {
        stage: "SWISS",
        roundNumber: 1,
        teamAId: "T2",
        teamBId: null,
        isBye: true,
        winnerId: "T2",
        durationMinutes: null,
        status: "COMPLETED",
      },
    ];

    const r2 = generateSwissRound(teams, previousMatches, 2);
    expect(r2).toHaveLength(2);
    const pairKeys = r2.map((p) => createPairKey(p.teamAId, p.teamBId!));
    expect(pairKeys).not.toContain(createPairKey("T3", "T4"));
    // Todos los 4 equipos deben aparecer exactamente una vez
    const involved = new Set(r2.flatMap((p) => [p.teamAId, p.teamBId!]));
    expect(involved.size).toBe(4);
  });
});

describe("Simulación completa de 5 rondas con 10 equipos (par) + Playoffs Top 8", () => {
  const seeds = [101, 202, 303, 404, 505, 606, 707, 808];

  it.each(seeds)(
    "semilla %i: 0 BYEs, 0 rematches, métricas exactas RF-09 y Playoffs Top 8 hasta campeón",
    (seed) => {
      const rng = createSeededRng(seed);
      const teams = createTeams(10);
      const matches: EngineMatchInput[] = [];
      const seenPairs = new Set<string>();

      // Ground-truth independiente para validar calculateStandings
      const expected = new Map<
        string,
        { wins: number; losses: number; played: number; totalMinutes: number }
      >();
      for (const team of teams) {
        expected.set(team.id, {
          wins: 0,
          losses: 0,
          played: 0,
          totalMinutes: 0,
        });
      }

      for (let round = 1; round <= 5; round++) {
        const pairings = generateSwissRound(teams, matches, round, rng);

        // 10 equipos => exactamente 5 partidas reales, 0 BYEs
        expect(pairings).toHaveLength(5);
        expect(pairings.every((p) => !p.isBye)).toBe(true);
        expect(pairings.every((p) => p.status === "PENDING")).toBe(true);
        expect(pairings.every((p) => p.teamBId !== null)).toBe(true);

        const teamsInRound = new Set<string>();

        for (const p of pairings) {
          const teamA = p.teamAId;
          const teamB = p.teamBId!;
          expect(teamA).not.toBe(teamB);
          expect(teamsInRound.has(teamA)).toBe(false);
          expect(teamsInRound.has(teamB)).toBe(false);
          teamsInRound.add(teamA);
          teamsInRound.add(teamB);

          // CERO rematches
          const key = createPairKey(teamA, teamB);
          expect(seenPairs.has(key)).toBe(false);
          seenPairs.add(key);

          // Simular resultado y duración en minutos (20.0 a 49.9 min)
          const aWins = rng() < 0.5;
          const winnerId = aWins ? teamA : teamB;
          const loserId = aWins ? teamB : teamA;
          const durationMinutes = Number((20 + rng() * 30).toFixed(1));

          matches.push({
            stage: "SWISS",
            roundNumber: round,
            teamAId: teamA,
            teamBId: teamB,
            isBye: false,
            winnerId,
            durationMinutes,
            status: "COMPLETED",
          });

          const winAcc = expected.get(winnerId)!;
          winAcc.wins += 1;
          winAcc.played += 1;
          winAcc.totalMinutes += durationMinutes;

          const loseAcc = expected.get(loserId)!;
          loseAcc.losses += 1;
          loseAcc.played += 1;
          loseAcc.totalMinutes += durationMinutes;
        }

        expect(teamsInRound.size).toBe(10);
      }

      // Verificar standings finales
      const finalStandings = calculateStandings(teams, matches);
      expect(finalStandings).toHaveLength(10);

      for (let i = 0; i < finalStandings.length; i++) {
        const row = finalStandings[i];
        const exp = expected.get(row.teamId)!;
        expect(row.rank).toBe(i + 1);
        expect(row.qualifiedTop8).toBe(i < 8);
        expect(row.hadBye).toBe(false);
        expect(row.wins).toBe(exp.wins);
        expect(row.losses).toBe(exp.losses);
        expect(row.playedMatches).toBe(5);
        expect(row.wins + row.losses).toBe(5);
        expect(row.totalMinutes).toBeCloseTo(exp.totalMinutes, 6);
        expect(row.avgMinutes).toBeCloseTo(exp.totalMinutes / 5, 6);

        if (i > 0) {
          expect(finalStandings[i - 1].wins).toBeGreaterThanOrEqual(row.wins);
        }
      }

      // Verificar Playoffs Top 8 y avance hasta campeón
      const { championId } = verifyAndSimulatePlayoffs(finalStandings, rng);
      const top8Ids = new Set(finalStandings.slice(0, 8).map((r) => r.teamId));
      expect(top8Ids.has(championId)).toBe(true);
    }
  );
});

describe("Simulación completa de 5 rondas con 11 equipos (impar) + Playoffs Top 8", () => {
  const seeds = [111, 222, 333, 444, 555, 666, 777, 888];

  it.each(seeds)(
    "semilla %i: 1 BYE/ronda al último elegible, máximo 1 BYE/equipo, 0 rematches, avgMinutes sin BYE y Playoffs Top 8",
    (seed) => {
      const rng = createSeededRng(seed);
      const teams = createTeams(11);
      const matches: EngineMatchInput[] = [];
      const seenPairs = new Set<string>();
      const byeCountByTeam = new Map<string, number>();

      const expected = new Map<
        string,
        {
          wins: number;
          losses: number;
          played: number;
          totalMinutes: number;
          hadBye: boolean;
        }
      >();
      for (const team of teams) {
        byeCountByTeam.set(team.id, 0);
        expected.set(team.id, {
          wins: 0,
          losses: 0,
          played: 0,
          totalMinutes: 0,
          hadBye: false,
        });
      }

      for (let round = 1; round <= 5; round++) {
        // Capturar standings previos para verificar regla RF-07 de BYE en rondas 2..5
        const preRoundStandings =
          round >= 2 ? calculateStandings(teams, matches) : null;

        const pairings = generateSwissRound(teams, matches, round, rng);

        // 11 equipos => 5 partidas reales + 1 BYE = 6 registros
        expect(pairings).toHaveLength(6);
        const byePairings = pairings.filter((p) => p.isBye);
        const realPairings = pairings.filter((p) => !p.isBye);

        expect(byePairings).toHaveLength(1);
        expect(realPairings).toHaveLength(5);

        const byePairing = byePairings[0];
        expect(byePairing.teamBId).toBeNull();
        expect(byePairing.winnerId).toBe(byePairing.teamAId);
        expect(byePairing.status).toBe("COMPLETED");

        // Verificar que ningún equipo reciba más de 1 BYE en todo el torneo
        const prevByes = byeCountByTeam.get(byePairing.teamAId)!;
        expect(prevByes).toBe(0);
        byeCountByTeam.set(byePairing.teamAId, prevByes + 1);

        // En rondas 2..5, verificar que el BYE se asignó al último equipo elegible (sin BYE previo)
        // (o, en el raro caso de bloqueo por rematches, a uno elegible sin BYE previo)
        if (preRoundStandings) {
          const lowestEligible = [...preRoundStandings]
            .reverse()
            .find((r) => !r.hadBye);
          expect(lowestEligible).toBeDefined();
          // Con 11 equipos y 5 rondas el grafo siempre tiene margen amplio, así que el último elegible nunca se bloquea
          expect(byePairing.teamAId).toBe(lowestEligible!.teamId);
        }

        // Registrar BYE en matches y actualizar flag hadBye en teams
        matches.push({
          stage: "SWISS",
          roundNumber: round,
          teamAId: byePairing.teamAId,
          teamBId: null,
          isBye: true,
          winnerId: byePairing.teamAId,
          durationMinutes: null,
          status: "COMPLETED",
        });

        const byeTeamRef = teams.find((t) => t.id === byePairing.teamAId)!;
        byeTeamRef.hadBye = true;

        const byeExp = expected.get(byePairing.teamAId)!;
        byeExp.wins += 1;
        byeExp.hadBye = true;
        // NOTA: NO incrementa played ni totalMinutes

        const teamsInRound = new Set<string>([byePairing.teamAId]);

        for (const p of realPairings) {
          const teamA = p.teamAId;
          const teamB = p.teamBId!;
          expect(p.status).toBe("PENDING");
          expect(teamA).not.toBe(teamB);
          expect(teamsInRound.has(teamA)).toBe(false);
          expect(teamsInRound.has(teamB)).toBe(false);
          teamsInRound.add(teamA);
          teamsInRound.add(teamB);

          // CERO rematches
          const key = createPairKey(teamA, teamB);
          expect(seenPairs.has(key)).toBe(false);
          seenPairs.add(key);

          const aWins = rng() < 0.5;
          const winnerId = aWins ? teamA : teamB;
          const loserId = aWins ? teamB : teamA;
          const durationMinutes = Number((22 + rng() * 28).toFixed(1));

          matches.push({
            stage: "SWISS",
            roundNumber: round,
            teamAId: teamA,
            teamBId: teamB,
            isBye: false,
            winnerId,
            durationMinutes,
            status: "COMPLETED",
          });

          const winAcc = expected.get(winnerId)!;
          winAcc.wins += 1;
          winAcc.played += 1;
          winAcc.totalMinutes += durationMinutes;

          const loseAcc = expected.get(loserId)!;
          loseAcc.losses += 1;
          loseAcc.played += 1;
          loseAcc.totalMinutes += durationMinutes;
        }

        expect(teamsInRound.size).toBe(11);
      }

      // Exactamente 5 equipos distintos recibieron 1 BYE y los otros 6 recibieron 0
      const totalByes = Array.from(byeCountByTeam.values()).reduce(
        (acc, c) => acc + c,
        0
      );
      expect(totalByes).toBe(5);
      for (const count of byeCountByTeam.values()) {
        expect(count).toBeLessThanOrEqual(1);
      }

      // Verificar standings finales
      const finalStandings = calculateStandings(teams, matches);
      expect(finalStandings).toHaveLength(11);

      for (let i = 0; i < finalStandings.length; i++) {
        const row = finalStandings[i];
        const exp = expected.get(row.teamId)!;
        expect(row.rank).toBe(i + 1);
        expect(row.qualifiedTop8).toBe(i < 8);
        expect(row.hadBye).toBe(exp.hadBye);
        expect(row.wins).toBe(exp.wins);
        expect(row.losses).toBe(exp.losses);
        expect(row.wins + row.losses).toBe(5);
        expect(row.playedMatches).toBe(exp.hadBye ? 4 : 5);
        expect(row.totalMinutes).toBeCloseTo(exp.totalMinutes, 6);
        expect(row.avgMinutes).toBeCloseTo(exp.totalMinutes / exp.played, 6);

        if (i > 0) {
          expect(finalStandings[i - 1].wins).toBeGreaterThanOrEqual(row.wins);
        }
      }

      // Verificar Playoffs Top 8 y avance hasta campeón
      const { championId } = verifyAndSimulatePlayoffs(finalStandings, rng);
      const top8Ids = new Set(finalStandings.slice(0, 8).map((r) => r.teamId));
      expect(top8Ids.has(championId)).toBe(true);
    }
  );
});

describe("playoffsEngine - validaciones y utilidades", () => {
  it("lanza error si hay menos de 8 equipos clasificados", () => {
    const standings = calculateStandings(createTeams(7), []);
    expect(() => generatePlayoffsBracket(standings)).toThrow(/8 equipos/i);
  });

  it("mapea correctamente todos los destinos de avance y valida posiciones inválidas", () => {
    expect(getPlayoffAdvancementTarget("QUARTERFINAL", 1)).toEqual({
      nextStage: "SEMIFINAL",
      nextRoundNumber: 2,
      nextBracketPosition: 1,
      slot: "teamAId",
    });
    expect(getPlayoffAdvancementTarget("QUARTERFINAL", 2)).toEqual({
      nextStage: "SEMIFINAL",
      nextRoundNumber: 2,
      nextBracketPosition: 1,
      slot: "teamBId",
    });
    expect(getPlayoffAdvancementTarget("QUARTERFINAL", 3)).toEqual({
      nextStage: "SEMIFINAL",
      nextRoundNumber: 2,
      nextBracketPosition: 2,
      slot: "teamAId",
    });
    expect(getPlayoffAdvancementTarget("QUARTERFINAL", 4)).toEqual({
      nextStage: "SEMIFINAL",
      nextRoundNumber: 2,
      nextBracketPosition: 2,
      slot: "teamBId",
    });
    expect(getPlayoffAdvancementTarget("SEMIFINAL", 1)).toEqual({
      nextStage: "FINAL",
      nextRoundNumber: 3,
      nextBracketPosition: 1,
      slot: "teamAId",
    });
    expect(getPlayoffAdvancementTarget("SEMIFINAL", 2)).toEqual({
      nextStage: "FINAL",
      nextRoundNumber: 3,
      nextBracketPosition: 1,
      slot: "teamBId",
    });
    expect(getPlayoffAdvancementTarget("FINAL", 1)).toBeNull();

    expect(() => getPlayoffAdvancementTarget("QUARTERFINAL", 5)).toThrow();
    expect(() => getPlayoffAdvancementTarget("SEMIFINAL", 3)).toThrow();
    expect(() => getPlayoffAdvancementTarget("FINAL", 2)).toThrow();
  });

  it("propagatePlayoffWinner valida participante, mantiene inmutabilidad y limpia ronda siguiente si se corrige un ganador", () => {
    const standings = calculateStandings(createTeams(8), []);
    const initial = generatePlayoffsBracket(standings);
    const qf1 = initial[0];

    // Ganador que no participa en QF1 -> error
    expect(() =>
      propagatePlayoffWinner(initial, "QUARTERFINAL", 1, "team-invalido")
    ).toThrow();

    // Avanzar teamA en QF1 y comprobar inmutabilidad del arreglo original
    const afterQf1 = propagatePlayoffWinner(
      initial,
      "QUARTERFINAL",
      1,
      qf1.teamAId!,
      2,
      0
    );
    expect(initial[0].status).toBe("PENDING");
    expect(afterQf1[0].status).toBe("COMPLETED");
    expect(afterQf1[0].winnerId).toBe(qf1.teamAId);

    const sf1AfterQf1 = afterQf1.find(
      (m) => m.stage === "SEMIFINAL" && m.bracketPosition === 1
    )!;
    expect(sf1AfterQf1.teamAId).toBe(qf1.teamAId);
    expect(sf1AfterQf1.seedA).toBe(1);

    // Completar QF2 y SF1, luego corregir ganador de QF1 -> SF1 debe actualizar slot y resetear resultado previo
    const qf2 = afterQf1[1];
    const afterQf2 = propagatePlayoffWinner(
      afterQf1,
      "QUARTERFINAL",
      2,
      qf2.teamAId!,
      2,
      1
    );
    const afterSf1 = propagatePlayoffWinner(
      afterQf2,
      "SEMIFINAL",
      1,
      qf1.teamAId!,
      2,
      0
    );
    const corrected = propagatePlayoffWinner(
      afterSf1,
      "QUARTERFINAL",
      1,
      qf1.teamBId!,
      1,
      2
    );

    const sf1Corrected = corrected.find(
      (m) => m.stage === "SEMIFINAL" && m.bracketPosition === 1
    )!;
    expect(sf1Corrected.teamAId).toBe(qf1.teamBId);
    expect(sf1Corrected.seedA).toBe(8);
    expect(sf1Corrected.status).toBe("PENDING");
    expect(sf1Corrected.winnerId).toBeNull();
  });
});

describe("generateAllSwissRoundsRandomly (generar todas las rondas de golpe)", () => {
  it("genera 4 rondas aleatorias de golpe para 10 equipos (par) con 0 rematches y 0 BYEs", () => {
    const rng = createSeededRng(2026);
    const teams = createTeams(10);
    const allPairings = generateAllSwissRoundsRandomly(teams, 4, rng);

    expect(allPairings).toHaveLength(20); // 4 rondas * 5 partidas
    const seenPairs = new Set<string>();

    for (let r = 1; r <= 4; r++) {
      const roundMatches = allPairings.filter((p) => p.roundNumber === r);
      expect(roundMatches).toHaveLength(5);
      const seenTeams = new Set<string>();

      for (const m of roundMatches) {
        expect(m.isBye).toBe(false);
        expect(m.status).toBe("PENDING");
        expect(m.teamBId).not.toBeNull();
        seenTeams.add(m.teamAId);
        seenTeams.add(m.teamBId!);

        const pairKey = createPairKey(m.teamAId, m.teamBId!);
        expect(seenPairs.has(pairKey)).toBe(false);
        seenPairs.add(pairKey);
      }

      expect(seenTeams.size).toBe(10);
    }
  });

  it("genera 4 rondas aleatorias de golpe para 11 equipos (impar) con 0 rematches y máximo 1 BYE por equipo", () => {
    const rng = createSeededRng(4040);
    const teams = createTeams(11);
    const allPairings = generateAllSwissRoundsRandomly(teams, 4, rng);

    expect(allPairings).toHaveLength(24); // 4 rondas * (5 reales + 1 BYE)
    const seenPairs = new Set<string>();
    const byeTeams = new Set<string>();

    for (let r = 1; r <= 4; r++) {
      const roundMatches = allPairings.filter((p) => p.roundNumber === r);
      const byes = roundMatches.filter((m) => m.isBye);
      const reals = roundMatches.filter((m) => !m.isBye);

      expect(byes).toHaveLength(1);
      expect(reals).toHaveLength(5);

      const byeTeam = byes[0].teamAId;
      expect(byeTeams.has(byeTeam)).toBe(false);
      byeTeams.add(byeTeam);
      expect(byes[0].winnerId).toBe(byeTeam);
      expect(byes[0].status).toBe("COMPLETED");

      const seenTeams = new Set<string>([byeTeam]);
      for (const m of reals) {
        seenTeams.add(m.teamAId);
        seenTeams.add(m.teamBId!);
        const pairKey = createPairKey(m.teamAId, m.teamBId!);
        expect(seenPairs.has(pairKey)).toBe(false);
        seenPairs.add(pairKey);
      }
      expect(seenTeams.size).toBe(11);
    }

    expect(byeTeams.size).toBe(4);
  });

  it("lanza error si totalRounds excede el máximo sin rematches", () => {
    const teams = createTeams(4); // Máximo 3 rondas sin rematches
    expect(() => generateAllSwissRoundsRandomly(teams, 4)).toThrow(
      /máximo de rondas/i
    );
  });
});
